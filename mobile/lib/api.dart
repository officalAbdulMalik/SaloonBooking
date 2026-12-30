import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:crypto/crypto.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;

import 'models.dart';

/// Something went wrong, in words written for the person holding the phone.
class Problem implements Exception {
  const Problem(this.message, {this.missing = false});
  final String message;
  final bool missing;
  @override
  String toString() => message;
}

/// The address has to be confirmed before anyone gets in. Holds what is needed to send the email again.
class Unverified implements Exception {
  const Unverified(this.idToken);
  final String idToken;
}

/// Where the session is kept. Tests use one that lives in memory.
abstract class Vault {
  Future<String?> read(String key);
  Future<void> write(String key, String? value);
}

class SecureVault implements Vault {
  final _box = const FlutterSecureStorage();
  @override
  Future<String?> read(String key) async {
    try {
      return await _box.read(key: key);
    } catch (_) {
      return null; // A phone restored from a backup can hold a value it can no longer unlock. Signing in again fixes it.
    }
  }

  @override
  Future<void> write(String key, String? value) => value == null ? _box.delete(key: key) : _box.write(key: key, value: value);
}

const _builtFor = String.fromEnvironment('API_URL');

/// While developing, the website runs on the same computer. An Android emulator knows that computer as 10.0.2.2.
String get _defaultServer => _builtFor.isNotEmpty ? _builtFor : (!kIsWeb && defaultTargetPlatform == TargetPlatform.android ? 'http://10.0.2.2:3000' : 'http://localhost:3000');

/// True when the app wasn't built for one fixed server, so the welcome screen offers to change it.
const serverCanChange = _builtFor == '';

/// Who is signed in, and every conversation with the server.
class Session extends ChangeNotifier {
  Session({http.Client? client, Vault? vault}) : _http = client ?? http.Client(), _vault = vault ?? SecureVault();
  final http.Client _http;
  final Vault _vault;

  String server = _defaultServer;
  String? _token;
  Config? config;
  Me? me;
  bool ready = false;

  /// Past the welcome screen, signed in or just looking.
  bool inside = false;

  /// On the salon side of the app rather than the customer side.
  bool atWork = false;

  final tab = ValueNotifier<int>(0);
  final workTab = ValueNotifier<int>(0);

  /// The service the Find tab should open on, when a look sends someone there.
  final wanted = ValueNotifier<String?>(null);

  /// Goes up after every change, so open screens fetch themselves again.
  final changes = ValueNotifier<int>(0);

  bool get signedIn => _token != null;
  String asset(String path) => path.startsWith('http') ? path : '$server$path';

  Future<void> start() async {
    if (serverCanChange) server = await _vault.read('server') ?? _defaultServer;
    _token = await _vault.read('token');
    inside = signedIn;
    if (signedIn) {
      atWork = await _vault.read('atWork') == 'yes';
      try {
        await refreshMe();
      } catch (_) {
        // Offline at start. Each screen offers to try again by itself.
      }
      if (me != null && me!.work == null) atWork = false;
    }
    ready = true;
    notifyListeners();
  }

  Future<void> useServer(String url) async {
    server = url.trim().replaceAll(RegExp(r'/+$'), '');
    if (!server.contains('://')) server = 'http://$server';
    config = null;
    await _vault.write('server', server);
    notifyListeners();
  }

  Future<Config> loadConfig() async => config ??= Config.from(await get('config'));

  Map<String, String> get _headers => {if (_token != null) 'Authorization': 'Bearer $_token'};

  Future<Json> get(String path, [Map<String, String?> query = const {}]) async {
    final q = {for (final e in query.entries) if (e.value != null && e.value!.isNotEmpty) e.key: e.value!};
    final uri = Uri.parse('$server/api/mobile/$path').replace(queryParameters: q.isEmpty ? null : q);
    return _read(() => _http.get(uri, headers: _headers));
  }

  /// Does something through one of the server's actions. Lists are sent as repeated fields, and only ticked boxes are sent at all.
  /// The answer holds `to`, the website address the action would have gone to, when there is one.
  Future<Json> act(String name, Map<String, Object?> form, {Uint8List? photo}) async {
    final body = http.MultipartRequest('POST', Uri.parse('$server/api/mobile/act/$name'))..headers.addAll(_headers);
    form.forEach((k, v) {
      if (v == null || v == false) return;
      if (v is List) {
        for (final x in v) {
          body.files.add(http.MultipartFile.fromString(k, '$x'));
        }
      } else {
        body.fields[k] = v == true ? 'on' : '$v';
      }
    });
    if (photo != null) body.files.add(http.MultipartFile.fromBytes('photo', photo, filename: 'photo.jpg'));
    final out = await _read(() async => http.Response.fromStream(await _http.send(body)));
    changes.value++;
    return out;
  }

  Future<Json> _read(Future<http.Response> Function() ask) async {
    final had = _token;
    final http.Response res;
    try {
      res = await ask().timeout(const Duration(seconds: 25));
    } catch (_) {
      throw const Problem('We couldn’t reach SaloonBooking. Check your connection and try again.');
    }
    Json body = {};
    try {
      body = jsonDecode(utf8.decode(res.bodyBytes)) as Json;
    } catch (_) {}
    if (res.statusCode == 401) {
      if (had != null && had == _token) await _forget();
      throw Problem(had == null ? 'Sign in first.' : 'You’ve been signed out. Sign in again to carry on.');
    }
    if (body['error'] case final String said) throw Problem(said, missing: res.statusCode == 404);
    if (res.statusCode >= 400 || (body.isEmpty && res.body.trim() != '{}')) throw const Problem('Something went wrong on our side. Try again in a minute.');
    return body;
  }

  // Signing in

  Future<void> refreshMe() async {
    if (!signedIn) return;
    me = Me.from(await get('me'));
    notifyListeners();
  }

  void lookAround() {
    inside = true;
    atWork = false;
    tab.value = 0;
    notifyListeners();
  }

  Future<void> goTo({required bool work}) async {
    atWork = work && me?.work != null;
    (atWork ? workTab : tab).value = 0;
    await _vault.write('atWork', atWork ? 'yes' : null);
    notifyListeners();
  }

  Future<void> _enter(Json proof, {String? idToken}) async {
    final out = await _read(() => _http.post(Uri.parse('$server/api/mobile/session'), headers: {'Content-Type': 'application/json'}, body: jsonEncode(proof)));
    if (out['unverified'] == true) throw Unverified(idToken!);
    _token = out['token'] as String;
    await _vault.write('token', _token);
    me = Me.from(await get('me'));
    inside = true;
    changes.value++;
    notifyListeners();
  }

  Future<void> signInDemo(String email) => _enter({'demo': email});

  Future<void> signOut() async {
    try {
      await _http.delete(Uri.parse('$server/api/mobile/session'), headers: _headers).timeout(const Duration(seconds: 6));
    } catch (_) {
      // The phone forgets the session either way, and the server lets it lapse.
    }
    await _forget();
  }

  /// Deletes the account for good. The password is asked for again, so a borrowed phone isn't enough.
  Future<void> deleteAccount(String password) async {
    final proof = await _firebase('signInWithPassword', {'email': me!.email, 'password': password, 'returnSecureToken': true});
    await act('delete-account', {'token': proof['idToken']});
    await _forget();
  }

  Future<void> _forget() async {
    _token = null;
    me = null;
    inside = false;
    atWork = false;
    await _vault.write('token', null);
    await _vault.write('atWork', null);
    notifyListeners();
  }

  /// Email and password go straight to Firebase, never to our own server. It answers with a signed note saying who this is.
  Future<Json> _firebase(String what, Json body) async {
    final c = await loadConfig();
    if (c.firebaseKey == null) throw const Problem('Sign-in isn’t set up on this server yet.');
    final base = c.emulator == null ? 'https://identitytoolkit.googleapis.com' : 'http://${c.emulator}/identitytoolkit.googleapis.com';
    final http.Response res;
    try {
      res = await _http.post(Uri.parse('$base/v1/accounts:$what?key=${c.firebaseKey}'), headers: {'Content-Type': 'application/json'}, body: jsonEncode(body)).timeout(const Duration(seconds: 25));
    } catch (_) {
      throw const Problem('We couldn’t reach the sign-in service. Check your connection.');
    }
    final out = jsonDecode(res.body) as Json;
    if (res.statusCode >= 400) throw Problem(signInWords('${(out['error'] as Map?)?['message'] ?? ''}'));
    return out;
  }

  Future<void> signIn(String email, String password) async {
    final out = await _firebase('signInWithPassword', {'email': email, 'password': password, 'returnSecureToken': true});
    await _enter({'idToken': out['idToken']}, idToken: out['idToken'] as String);
  }

  /// Makes the account and sends the confirmation email. Returns what [sendConfirmation] needs to send it again.
  Future<String> signUp(String email, String password) async {
    final out = await _firebase('signUp', {'email': email, 'password': password, 'returnSecureToken': true});
    final token = out['idToken'] as String;
    await sendConfirmation(token);
    return token;
  }

  Future<void> sendConfirmation(String idToken) => _firebase('sendOobCode', {'requestType': 'VERIFY_EMAIL', 'idToken': idToken});

  Future<void> resetPassword(String email) async {
    try {
      await _firebase('sendOobCode', {'requestType': 'PASSWORD_RESET', 'email': email});
    } on Problem catch (e) {
      // Saying an address has no account would tell strangers who uses the app.
      if (e.message != signInWords('EMAIL_NOT_FOUND')) rethrow;
    }
  }

  /// Google sign-in happens on the website, in a browser sheet over the app. [open] shows it and returns where it ended up.
  /// The secret stays here until the end, so nobody who sees the returned code can use it.
  Future<void> signInWithGoogle(Future<String> Function(String url) open) async {
    final rnd = Random.secure();
    final verifier = base64Url.encode(List.generate(32, (_) => rnd.nextInt(256))).replaceAll('=', '');
    final challenge = base64Url.encode(sha256.convert(ascii.encode(verifier)).bytes).replaceAll('=', '');
    final code = Uri.parse(await open('$server/app-sign-in?challenge=$challenge')).queryParameters['code'];
    if (code == null) throw const Problem('That sign-in didn’t go through. Try again.');
    await _enter({'code': code, 'verifier': verifier});
  }
}

String signInWords(String code) => switch (code.split(' ').first) {
  'INVALID_LOGIN_CREDENTIALS' || 'INVALID_PASSWORD' || 'EMAIL_NOT_FOUND' => 'That email and password don’t match. Try again, or reset your password.',
  'EMAIL_EXISTS' => 'There’s already an account with that email. Sign in, or reset your password.',
  'INVALID_EMAIL' || 'MISSING_EMAIL' => 'Check the email address.',
  'WEAK_PASSWORD' => 'Pick a longer password, at least 8 characters.',
  'PASSWORD_DOES_NOT_MEET_REQUIREMENTS' => 'Pick a stronger password, with letters and numbers.',
  'TOO_MANY_ATTEMPTS_TRY_LATER' => 'Too many tries. Wait a few minutes, then try again.',
  'USER_DISABLED' => 'This account has been closed. Write to us from the help page.',
  _ => 'That didn’t work. Try again in a minute.',
};
