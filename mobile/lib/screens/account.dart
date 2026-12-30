import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../api.dart';
import '../format.dart';
import '../models.dart';
import '../theme.dart';
import '../widgets/icons.dart';
import '../widgets/photo.dart';
import '../widgets/ui.dart';
import 'bookings.dart';
import 'chat.dart';
import 'saved.dart';
import 'welcome.dart';

/// A row that leads somewhere, or does something.
class LinkRow extends StatelessWidget {
  const LinkRow(this.icon, this.title, this.sub, this.onTap, {super.key});
  final String icon, title, sub;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: Semantics(
      button: true,
      child: InkWell(
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 11),
          decoration: const BoxDecoration(border: Border(top: BorderSide(color: C.line))),
          child: Row(children: [Ico(icon, color: C.open), const SizedBox(width: 16), Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(title, style: strong()), Text(sub, style: muted(14))])), const Ico('right')]),
        ),
      ),
    ),
  );
}

const _hair = [('type', 'Type', 'Straight, thick'), ('lastColour', 'Last colour', 'Box dye, September'), ('patchTest', 'Patch test', 'Clear, 12 January'), ('allergies', 'Allergies', 'None noted'), ('chair', 'In the chair', 'Happy with quiet')];

class YouScreen extends StatelessWidget {
  const YouScreen({super.key});
  @override
  Widget build(BuildContext context) {
    final s = App.of(context);
    if (!s.signedIn) return const SignInFirst(title: 'You', text: 'Sign in to keep looks and salons, hair notes, and everything you’ve booked.');
    return Load(
      'me',
      make: Me.from,
      builder: (context, me, again) => Body(onRefresh: again, top: 28, [
        Row(crossAxisAlignment: CrossAxisAlignment.end, children: [Avatar(me.name.isEmpty ? me.email : me.name, me.photo, size: 96), const Spacer(), Btn('Edit', () { push(context, EditProfile(me)); }, kind: Tone.line, height: 44)]),
        Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Semantics(header: true, child: Text(me.name.isEmpty ? 'Your profile' : me.name, style: heading(32))), Text(me.email, style: muted())]),
        for (final i in me.invites) CardBox(color: C.pale, edge: C.pale, onTap: () => push(context, const JoinScreen()), child: Row(children: [Expanded(child: Text('${i.salon} invited you to join as ${i.stylist}', style: strong(16, C.deep))), const Ico('right', color: C.deep)])),
        CardBox(
          color: C.ground,
          edge: C.ground,
          pad: 18,
          onTap: () => push(context, EditHair(me)),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Wrap(alignment: WrapAlignment.spaceBetween, crossAxisAlignment: WrapCrossAlignment.center, spacing: 10, children: [Text('Hair notes', style: heading(22)), Text('Shared only when you book', style: muted(14))]),
            const SizedBox(height: 12),
            for (var i = 0; i < 4; i += 2)
              Padding(padding: const EdgeInsets.only(bottom: 10), child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [for (final (k, label, _) in [_hair[const [0, 1, 2, 4][i]], _hair[const [0, 1, 2, 4][i + 1]]]) Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(label, style: muted(14)), Text((me.hair[k] as String?)?.isNotEmpty == true ? me.hair[k] : 'Add this', style: strong())]))])),
          ]),
        ),
        Column(children: [
          LinkRow('heart', 'Saved', '${plural(me.looks, 'look')}, ${plural(me.salons, 'salon')}', () => push(context, const SavedScreen())),
          LinkRow('chat', 'Messages', me.unread > 0 ? '${me.unread} unread' : 'With your salons', () => push(context, const ChatsScreen())),
          LinkRow('card', 'Payments', 'Deposits, visits and tips paid by card', () => push(context, const PaymentsScreen())),
          LinkRow('bell', 'Emails from us', 'Reminders and gaps', () => push(context, EditPrefs(me))),
          LinkRow('star', 'Your reviews', me.toReview > 0 ? '${me.toReview} waiting' : 'All done', () => home(context, tab: 3)),
          LinkRow('mail', 'Help', 'Ask us anything', () => push(context, HelpScreen(me: me))),
          if (me.work case final w?) LinkRow('store', w.owner ? 'Run ${w.salon}' : 'My day at ${w.salon}', 'Switch to the salon side', () => s.goTo(work: true)),
          LinkRow('out', 'Sign out', me.email, () => leave(context)),
          LinkRow('x', 'Delete your account', 'For good', () => push(context, const DeleteScreen())),
        ]),
      ]),
    );
  }
}

/// Money paid through the app. Stripe keeps the cards, so there are none to show or remove here.
class PaymentsScreen extends StatelessWidget {
  const PaymentsScreen({super.key});
  @override
  Widget build(BuildContext context) => Load(
    'payments',
    frame: 'You',
    make: (j) => listOf(j['visits'], Visit.from),
    builder: (context, list, _) => Sheet(
      bar: 'You',
      title: 'Payments',
      children: [
        Text('You type your card on Stripe’s page each time. We never see it or keep it.', style: muted(16)),
        if (list.isEmpty) const Empty('Nothing paid online', 'Deposits, visits you pay up front and tips show here.'),
        for (final v in list)
          CardBox(
            onTap: () => push(context, VisitScreen(v.ref)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Text(v.salon.name, style: strong()),
              Text('${v.title}, ${dayMonthLong(v.date)}', style: muted(14)),
              const SizedBox(height: 8),
              if (v.paidCents > 0) Amount(v.deposit!.back > 0 ? 'Kept by the salon' : v.inFull ? 'Paid in full' : 'Deposit', money(v.paidCents)),
              if ((v.deposit?.back ?? 0) > 0) Amount(v.deposit!.status == 'refunded' ? 'Sent back to your card' : 'On its way back to your card', money(v.deposit!.back)),
              if (v.tipCents > 0) Amount('Tip for ${first(v.stylist.name)}', money(v.tipCents)),
            ]),
          ),
      ],
    ),
  );
}

Future<void> leave(BuildContext context) async {
  final s = App.read(context);
  if (await sure(context, title: 'Sign out?', text: 'Your bookings stay safe. Sign in again any time.', yes: 'Sign out', no: 'Stay signed in')) await s.signOut();
}

/// Saves a form, says so, and goes back.
Future<void> _save(BuildContext context, String act, Map<String, Object?> form) async {
  final s = App.read(context), nav = Navigator.of(context), bar = ScaffoldMessenger.of(context);
  final out = await s.act(act, form);
  await s.refreshMe();
  nav.pop();
  tell(bar, '${out['ok'] ?? 'Saved.'}');
}

class EditProfile extends StatefulWidget {
  const EditProfile(this.me, {super.key});
  final Me me;
  @override
  State<EditProfile> createState() => _EditProfileState();
}

class _EditProfileState extends State<EditProfile> {
  late final _name = TextEditingController(text: widget.me.name), _phone = TextEditingController(text: widget.me.phone), _area = TextEditingController(text: widget.me.area);
  @override
  void dispose() { for (final c in [_name, _phone, _area]) { c.dispose(); } super.dispose(); }

  Future<void> _photo() async {
    final s = App.read(context);
    final x = await pickPhoto(size: 1200);
    if (x == null) return;
    await s.act('photo', {}, photo: x);
    await s.refreshMe();
  }

  @override
  Widget build(BuildContext context) {
    final me = App.of(context).me ?? widget.me;
    return Sheet(
      bar: 'You',
      title: 'Your details',
      foot: Foot([Btn.big('Save', () => _save(context, 'profile', {'name': _name.text, 'phone': _phone.text, 'area': _area.text}))]),
      children: [
        Row(children: [Avatar(me.name.isEmpty ? me.email : me.name, me.photo, size: 84), const SizedBox(width: 16), Expanded(child: Wrap(spacing: 8, runSpacing: 8, children: [Btn(me.photo == null ? 'Add a photo' : 'Change photo', _photo, kind: Tone.line), if (me.photo != null) Btn('Remove', () async { final s = App.read(context); await s.act('photo', {'remove': '1'}); await s.refreshMe(); }, kind: Tone.ghost)]))]),
        Field('Full name', _name, autofill: AutofillHints.name),
        Field('Mobile number', _phone, max: 30, type: TextInputType.phone, autofill: AutofillHints.telephoneNumber),
        Field('Your area', _area),
      ],
    );
  }
}

class EditHair extends StatefulWidget {
  const EditHair(this.me, {super.key});
  final Me me;
  @override
  State<EditHair> createState() => _EditHairState();
}

class _EditHairState extends State<EditHair> {
  late final _c = {for (final (k, _, _) in _hair) k: TextEditingController(text: widget.me.hair[k] as String? ?? '')};
  @override
  void dispose() { for (final c in _c.values) { c.dispose(); } super.dispose(); }
  @override
  Widget build(BuildContext context) => Sheet(
    bar: 'You',
    title: 'Hair notes',
    foot: Foot([Btn.big('Save hair notes', () => _save(context, 'hair', {for (final e in _c.entries) e.key: e.value.text}))]),
    children: [Text('Shared with a salon only when you book there.', style: muted(16)), for (final (k, label, hint) in _hair) Field(label, _c[k]!, hint: hint, max: k == 'allergies' ? 200 : 80)],
  );
}

class EditPrefs extends StatefulWidget {
  const EditPrefs(this.me, {super.key});
  final Me me;
  @override
  State<EditPrefs> createState() => _EditPrefsState();
}

class _EditPrefsState extends State<EditPrefs> {
  static const _all = [('reminders', 'Booking reminders', 'The day before'), ('waitlist', 'Waitlist openings', 'The moment a gap appears'), ('trim', 'Time for a trim', 'Six weeks after your last visit')];
  late final _on = {for (final (k, _, _) in _all) k: widget.me.prefs[k] == true};
  @override
  Widget build(BuildContext context) => Sheet(
    bar: 'You',
    title: 'Emails from us',
    foot: Foot([Btn.big('Save choices', () => _save(context, 'prefs', _on))]),
    children: [Text('You always hear about changes to a booking.', style: muted(16)), Column(children: [for (final (k, t, d) in _all) Toggle(t, d, _on[k]!, (v) => setState(() => _on[k] = v))])],
  );
}

class HelpScreen extends StatefulWidget {
  const HelpScreen({super.key, this.me});
  final Me? me;
  @override
  State<HelpScreen> createState() => _HelpScreenState();
}

class _HelpScreenState extends State<HelpScreen> {
  late final _name = TextEditingController(text: widget.me?.name), _email = TextEditingController(text: widget.me?.email);
  final _ref = TextEditingController(), _body = TextEditingController();
  @override
  void dispose() { for (final c in [_name, _email, _ref, _body]) { c.dispose(); } super.dispose(); }
  @override
  Widget build(BuildContext context) => Sheet(
    bar: 'Back',
    title: 'How can we help?',
    foot: Foot([Btn.big('Send it', () => _save(context, 'contact', {'name': _name.text, 'email': _email.text, 'bookingRef': _ref.text, 'body': _body.text}))]),
    children: [
      Text('For a change to a visit, message the salon. It’s quicker. For anything else, write to us.', style: muted(16)),
      Field('Your name', _name, autofill: AutofillHints.name),
      Field('Email', _email, max: 200, type: TextInputType.emailAddress, autofill: AutofillHints.email),
      Field('Booking reference, if there is one', _ref, max: 20),
      Field('What happened?', _body, lines: 5, max: 3000),
      Wrap(spacing: 18, children: [for (final (t, p) in const [('Common questions', '/help'), ('Terms', '/terms'), ('Privacy', '/privacy')]) TextLink(t, () => launchUrl(Uri.parse('${App.read(context).server}$p'), mode: LaunchMode.inAppBrowserView))]),
    ],
  );
}

class DeleteScreen extends StatefulWidget {
  const DeleteScreen({super.key});
  @override
  State<DeleteScreen> createState() => _DeleteScreenState();
}

class _DeleteScreenState extends State<DeleteScreen> {
  final _password = TextEditingController();
  @override
  void dispose() { _password.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) {
    final s = App.of(context);
    return Sheet(
      bar: 'You',
      title: 'Delete your account?',
      foot: Foot([Btn.big('Delete it for good', () async {
        if (_password.text.isEmpty) throw const Problem('Type your password first.');
        final nav = Navigator.of(context), bar = ScaffoldMessenger.of(context);
        await s.deleteAccount(_password.text);
        nav.popUntil((r) => r.isFirst);
        tell(bar, 'Your account is deleted.');
      })]),
      children: [
        Text('Your profile, hair notes, photos, reviews, saved things and conversations go straight away. We can’t bring them back.', style: plain()),
        Text('Salons keep the date and price of past visits, without your name.', style: muted(16)),
        Field('Your password', _password, secret: true, max: 200, autofill: AutofillHints.password),
        Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('No password because you use Google?', style: muted(16)),
          TextLink('Delete it on the website', () => launchUrl(Uri.parse('${s.server}/delete-account'), mode: LaunchMode.externalApplication)),
        ]),
      ],
    );
  }
}
