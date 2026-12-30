import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../api.dart';
import '../format.dart';
import '../models.dart';
import '../theme.dart';
import '../widgets/icons.dart';
import '../widgets/ribbon.dart';
import '../widgets/ui.dart';
import 'alerts.dart';
import 'book.dart';
import 'chat.dart';
import 'work_hours.dart';
import 'work_manage.dart';

/// The chair an owner is looking at, kept the same across the four tabs. A stylist only ever has their own.
final chairPicked = ValueNotifier<String?>(null);

class ChairPicker extends StatelessWidget {
  const ChairPicker(this.chairs, this.current, {super.key});
  final List<Face> chairs;
  final Face current;
  @override
  Widget build(BuildContext context) => Row(spacing: 8, children: [for (final c in chairs) Pill(first(c.name), on: c.id == current.id, onTap: () => chairPicked.value = c.id)]);
}

/// A day with arrows either side, and any other day behind a tap on its name.
class DayPicker extends StatelessWidget {
  const DayPicker(this.date, this.today, this.onPick, {super.key, this.past = true});
  final String date, today;
  final ValueChanged<String> onPick;
  final bool past;
  @override
  Widget build(BuildContext context) => Row(children: [
    if (past || date.compareTo(today) > 0) RoundButton('left', 'The day before', () => onPick(addDays(date, -1)), bg: C.ground) else const SizedBox(width: 44),
    Expanded(
      child: Semantics(
        button: true,
        child: InkWell(
          onTap: () async { final x = await pickDay(context, date: date, first: past ? addDays(today, -365) : today, last: addDays(today, 180)); if (x != null) onPick(x); },
          child: ConstrainedBox(constraints: const BoxConstraints(minHeight: 44), child: Center(child: Text(date == today ? 'Today, ${dayMonth(date)}' : longDay(date), style: strong()))),
        ),
      ),
    ),
    RoundButton('right', 'The day after', () => onPick(addDays(date, 1)), bg: C.ground),
  ]);
}

typedef _Slot = ({String ref, String client, String title, String status, int start, int end, List<Part> parts});
typedef _Block = ({String id, String reason, int start, int end});

class _Day {
  _Day.from(Json j)
    : chairs = listOf(j['chairs'], Face.from), chair = j['chair'] == null ? null : Face.from(j['chair']), date = j['date'], today = j['today'], now = j['now'], owner = j['owner'], salon = j['salon'],
      hours = Span.maybe(j['hours']), gaps = listOf(j['gaps'], Span.from), clients = j['clients'] ?? 0, booked = j['bookedCents'] ?? 0, open = j['openMin'] ?? 0,
      blocks = listOf<_Block>(j['blocks'], (b) => (id: b['id'], reason: b['reason'] ?? '', start: b['start'], end: b['end'])),
      visits = listOf<_Slot>(j['visits'], (v) => (ref: v['ref'], client: v['client'], title: v['title'], status: v['status'], start: v['start'], end: (v['end'] as num).toInt(), parts: listOf(v['parts'], Part.from)));
  final List<Face> chairs;
  final Face? chair;
  final String date, today, salon;
  final int now, clients, booked, open;
  final bool owner;
  final Span? hours;
  final List<Span> gaps;
  final List<_Block> blocks;
  final List<_Slot> visits;
}

class DayScreen extends StatefulWidget {
  const DayScreen({super.key});
  @override
  State<DayScreen> createState() => _DayScreenState();
}

class _DayScreenState extends State<DayScreen> {
  String? _date;
  @override
  Widget build(BuildContext context) => ValueListenableBuilder(
    valueListenable: chairPicked,
    builder: (context, chair, _) => Load(
      'staff/day',
      query: {'date': _date, 'chair': chair},
      every: const Duration(seconds: 30),
      make: _Day.from,
      builder: (context, d, again) {
        final c = d.chair;
        if (c == null) return Body(top: 20, [Text(d.salon, style: heading(32)), Text(d.owner ? 'Add your services and the people who do them, and their day shows up here.' : 'Ask the salon owner to link you to a chair.', style: muted(16)), if (d.owner) Btn('Set up your salon', () { push(context, const ManageScreen()); }), Btn('Back to booking for myself', () => App.read(context).goTo(work: false), kind: Tone.line)]);
        final mine = !d.owner;
        return Body(onRefresh: again, top: 20, gap: 16, [
          Row(children: [
            Avatar(c.name, c.photo),
            const SizedBox(width: 12),
            Expanded(child: Semantics(header: true, child: FittedBox(fit: BoxFit.scaleDown, alignment: Alignment.centerLeft, child: Text('${mine ? 'Your' : '${first(c.name)}’s'} ${weekdayName(d.date)}', style: heading(26))))),
            RoundButton('bell', 'Notifications', () => push(context, const WorkAlertsScreen())),
            if (d.owner) RoundButton('chat', 'Messages', () => push(context, const ChatsScreen(side: 'salon'))),
            RoundButton('plus', 'Book someone in', () => push(context, NewVisitScreen(date: d.date, chair: c.id))),
          ]),
          if (d.chairs.length > 1) Strip([ChairPicker(d.chairs, c)]),
          DayPicker(d.date, d.today, (x) => setState(() => _date = x)),
          Row(spacing: 10, children: [
              for (final (k, v, bg, fg) in [('Clients', '${d.clients}', C.ink, Colors.white), ('Booked', money(d.booked), C.ground, C.ink), ('Open', d.open == 0 ? 'None' : length(d.open), C.pale, C.deep)])
                Expanded(child: MergeSemantics(child: Container(padding: const EdgeInsets.all(14), decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(14)), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(k, style: plain(14, fg)), SizedBox(height: 32, child: FittedBox(fit: BoxFit.scaleDown, alignment: Alignment.centerLeft, child: Text(v, style: heading(24, color: fg))))])))),
          ]),
          _Timeline(d),
        ]);
      },
    ),
  );
}

class _Timeline extends StatelessWidget {
  const _Timeline(this.d);
  final _Day d;
  static const _px = 1.6; // one minute

  @override
  Widget build(BuildContext context) {
    final h = d.hours, live = d.visits.where((v) => v.status != 'no_show').toList();
    if (h == null && live.isEmpty && d.blocks.isEmpty) return const Empty('Not working', 'Nothing is planned on this day.');
    final marks = [?h, for (final v in d.visits) Span(v.start, v.end)];
    final from = marks.isEmpty ? 540 : marks.map((s) => s.start).reduce((a, b) => a < b ? a : b), to = marks.isEmpty ? 1080 : marks.map((s) => s.end).reduce((a, b) => a > b ? a : b);
    double y(int m) => (m.clamp(from, to) - from) * _px + 8;
    Widget at(int a, int b, Widget child) => Positioned(left: 50, right: 0, top: y(a), height: (y(b) - y(a) - (b - a < 25 ? 2 : 4)).clamp(14, double.infinity), child: child);
    final now = d.date == d.today && d.now >= from && d.now <= to;
    return SizedBox(
      height: (to - from) * _px + 20,
      child: Stack(clipBehavior: Clip.none, children: [
        for (var t = (from / 60).ceil() * 60; t <= to; t += 60) Positioned(left: 0, top: y(t) - 10, child: Text(clock(t), textScaler: TextScaler.noScaling, style: muted(14))),
        for (final b in d.blocks) at(b.start, b.end, _BlockBox(b)),
        for (final g in d.gaps) at(g.start, g.end, _Slab(title: 'Open', sub: '${clock(g.start)} to ${clock(g.end)}', bg: Colors.white, fg: C.deep, edge: C.open, tall: g.minutes * _px, onTap: () => push(context, _GapPage(d.date, g.start)))),
        for (final v in d.visits)
          for (final (i, s) in _split(v).indexed)
            if (!s.dev)
              at(s.start, s.end, _Slab(title: _short(v.client), sub: v.status == 'no_show' ? 'Missed' : i > 0 ? s.label : v.title, bg: v.status == 'arrived' ? C.ink : v.status == 'pending' ? C.warn : v.status == 'confirmed' ? C.booked : C.quiet, fg: v.status == 'arrived' ? Colors.white : v.status == 'confirmed' || v.status == 'pending' ? C.ink : C.muted, tall: (s.end - s.start) * _px, onTap: () => push(context, ClientScreen(visit: v.ref))))
            else if (!live.any((o) => o != v && o.start < s.end && o.end > s.start))
              at(s.start, s.end, CustomPaint(foregroundPainter: DashedBorder(C.dash, s.end - s.start < 15 ? 6 : 14), child: _Slab(title: 'Free for ${s.end - s.start} min', sub: 'Colour develops', bg: C.sand, fg: C.ink, tall: (s.end - s.start) * _px, onTap: () => push(context, _GapPage(d.date, s.start))))),
        if (now) Positioned(left: 40, right: 0, top: y(d.now) - 5, child: Semantics(label: 'Now, ${clock(d.now)}', child: Row(children: [Container(width: 10, height: 10, decoration: const BoxDecoration(color: C.alert, shape: BoxShape.circle)), Expanded(child: Container(height: 2, color: C.alert))]))),
      ]),
    );
  }

  static String _short(String name) { final p = name.trim().split(' '); return p.length < 2 || p.last.isEmpty ? name : '${p.first} ${p.last[0]}.'; }

  /// Hands-on stretches in a row become one box. Developing time stands on its own.
  static List<({int start, int end, bool dev, String label})> _split(_Slot v) {
    final out = <({int start, int end, bool dev, String label})>[];
    var t = v.start;
    for (final p in v.parts) {
      final e = t + p.minutes;
      if (out.isNotEmpty && !p.developing && !out.last.dev) {
        out.last = (start: out.last.start, end: e, dev: false, label: '${out.last.label}, ${lower(p.label)}');
      } else {
        out.add((start: t, end: e, dev: p.developing, label: p.label));
      }
      t = e;
    }
    return out;
  }
}

class _Slab extends StatelessWidget {
  const _Slab({required this.title, required this.sub, required this.bg, required this.fg, this.edge, required this.tall, required this.onTap});
  final String title, sub;
  final Color bg, fg;
  final Color? edge;
  final double tall;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) {
    final two = tall >= 64, size = tall < 24 ? 12.0 : 15.0;
    final a = Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, textScaler: TextScaler.noScaling, style: strong(size, fg)), b = Text(sub, maxLines: two && tall > 80 ? 2 : 1, overflow: TextOverflow.ellipsis, textScaler: TextScaler.noScaling, style: plain(size - 1, fg));
    return Semantics(
      button: true,
      child: Material(
        color: bg,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(tall < 24 ? 6 : 14), side: edge == null ? BorderSide.none : BorderSide(color: edge!)),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: Padding(
            padding: EdgeInsets.symmetric(horizontal: 14, vertical: two ? 8 : 0),
            child: two ? Column(crossAxisAlignment: CrossAxisAlignment.start, children: [a, b]) : OverflowBox(minHeight: 0, maxHeight: 60, child: Row(children: [Flexible(flex: 0, child: a), const SizedBox(width: 8), Expanded(child: b)])),
          ),
        ),
      ),
    );
  }
}

class _BlockBox extends StatelessWidget {
  const _BlockBox(this.b);
  final _Block b;
  @override
  Widget build(BuildContext context) => ClipRRect(
    borderRadius: BorderRadius.circular(14),
    child: Stack(children: [
      const Positioned.fill(child: Hatch()),
      Positioned.fill(child: _Slab(title: b.reason.isEmpty ? 'Blocked' : b.reason, sub: '${clock(b.start)} to ${clock(b.end)}', bg: Colors.transparent, fg: C.muted, tall: b.end * 1.0 - b.start, onTap: () => unblock(context, b.id, b.reason))),
    ]),
  );
}

// Clients

class ClientsScreen extends StatefulWidget {
  const ClientsScreen({super.key});
  @override
  State<ClientsScreen> createState() => _ClientsScreenState();
}

class _ClientsScreenState extends State<ClientsScreen> {
  final _find = TextEditingController();
  String _q = '';
  Timer? _wait;
  @override
  void dispose() { _wait?.cancel(); _find.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) {
    final owner = App.of(context).me?.work?.owner == true;
    return Column(children: [
      Padding(
        padding: const EdgeInsets.fromLTRB(20, 20, 20, 12),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [Expanded(child: Semantics(header: true, child: Text('Clients', style: heading(32)))), if (owner) RoundButton('chat', 'Messages', () => push(context, const ChatsScreen(side: 'salon')))]),
          const SizedBox(height: 14),
          Semantics(label: 'Find a client', child: TextField(controller: _find, decoration: const InputDecoration(hintText: 'Name, phone or email', prefixIcon: Padding(padding: EdgeInsets.all(14), child: Ico('search', color: C.open))), onChanged: (v) { _wait?.cancel(); _wait = Timer(const Duration(milliseconds: 300), () => setState(() => _q = v.trim())); })),
        ]),
      ),
      Expanded(
        child: Load(
          'staff/clients',
          query: {'q': _q},
          make: (j) => (total: j['total'] as int, list: listOf(j['clients'], (c) => (id: c['id'] as String, name: c['name'] as String, phone: c['phone'] as String, visits: c['visits'] as int, state: c['is'] as String, last: c['last'] as String?, next: c['next'] as String?))),
          builder: (context, d, again) => RefreshIndicator(
            onRefresh: again,
            color: C.open,
            child: ListView.builder(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
              itemCount: d.list.length + 1,
              itemBuilder: (context, i) {
                if (i == 0) return Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(d.total == 0 ? (_q.isEmpty ? 'Nobody yet. People appear here after their first booking.' : 'Nobody matches “$_q”.') : d.total > d.list.length ? 'Showing ${d.list.length} of ${d.total}. Search to find the rest.' : plural(d.total, 'client'), style: muted()));
                final c = d.list[i - 1];
                return InkWell(
                  onTap: () => push(context, ClientScreen(client: c.id)),
                  child: Container(
                    padding: const EdgeInsets.symmetric(vertical: 12),
                    decoration: const BoxDecoration(border: Border(top: BorderSide(color: C.line))),
                    child: Row(children: [
                      Avatar(c.name, null),
                      const SizedBox(width: 12),
                      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(c.name, style: strong()), Text(c.next != null ? 'Next ${longDay(c.next!)}' : c.last != null ? '${plural(c.visits, 'visit')}, last ${dayMonthLong(c.last!)}' : 'No visits yet', style: muted(14))])),
                      const SizedBox(width: 8),
                      Tag(c.state, bg: switch (c.state) { 'New' => C.ink, 'Regular' => C.pale, 'Due a visit' => C.warn, _ => C.quiet }, fg: switch (c.state) { 'New' => Colors.white, 'Regular' => C.deep, 'Due a visit' => C.warnInk, _ => C.muted }),
                    ]),
                  ),
                );
              },
            ),
          ),
        ),
      ),
    ]);
  }
}

class _Seat {
  _Seat.from(Json j) : ref = j['ref'], title = j['title'], status = j['status'], note = j['note'] ?? '', date = j['date'], stylist = j['stylist'], start = j['start'], end = (j['end'] as num).toInt(), cents = j['totalCents'], started = j['started'], upcoming = j['upcoming'], services = List<String>.from(j['serviceIds']);
  final String ref, title, status, note, date, stylist;
  final int start, end, cents;
  final bool started, upcoming;
  final List<String> services;
}

class _Card {
  _Card.from(Json j)
    : id = j['id'], name = j['name'], phone = j['phone'], email = j['email'], notes = j['notes'] ?? '', visits = j['visits'], missed = j['missed'], canChat = j['canChat'], hair = Map<String, dynamic>.from(j['hair']), photo = j['photo'], today = j['today'],
      visit = j['visit'] == null ? null : _Seat.from(j['visit']), history = listOf(j['history'], _Seat.from), first = j['firstVisit'];
  final String id, name, phone, email, notes, today;
  final String? photo;
  final int visits, missed;
  final bool canChat, first;
  final Json hair;
  final _Seat? visit;
  final List<_Seat> history;
}

/// Everything worth knowing before someone sits down, and what to do with their visit.
class ClientScreen extends StatelessWidget {
  const ClientScreen({super.key, this.visit, this.client});
  final String? visit, client;
  @override
  Widget build(BuildContext context) => Load(
    visit != null ? 'staff/visit' : 'staff/client',
    query: {'ref': visit, 'id': client},
    make: _Card.from,
    frame: 'Back',
    builder: (context, d, _) => _ClientView(d, key: ValueKey(d.id), byVisit: visit != null),
  );
}

/// Ways people write that they have no allergies. Anything else gets the red box.
final _clear = RegExp(r'^(no|none|nope|nothing|n/a|none noted|none known|no allergies)\.?$', caseSensitive: false);

class _ClientView extends StatefulWidget {
  const _ClientView(this.d, {super.key, required this.byVisit});
  final _Card d;
  final bool byVisit;
  @override
  State<_ClientView> createState() => _ClientViewState();
}

class _ClientViewState extends State<_ClientView> {
  late final _notes = TextEditingController(text: widget.d.notes);
  late String _saved = widget.d.notes;
  @override
  void dispose() { _notes.dispose(); super.dispose(); }

  Future<void> _set(_Seat v, String to, {String? title, String? text, String? yes}) async {
    final s = App.read(context), bar = ScaffoldMessenger.of(context);
    if (title != null && !await sure(context, title: title, text: text!, yes: yes!)) return;
    final out = await s.act('staff-visit', {'ref': v.ref, 'to': to});
    if (out['ok'] is String) tell(bar, to == 'arrived' ? 'Checked in.' : to == 'done' ? 'Finished.' : out['ok']);
  }

  @override
  Widget build(BuildContext context) {
    final d = widget.d, v = d.visit;
    String hair(String k) => d.hair[k] as String? ?? '';
    final warn = [if (hair('lastColour').isNotEmpty) 'Last colour: ${hair('lastColour')}.', if (hair('patchTest').isNotEmpty) 'Patch test: ${hair('patchTest')}.'];
    final name = first(d.name);
    return Sheet(
      bar: widget.byVisit ? 'My day' : 'Clients',
      gap: 16,
      actions: [
        if (d.phone.isNotEmpty) RoundButton('phone', 'Call $name', () => launchUrl(Uri(scheme: 'tel', path: d.phone.replaceAll(' ', '')))),
        if (d.canChat) RoundButton('chat', 'Message $name', () async {
          final nav = Navigator.of(context);
          try {
            final out = await App.read(context).act('staff-chat-open', {'client': d.id});
            final id = Uri.parse(out['to']).queryParameters['id'];
            if (id != null) nav.push(MaterialPageRoute<void>(builder: (_) => ChatScreen(id, side: 'salon')));
          } on Problem catch (e) { if (context.mounted) say(context, e.message); }
        }),
      ],
      foot: v == null ? null : switch (v.status) {
        'pending' => Foot([Row(spacing: 10, children: [Expanded(child: Btn.big('Confirm', () => _set(v, 'confirmed'), icon: 'check')), Expanded(child: Btn.big('Turn down', () => _set(v, 'cancelled', title: 'Turn this booking down?', text: '$name gets an email, and the time opens again.', yes: 'Turn it down'), kind: Tone.line))])]),
        'confirmed' => Foot([Row(spacing: 10, children: [if (v.date.compareTo(d.today) <= 0) Expanded(child: Btn.big('Check in', () => _set(v, 'arrived'), icon: 'check')), if (v.upcoming) Expanded(child: Btn.big('Move', () { push(context, StaffMoveScreen(v.ref)); }, kind: Tone.line)) else if (v.started) Expanded(child: Btn.big('Didn’t show', () => _set(v, 'no_show', title: 'Mark as a no-show?', text: 'The rest of their time opens up for someone else.', yes: 'They didn’t show'), kind: Tone.line))])]),
        'arrived' => Foot([Btn.big('Finish visit', () => _set(v, 'done'), icon: 'check')]),
        _ => null,
      },
      children: [
        Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
          if (d.photo != null) Photo(d.photo, size: 116, height: 146) else Avatar(d.name, null, size: 84),
          const SizedBox(width: 16),
          Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            if (d.first) const Tag('First visit', bg: C.ink, fg: Colors.white) else Text('${plural(d.visits, 'visit')}${d.missed > 0 ? ', ${d.missed} missed' : ''}', style: muted(14)),
            const SizedBox(height: 6),
            Text(d.name, style: heading(30)),
            if (v != null) Text(v.date == d.today ? 'Today at ${clock(v.start)}' : '${longDay(v.date)}, ${clock(v.start)}', style: muted(16)),
          ])),
        ]),
        if (hair('allergies').isNotEmpty && !_clear.hasMatch(hair('allergies').trim())) Note(color: const Color(0xFFFBE9E6), ink: const Color(0xFF7C2114), title: 'Allergies', text: hair('allergies')),
        if (warn.isNotEmpty) Note(text: warn.join(' ')),
        CardBox(pad: 0, child: Padding(padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 4), child: Facts(first: false, label: 100, [
          if (v != null) ...[('Having', '${v.title}, ${money(v.cents)}'), ('Until', '${clock(v.end)} with ${first(v.stylist)}')],
          if (v != null && v.note.isNotEmpty) ('Asked', v.note),
          if (_clear.hasMatch(hair('allergies').trim())) ('Allergies', 'None noted'),
          ('Hair', hair('type').isEmpty ? 'Not noted' : hair('type')),
          if (hair('chair').isNotEmpty) ('In the chair', hair('chair')),
          if (d.phone.isNotEmpty) ('Phone', d.phone),
          if (d.email.isNotEmpty) ('Email', d.email),
        ]))),
        if (v != null && !const ['pending', 'confirmed', 'arrived'].contains(v.status)) Align(alignment: Alignment.centerLeft, child: Tag.status(v.status)),
        Field('Formula and notes', _notes, lines: 4, max: 4000, hint: 'Mix, timing and what to do next time', help: 'Only your salon sees this', onChanged: (_) => setState(() {})),
        if (_notes.text != _saved) Btn('Save notes', () async { final t = _notes.text; await App.read(context).act('staff-notes', {'id': d.id, 'notes': t}); if (context.mounted) { setState(() => _saved = t); say(context, 'Saved.'); } }, kind: Tone.line),
        if (d.history.isNotEmpty) ...[
          const Head('Visits'),
          Column(children: [
            for (final h in d.history)
              InkWell(onTap: () => push(context, ClientScreen(visit: h.ref)), child: Container(padding: const EdgeInsets.symmetric(vertical: 12), decoration: const BoxDecoration(border: Border(top: BorderSide(color: C.line))), child: Row(children: [Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(h.title, style: strong()), Text('${dayMonthLong(h.date)} with ${first(h.stylist)}', style: muted(14))])), if (h.status == 'done') Text(money(h.cents), style: strong()) else Tag.status(h.status)]))),
          ]),
        ],
        Wrap(spacing: 8, runSpacing: 8, children: [
          Btn('Book ${name == 'Client' ? 'them' : name} in', () { push(context, NewVisitScreen(client: (id: d.id, name: d.name), services: v?.services ?? d.history.firstOrNull?.services ?? const [])); }, kind: Tone.line),
          if (v != null && v.status == 'confirmed') Btn('Cancel this visit', () => _set(v, 'cancelled', title: 'Cancel this visit?', text: '$name gets an email, any deposit goes back, and the time opens again.', yes: 'Cancel it'), kind: Tone.ghost),
        ]),
      ],
    );
  }
}

// Gaps

class _Gap {
  _Gap.from(Json j) : span = Span.from(j), client = j['client'];
  final Span span;
  final String? client;
}
typedef _Queue = ({String id, String name, String service, int minutes, int from, int to, List<int> starts});

class _Gaps {
  _Gaps.from(Json j)
    : date = j['date'], today = j['today'], chairs = listOf(j['chairs'], Face.from), chair = j['chair'] == null ? null : Face.from(j['chair']), owner = j['owner'], developing = j['openDeveloping'], hours = Span.maybe(j['hours']), gaps = listOf(j['gaps'], _Gap.from), visits = listOf(j['visits'], Span.from),
      waiting = listOf<_Queue>(j['waiting'], (w) => (id: w['id'], name: w['name'], service: w['service'], minutes: w['minutes'], from: w['from'], to: w['to'], starts: List<int>.from(w['starts'])));
  final String date, today;
  final List<Face> chairs;
  final Face? chair;
  final bool owner, developing;
  final Span? hours;
  final List<_Gap> gaps;
  final List<Span> visits;
  final List<_Queue> waiting;
}

/// A gap opened from the day, with a way back.
class _GapPage extends StatelessWidget {
  const _GapPage(this.date, this.start);
  final String date;
  final int start;
  @override
  Widget build(BuildContext context) => Scaffold(bottomNavigationBar: const WorkTabs(2), body: AnnotatedRegion(value: darkStatus, child: SafeArea(bottom: false, child: Column(children: [const TopBar('My day'), Expanded(child: GapsScreen(date: date, start: start))]))));
}

class GapsScreen extends StatefulWidget {
  const GapsScreen({super.key, this.date, this.start});
  final String? date;
  final int? start;
  @override
  State<GapsScreen> createState() => _GapsScreenState();
}

class _GapsScreenState extends State<GapsScreen> {
  late String? _date = widget.date;
  late int? _start = widget.start;
  String? _who;

  /// The first moment inside the gap that suits someone waiting.
  static int? _fits(_Queue w, Span g) => w.starts.where((t) => t >= g.start && t + w.minutes <= g.end).firstOrNull;

  @override
  Widget build(BuildContext context) => ValueListenableBuilder(
    valueListenable: chairPicked,
    builder: (context, chair, _) => Load(
      'staff/gaps',
      query: {'date': _date, 'chair': chair},
      every: const Duration(seconds: 30),
      make: _Gaps.from,
      builder: (context, d, again) {
        final c = d.chair;
        final g = d.gaps.where((x) => _start != null && x.span.start <= _start! && x.span.end > _start!).firstOrNull ?? d.gaps.firstOrNull;
        final list = g == null ? const <_Queue>[] : d.waiting.where((w) => _fits(w, g.span) != null).toList();
        final who = list.where((w) => w.id == _who).firstOrNull;
        final around = g == null ? wholeDay : Span((g.span.start ~/ 60 - 1) * 60, ((g.span.end / 60).ceil() + 1) * 60);
        return Column(children: [
          Expanded(
            child: Body(onRefresh: again, top: widget.date == null ? 20 : 10, gap: 16, [
              Semantics(header: true, child: Text(g == null ? 'No gaps' : g.client != null ? '${plural(g.span.minutes, 'minute')} while ${g.client}’s colour develops' : '${length(g.span.minutes)} open from ${clock(g.span.start)}', style: heading(30))),
              if (d.chairs.length > 1 && c != null) Strip([ChairPicker(d.chairs, c)]),
              DayPicker(d.date, d.today, past: false, (x) => setState(() { _date = x; _start = null; _who = null; })),
              if (d.gaps.length > 1) Strip([for (final x in d.gaps) Pill('${clock(x.span.start)} to ${clock(x.span.end)}', green: true, on: x == g, onTap: () => setState(() { _start = x.span.start; _who = null; }))]),
              if (g != null)
                CardBox(child: Ribbon(hours: true, height: 54, range: around, [for (final v in d.visits) if (v.end > around.start && v.start < around.end) Piece.span(v, Kind.booked), Piece.span(g.span, Kind.open)]))
              else
                Text(c == null ? 'Nobody is on the team yet.' : d.hours == null ? '${d.owner ? first(c.name) : 'You'} ${d.owner ? 'isn’t' : 'aren’t'} working that day.' : 'The rest of this day is full.', style: muted(16)),
              if (g != null) ...[
                const Head('Who could fit'),
                for (final w in list) Choose(on: w == who, title: '${first(w.name)}, ${lower(w.service)}, ${length(w.minutes)}', sub: '${w == list.first ? 'First on the waitlist' : 'On the waitlist'}, ${clock(w.from)} to ${clock(w.to)}', right: clock(_fits(w, g.span)!), onTap: () => setState(() => _who = w.id)),
                if (list.isEmpty) Text('Nobody on the waitlist fits this one. Customers can still book it online.', style: muted(16)),
              ],
              if (d.owner) CardBox(pad: 0, child: Padding(padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4), child: Toggle('Always open developing time', 'Short services can go in while colour works', d.developing, (on) async {
                final s = App.read(context);
                try { await s.act('staff-rules', {...await s.get('staff/rules'), 'openDeveloping': on}); } on Problem catch (e) { if (context.mounted) say(context, e.message); }
              }))),
            ]),
          ),
          if (g != null && c != null)
            Foot([
              if (list.isNotEmpty) ...[
                Btn.big(who == null ? 'Choose someone' : 'Offer it to ${first(who.name)}', who == null ? null : () async {
                  final out = await App.read(context).act('staff-offer', {'id': who.id, 'stylist': c.id, 'start': _fits(who, g.span)});
                  if (context.mounted) say(context, '${out['ok']}');
                }),
                const SizedBox(height: 8),
              ],
              Row(spacing: 10, children: [
                Expanded(child: Btn('Book someone in', () { push(context, NewVisitScreen(date: d.date, chair: c.id, start: g.span.start)); }, kind: list.isEmpty ? Tone.solid : Tone.line, wide: true)),
                if (g.client == null) Expanded(child: Btn('Block it', () { push(context, BlockScreen(chair: c, today: d.today, date: d.date, hours: g.span)); }, kind: Tone.line, wide: true)),
              ]),
            ]),
        ]);
      },
    ),
  );
}

// Booking someone in at the desk

class NewVisitScreen extends StatefulWidget {
  const NewVisitScreen({super.key, this.date, this.chair, this.start, this.client, this.services = const []});
  final String? date, chair;
  final int? start;
  final ({String id, String name})? client;
  final List<String> services;
  @override
  State<NewVisitScreen> createState() => _NewVisitScreenState();
}

class _NewVisitScreenState extends State<NewVisitScreen> {
  late final _picked = [...widget.services];
  @override
  Widget build(BuildContext context) => Load(
    'staff/menu',
    frame: 'Back',
    make: (j) => listOf(j['menu'], MenuItem.from),
    builder: (context, menu, _) {
      final chosen = [for (final id in _picked) ...menu.where((m) => m.id == id)];
      final groups = {for (final m in menu) m.category};
      return Sheet(
        bar: 'Back',
        title: widget.client == null ? 'What are they having?' : 'What is ${first(widget.client!.name)} having?',
        gap: 12,
        foot: Foot([
          Btn.big(chosen.isEmpty ? 'Pick a time' : 'Pick a time, ${length(chosen.fold(0, (n, m) => n + m.minutes))}', chosen.isEmpty ? null : () { push(context, _DeskTimes(services: [for (final m in chosen) m.id], date: widget.date, chair: widget.chair, start: widget.start, client: widget.client)); }),
        ]),
        children: [for (final g in groups) ...[Head(g), for (final m in menu.where((m) => m.category == g)) _tick(m)]],
      );
    },
  );
  Widget _tick(MenuItem m) => TickRow(m.name, '${length(m.minutes)}, ${money(m.cents)}', _picked.contains(m.id), () => setState(() { if (!_picked.remove(m.id) && _picked.length < 6) _picked.add(m.id); }));
}

/// A plain ticked row.
class TickRow extends StatelessWidget {
  const TickRow(this.title, this.sub, this.on, this.onTap, {super.key});
  final String title, sub;
  final bool on;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => CardBox(pad: 0, color: on ? C.pale : Colors.white, edge: on ? C.open : C.line, child: Padding(padding: const EdgeInsets.symmetric(horizontal: 14), child: Toggle(title, sub, on, (_) => onTap())));
}

class _DeskTimesData {
  _DeskTimesData.from(Json j) : minutes = j['minutes'], cents = j['totalCents'], title = j['title'], first = j['first'], last = j['last'], days = listOf(j['days'], Choice.from), was = j['was'] == null ? null : (date: j['was']['date'] as String, min: j['was']['min'] as int, chair: j['was']['stylist'] as String);
  final int minutes, cents;
  final String title, first, last;
  final List<Choice> days;
  final ({String date, int min, String chair})? was;
}

/// Start times on every chair that can do it, for a new visit or for moving one.
class _DeskTimes extends StatefulWidget {
  const _DeskTimes({this.services = const [], this.ref, this.date, this.chair, this.start, this.client});
  final List<String> services;
  final String? ref, date, chair;
  final int? start;
  final ({String id, String name})? client;
  @override
  State<_DeskTimes> createState() => _DeskTimesState();
}

class _DeskTimesState extends State<_DeskTimes> {
  late String? _from = widget.date, _date = widget.date;
  late (String, int)? _at = widget.start == null || widget.chair == null ? null : (widget.chair!, widget.start!);
  @override
  Widget build(BuildContext context) => Load(
    'staff/times',
    query: {'services': widget.services.join(','), 'ref': widget.ref, 'date': _from},
    frame: 'Back',
    make: _DeskTimesData.from,
    builder: (context, d, _) {
      final moving = widget.ref != null;
      final day = d.days.where((x) => x.date == _date).firstOrNull ?? d.days.firstOrNull;
      final date = day?.date ?? _date ?? d.first;
      final was = d.was;
      final rows = [...?day?.chairs]..sort((a, b) => (b.face.id == widget.chair ? 1 : 0) - (a.face.id == widget.chair ? 1 : 0));
      final who = _at == null ? null : rows.where((c) => c.face.id == _at!.$1 && c.starts.contains(_at!.$2) && !(was != null && was.date == date && was.min == _at!.$2 && was.chair == c.face.id)).firstOrNull;
      final at = who == null ? null : _at!.$2;
      final range = rangeFor(rows.map((c) => c.hours));
      return Sheet(
        bar: 'Back',
        title: moving ? 'Move it to when?' : 'When?',
        gap: 14,
        foot: Foot([
          Text(at == null ? 'Pick a start time' : '${clock(at)} to ${clock(at + d.minutes)} with ${first(who!.face.name)}', style: heading(22)),
          Text('${longDay(date)}, ${length(d.minutes)}, ${money(d.cents)}', style: muted(14)),
          const SizedBox(height: 12),
          Btn.big(moving ? 'Move it' : 'Continue', at == null ? null : () async {
            if (!moving) { push(context, _DeskWho(services: widget.services, date: date, start: at, end: at + d.minutes, chair: who!.face, client: widget.client)); return; }
            final nav = Navigator.of(context), bar = ScaffoldMessenger.of(context);
            await App.read(context).act('staff-move', {'ref': widget.ref, 'date': date, 'start': at, 'stylist': who!.face.id});
            nav.pop();
            tell(bar, 'Moved. They’ve been told.');
          }),
        ]),
        children: [
          if (was != null) Text('${d.title} is now on ${longDay(was.date)} at ${clock(was.min)}.', style: muted(16)),
          Strip([DayStrip(days: [for (final x in d.days) x.date], date: date, first: d.first, last: d.last, onPick: (x) => setState(() { _date = x; if (!d.days.any((y) => y.date == x)) _from = x; }))]),
          if (rows.isEmpty) Text('Nobody free to do this works that day.', style: muted(16)),
          for (final c in rows) ChairTimes(key: ValueKey('${c.face.id}$date'), c, minutes: d.minutes, range: range, chosen: c == who ? at : null, onPick: (t) => setState(() => _at = (c.face.id, t))),
        ],
      );
    },
  );
}

class StaffMoveScreen extends StatelessWidget {
  const StaffMoveScreen(this.id, {super.key});
  final String id;
  @override
  Widget build(BuildContext context) => _DeskTimes(ref: id);
}

class _DeskWho extends StatefulWidget {
  const _DeskWho({required this.services, required this.date, required this.start, required this.end, required this.chair, this.client});
  final List<String> services;
  final String date;
  final int start, end;
  final Face chair;
  final ({String id, String name})? client;
  @override
  State<_DeskWho> createState() => _DeskWhoState();
}

class _DeskWhoState extends State<_DeskWho> {
  final _name = TextEditingController(), _phone = TextEditingController(), _note = TextEditingController();
  late ({String id, String name})? _client = widget.client;
  String _q = '';
  @override
  void dispose() { for (final c in [_name, _phone, _note]) { c.dispose(); } super.dispose(); }
  @override
  Widget build(BuildContext context) => Sheet(
    bar: 'Back to times',
    title: 'Who is it?',
    gap: 14,
    foot: Foot([Btn.big('Book them in', _client == null && _name.text.trim().length < 2 ? null : () async {
      final s = App.read(context), nav = Navigator.of(context);
      final out = await s.act('staff-book', {'services': widget.services.join(','), 'stylist': widget.chair.id, 'date': widget.date, 'start': widget.start, 'client': _client?.id ?? '', 'name': _client == null ? _name.text : '', 'phone': _client == null ? _phone.text : '', 'note': _note.text});
      final ref = Uri.parse(out['to']).queryParameters['sel'];
      nav.popUntil((r) => r.isFirst);
      s.workTab.value = 0;
      if (ref != null) nav.push(MaterialPageRoute<void>(builder: (_) => ClientScreen(visit: ref)));
    })]),
    children: [
      Text('${longDay(widget.date)}, ${clock(widget.start)} to ${clock(widget.end)} with ${first(widget.chair.name)}', style: muted(16)),
      if (_client case final c?)
        CardBox(color: C.pale, edge: C.open, child: Row(children: [Avatar(c.name, null), const SizedBox(width: 12), Expanded(child: Text(c.name, style: strong())), TextLink('Change', () => setState(() => _client = null))]))
      else ...[
        Field('Name', _name, onChanged: (v) => setState(() => _q = v.trim())),
        if (_q.length >= 2)
          Load(
            'staff/clients',
            query: {'q': _q},
            make: (j) => listOf(j['clients'], (c) => (id: c['id'] as String, name: c['name'] as String, phone: c['phone'] as String)).take(4).toList(),
            builder: (context, list, _) => list.isEmpty
                ? Text('Nobody by that name yet, so this adds them.', style: muted(14))
                : Column(crossAxisAlignment: CrossAxisAlignment.stretch, spacing: 8, children: [Text('Been before?', style: strong(15)), for (final c in list) CardBox(pad: 12, onTap: () => setState(() => _client = (id: c.id, name: c.name)), child: Row(children: [Avatar(c.name, null, size: 36), const SizedBox(width: 12), Expanded(child: Text(c.name, style: strong(15))), Text(c.phone, style: muted(14))]))]),
          ),
        Field('Phone, if they gave one', _phone, max: 30, type: TextInputType.phone),
      ],
      Field('Note', _note, lines: 2, max: 500, hint: 'Anything to remember'),
    ],
  );
}
