import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../format.dart';
import '../models.dart';
import '../theme.dart';
import '../widgets/ribbon.dart';
import '../widgets/ui.dart';
import 'bookings.dart';
import 'welcome.dart';

class Times {
  Times.from(Json j)
    : salon = Place.from(j['salon']), autoConfirm = j['salon']['autoConfirm'], minutes = j['minutes'], total = j['totalCents'], deposit = j['depositCents'], first = j['first'], last = j['last'],
      lines = listOf(j['lines'], Line.from), days = listOf(j['days'], Choice.from);
  final Place salon;
  final bool autoConfirm;
  final int minutes, total, deposit;
  final String first, last;
  final List<Line> lines;
  final List<Choice> days;
}

/// The starts worth showing first: on the hour and half hour, and the moment a gap opens.
List<int> neat(List<int> starts, [int? chosen]) => [for (final (i, t) in starts.indexed) if (t % 30 == 0 || i == 0 || t == chosen) t];

/// One stylist's day: the line, and the start times that fit on it.
class ChairTimes extends StatefulWidget {
  const ChairTimes(this.c, {super.key, required this.minutes, required this.range, required this.chosen, required this.onPick});
  final ChairDay c;
  final int minutes;
  final Span range;
  final int? chosen;
  final ValueChanged<int> onPick;
  @override
  State<ChairTimes> createState() => _ChairTimesState();
}

class _ChairTimesState extends State<ChairTimes> {
  bool _all = false;
  @override
  Widget build(BuildContext context) {
    final c = widget.c, at = widget.chosen;
    final shown = _all ? c.starts : neat(c.starts, at).take(12).toList();
    return Container(
      padding: const EdgeInsets.only(top: 14),
      decoration: const BoxDecoration(border: Border(top: BorderSide(color: C.line))),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        MergeSemantics(child: Row(children: [Avatar(c.face.name, c.face.photo), const SizedBox(width: 12), Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(c.face.name, style: strong(17)), if (c.face.title.isNotEmpty) Text(c.face.title, style: muted(14))]))])),
        const SizedBox(height: 10),
        Ribbon(hours: true, range: widget.range, [for (final p in c.pieces) Piece.span(p, Kind.open), if (at != null) Piece(at, at + widget.minutes, Kind.mine, label: 'You')]),
        const SizedBox(height: 10),
        if (c.starts.isEmpty)
          Text('No piece long enough on this day', style: muted())
        else
          Wrap(spacing: 8, runSpacing: 8, crossAxisAlignment: WrapCrossAlignment.center, children: [
            for (final t in shown) Pill(clock(t), green: true, on: t == at, onTap: () => widget.onPick(t)),
            if (c.starts.length > shown.length) TextLink('More times', () => setState(() => _all = true)),
          ]),
      ]),
    );
  }
}

class TimesScreen extends StatefulWidget {
  const TimesScreen(this.slug, this.services, {super.key, this.date, this.start});
  final String slug;
  final List<String> services;
  final String? date;
  final int? start;
  @override
  State<TimesScreen> createState() => _TimesScreenState();
}

class _TimesScreenState extends State<TimesScreen> {
  late String? _from = widget.date; // the first day asked for
  String? _date;
  late (String?, int)? _at = widget.start == null ? null : (null, widget.start!);

  @override
  Widget build(BuildContext context) => Load(
    'times',
    query: {'slug': widget.slug, 'services': widget.services.join(','), 'date': _from},
    make: Times.from,
    frame: 'Services',
    builder: (context, d, _) {
      final day = d.days.where((x) => x.date == _date).firstOrNull ?? d.days.firstOrNull;
      final date = day?.date ?? _date ?? d.first;
      final rows = day?.chairs ?? const <ChairDay>[];
      final who = _at == null ? null : rows.where((c) => (_at!.$1 == null || c.face.id == _at!.$1) && c.starts.contains(_at!.$2)).firstOrNull;
      final at = who == null ? null : _at!.$2;
      final range = rangeFor(rows.map((c) => c.hours));
      final none = rows.every((c) => c.starts.isEmpty);
      return Sheet(
        bar: 'Services',
        gap: 14,
        foot: Foot([
          Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
            Expanded(child: Semantics(liveRegion: true, child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(at == null ? 'Pick a start time' : '${clock(at)} to ${clock(at + d.minutes)}', style: heading(24)), const SizedBox(height: 2), Text('${longDay(date)}, ${length(d.minutes)}', style: muted(14))]))),
            Text(money(d.total), style: strong(20)),
          ]),
          const SizedBox(height: 12),
          Btn.big('Continue', who == null ? null : () async {
            if (!await needSignIn(context) || !context.mounted) return;
            push(context, ConfirmScreen(d, services: widget.services, date: date, start: at!, who: who.face));
          }),
        ]),
        children: [
          Semantics(header: true, child: Text('Fit it into your day', style: heading(30))),
          Strip([DayStrip(days: [for (final x in d.days) x.date], date: date, first: d.first, last: d.last, onPick: (x) => setState(() { _date = x; if (!d.days.any((y) => y.date == x)) _from = x; }))]),
          if (rows.isEmpty) Text(d.days.isEmpty ? 'Nobody here does all of those in one visit. Take one off, or book them as two visits.' : 'Nobody works that day.', style: muted(16)),
          for (final c in rows) ChairTimes(key: ValueKey('${c.face.id}$date'), c, minutes: d.minutes, range: range, chosen: c == who ? at : null, onPick: (t) => setState(() => _at = (c.face.id, t))),
          if (rows.isNotEmpty) ...[
            const Divider(),
            CardBox(
              color: none ? C.sand : Colors.white,
              edge: none ? C.sand : C.line,
              onTap: () => showModalBottomSheet<void>(context: context, isScrollControlled: true, backgroundColor: Colors.white, builder: (_) => _JoinList(slug: widget.slug, service: widget.services.first, name: d.lines.first.name, date: date, minutes: d.minutes, screen: context)),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(none ? 'Nothing fits this day' : 'None of these work?', style: strong()), Text('Join the waitlist and we’ll hold a gap for you', style: muted(14))]),
            ),
          ],
        ],
      );
    },
  );
}

/// A row of days ending in a way to jump to any other. Goes inside a [Strip].
class DayStrip extends StatelessWidget {
  const DayStrip({super.key, required this.days, required this.date, required this.first, required this.last, required this.onPick});
  final List<String> days;
  final String date, first, last;
  final ValueChanged<String> onPick;
  @override
  Widget build(BuildContext context) => Row(spacing: 8, children: [
    for (final d in days) Pill(shortDay(d), on: d == date, onTap: () => onPick(d)),
    Btn('Another day', () async { final x = await pickDay(context, date: date.compareTo(first) < 0 ? first : date, first: first, last: last); if (x != null) onPick(x); }, icon: 'cal', kind: Tone.line, height: 44),
  ]);
}

class _JoinList extends StatefulWidget {
  const _JoinList({required this.slug, required this.service, required this.name, required this.date, required this.minutes, required this.screen});
  final String slug, service, name, date;
  final int minutes;
  final BuildContext screen;
  @override
  State<_JoinList> createState() => _JoinListState();
}

class _JoinListState extends State<_JoinList> {
  Span _w = const Span(720, 1020);
  @override
  Widget build(BuildContext context) => SafeArea(
    child: Padding(
      padding: const EdgeInsets.fromLTRB(20, 24, 20, 16),
      child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Text('When could you come?', style: heading(24)),
        const SizedBox(height: 8),
        Text('For ${lower(widget.name)} on ${longDay(widget.date)}. If a gap opens, we email you and hold it for a few minutes. It shows in Bookings too.', style: muted(16)),
        const SizedBox(height: 18),
        WindowSlider(value: _w, least: widget.minutes.clamp(30, 300), onChanged: (v) => setState(() => _w = v)),
        const SizedBox(height: 20),
        Btn.big('Join the waitlist', () async {
          if (!await needSignIn(context) || !context.mounted) return;
          final out = await App.read(context).act('waitlist-join', {'salon': widget.slug, 'service': widget.service, 'date': widget.date, 'from': _w.start, 'to': _w.end});
          if (!context.mounted) return;
          Navigator.pop(context);
          if (widget.screen.mounted) say(widget.screen, out['ok'] as String);
        }),
      ]),
    ),
  );
}

class ConfirmScreen extends StatefulWidget {
  const ConfirmScreen(this.d, {super.key, required this.services, required this.date, required this.start, required this.who});
  final Times d;
  final List<String> services;
  final String date;
  final int start;
  final Face who;
  @override
  State<ConfirmScreen> createState() => _ConfirmScreenState();
}

class _ConfirmScreenState extends State<ConfirmScreen> {
  late final _name = TextEditingController(text: App.read(context).me?.name), _phone = TextEditingController(text: App.read(context).me?.phone);
  final _note = TextEditingController();
  bool _all = false;
  @override
  void dispose() {
    for (final c in [_name, _phone, _note]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _book() async {
    final s = App.read(context), nav = Navigator.of(context), d = widget.d;
    final out = await s.act('book', {'salon': d.salon.slug, 'services': widget.services.join(','), 'stylist': widget.who.id, 'date': widget.date, 'start': widget.start, 'name': _name.text, 'phone': _phone.text, 'note': _note.text, 'pay': _all ? 'all' : 'deposit'});
    final to = out['to'] as String;
    if (!to.startsWith('/')) {
      // Stripe's own page takes the card. The visit holds its time meanwhile, and its screen notices when the money arrives.
      final due = listOf((await s.get('bookings'))['due'], Visit.from).where((v) => v.deposit?.url == to).firstOrNull;
      nav.popUntil((r) => r.isFirst);
      s.tab.value = 3;
      if (due != null) nav.push(MaterialPageRoute<void>(builder: (_) => VisitScreen(due.ref, fresh: true)));
      await launchUrl(Uri.parse(to), mode: LaunchMode.inAppBrowserView);
      return;
    }
    nav.popUntil((r) => r.isFirst);
    s.tab.value = 3;
    nav.push(MaterialPageRoute<void>(builder: (_) => BookedScreen(Uri.parse(to).pathSegments.last)));
    s.refreshMe().ignore();
  }

  @override
  Widget build(BuildContext context) {
    final d = widget.d, at = widget.start, end = at + d.minutes, pay = d.deposit > 0, choice = pay && d.deposit < d.total, now = _all && choice ? d.total : d.deposit;
    return Sheet(
      bar: 'Back to times',
      title: pay ? 'Confirm and pay' : 'Check it and book',
      gap: 16,
      foot: Foot([Btn.big(pay ? 'Pay ${money(now)} and book' : 'Book it', _book)]),
      children: [
        CardBox(
          pad: 18,
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Row(children: [Photo(d.salon.photo, size: 56), const SizedBox(width: 14), Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(longDay(widget.date), style: strong(18)), Text('${clock(at)} to ${clock(end)} with ${first(widget.who.name)}', style: muted()), Text(d.salon.name, style: muted())]))]),
            const SizedBox(height: 14),
            Ribbon([Piece(at, end, Kind.mine, label: 'You')], height: 34, hours: true, range: rangeFor([Span(at, end)])),
            const Padding(padding: EdgeInsets.symmetric(vertical: 12), child: Divider()),
            for (final l in d.lines) Amount(l.name, money(l.cents)),
            Amount('Total', money(d.total), bold: true),
          ]),
        ),
        if (choice) ...[
          Choose(on: !_all, title: 'Pay a ${money(d.deposit)} deposit now', sub: '${money(d.total - d.deposit)} at the salon', onTap: () => setState(() => _all = false)),
          Choose(on: _all, title: 'Pay ${money(d.total)} now', sub: 'Nothing to do on the day', onTap: () => setState(() => _all = true)),
          Text('You pay by card on Stripe’s page. Cancel at least ${d.salon.cancelHours} hours before and it all comes back.${_all ? ' After that the salon keeps ${money(d.deposit)} and the rest comes back.' : ''}', style: muted(14)),
        ] else
          Note(color: C.pale, ink: C.deep, title: pay ? '${money(d.deposit)} now' : 'Pay at the salon', text: pay ? 'That’s the whole price. You get it back if you cancel at least ${d.salon.cancelHours} hours before.' : 'Nothing is taken now.'),
        Field('Full name', _name, autofill: AutofillHints.name),
        Field('Mobile number', _phone, max: 30, type: TextInputType.phone, autofill: AutofillHints.telephoneNumber, help: 'Only so the salon can reach you'),
        Field('Anything ${first(widget.who.name)} should know?', _note, lines: 3, max: 500, hint: 'Allergies, past colour, or how chatty you feel'),
        Text('Free to move or cancel until ${d.salon.cancelHours} hours before.${d.autoConfirm ? '' : ' The salon confirms each booking, usually the same day.'}', style: muted(14)),
        Wrap(children: [
          Text('By booking you agree to our ', style: muted(14)),
          for (final (i, (t, path)) in const [('terms', '/terms'), ('privacy policy', '/privacy')].indexed) ...[if (i > 0) Text(' and ', style: muted(14)), GestureDetector(onTap: () => launchUrl(Uri.parse('${App.read(context).server}$path'), mode: LaunchMode.inAppBrowserView), child: Text(t, style: muted(14).copyWith(decoration: TextDecoration.underline)))],
        ]),
      ],
    );
  }
}
