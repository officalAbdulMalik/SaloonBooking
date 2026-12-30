import 'package:flutter/services.dart';
import 'package:flutter_web_auth_2/flutter_web_auth_2.dart';
import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../theme.dart';
import '../widgets/icons.dart';
import '../widgets/ui.dart';

class WelcomeScreen extends StatelessWidget {
  const WelcomeScreen({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: C.ink,
    body: AnnotatedRegion(
      value: lightStatus,
      child: LayoutBuilder(
        builder: (context, box) => SingleChildScrollView(
          child: ConstrainedBox(
            constraints: BoxConstraints(minHeight: box.maxHeight),
            child: Stack(
              alignment: Alignment.bottomCenter,
              children: [
                Positioned(top: 0, left: 0, right: 0, height: box.maxHeight * .665, child: Image.asset('assets/images/welcome.jpg', fit: BoxFit.cover, semanticLabel: 'A client with freshly styled hair')),
                Positioned(top: box.maxHeight * .355, left: 0, right: 0, height: box.maxHeight * .312, child: const DecoratedBox(decoration: BoxDecoration(gradient: LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0x00151715), C.ink])))),
                SafeArea(
                  child: Padding(
                    padding: EdgeInsets.fromLTRB(20, box.maxHeight * .42, 20, 20),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        const Align(alignment: Alignment.centerLeft, child: Logo(light: true)),
                        const SizedBox(height: 14),
                        Text('Good hair, right when you’re free.', style: heading(42, color: Colors.white)),
                        const SizedBox(height: 14),
                        Text('See the open minutes in every salon’s day and take the piece that suits you.', style: plain(17, C.onInk)),
                        const SizedBox(height: 22),
                        Btn.big('Get started', () { push(context, const SignInScreen()); }, kind: Tone.white),
                        const SizedBox(height: 10),
                        Btn.big('I work at a salon', () { push(context, const SignInScreen(work: true)); }, kind: Tone.outline),
                        if (serverCanChange) const Center(child: _ServerLink()),
                      ],
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    ),
  );
}

/// Only in builds that weren't made for one fixed address: says which computer the app talks to, and changes it.
class _ServerLink extends StatelessWidget {
  const _ServerLink();
  @override
  Widget build(BuildContext context) {
    final s = App.of(context);
    return TextButton(
      onPressed: () {
        final c = TextEditingController(text: s.server);
        showModalBottomSheet<void>(
          context: context,
          isScrollControlled: true,
          backgroundColor: Colors.white,
          builder: (sheet) => Padding(
            padding: EdgeInsets.fromLTRB(20, 24, 20, 24 + MediaQuery.viewInsetsOf(sheet).bottom),
            child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Text('Where is the website running?', style: heading(24)),
              const SizedBox(height: 16),
              Field('Server address', c, max: 200, type: TextInputType.url, help: 'On a real phone, use your computer’s address on the same Wi-Fi, such as http://192.168.1.20:3000'),
              const SizedBox(height: 16),
              Btn.big('Use this address', () async { await s.useServer(c.text); if (sheet.mounted) Navigator.pop(sheet); }),
            ]),
          ),
        );
      },
      child: Text('Server: ${s.server}', style: plain(14, C.onInk)),
    );
  }
}

/// Signing in from the middle of something. Comes back true once they are in.
Future<bool> needSignIn(BuildContext context) async => App.read(context).signedIn || await push<bool>(context, const SignInScreen(back: true)) == true;

enum _Mode { signIn, signUp, reset, confirm }

class SignInScreen extends StatefulWidget {
  const SignInScreen({super.key, this.work = false, this.back = false, this.create = false});
  final bool work, create;

  /// Opened on top of something they will return to.
  final bool back;
  @override
  State<SignInScreen> createState() => _SignInScreenState();
}

class _SignInScreenState extends State<SignInScreen> with WidgetsBindingObserver {
  final _email = TextEditingController(), _password = TextEditingController();
  late var _mode = widget.create ? _Mode.signUp : _Mode.signIn;
  String? _error, _note, _idToken;
  bool _demo = false, _busy = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    App.read(context).loadConfig().then((c) { if (mounted) setState(() => _demo = c.demo); }, onError: (_) {});
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  /// Coming back from the inbox is usually enough to carry on.
  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && _mode == _Mode.confirm) _confirmed(quiet: true);
  }

  void _show(_Mode m) => setState(() { _mode = m; _error = null; _note = null; });

  Future<void> _run(Future<void> Function() job) async {
    if (_busy) return;
    setState(() { _busy = true; _error = null; _note = null; });
    try {
      await job();
    } on Problem catch (e) {
      if (mounted) setState(() => _error = e.message);
    } on Unverified catch (e) {
      _idToken = e.idToken;
      if (mounted) setState(() => _mode = _Mode.confirm);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _done() async {
    final s = App.read(context);
    TextInput.finishAutofillContext();
    if (widget.back) return Navigator.pop(context, true);
    if (s.me?.work != null) {
      await s.goTo(work: true);
    } else if (widget.work && mounted) {
      // Signing in may already have closed this screen, so go back to the first one before opening the invitation on top.
      Navigator.of(context).popUntil((r) => r.isFirst);
      push(context, const JoinScreen());
      return;
    } else {
      s.tab.value = 0;
    }
    if (mounted) Navigator.of(context).popUntil((r) => r.isFirst);
  }

  Future<void> _submit() => _run(() async {
    final s = App.read(context), email = _email.text.trim(), password = _password.text;
    if (!email.contains('@')) throw const Problem('Check the email address.');
    if (_mode == _Mode.reset) {
      await s.resetPassword(email);
      if (!mounted) return;
      _show(_Mode.signIn);
      return setState(() => _note = 'If there’s an account for $email, a link to set a new password is on its way.');
    }
    if (_mode == _Mode.signUp) {
      if (password.length < 8) throw const Problem('Pick a longer password, at least 8 characters.');
      _idToken = await s.signUp(email, password);
      if (mounted) setState(() => _mode = _Mode.confirm);
      return;
    }
    if (password.isEmpty) throw const Problem('Type your password.');
    try {
      await s.signIn(email, password);
    } on Unverified catch (e) {
      await s.sendConfirmation(e.idToken);
      rethrow;
    }
    await _done();
  });

  Future<void> _confirmed({bool quiet = false}) => _run(() async {
    try {
      await App.read(context).signIn(_email.text.trim(), _password.text);
    } on Unverified {
      if (quiet) return;
      throw const Problem('Not confirmed yet. Open the link in the email first.');
    }
    await _done();
  });

  Future<void> _google() => _run(() async {
    try {
      await App.read(context).signInWithGoogle((url) => FlutterWebAuth2.authenticate(url: url, callbackUrlScheme: 'saloonbooking'));
    } on PlatformException catch (e) {
      if (e.code == 'CANCELED') return;
      throw const Problem('We couldn’t open Google sign-in. Try again, or use your email.');
    }
    await _done();
  });

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(padding: const EdgeInsets.fromLTRB(20, 20, 20, 0), child: RoundButton('left', 'Back', () => Navigator.maybePop(context), bg: C.ground)),
          Expanded(child: AutofillGroup(child: Body(top: 28, gap: 16, _mode == _Mode.confirm ? _confirm() : _form()))),
        ],
      ),
    ),
  );

  List<Widget> get _said => [
    if (_error != null) Semantics(liveRegion: true, child: Text(_error!, style: strong(15, C.alert))),
    if (_note != null) Semantics(liveRegion: true, child: Text(_note!, style: strong(15, C.deep))),
  ];

  List<Widget> _confirm() => [
    Text('Check your email', style: heading(36)),
    Text('We sent a link to ${_email.text.trim()}. Open it to confirm the address is yours, then come back here. If it isn’t in your inbox, look in spam.', style: muted(17)),
    ..._said,
    Btn.big(_busy ? 'One moment…' : 'I’ve opened the link', _confirmed),
    Wrap(alignment: WrapAlignment.spaceBetween, children: [
      Btn('Send it again', () => _run(() async { await App.read(context).sendConfirmation(_idToken!); if (mounted) setState(() => _note = 'Sent again.'); }), kind: Tone.ghost),
      Btn('Use another email', () => _show(_Mode.signIn), kind: Tone.ghost),
    ]),
  ];

  List<Widget> _form() => [
    Text(switch (_mode) { _Mode.signUp => 'Create an account', _Mode.reset => 'Set a new password', _ => 'Come on in' }, style: heading(36)),
    Text(_mode == _Mode.reset ? 'Tell us your email and we’ll send a link.' : widget.work ? 'Use the email your salon invited, or the one you listed your salon with.' : 'Sign in to book, move and keep track of visits.', style: muted(17)),
    if (_mode != _Mode.reset) ...[
      _GoogleButton(_busy ? null : _google),
      Row(children: [const Expanded(child: Divider()), Padding(padding: const EdgeInsets.symmetric(horizontal: 12), child: Text('or', style: muted())), const Expanded(child: Divider())]),
    ],
    Field('Email', _email, max: 200, type: TextInputType.emailAddress, autofill: AutofillHints.email, action: _mode == _Mode.reset ? TextInputAction.done : TextInputAction.next, onDone: _mode == _Mode.reset ? _submit : null),
    if (_mode != _Mode.reset) Field('Password', _password, max: 200, secret: true, help: _mode == _Mode.signUp ? 'At least 8 characters' : null, autofill: _mode == _Mode.signUp ? AutofillHints.newPassword : AutofillHints.password, action: TextInputAction.done, onDone: _submit),
    ..._said,
    Btn.big(switch (_mode) { _Mode.signUp => 'Create account', _Mode.reset => 'Send the link', _ => 'Sign in' }, _submit),
    Wrap(alignment: WrapAlignment.spaceBetween, children: [
      if (_mode == _Mode.signIn) ...[Btn('New here? Create an account', () => _show(_Mode.signUp), kind: Tone.ghost), Btn('Forgot password?', () => _show(_Mode.reset), kind: Tone.ghost)] else Btn(_mode == _Mode.signUp ? 'Have an account? Sign in' : 'Back to sign in', () => _show(_Mode.signIn), kind: Tone.ghost),
    ]),
    if (!widget.back && !widget.work && _mode == _Mode.signIn) Btn.big('Look around first', () { App.read(context).lookAround(); Navigator.popUntil(context, (r) => r.isFirst); }, kind: Tone.line),
    if (_demo && _mode == _Mode.signIn)
      Container(
        padding: const EdgeInsets.all(18),
        decoration: BoxDecoration(color: C.sand, borderRadius: BorderRadius.circular(14)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('Look around with sample data', style: strong(17)),
          const SizedBox(height: 12),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final (name, who, email) in const [('Maya', 'a customer', 'maya@example.com'), ('Ama', 'a salon owner', 'ama@example.com'), ('Leo', 'a stylist', 'leo@example.com')]) Btn('$name, $who', () => _run(() async { await App.read(context).signInDemo(email); await _done(); }), kind: Tone.line),
          ]),
        ]),
      ),
  ];
}

class _GoogleButton extends StatelessWidget {
  const _GoogleButton(this.onTap);
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    child: Material(
      color: Colors.white,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10), side: const BorderSide(color: C.edge)),
      child: InkWell(onTap: onTap, child: SizedBox(height: 52, child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [const GoogleMark(), const SizedBox(width: 10), Text('Continue with Google', style: strong())]))),
    ),
  );
}

/// For someone who tapped "I work at a salon" but isn't on a team yet.
class JoinScreen extends StatelessWidget {
  const JoinScreen({super.key});
  @override
  Widget build(BuildContext context) {
    final s = App.of(context), me = s.me;
    final list = me?.invites ?? const [];
    return Sheet(
      bar: 'Back',
      title: 'Join a salon',
      children: [
        for (final i in list)
          CardBox(
            pad: 18,
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [Avatar(i.salon, i.photo, size: 56), const SizedBox(width: 14), Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(i.salon, style: heading(22)), Text('Invited you as ${i.stylist}', style: muted())]))]),
              const SizedBox(height: 14),
              Text('You’ll see your own day, book people in and block time.', style: plain()),
              const SizedBox(height: 16),
              Row(children: [
                Expanded(child: Btn('Join the team', () async { await s.act('invite', {'id': i.id, 'join': 'yes'}); await s.refreshMe(); await s.goTo(work: true); }, wide: true)),
                const SizedBox(width: 8),
                Btn('No thanks', () async { await s.act('invite', {'id': i.id, 'join': 'no'}); await s.refreshMe(); }, kind: Tone.ghost),
              ]),
            ]),
          ),
        if (list.isEmpty) ...[
          Text('No salon has invited ${me?.email ?? 'this email'} yet. Ask the owner to invite this address from their Team page, then check again.', style: muted(17)),
          Btn.big('Check again', () async { await s.refreshMe(); if (s.me?.work != null) await s.goTo(work: true); }),
          Text('Own the salon? List it on the website first, and it appears here.', style: muted(16)),
        ],
      ],
    );
  }
}
