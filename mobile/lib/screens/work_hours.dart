import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../format.dart';
import '../models.dart';
import '../theme.dart';
import '../widgets/ribbon.dart';
import '../widgets/ui.dart';
import 'account.dart';
import 'work.dart';

String hhmm(int m) => '${(m ~/ 60).toString().padLeft(2, '0')}:${(m % 60).toString().padLeft(2, '0')}';

typedef Off = ({String id, String reason, String from, String to, bool whole, int start, int end});

class _Hours {
  _Hours.from(Json j)
    : chairs = listOf(j['chairs'], Face.from), chair = j['chair'] == null ? null : Face.from(j['chair']), services = List<String>.from(j['chair']?['serviceIds'] ?? const []), share = j['chair']?['share'] ?? 0, owner = j['owner'], today = j['today'], visits = j['visits'] ?? 0, sold = j['soldCents'] ?? 0, pay = j['payCents'] ?? 0,
      week = listOf(j['week'], (w) => (date: w['date'] as String, weekday: w['weekday'] as int, hours: Span.maybe(w['hours']))),
      off = listOf<Off>(j['off'], (o) => (id: o['id'], reason: o['reason'] ?? '', from: o['from'], to: o['to'], whole: o['whole'], start: o['start'], end: o['end']));
  final List<Face> chairs;
  final Face? chair;
  final List<String> services;
  final bool owner;
  final String today;
  final int share, visits, sold, pay;
  final List<({String date, int weekday, Span? hours})> week;
  final List<Off> off;
}

Future<void> unblock(BuildContext context, String id, String reason) async {
  if (!await sure(context, title: 'Open this time again?', text: '${reason.isEmpty ? 'This block' : reason} comes off the calendar and customers can book it.', yes: 'Open it', no: 'Keep it blocked') || !context.mounted) return;
  try { await App.read(context).act('staff-unblock', {'id': id}); } on Problem catch (e) { if (context.mounted) say(context, e.message); }
}

class HoursScreen extends StatelessWidget {
  const HoursScreen({super.key});
  @override
  Widget build(BuildContext context) => ValueListenableBuilder(
    valueListenable: chairPicked,
    builder: (context, chair, _) => Load(
      'staff/hours',
      query: {'chair': chair},
      make: _Hours.from,
      builder: (context, d, again) {
        final c = d.chair, s = App.read(context);
        final range = rangeFor(d.week.map((w) => w.hours));
        return Body(onRefresh: again, top: 20, [
          Semantics(header: true, child: Text('Hours and pay', style: heading(32))),
          if (d.chairs.length > 1 && c != null) Strip([ChairPicker(d.chairs, c)]),
          if (c != null) ...[
            InkBox(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('${d.owner ? '${first(c.name)} in ' : ''}${monthName(d.today)} so far', style: plain(15, C.onInk)),
              Text(money(d.owner ? d.sold : d.pay), style: heading(42, color: Colors.white)),
              const SizedBox(height: 6),
              Text(d.owner ? '${plural(d.visits, 'visit')} finished, ${money(d.pay)} is their ${d.share}% share' : '${plural(d.visits, 'visit')}, your ${d.share}% of ${money(d.sold)}', style: plain(15, C.onInk)),
            ])),
            Head('This week', link: d.owner ? 'Edit' : null, onTap: () => push(context, EditHoursScreen(chair: c, share: d.share, services: d.services, hours: {for (final w in d.week) w.weekday: w.hours}))),
            CardBox(pad: 0, child: Padding(padding: const EdgeInsets.symmetric(horizontal: 16), child: Column(children: [
              for (final (i, w) in d.week.indexed)
                MergeSemantics(child: Container(
                  padding: const EdgeInsets.symmetric(vertical: 13),
                  decoration: BoxDecoration(border: Border(top: i == 0 ? BorderSide.none : const BorderSide(color: C.line))),
                  child: Row(children: [
                    SizedBox(width: 62, child: Text(shortDay(w.date), style: strong(15))),
                    Expanded(child: Ribbon([if (w.hours != null) Piece.span(w.hours!, Kind.open, say: 'Working')], height: 16, range: range)),
                    const SizedBox(width: 12),
                    SizedBox(width: 96, child: Text(w.hours == null ? 'Off' : '${clock(w.hours!.start)} to ${clock(w.hours!.end)}', textAlign: TextAlign.right, style: plain(14, w.hours == null ? C.muted : C.ink))),
                  ]),
                )),
            ]))),
            if (!d.owner) Text('The salon owner sets these hours.', style: muted(14)),
            if (d.off.isNotEmpty) const Head('Time off'),
            for (final o in d.off)
              Row(children: [
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(o.reason.isEmpty ? 'Blocked' : o.reason, style: strong()), Text(o.whole ? (o.from == o.to ? '${longDay(o.from)}, all day' : '${longDay(o.from)} to ${longDay(o.to)}') : '${longDay(o.from)}, ${clock(o.start)} to ${clock(o.end)}', style: muted(14))])),
                Btn('Remove', () => unblock(context, o.id, o.reason), kind: Tone.ghost, height: 44),
              ]),
            Btn.big('Take time off', () { push(context, BlockScreen(chair: c, today: d.today, date: d.today)); }, kind: Tone.line),
          ],
          Column(children: [
            LinkRow('search', 'Book for yourself', 'Switch to the customer side', () => s.goTo(work: false)),
            if (d.owner) LinkRow('gear', 'Menu, photos and online booking', 'On the website, under your salon', () => say(context, 'Open ${s.server.replaceFirst(RegExp('^https?://'), '')}/panel on a computer to change these.')),
            LinkRow('out', 'Sign out', s.me?.email ?? '', () => leave(context)),
          ]),
        ]);
      },
    ),
  );
}

Future<int?> _pickTime(BuildContext context, int from) async {
  final t = await showTimePicker(context: context, initialTime: TimeOfDay(hour: from ~/ 60 % 24, minute: from % 60));
  return t == null ? null : (t.hour * 60 + t.minute) ~/ 5 * 5;
}

/// A tappable time or day that looks like a field.
class _Pick extends StatelessWidget {
  const _Pick(this.label, this.value, this.onTap);
  final String label, value;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => MergeSemantics(child: Semantics(button: true, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
    Text(label, style: strong()),
    const SizedBox(height: 8),
    Material(color: Colors.white, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10), side: const BorderSide(color: C.edge)), clipBehavior: Clip.antiAlias, child: InkWell(onTap: onTap, child: Container(constraints: const BoxConstraints(minHeight: 52), padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10), alignment: Alignment.centerLeft, child: Text(value, style: plain())))),
  ])));
}

class BlockScreen extends StatefulWidget {
  const BlockScreen({super.key, required this.chair, required this.today, required this.date, this.hours});
  final Face chair;
  final String today, date;
  final Span? hours;
  @override
  State<BlockScreen> createState() => _BlockScreenState();
}

class _BlockScreenState extends State<BlockScreen> {
  late bool _whole = widget.hours == null;
  late String _from = widget.date, _to = widget.date;
  late int _a = widget.hours?.start ?? 720, _b = widget.hours?.end ?? 780;
  final _why = TextEditingController();
  @override
  void dispose() { _why.dispose(); super.dispose(); }
  Future<void> _day(bool first) async {
    final x = await pickDay(context, date: first ? _from : _to, first: first ? widget.today : _from, last: addDays(first ? widget.today : _from, first ? 365 : 60));
    if (x == null) return;
    setState(() { if (first) { _from = x; if (_to.compareTo(x) < 0 || !_whole) _to = x; } else { _to = x; } });
  }

  @override
  Widget build(BuildContext context) => Sheet(
    bar: 'Back',
    title: _whole ? 'Time off' : 'Block some time',
    foot: Foot([Btn.big(_whole ? 'Take it off' : 'Block ${clock(_a)} to ${clock(_b)}', () async {
      if (!_whole && _b <= _a) throw const Problem('The end needs to be after the start.');
      final nav = Navigator.of(context), bar = ScaffoldMessenger.of(context);
      await App.read(context).act('staff-block', {'stylist': widget.chair.id, 'date': _from, 'until': _whole ? _to : '', 'from': hhmm(_a), 'to': hhmm(_b), 'reason': _why.text.trim().isEmpty && _whole ? 'Time off' : _why.text, 'whole': _whole});
      nav.pop();
      tell(bar, 'Done. Nobody can book that time.');
    })]),
    children: [
      Text('For ${widget.chair.name}. Customers won’t see this time as open.', style: muted(16)),
      Row(spacing: 8, children: [Pill('Whole days', on: _whole, onTap: () => setState(() => _whole = true)), Pill('Part of a day', on: !_whole, onTap: () => setState(() { _whole = false; _to = _from; }))]),
      if (_whole) Row(spacing: 12, children: [Expanded(child: _Pick('First day', shortDay(_from) + dayMonth(_from).replaceFirst(RegExp(r'^\d+'), ''), () => _day(true))), Expanded(child: _Pick('Last day', shortDay(_to) + dayMonth(_to).replaceFirst(RegExp(r'^\d+'), ''), () => _day(false)))]) else ...[
        _Pick('Day', longDay(_from), () => _day(true)),
        Row(spacing: 12, children: [
          Expanded(child: _Pick('From', clock(_a), () async { final t = await _pickTime(context, _a); if (t != null) setState(() => _a = t); })),
          Expanded(child: _Pick('To', clock(_b), () async { final t = await _pickTime(context, _b); if (t != null) setState(() => _b = t); })),
        ]),
      ],
      Field('Reason, if you like', _why, hint: 'Lunch, training, holiday', help: 'Only your team sees this'),
    ],
  );
}

class EditHoursScreen extends StatefulWidget {
  const EditHoursScreen({super.key, required this.chair, required this.share, required this.services, required this.hours});
  final Face chair;
  final int share;
  final List<String> services;
  final Map<int, Span?> hours;
  @override
  State<EditHoursScreen> createState() => _EditHoursScreenState();
}

class _EditHoursScreenState extends State<EditHoursScreen> {
  static const _names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  late final _h = {...widget.hours};
  @override
  Widget build(BuildContext context) => Sheet(
    bar: 'Hours and pay',
    title: '${first(widget.chair.name)}’s week',
    foot: Foot([Btn.big('Save hours', () async {
      final nav = Navigator.of(context), bar = ScaffoldMessenger.of(context);
      await App.read(context).act('staff-hours', {
        'id': widget.chair.id, 'name': widget.chair.name, 'title': widget.chair.title, 'share': widget.share, 'does': widget.services,
        for (var w = 0; w < 7; w++) if (_h[w] case final h?) ...{'on$w': true, 'from$w': hhmm(h.start), 'to$w': hhmm(h.end)},
      });
      nav.pop();
      tell(bar, 'Saved.');
    })]),
    children: [
      Text('This is every week from now on. Visits already booked stay where they are.', style: muted(16)),
      for (final w in const [1, 2, 3, 4, 5, 6, 0])
        CardBox(pad: 14, child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Toggle(_names[w], _h[w] == null ? 'Off' : '${clock(_h[w]!.start)} to ${clock(_h[w]!.end)}', _h[w] != null, (on) => setState(() => _h[w] = on ? const Span(540, 1080) : null)),
          if (_h[w] case final h?) Row(spacing: 12, children: [
            Expanded(child: _Pick('From', clock(h.start), () async { final t = await _pickTime(context, h.start); if (t != null) setState(() => _h[w] = Span(t, h.end)); })),
            Expanded(child: _Pick('To', clock(h.end), () async { final t = await _pickTime(context, h.end); if (t != null) setState(() => _h[w] = Span(h.start, t)); })),
          ]),
        ])),
    ],
  );
}
