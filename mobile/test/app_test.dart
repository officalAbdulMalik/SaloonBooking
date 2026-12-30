import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:material_ui/material_ui.dart';
import 'package:saloonbooking/api.dart';
import 'package:saloonbooking/format.dart';
import 'package:saloonbooking/main.dart';
import 'package:saloonbooking/models.dart';
import 'package:saloonbooking/screens/work_manage.dart';

class MemoryVault implements Vault {
  MemoryVault([Map<String, String>? start]) : kept = {...?start};
  final Map<String, String> kept;
  @override
  Future<String?> read(String key) async => kept[key];
  @override
  Future<void> write(String key, String? value) async => value == null ? kept.remove(key) : kept[key] = value;
}

const place = {'slug': 'copper', 'name': 'Copper & Comb', 'area': 'Canal Street', 'address': '18 Canal Street', 'phone': '555', 'photo': null, 'about': '', 'cancelHours': 24};
const ama = {'id': 'a1', 'name': 'Ama Boateng', 'title': 'Colour', 'photo': null};
const look = {'key': 'bob', 'name': 'Blunt bob', 'group': 'Short', 'photo': '/x.jpg', 'pos': 'center', 'about': 'A line.', 'service': 'Cut', 'min': 45, 'fromCents': 4800};
Map<String, dynamic> visit(String status, {bool canTip = false}) => {
  'ref': 'SB-1', 'status': status, 'title': 'Cut', 'note': '', 'lines': [{'name': 'Cut', 'cents': 4800}], 'serviceIds': ['s1'], 'date': '2027-01-14', 'start': 780, 'end': 825,
  'startsAt': '2027-01-14T18:00:00.000Z', 'endsAt': '2027-01-14T18:45:00.000Z', 'totalCents': 4800, 'depositCents': 0, 'deposit': null, 'heldUntil': null, 'upcoming': true, 'canChange': true, 'reviewed': false, 'tipCents': 0, 'canTip': canTip, 'salon': place, 'stylist': ama,
};
Map<String, dynamic> me([Map? work]) => {'name': 'Maya Torres', 'email': 'maya@example.com', 'phone': '555 0142', 'area': '', 'photo': null, 'hair': {}, 'prefs': {}, 'unread': 0, 'looks': 0, 'salons': 0, 'toReview': 0, 'work': work, 'invites': []};

/// A server that only knows what these tests ask it. Keeps what the app sent.
class Server {
  Server({this.work, this.fail = const {}, this.answers = const {}});
  final Map? work;
  final Map<String, Map> answers;
  final Map<String, (int, Map<String, dynamic>)> fail;
  final sent = <String, String>{}, tokens = <String?>[];
  late final client = MockClient((req) async {
    final path = req.url.path.replaceFirst('/api/mobile/', '');
    tokens.add(req.headers['Authorization']);
    if (req.method == 'POST') sent[path] = req.body;
    if (fail[path] case (final code, final body)?) return _json(body, code);
    if (answers[path] case final body?) return _json(body);
    return switch (path) {
      'config' => _json({'firebaseKey': 'k', 'firebaseEmulator': null, 'demo': true, 'site': '', 'looks': [look], 'lookGroups': ['Short'], 'categories': [], 'reviewTags': [], 'services': ['Cut'], 'areas': [], 'today': '2027-01-14'}),
      'session' => _json({'token': 'secret'}),
      'me' => _json(me(work)),
      'home' => _json({'next': null, 'date': '2027-01-14', 'service': 'Cut', 'open': [], 'alerts': 0}),
      'find' => _json({'service': 'Cut', 'first': '2027-01-14', 'last': '2027-03-01', 'date': '2027-01-14', 'found': [
        {'slug': 'copper', 'name': 'Copper & Comb', 'area': 'Canal Street', 'photo': null, 'rating': 4.9, 'fromCents': 4800, 'serviceId': 's1', 'minutes': 45, 'starts': [780, 800, 820, 840, 1100]},
        {'slug': 'early', 'name': 'Early Birds', 'area': 'Quay', 'photo': null, 'rating': null, 'fromCents': 3000, 'serviceId': 's2', 'minutes': 30, 'starts': [540]},
      ]}),
      'times' => _json({'salon': {...place, 'autoConfirm': true}, 'parts': [], 'minutes': 45, 'totalCents': 4800, 'lines': [{'id': 's1', 'name': 'Cut', 'cents': 4800}], 'depositCents': 0, 'first': '2027-01-14', 'last': '2027-03-01', 'days': [
        {'date': '2027-01-14', 'chairs': [{...ama, 'hours': {'start': 540, 'end': 1080}, 'starts': [780, 810], 'pieces': [{'start': 780, 'end': 855}]}]},
      ]}),
      'act/book' => _json({'to': '/bookings/SB-1?new=1'}),
      'booking' => _json(visit('confirmed')),
      'bookings' => _json({'due': [], 'live': [visit('confirmed')], 'waiting': [], 'past': []}),
      'staff/day' => _json({'chairs': [ama], 'chair': ama, 'date': '2027-01-14', 'today': '2027-01-14', 'now': 600, 'owner': false, 'salon': 'Copper & Comb', 'hours': {'start': 540, 'end': 1080}, 'blocks': [], 'gaps': [{'start': 540, 'end': 780}], 'clients': 1, 'bookedCents': 11000, 'openMin': 240, 'visits': [
        {'ref': 'SB-1', 'client': 'Maya Torres', 'title': 'Root colour', 'status': 'confirmed', 'start': 780, 'end': 900, 'parts': [{'label': 'Colour', 'kind': 'hands', 'min': 45}, {'label': 'Develop', 'kind': 'dev', 'min': 35}, {'label': 'Rinse', 'kind': 'hands', 'min': 40}]},
      ]}),
      _ => _json({'error': 'No such thing'}, 404),
    };
  });
  static http.Response _json(Map body, [int code = 200]) => http.Response(jsonEncode(body), code, headers: {'content-type': 'application/json; charset=utf-8'});
}

Future<Session> open(WidgetTester t, Server server, {MemoryVault? vault}) async {
  t.view.physicalSize = const Size(390 * 3, 844 * 3);
  t.view.devicePixelRatio = 3;
  addTearDown(t.view.reset);
  final s = Session(client: server.client, vault: vault ?? MemoryVault());
  // The same order as main(): the app is on screen before the session has been read.
  await t.pumpWidget(SaloonBooking(session: s));
  await s.start();
  await t.pumpAndSettle();
  return s;
}

void main() {
  // Tests draw every letter as a wide box unless they're given the real font, and then nothing fits.
  setUpAll(() async {
    TestWidgetsFlutterBinding.ensureInitialized();
    final font = FontLoader('Instrument Sans');
    for (final w in [400, 500, 600, 700]) {
      font.addFont(rootBundle.load('assets/fonts/InstrumentSans-$w.ttf'));
    }
    await font.load();
  });

  test('times, money and days read the way the design writes them', () {
    expect(clock(780), '1:00');
    expect(clock(545), '9:05');
    expect(length(165), '2 h 45 min');
    expect(money(163400), r'$1,634');
    expect(money(4850), r'$48.50');
    expect(longDay('2027-01-14'), 'Thursday 14 January');
    expect(addDays('2027-02-28', 1), '2027-03-01');
  });

  test('starts that touch become one open piece', () {
    final p = piecesOf([540, 555, 700], 45);
    expect([for (final x in p) (x.start, x.end)], [(540, 600), (700, 745)]);
  });

  test('being signed out by the server forgets the session on the phone', () async {
    final vault = MemoryVault({'token': 'old'});
    final s = Session(client: Server(fail: {'me': (401, {'error': 'Sign in first.'})}).client, vault: vault);
    await s.start();
    expect(s.signedIn, false);
    expect(vault.kept, isEmpty);
  });

  test('an unconfirmed email never gets a session', () async {
    final vault = MemoryVault();
    final client = MockClient((r) async => http.Response(jsonEncode(r.url.host == 'identitytoolkit.googleapis.com' ? {'idToken': 'id'} : r.url.path.endsWith('config') ? {'firebaseKey': 'k', 'firebaseEmulator': null, 'demo': false, 'site': '', 'looks': [], 'lookGroups': [], 'reviewTags': [], 'services': [], 'areas': [], 'today': '2027-01-14'} : {'unverified': true}), 200));
    final s = Session(client: client, vault: vault);
    await s.start();
    await expectLater(s.signIn('a@example.com', 'longenough'), throwsA(isA<Unverified>()));
    expect(s.signedIn, false);
    expect(vault.kept, isEmpty);
  });

  test('deleting an account asks Firebase about the password first, then forgets the session', () async {
    final asked = <String>[], vault = MemoryVault({'token': 'x'}), server = Server(answers: {'act/delete-account': {'to': '/delete-account?done=1'}});
    var right = false;
    final s = Session(vault: vault, client: MockClient((r) async {
      asked.add(r.url.path.split('/').last);
      if (r.url.host == 'identitytoolkit.googleapis.com') return http.Response(jsonEncode(right ? {'idToken': 'proof'} : {'error': {'message': 'INVALID_LOGIN_CREDENTIALS'}}), right ? 200 : 400);
      return http.Response.fromStream(await server.client.send(http.Request(r.method, r.url)..headers.addAll(r.headers)..bodyBytes = r.bodyBytes));
    }));
    await s.start();
    await expectLater(s.deleteAccount('wrong'), throwsA(isA<Problem>()));
    expect(s.signedIn, true);
    expect(asked, isNot(contains('delete-account')));
    right = true;
    await s.deleteAccount('right');
    expect(server.sent['act/delete-account'], contains('proof'));
    expect(s.signedIn, false);
    expect(vault.kept, isEmpty);
  });

  testWidgets('sign-up sends what was typed to Firebase, then asks for the email to be confirmed', (t) async {
    final sent = <String, Map>{};
    final server = Server();
    final client = MockClient((r) async {
      if (r.url.host != 'identitytoolkit.googleapis.com') return http.Response.fromStream(await server.client.send(http.Request(r.method, r.url)..headers.addAll(r.headers)..bodyBytes = r.bodyBytes));
      sent[r.url.path.split(':').last] = jsonDecode(r.body);
      return http.Response(jsonEncode({'idToken': 'id'}), 200);
    });
    final s = Session(client: client, vault: MemoryVault());
    await s.start();
    await t.pumpWidget(SaloonBooking(session: s));
    await t.pumpAndSettle();
    await t.tap(find.text('Get started'));
    await t.pumpAndSettle();
    await t.tap(find.text('New here? Create an account'));
    await t.pumpAndSettle();
    await t.enterText(find.byType(TextField).at(0), 'new@example.com');
    await t.enterText(find.byType(TextField).at(1), 'longenough');
    await t.ensureVisible(find.text('Create account'));
    await t.tap(find.text('Create account'));
    await t.pumpAndSettle();
    expect(sent['signUp']!['email'], 'new@example.com');
    expect(sent['signUp']!['password'], 'longenough');
    expect(sent['sendOobCode']!['requestType'], 'VERIFY_EMAIL');
    expect(find.text('Check your email'), findsOneWidget);
    expect(s.signedIn, false);
  });

  testWidgets('a guest can look, picks a time, signs in on the way, and books it', (t) async {
    final server = Server();
    final s = await open(t, server);
    await t.tap(find.text('Get started'));
    await t.pumpAndSettle();
    await t.ensureVisible(find.text('Look around first'));
    await t.tap(find.text('Look around first'));
    await t.pumpAndSettle();
    await t.tap(find.text('Find'));
    await t.pumpAndSettle();
    // Early Birds only has nine o'clock, which is outside noon to six.
    expect(find.text('1 salon has room for you'), findsOneWidget);
    await t.tap(find.text('1:00').last); // the open piece itself
    await t.pumpAndSettle();
    expect(find.text('1:00 to 1:45'), findsOneWidget);
    await t.tap(find.text('Continue'));
    await t.pumpAndSettle();
    final maya = find.text('Maya, a customer');
    await t.ensureVisible(maya);
    await t.tap(maya);
    await t.pumpAndSettle();
    expect(s.signedIn, true);
    await t.tap(find.text('Book it'));
    await t.pumpAndSettle();
    final body = server.sent['act/book']!;
    for (final part in ['name="services"\r\n\r\ns1', 'name="stylist"\r\n\r\na1', 'name="start"\r\n\r\n780', 'name="name"\r\n\r\nMaya Torres']) {
      expect(body, contains(part));
    }
    expect(find.textContaining('The chair’s yours.'), findsOneWidget);
    expect(server.tokens.last, 'Bearer secret');
    await t.pumpWidget(const SizedBox());
  });

  testWidgets('a stylist opens on their own day, with developing time shown as free', (t) async {
    await open(t, Server(work: {'salon': 'Copper & Comb', 'role': 'stylist'}), vault: MemoryVault({'token': 'x', 'atWork': 'yes'}));
    expect(find.text('Your Thursday'), findsOneWidget);
    expect(find.text('Free for 35 min'), findsOneWidget);
    expect(find.text('Maya T.'), findsNWidgets(2));
    await t.pumpWidget(const SizedBox());
  });

  testWidgets('a stylist signs in from the welcome screen, joins the salon that invited them, and lands on their day', (t) async {
    final answers = <String, Map>{'me': {...me(), 'invites': [{'id': 'i1', 'salon': 'Copper & Comb', 'as': 'Priya Nair', 'photo': null}]}, 'act/invite': {'ok': 'Joined.'}};
    await open(t, Server(answers: answers));
    await t.tap(find.text('I work at a salon'));
    await t.pumpAndSettle();
    await t.ensureVisible(find.text('Maya, a customer'));
    await t.tap(find.text('Maya, a customer'));
    await t.pumpAndSettle();
    expect(find.text('Join a salon'), findsOneWidget);
    answers['me'] = me({'salon': 'Copper & Comb', 'role': 'stylist'});
    await t.tap(find.text('Join the team'));
    await t.pumpAndSettle();
    expect(find.text('Join a salon'), findsNothing);
    expect(find.text('Your Thursday'), findsOneWidget);
    await t.pumpWidget(const SizedBox());
  });

  testWidgets('someone no salon has invited can go back from the invitation screen', (t) async {
    await open(t, Server());
    await t.tap(find.text('I work at a salon'));
    await t.pumpAndSettle();
    await t.ensureVisible(find.text('Maya, a customer'));
    await t.tap(find.text('Maya, a customer'));
    await t.pumpAndSettle();
    expect(find.textContaining('No salon has invited'), findsOneWidget);
    await t.tap(find.bySemanticsLabel('Back').first);
    await t.pumpAndSettle();
    expect(find.text('Join a salon'), findsNothing);
    expect(find.text('Find'), findsOneWidget);
    await t.pumpWidget(const SizedBox());
  });

  testWidgets('a finished visit is reviewed and tipped in one go', (t) async {
    t.binding.defaultBinaryMessenger.setMockMessageHandler('dev.flutter.pigeon.url_launcher_android.UrlLauncherApi.openUrlInApp', (m) async => null);
    final done = visit('done', canTip: true)..addAll({'upcoming': false, 'canChange': false});
    final server = Server(answers: {'bookings': {'due': [], 'live': [], 'waiting': [], 'past': [done]}, 'act/review': {'to': 'https://pay.example/cs_1'}});
    final s = await open(t, server, vault: MemoryVault({'token': 'x'}));
    s.tab.value = 3;
    await t.pumpAndSettle();
    await t.ensureVisible(find.text('Review'));
    await t.tap(find.text('Review'));
    await t.pumpAndSettle();
    await t.tap(find.bySemanticsLabel('4 stars'));
    await t.ensureVisible(find.text(r'$5'));
    await t.pumpAndSettle();
    await t.tap(find.text(r'$5'));
    await t.pumpAndSettle();
    await t.tap(find.textContaining(r'tip $5'));
    await t.pump(const Duration(seconds: 1));
    for (final part in ['name="rating"\r\n\r\n4', 'name="tip"\r\n\r\n5', 'name="ref"\r\n\r\nSB-1']) {
      expect(server.sent['act/review'], contains(part));
    }
    await t.pumpWidget(const SizedBox());
  });

  testWidgets('an owner changes a price from the phone, and nothing else about the service moves', (t) async {
    final day = {'start': 540, 'end': 1080};
    final server = Server(work: {'salon': 'Copper & Comb', 'role': 'owner'}, answers: {
      'staff/hours': {'chairs': [ama], 'chair': ama, 'today': '2027-01-14', 'owner': true},
      'staff/setup': {
        'salon': {...place, 'gallery': [], 'status': 'live'},
        'menu': [{'id': 's1', 'name': 'Root colour', 'category': 'Colour', 'cents': 11000, 'apply': 45, 'develop': 35, 'finish': 40, 'does': ['a1']}],
        'team': [{...ama, 'share': 50, 'serviceIds': ['s1'], 'hours': {'1': day}, 'login': null, 'invited': null}],
        'groups': [{'name': 'Hair', 'services': ['Cut']}, {'name': 'Colour', 'services': ['Root colour']}],
      },
      'act/staff-service': {'ok': 'Saved.'},
    });
    await open(t, server, vault: MemoryVault({'token': 'x', 'atWork': 'yes'}));
    Navigator.of(t.element(find.text('Your Thursday'))).push(MaterialPageRoute(builder: (_) => const MenuScreen()));
    await t.pumpAndSettle();
    await t.tap(find.text('Root colour'));
    await t.pumpAndSettle();
    await t.enterText(find.byType(TextField).at(1), '115.50');
    await t.tap(find.bySemanticsLabel('More developing time'));
    await t.tap(find.text('Save service'));
    await t.pumpAndSettle();
    for (final part in ['name="id"\r\n\r\ns1', 'name="price"\r\n\r\n115.50', 'name="category"\r\n\r\nColour', 'name="apply"\r\n\r\n45', 'name="develop"\r\n\r\n40', 'name="finish"\r\n\r\n40', 'name="does"\r\n\r\na1']) {
      expect(server.sent['act/staff-service'], contains(part));
    }
    await t.pumpWidget(const SizedBox());
  });

  testWidgets('screens hold together with very large text on a small phone', (t) async {
    t.platformDispatcher.textScaleFactorTestValue = 1.8;
    addTearDown(t.platformDispatcher.clearTextScaleFactorTestValue);
    final s = Session(client: Server().client, vault: MemoryVault({'token': 'x'}));
    t.view.physicalSize = const Size(320 * 2, 600 * 2);
    t.view.devicePixelRatio = 2;
    addTearDown(t.view.reset);
    await s.start();
    await t.pumpWidget(SaloonBooking(session: s));
    await t.pumpAndSettle();
    for (var i = 1; i < 5; i++) {
      s.tab.value = i;
      await t.pumpAndSettle();
      expect(t.takeException(), isNull, reason: 'tab $i');
    }
    await t.pumpWidget(const SizedBox());
  });
}
