import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../api.dart';
import '../format.dart';
import '../models.dart';
import '../theme.dart';
import '../widgets/icons.dart';
import '../widgets/photo.dart';
import '../widgets/ui.dart';
import 'account.dart';
import 'salon.dart';
import 'work.dart';
import 'work_hours.dart';

/// A service with its three stretches of time, and who does it.
class _Service {
  _Service.from(Json j) : id = j['id'], name = j['name'], category = j['category'], cents = j['cents'], apply = j['apply'], develop = j['develop'], finish = j['finish'], does = List<String>.from(j['does']);
  final String id, name, category;
  final int cents, apply, develop, finish;
  final List<String> does;
  int get minutes => apply + develop + finish;
}

class _Person {
  _Person.from(Json j)
    : face = Face.from(j), share = j['share'], services = List<String>.from(j['serviceIds']), login = j['login'], invited = j['invited'],
      hours = {for (final e in (j['hours'] as Map).entries) int.parse('${e.key}'): Span.maybe(e.value)};
  final Face face;
  final int share;
  final List<String> services;
  final String? login, invited;
  final Map<int, Span?> hours;
}

class _Setup {
  _Setup.from(Json j)
    : place = Place.from(j['salon']), gallery = List<String>.from(j['salon']['gallery']), live = j['salon']['status'] == 'live',
      menu = listOf(j['menu'], _Service.from), team = listOf(j['team'], _Person.from), groups = listOf(j['groups'], (g) => (name: g['name'] as String, services: List<String>.from(g['services'])));
  final Place place;
  final List<String> gallery;
  final bool live;
  final List<_Service> menu;
  final List<_Person> team;
  final List<({String name, List<String> services})> groups;
}

/// Fetches the salon and hands it to a screen. Every screen here shows the newest answer after a change.
class _With extends StatelessWidget {
  const _With(this.bar, this.builder);
  final String bar;
  final Widget Function(BuildContext context, _Setup d) builder;
  @override
  Widget build(BuildContext context) => Load('staff/setup', frame: bar, make: _Setup.from, builder: (context, d, _) => builder(context, d));
}

/// Saves a form, says so, and goes back.
Future<void> _save(BuildContext context, String act, Map<String, Object?> form, {String done = 'Saved.'}) async {
  final nav = Navigator.of(context), bar = ScaffoldMessenger.of(context);
  final out = await App.read(context).act(act, form);
  nav.pop();
  tell(bar, '${out['ok'] ?? done}');
}

class ManageScreen extends StatelessWidget {
  const ManageScreen({super.key});
  @override
  Widget build(BuildContext context) => _With('Hours and pay', (context, d) => Sheet(
    bar: 'Hours and pay',
    title: d.place.name,
    tabs: const WorkTabs(3),
    children: [
      if (!d.live) const Note(color: C.warn, ink: C.warnInk, title: 'Not open to customers yet', text: 'We check each new salon before it shows in search. Set everything up here meanwhile.'),
      Column(children: [
        LinkRow('cut', 'Menu and prices', d.menu.isEmpty ? 'Add your first service' : plural(d.menu.length, 'service'), () => push(context, const MenuScreen())),
        LinkRow('users', 'Team', d.team.isEmpty ? 'Add yourself first' : plural(d.team.length, 'chair'), () => push(context, const TeamScreen())),
        LinkRow('store', 'Page and photos', 'What customers see', () => push(context, const PageScreen())),
        LinkRow('cal', 'Booking rules', 'Notice, cancelling and the waitlist', () => push(context, const RulesScreen())),
        LinkRow('card', 'Deposits and tips', 'Card payments through Stripe', () => push(context, const DepositsScreen())),
        if (d.live) LinkRow('search', 'See your page', 'The way customers see it', () => push(context, SalonScreen(d.place.slug))),
        LinkRow('chart', 'Reports', 'On the website, where there’s room for the charts', () => launchUrl(Uri.parse('${App.read(context).server}/panel/reports'), mode: LaunchMode.externalApplication)),
      ]),
    ],
  ));
}

// The menu

class MenuScreen extends StatelessWidget {
  const MenuScreen({super.key});
  @override
  Widget build(BuildContext context) => _With('Your salon', (context, d) => Sheet(
    bar: 'Your salon',
    title: 'Menu and prices',
    gap: 14,
    foot: Foot([Btn.big('Add a service', () { push(context, _EditService(d)); }, icon: 'plus')]),
    children: [
      if (d.menu.isEmpty) const Empty('Your menu is empty', 'Add what you do, how long it takes and what it costs.'),
      for (final g in {for (final m in d.menu) m.category}) ...[
        Head(g),
        for (final m in d.menu.where((m) => m.category == g))
          CardBox(
            onTap: () => push(context, _EditService(d, service: m)),
            child: Row(children: [
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(m.name, style: strong()),
                const SizedBox(height: 6),
                _Stretches(m.apply, m.develop, m.finish, height: 10),
                const SizedBox(height: 6),
                Text(m.does.isEmpty ? '${length(m.minutes)}. Nobody does it yet, so it can’t be booked' : '${length(m.minutes)}, ${plural(m.does.length, 'chair')}', style: m.does.isEmpty ? plain(14, C.warnInk) : muted(14)),
              ])),
              const SizedBox(width: 14),
              Text(money(m.cents), style: strong()),
            ]),
          ),
      ],
    ],
  ));
}

/// Hands-on time in green, with developing time dashed between.
class _Stretches extends StatelessWidget {
  const _Stretches(this.apply, this.develop, this.finish, {this.height = 24});
  final int apply, develop, finish;
  final double height;
  @override
  Widget build(BuildContext context) => ExcludeSemantics(child: SizedBox(
    height: height,
    child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, spacing: 3, children: [
      for (final (m, dev) in [(apply, false), (develop, true), (finish, false)])
        if (m > 0) Expanded(flex: m, child: DecoratedBox(decoration: BoxDecoration(color: dev ? C.sand : const Color(0xFF9DB3A8), borderRadius: BorderRadius.circular(4), border: dev ? Border.all(color: C.edge) : null))),
    ]),
  ));
}

class _EditService extends StatefulWidget {
  const _EditService(this.d, {this.service});
  final _Setup d;
  final _Service? service;
  @override
  State<_EditService> createState() => _EditServiceState();
}

class _EditServiceState extends State<_EditService> {
  late final _s = widget.service;
  late String _group = _s?.category ?? widget.d.groups.first.name;
  late final _name = TextEditingController(text: _s?.name), _price = TextEditingController(text: _s == null ? '' : _dollars(_s.cents));
  late int _apply = _s?.apply ?? 45, _develop = _s?.develop ?? 0, _finish = _s?.finish ?? 0;
  late final _does = {...(_s?.does ?? [for (final p in widget.d.team) p.face.id])};
  @override
  void dispose() { _name.dispose(); _price.dispose(); super.dispose(); }

  @override
  Widget build(BuildContext context) {
    final names = widget.d.groups.where((g) => g.name == _group).firstOrNull?.services ?? const <String>[];
    return Sheet(
      bar: 'Menu and prices',
      title: _s == null ? 'Add a service' : 'Edit the service',
      foot: Foot([Btn.big(_s == null ? 'Add it' : 'Save service', () {
        if (double.tryParse(_price.text.trim()) == null) throw const Problem('Add a price in dollars, such as 48.');
        return _save(context, 'staff-service', {'id': _s?.id ?? '', 'name': _name.text, 'category': _group, 'price': _price.text.trim(), 'apply': _apply, 'develop': _develop, 'finish': _finish, 'does': _does.toList()}, done: 'Added.');
      })]),
      children: [
        Wrap(spacing: 8, runSpacing: 8, children: [for (final g in widget.d.groups) Pill(g.name, on: g.name == _group, onTap: () => setState(() => _group = g.name))]),
        Field('Name', _name, max: 60, help: 'A usual name helps customers find it in search', onChanged: (_) => setState(() {})),
        if (_name.text.isEmpty) Wrap(spacing: 8, runSpacing: 8, children: [for (final n in names) Pill(n, on: false, green: true, onTap: () => setState(() => _name.text = n))]),
        Field('Price in dollars', _price, max: 9, type: const TextInputType.numberWithOptions(decimal: true)),
        Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text('How long, ${length(_apply + _develop + _finish)} in all', style: strong()),
          const SizedBox(height: 10),
          _Stretches(_apply, _develop, _finish),
          _Minutes('Hands-on', _apply, 5, (v) => setState(() => _apply = v)),
          _Minutes('Developing', _develop, 0, (v) => setState(() => _develop = v)),
          _Minutes('Finish', _finish, 0, (v) => setState(() => _finish = v)),
          Text('Leave developing at 0 unless they wait while something sets.', style: muted(14)),
        ]),
        if (widget.d.team.isNotEmpty) ...[
          Text('Who does it', style: strong()),
          for (final p in widget.d.team) TickRow(p.face.name, p.face.title.isEmpty ? 'On the team' : p.face.title, _does.contains(p.face.id), () => setState(() { if (!_does.remove(p.face.id)) _does.add(p.face.id); })),
        ],
        if (_s case final s?)
          Btn('Take it off the menu', () async {
            if (!await sure(context, title: 'Take ${lower(s.name)} off your menu?', text: 'Visits already booked stay. Nobody can book it from now on.', yes: 'Take it off', no: 'Keep it') || !context.mounted) return;
            await _save(context, 'staff-service-remove', {'id': s.id}, done: '${s.name} is off your menu.');
          }, kind: Tone.ghost),
      ],
    );
  }
}

String _dollars(int cents) => cents % 100 == 0 ? '${cents ~/ 100}' : (cents / 100).toStringAsFixed(2);

/// Minutes, up and down in steps of five.
class _Minutes extends StatelessWidget {
  const _Minutes(this.label, this.value, this.least, this.onChanged);
  final String label;
  final int value, least;
  final ValueChanged<int> onChanged;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 6),
    child: Row(children: [
      Expanded(child: Text(label, style: plain())),
      RoundButton('minus', 'Less ${label.toLowerCase()} time', () => onChanged((value - 5).clamp(least, 480)), bg: C.ground),
      SizedBox(width: 84, child: Semantics(liveRegion: true, child: Text('$value min', textAlign: TextAlign.center, style: strong()))),
      RoundButton('plus', 'More ${label.toLowerCase()} time', () => onChanged((value + 5).clamp(least, 480)), bg: C.ground),
    ]),
  );
}

// The team

class TeamScreen extends StatelessWidget {
  const TeamScreen({super.key});
  @override
  Widget build(BuildContext context) => _With('Your salon', (context, d) => Sheet(
    bar: 'Your salon',
    title: 'Team',
    gap: 12,
    foot: Foot([Btn.big('Add someone', () { push(context, const _EditPerson(null)); }, icon: 'plus')]),
    children: [
      if (d.team.isEmpty) const Empty('Nobody here yet', 'Add yourself first, then the rest of the team.'),
      for (final p in d.team)
        CardBox(
          onTap: () => push(context, _EditPerson(p.face.id)),
          child: Row(children: [
            Avatar(p.face.name, p.face.photo, size: 52),
            const SizedBox(width: 14),
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(p.face.name, style: strong()),
              Text([if (p.face.title.isNotEmpty) p.face.title, if (p.login != null) 'has a login' else if (p.invited != null) 'invited'].join(', '), style: muted(14)),
            ])),
            const Ico('right'),
          ]),
        ),
    ],
  ));
}

class _EditPerson extends StatelessWidget {
  const _EditPerson(this.id);
  final String? id;
  @override
  Widget build(BuildContext context) => _With('Team', (context, d) {
    final p = d.team.where((x) => x.face.id == id).firstOrNull;
    if (id != null && p == null) return const Sheet(bar: 'Team', children: [Empty('Not on the team', 'They’ve been taken off.')]);
    return _PersonForm(d, p);
  });
}

class _PersonForm extends StatefulWidget {
  const _PersonForm(this.d, this.p);
  final _Setup d;
  final _Person? p;
  @override
  State<_PersonForm> createState() => _PersonFormState();
}

class _PersonFormState extends State<_PersonForm> {
  late final _name = TextEditingController(text: widget.p?.face.name), _title = TextEditingController(text: widget.p?.face.title), _share = TextEditingController(text: '${widget.p?.share ?? 45}');
  final _email = TextEditingController();
  late final _does = {...(widget.p?.services ?? [for (final m in widget.d.menu) m.id])};
  late final Map<int, Span?> _hours = {...(widget.p?.hours ?? {for (var w = 1; w < 6; w++) w: const Span(540, 1080)})};
  @override
  void dispose() { for (final c in [_name, _title, _share, _email]) { c.dispose(); } super.dispose(); }

  Future<void> _photo() async {
    final s = App.read(context), x = await pickPhoto(size: 1200);
    if (x != null) await s.act('staff-photo', {'spot': widget.p!.face.id}, photo: x);
  }

  @override
  Widget build(BuildContext context) {
    final p = widget.p, s = App.read(context);
    return Sheet(
      bar: 'Team',
      title: p == null ? 'Add someone' : p.face.name,
      foot: Foot([Btn.big(p == null ? 'Add them' : 'Save changes', () => _save(context, 'staff-hours', {'id': p?.face.id ?? '', 'name': _name.text, 'title': _title.text, 'share': _share.text.trim(), 'does': _does.toList(), ...WeekEditor.form(_hours)}))]),
      children: [
        if (p != null)
          Row(children: [Avatar(p.face.name, p.face.photo, size: 84), const SizedBox(width: 16), Expanded(child: Wrap(spacing: 8, runSpacing: 8, children: [Btn(p.face.photo == null ? 'Add a photo' : 'Change photo', _photo, kind: Tone.line), if (p.face.photo != null) Btn('Remove', () async { await s.act('staff-photo', {'spot': p.face.id, 'remove': p.face.photo}); }, kind: Tone.ghost)]))]),
        Field('Name', _name),
        Field('What they’re known for', _title, hint: 'Colour and curls'),
        Field('Their share of services, %', _share, max: 3, type: TextInputType.number),
        const Head('Services'),
        if (widget.d.menu.isEmpty) Text('Add services first, then tick what they do.', style: muted(16)),
        for (final m in widget.d.menu) TickRow(m.name, '${length(m.minutes)}, ${money(m.cents)}', _does.contains(m.id), () => setState(() { if (!_does.remove(m.id)) _does.add(m.id); })),
        const Head('Usual hours'),
        WeekEditor(_hours, () => setState(() {})),
        if (p != null) ...[
          const Head('Their own login'),
          if (p.login != null) ...[
            Text('${first(p.face.name)} signs in with ${p.login} and sees only their own chair.', style: muted(16)),
            Btn('End their login', () async {
              if (!await sure(context, title: 'End ${first(p.face.name)}’s login?', text: 'They can’t see the calendar any more. Their chair and visits stay.', yes: 'End it', no: 'Keep it')) return;
              await s.act('staff-login-end', {'id': p.face.id});
            }, kind: Tone.line),
          ] else ...[
            Text(p.invited == null ? 'Invite them to see and look after their own calendar.' : 'Invited at ${p.invited}. They join by signing in with that address.', style: muted(16)),
            Field('Their email', _email, max: 200, type: TextInputType.emailAddress),
            Row(spacing: 8, children: [
              Btn(p.invited == null ? 'Send an invitation' : 'Invite again', () async { final out = await s.act('staff-invite', {'id': p.face.id, 'email': _email.text.trim()}); _email.clear(); if (context.mounted) say(context, '${out['ok']}'); }, kind: Tone.line),
              if (p.invited != null) Btn('Take it back', () async { await s.act('staff-login-end', {'id': p.face.id}); }, kind: Tone.ghost),
            ]),
          ],
          Btn('Take ${first(p.face.name)} off the team', () async {
            if (!await sure(context, title: 'Take ${first(p.face.name)} off the team?', text: 'Their past visits and pay stay in your reports. Any login they have ends now.', yes: 'Take them off', no: 'Keep them') || !context.mounted) return;
            await _save(context, 'staff-remove', {'id': p.face.id}, done: '${first(p.face.name)} is off the team.');
          }, kind: Tone.ghost),
        ],
      ],
    );
  }
}

// The page

class PageScreen extends StatelessWidget {
  const PageScreen({super.key});
  @override
  Widget build(BuildContext context) => _With('Your salon', (context, d) => _PageForm(d));
}

class _PageForm extends StatefulWidget {
  const _PageForm(this.d);
  final _Setup d;
  @override
  State<_PageForm> createState() => _PageFormState();
}

class _PageFormState extends State<_PageForm> {
  late final _c = {for (final (k, v) in [('name', widget.d.place.name), ('address', widget.d.place.address), ('area', widget.d.place.area), ('phone', widget.d.place.phone), ('about', widget.d.place.about)]) k: TextEditingController(text: v)};
  @override
  void dispose() { for (final c in _c.values) { c.dispose(); } super.dispose(); }

  Future<void> _add(String spot) async {
    final s = App.read(context), x = await pickPhoto();
    if (x != null) await s.act('staff-photo', {'spot': spot}, photo: x);
  }

  Future<void> _remove(String spot, String path) async {
    final s = App.read(context);
    if (!await sure(context, title: 'Remove this photo?', text: 'It comes off your page straight away.', yes: 'Remove it', no: 'Keep it')) return;
    await s.act('staff-photo', {'spot': spot, 'remove': path});
  }

  @override
  Widget build(BuildContext context) {
    final d = widget.d, cover = d.place.photo;
    return Sheet(
      bar: 'Your salon',
      title: 'Page and photos',
      foot: Foot([Btn.big('Save page', () => _save(context, 'staff-page', {for (final e in _c.entries) e.key: e.value.text}))]),
      children: [
        ClipRRect(borderRadius: BorderRadius.circular(14), child: SizedBox(height: 180, child: Pic(cover, label: 'Your cover photo'))),
        Wrap(spacing: 8, runSpacing: 8, children: [Btn(cover == null ? 'Add a cover photo' : 'Change cover photo', () => _add('cover'), kind: Tone.line), if (cover != null) Btn('Remove', () => _remove('cover', cover), kind: Tone.ghost)]),
        Head('Your work', link: d.gallery.length < 6 ? 'Add a photo' : null, onTap: () async { try { await _add('gallery'); } on Problem catch (e) { if (context.mounted) say(context, e.message); } }),
        if (d.gallery.isEmpty) Text('Show up to six photos of what you do.', style: muted(16)),
        if (d.gallery.isNotEmpty)
          Strip(gap: 12, [
            for (final (i, g) in d.gallery.indexed)
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                ClipRRect(borderRadius: BorderRadius.circular(12), child: SizedBox(width: 150, height: 150, child: Pic(g, label: 'Photo ${i + 1} of your work'))),
                Btn('Remove', () => _remove('gallery', g), kind: Tone.ghost, height: 44),
              ]),
          ]),
        Field('Salon name', _c['name']!),
        Field('Address', _c['address']!, max: 200),
        Field('Area', _c['area']!),
        Field('Phone', _c['phone']!, max: 30, type: TextInputType.phone),
        Field('Good to know', _c['about']!, lines: 4, max: 600, hint: 'Access, parking, patch tests'),
      ],
    );
  }
}

// Booking rules

class RulesScreen extends StatelessWidget {
  const RulesScreen({super.key});
  @override
  Widget build(BuildContext context) => Load('staff/rules', frame: 'Your salon', make: (j) => j, builder: (context, j, _) => _RulesForm(j));
}

class _RulesForm extends StatefulWidget {
  const _RulesForm(this.rules);
  final Json rules;
  @override
  State<_RulesForm> createState() => _RulesFormState();
}

class _RulesFormState extends State<_RulesForm> {
  late final _r = {...widget.rules};
  static const _choices = [
    ('minNoticeMin', 'Earliest notice', [(0, 'None'), (30, '30 min'), (60, '1 hour'), (120, '2 hours'), (240, '4 hours'), (1440, '1 day'), (2880, '2 days')]),
    ('maxAheadDays', 'How far ahead', [(14, '2 weeks'), (28, '4 weeks'), (56, '8 weeks'), (84, '12 weeks'), (180, '6 months')]),
    ('cancelHours', 'Free to move or cancel until', [(0, 'The start'), (4, '4 hours before'), (12, '12 hours'), (24, '24 hours'), (48, '48 hours')]),
  ];
  static const _switches = [
    ('autoConfirm', 'Confirm bookings automatically', 'Turn off to approve each one yourself'),
    ('offerWaitlist', 'Offer gaps to the waitlist', 'First to accept gets the time'),
    ('openDeveloping', 'Open developing time', 'Short services can fill the wait during colour'),
    ('listed', 'Show us in search', 'Off, people can still book through your own link'),
  ];
  @override
  Widget build(BuildContext context) => Sheet(
    bar: 'Your salon',
    title: 'Booking rules',
    foot: Foot([Btn.big('Save rules', () => _save(context, 'staff-rules', _r))]),
    children: [
      for (final (k, label, options) in _choices)
        Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(label, style: strong()),
          const SizedBox(height: 10),
          Wrap(spacing: 8, runSpacing: 8, children: [for (final (v, t) in options) Pill(t, on: _r[k] == v, onTap: () => setState(() => _r[k] = v))]),
        ]),
      Column(children: [for (final (k, t, s) in _switches) Toggle(t, s, _r[k] == true, (on) => setState(() => _r[k] = on))]),
    ],
  );
}

// Card payments

class DepositsScreen extends StatelessWidget {
  const DepositsScreen({super.key});
  @override
  Widget build(BuildContext context) => Load(
    'staff/deposits',
    frame: 'Your salon',
    every: const Duration(seconds: 20),
    make: (j) => (online: j['online'] as bool, ready: j['ready'] as bool, started: j['started'] as bool, rule: j['rule'] as String, cents: j['cents'] as int, countries: listOf(j['countries'], (c) => (code: c['code'] as String, name: c['name'] as String))),
    builder: (context, d, _) => !d.online
        ? const Sheet(bar: 'Your salon', title: 'Deposits and tips', children: [Empty('Card payments are off', 'Customers pay you at the salon. Deposits and tips appear here once SaloonBooking switches online payments on.')])
        : d.ready
        ? _DepositForm(d.rule, d.cents)
        : _Connect(d.started, d.countries),
  );
}

class _DepositForm extends StatefulWidget {
  const _DepositForm(this.rule, this.cents);
  final String rule;
  final int cents;
  @override
  State<_DepositForm> createState() => _DepositFormState();
}

class _DepositFormState extends State<_DepositForm> {
  late String _rule = widget.rule;
  late final _amount = TextEditingController(text: _dollars(widget.cents));
  @override
  void dispose() { _amount.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) => Sheet(
    bar: 'Your salon',
    title: 'Deposits and tips',
    foot: Foot([Btn.big('Save deposits', () => _save(context, 'staff-deposit', {'depositRule': _rule, 'amount': _amount.text.trim()}))]),
    children: [
      const Note(color: C.pale, ink: C.deep, title: 'Stripe can pay you', text: 'Deposits, visits paid up front and tips go straight to your Stripe account.'),
      Text('Ask for a deposit on', style: strong()),
      for (final (v, t, s) in const [('none', 'Nothing', 'Everyone pays at the salon'), ('long', 'Visits over 90 minutes', 'The ones that hurt most when they’re missed'), ('all', 'Every visit', 'Whatever the length')]) Choose(on: _rule == v, title: t, sub: s, onTap: () => setState(() => _rule = v)),
      if (_rule != 'none') Field('Amount in dollars', _amount, max: 6, type: const TextInputType.numberWithOptions(decimal: true)),
      Text('It comes off their total on the day. If they cancel in time, or you cancel, it goes back to them. If they cancel late or don’t come, you keep it. Someone who paid the whole price up front gets the rest back.', style: muted(14)),
    ],
  );
}

class _Connect extends StatefulWidget {
  const _Connect(this.started, this.countries);
  final bool started;
  final List<({String code, String name})> countries;
  @override
  State<_Connect> createState() => _ConnectState();
}

class _ConnectState extends State<_Connect> {
  late ({String code, String name})? _at = widget.countries.where((c) => c.code == 'us').firstOrNull ?? widget.countries.firstOrNull;
  @override
  Widget build(BuildContext context) => Sheet(
    bar: 'Your salon',
    title: 'Get paid online',
    foot: Foot([Btn.big(widget.started ? 'Carry on with Stripe' : 'Connect with Stripe', () async {
      final out = await App.read(context).act('staff-stripe', {'country': _at?.code ?? ''});
      await launchUrl(Uri.parse(out['to'] as String), mode: LaunchMode.inAppBrowserView);
    })]),
    children: [
      Text(widget.started ? 'Stripe still needs a few details before it can pay you.' : 'Take deposits and tips by card and have them paid to your bank. Stripe handles the money, and asks who you are and where to pay you.', style: muted(16)),
      if (!widget.started)
        PickBox('Your bank account is in', _at?.name ?? 'Choose a country', () async {
          final x = await showModalBottomSheet<({String code, String name})>(
            context: context,
            backgroundColor: Colors.white,
            builder: (c) => SafeArea(child: ListView(children: [for (final x in widget.countries) InkWell(onTap: () => Navigator.pop(c, x), child: Padding(padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14), child: Text(x.name, style: x == _at ? strong() : plain())))])),
          );
          if (x != null) setState(() => _at = x);
        }),
    ],
  );
}
