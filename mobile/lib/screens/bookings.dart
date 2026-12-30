import 'package:add_2_calendar/add_2_calendar.dart';
import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../api.dart';
import '../format.dart';
import '../models.dart';
import '../theme.dart';
import '../widgets/photo.dart';
import '../widgets/ribbon.dart';
import '../widgets/ui.dart';
import 'alerts.dart';
import 'book.dart';
import 'chat.dart';
import 'services.dart';
import 'welcome.dart';

Future<void> directions(Place p) {
  final q = Uri.encodeComponent('${p.name}, ${p.address}');
  final apple = !kIsWeb && defaultTargetPlatform == TargetPlatform.iOS;
  return launchUrl(Uri.parse(apple ? 'https://maps.apple.com/?q=$q' : 'https://www.google.com/maps/search/?api=1&query=$q'), mode: LaunchMode.externalApplication);
}

Future<void> pay(BuildContext context, Visit v) async {
  if (v.deposit != null) await launchUrl(Uri.parse(v.deposit!.url), mode: LaunchMode.inAppBrowserView);
}

class BookingsScreen extends StatelessWidget {
  const BookingsScreen({super.key});
  @override
  Widget build(BuildContext context) {
    if (!App.of(context).signedIn) return const SignInFirst(title: 'My bookings', text: 'Sign in to see your visits, move them, and keep an eye on waitlists.');
    return Load(
      'bookings',
      every: const Duration(seconds: 45),
      make: (j) => (due: listOf(j['due'], Visit.from), live: listOf(j['live'], Visit.from), waiting: listOf(j['waiting'], Waiting.from), past: listOf(j['past'], Visit.from)),
      builder: (context, d, again) => Body(onRefresh: again, top: 20, gap: 18, [
        Semantics(header: true, child: Text('My bookings', style: heading(32))),
        for (final w in d.waiting.where((w) => w.offer != null)) OfferCard(w, key: ValueKey(w.id)),
        for (final v in d.due) _Due(v),
        for (final (i, v) in d.live.indexed) _Live(v, photo: i == 0),
        if (d.due.isEmpty && d.live.isEmpty) Empty('Nothing booked yet', 'Find a piece of someone’s day that fits yours.', action: Btn('Find a time', () => home(context, tab: 1))),
        for (final w in d.waiting.where((w) => w.offer == null)) _Wait(w),
        if (d.past.isNotEmpty) const Head('Before'),
        for (final v in d.past)
          InkWell(
            onTap: () => push(context, VisitScreen(v.ref)),
            child: Row(children: [
              Photo(v.salon.photo, size: 48),
              const SizedBox(width: 12),
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(v.salon.name, style: strong()), Text('${v.title}, ${v.status == 'done' ? dayMonthLong(v.date) : v.status == 'no_show' ? 'missed' : 'cancelled'}', style: muted(14))])),
              const SizedBox(width: 8),
              if (v.status == 'done' && !v.reviewed) Btn('Review', () { push(context, ReviewScreen(v)); }, height: 44) else Btn('Book again', () { push(context, ServicesScreen(v.salon.slug, picked: v.serviceIds)); }, kind: Tone.line, height: 44),
            ]),
          ),
      ]),
    );
  }
}

/// What a guest sees on a tab that needs an account.
class SignInFirst extends StatelessWidget {
  const SignInFirst({super.key, required this.title, required this.text});
  final String title, text;
  @override
  Widget build(BuildContext context) => Body(top: 20, [Text(title, style: heading(32)), Text(text, style: muted(17)), Btn.big('Sign in', () { push(context, const SignInScreen()); }), Btn.big('Create an account', () { push(context, const SignInScreen(create: true)); }, kind: Tone.line)]);
}

class _Live extends StatelessWidget {
  const _Live(this.v, {required this.photo});
  final Visit v;
  final bool photo;
  @override
  Widget build(BuildContext context) => CardBox(
    pad: 0,
    onTap: () => push(context, VisitScreen(v.ref)),
    child: Column(children: [
      if (photo) SizedBox(height: 150, child: Pic(v.salon.photo)),
      Padding(
        padding: const EdgeInsets.all(18),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          if (v.status != 'confirmed') Padding(padding: const EdgeInsets.only(bottom: 8), child: Align(alignment: Alignment.centerLeft, child: Tag.status(v.status))),
          Text('${weekdayName(v.date)}, ${clock(v.start)}', style: heading(26)),
          const SizedBox(height: 4),
          Text('${v.title} with ${first(v.stylist.name)} at ${v.salon.name}, ${dayMonthLong(v.date)}', style: muted()),
          const SizedBox(height: 12),
          Ribbon([Piece(v.start, v.end, Kind.mine, label: 'You')], hours: true, height: 44, range: rangeFor([Span(v.start, v.end)])),
          const SizedBox(height: 14),
          Row(spacing: 8, children: [
            if (v.canChange) Expanded(child: Btn('Move it', () { push(context, MoveScreen(v.ref)); }, wide: true, height: 44)),
            Expanded(child: Btn('Directions', () => directions(v.salon), kind: Tone.line, wide: true, height: 44)),
          ]),
        ]),
      ),
    ]),
  );
}

class _Due extends StatelessWidget {
  const _Due(this.v);
  final Visit v;
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(18),
    decoration: BoxDecoration(color: C.warn, borderRadius: BorderRadius.circular(14)),
    child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text('Pay ${money(v.deposit?.cents ?? v.depositCents)} to keep this time', style: strong(17, C.warnInk)),
      Text('${v.title} at ${v.salon.name}, ${longDay(v.date)} at ${clock(v.start)}.${v.heldUntil == null ? '' : ' Held until ${clock(v.heldUntil!)}.'}', style: plain(15, C.warnInk)),
      const SizedBox(height: 14),
      Row(spacing: 8, children: [Expanded(child: Btn(v.inFull ? 'Pay now' : 'Pay the deposit', () async { push(context, VisitScreen(v.ref)); await pay(context, v); }, wide: true)), Btn('Let it go', () async { await App.read(context).act('drop', {'ref': v.ref}); }, kind: Tone.ghost)]),
    ]),
  );
}

class _Wait extends StatelessWidget {
  const _Wait(this.w);
  final Waiting w;
  @override
  Widget build(BuildContext context) => CardBox(
    pad: 18,
    child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Row(children: [Expanded(child: Text('Waiting for a gap', style: strong(17))), TextLink('Leave the list', () async {
        if (!await sure(context, title: 'Leave the waitlist?', text: 'You’ll lose your place for ${lower(w.service)} at ${w.salon.name}.', yes: 'Leave the list', no: 'Keep my place') || !context.mounted) return;
        try { await App.read(context).act('waitlist-leave', {'id': w.id}); } on Problem catch (e) { if (context.mounted) say(context, e.message); }
      })]),
      Text('${w.service} at ${w.salon.name}, ${weekdayName(w.date)} ${dayMonthLong(w.date)}, ${clock(w.from)} to ${clock(w.to)}', style: muted()),
      const SizedBox(height: 12),
      Ribbon([Piece(w.from, w.to, Kind.wait)], height: 36, range: rangeFor([Span(w.from, w.to)])),
    ]),
  );
}

/// The moment after booking.
class BookedScreen extends StatelessWidget {
  const BookedScreen(this.id, {super.key});
  final String id;
  @override
  Widget build(BuildContext context) => Load('booking', query: {'ref': id}, make: Visit.from, frame: 'Bookings', builder: (context, v, _) => Booked(v));
}

class Booked extends StatelessWidget {
  const Booked(this.v, {super.key});
  final Visit v;
  @override
  Widget build(BuildContext context) => Scaffold(
    body: AnnotatedRegion(
      value: lightStatus,
      child: SingleChildScrollView(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          SizedBox(height: 256, child: Pic(v.salon.photo)),
          Padding(
            padding: EdgeInsets.fromLTRB(20, 28, 20, 20 + MediaQuery.paddingOf(context).bottom),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Semantics(header: true, liveRegion: true, child: Text('${weekdayName(v.date)} at ${clock(v.start)}.\n${v.status == 'pending' ? 'We’ve asked the salon.' : 'The chair’s yours.'}', style: heading(36))),
              const SizedBox(height: 18),
              Ribbon([Piece(v.start, v.end, Kind.mine, label: 'You')], hours: true, height: 44, range: rangeFor([Span(v.start, v.end)])),
              const SizedBox(height: 18),
              Facts([('With', v.stylist.name), ('Where', v.salon.address), v.paidCents > 0 ? ('Paid', v.inFull ? '${money(v.paidCents)}, nothing on the day' : '${money(v.paidCents)}, then ${money(v.totalCents - v.paidCents)} there') : ('To pay', '${money(v.totalCents)} at the salon'), ('Reference', v.ref)]),
              if (v.status == 'pending') const Note(text: 'The salon confirms each booking, usually the same day. We’ll email you, and it shows here.') else if (v.salon.about.isNotEmpty) Note(text: v.salon.about),
              const SizedBox(height: 18),
              Btn.big('Add to calendar', () => toCalendar(context, v), icon: 'cal'),
              const SizedBox(height: 10),
              Btn.big('See my bookings', () => home(context, tab: 3), kind: Tone.ghost),
            ]),
          ),
        ]),
      ),
    ),
  );
}

Future<void> toCalendar(BuildContext context, Visit v) async {
  var ok = false, opened = false;
  try {
    ok = await Add2Calendar.addEvent2Cal(Event(title: '${v.title} at ${v.salon.name}', description: 'With ${v.stylist.name}. Reference ${v.ref}.', location: '${v.salon.name}, ${v.salon.address}', startDate: v.startsAt.toLocal(), endDate: v.endsAt.toLocal()));
    opened = true;
  } catch (_) {}
  if (ok || !context.mounted) return;
  // An iPhone also answers no when someone closes the calendar without saving.
  say(context, opened && defaultTargetPlatform == TargetPlatform.iOS ? 'Not added to your calendar.' : 'We couldn’t open a calendar on this phone.');
}

/// One visit. While its deposit is unpaid this keeps asking, so it changes by itself when the money arrives.
class VisitScreen extends StatelessWidget {
  const VisitScreen(this.id, {super.key, this.fresh = false});
  final String id;

  /// Came straight from paying, so the first good news gets the full celebration.
  final bool fresh;
  @override
  Widget build(BuildContext context) => Load(
    'booking',
    query: {'ref': id},
    every: Duration(seconds: fresh ? 5 : 20),
    make: Visit.from,
    frame: 'My bookings',
    builder: (context, v, again) {
      if (fresh && const ['confirmed', 'pending'].contains(v.status)) return Booked(v);
      final unpaid = v.status == 'unpaid', done = v.status == 'done';
      return Sheet(
        bar: 'My bookings',
        gap: 16,
        foot: unpaid ? Foot([Btn.big('Pay ${money(v.deposit?.cents ?? v.depositCents)} now', () => pay(context, v))]) : done && !v.reviewed ? Foot([Btn.big('Leave a review', () { push(context, ReviewScreen(v)); })]) : v.canTip ? Foot([Btn.big('Tip ${first(v.stylist.name)}', () { push(context, TipScreen(v)); })]) : null,
        children: [
          Align(alignment: Alignment.centerLeft, child: Tag.status(v.status)),
          Semantics(header: true, child: Text('${weekdayName(v.date)}, ${clock(v.start)}', style: heading(34))),
          Text('${longDay(v.date)}, ${clock(v.start)} to ${clock(v.end)}', style: muted(16)),
          if (unpaid) Note(color: C.warn, ink: C.warnInk, title: 'Not booked yet', text: '${v.inFull ? 'Pay' : 'Pay the deposit'} to keep this time.${v.heldUntil == null ? '' : ' It’s held for you until ${clock(v.heldUntil!)}.'}'),
          if (v.deposit case final p? when !unpaid && (p.back > 0 || v.status == 'cancelled' && p.held > 0)) Note(text: _moneyWords(p)),
          Ribbon([Piece(v.start, v.end, unpaid ? Kind.wait : Kind.mine, label: 'You')], hours: true, height: 44, range: rangeFor([Span(v.start, v.end)])),
          CardBox(child: Row(children: [Avatar(v.stylist.name, v.stylist.photo, size: 48), const SizedBox(width: 12), Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(v.stylist.name, style: strong()), Text(v.salon.name, style: muted(14)), Text(v.salon.address, style: muted(14))]))])),
          Wrap(spacing: 8, runSpacing: 8, children: [
            if (v.canChange) Btn('Move it', () { push(context, MoveScreen(v.ref)); }),
            Btn('Message', () => openChat(context, v.salon.slug), icon: 'chat', kind: Tone.line),
            if (!done) Btn('Directions', () => directions(v.salon), icon: 'pin', kind: Tone.line),
            if (v.upcoming && !unpaid) Btn('Add to calendar', () => toCalendar(context, v), icon: 'cal', kind: Tone.line),
            if (v.salon.phone.isNotEmpty) Btn('Call', () => launchUrl(Uri(scheme: 'tel', path: v.salon.phone.replaceAll(' ', ''))), icon: 'phone', kind: Tone.line),
            if (!v.upcoming && !unpaid) Btn('Book again', () { push(context, ServicesScreen(v.salon.slug, picked: v.serviceIds)); }, kind: Tone.line),
          ]),
          CardBox(child: Column(children: [
            for (final l in v.lines) Amount(l.name, money(l.cents)),
            Amount('Total', money(v.totalCents), bold: true),
            if (v.paidCents > 0) ...[Amount(v.inFull ? 'Paid online' : 'Deposit paid', money(v.paidCents)), if (!done && const ['pending', 'confirmed', 'arrived'].contains(v.status)) Amount('At the salon', money(v.totalCents - v.paidCents))],
            if (v.tipCents > 0) Amount('Your tip', money(v.tipCents)),
          ])),
          if (v.note.isNotEmpty) Note(title: 'Your note', text: v.note),
          Text('Reference ${v.ref}', style: muted(14)),
          if (unpaid) Btn('Let this time go', () async { final nav = Navigator.of(context); await App.read(context).act('drop', {'ref': v.ref}); nav.popUntil((r) => r.isFirst); }, kind: Tone.ghost),
          if (v.canChange && !unpaid)
            Btn('Cancel this visit', () async {
              final nav = Navigator.of(context), s = App.read(context);
              if (!await sure(context, title: 'Cancel this visit?', text: v.paidCents > 0 ? 'Your ${money(v.paidCents)} goes back to your card, and the time opens up for someone else.' : 'The time opens up for someone else.', yes: 'Cancel it', no: 'Keep it')) return;
              await s.act('cancel', {'ref': v.ref});
              s.tab.value = 3;
              nav.popUntil((r) => r.isFirst);
            }, kind: Tone.ghost),
          if (v.upcoming && !v.canChange && !unpaid) Text('It’s too close to change here. Call ${v.salon.name} on ${v.salon.phone}.', style: muted(16)),
        ],
      );
    },
  );
}

class MoveScreen extends StatefulWidget {
  const MoveScreen(this.id, {super.key});
  final String id;
  @override
  State<MoveScreen> createState() => _MoveScreenState();
}

class _MoveScreenState extends State<MoveScreen> {
  String? _from, _date;
  int? _at;
  bool _all = false;
  @override
  Widget build(BuildContext context) => Load(
    'move',
    query: {'ref': widget.id, 'date': _from},
    frame: 'My bookings',
    make: (j) => (visit: Visit.from(j['visit']), first: j['first'] as String, last: j['last'] as String, days: listOf(j['days'], Choice.from)),
    builder: (context, d, _) {
      final v = d.visit, minutes = v.end - v.start;
      // Opens on the day it's booked for, when there's another time on it.
      bool room(Choice x) => x.chairs.any((c) => c.starts.any((t) => x.date != v.date || t != v.start));
      final day = d.days.where((x) => x.date == _date).firstOrNull ?? d.days.where((x) => x.date == v.date && room(x)).firstOrNull ?? d.days.where(room).firstOrNull ?? d.days.firstOrNull;
      final chair = day?.chairs.firstOrNull;
      final starts = [...?chair?.starts.where((t) => !(day!.date == v.date && t == v.start))];
      final at = starts.contains(_at) ? _at : null;
      final range = rangeFor([Span(v.start, v.end), chair?.hours, ...?chair?.pieces]);
      final shown = _all ? starts : neat(starts, at).take(6).toList();
      return Sheet(
        bar: 'My bookings',
        title: 'Move it to when it suits',
        gap: 14,
        foot: Foot([Btn.big(at == null ? 'Pick a new time' : 'Move to ${weekdayName(day!.date)}, ${clock(at)}', at == null ? null : () async {
          final nav = Navigator.of(context), s = App.read(context);
          await s.act('move', {'ref': v.ref, 'date': day!.date, 'start': at});
          nav.popUntil((r) => r.isFirst);
          s.tab.value = 3;
          nav.push(MaterialPageRoute<void>(builder: (_) => VisitScreen(v.ref)));
        })]),
        children: [
          CardBox(child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text(longDay(v.date), style: strong()),
            const SizedBox(height: 8),
            Ribbon([Piece(v.start, v.end, Kind.wait, label: 'Now', say: 'Now booked')], hours: true, height: 36, range: range),
            if (day != null) ...[
              const SizedBox(height: 14),
              Text(longDay(day.date), style: strong()),
              const SizedBox(height: 8),
              Ribbon([for (final p in chair?.pieces ?? const <Span>[]) Piece.span(p, Kind.pale), if (at != null) Piece(at, at + minutes, Kind.mine, label: 'New', say: 'New time')], height: 36, range: range),
            ],
          ])),
          Strip([DayStrip(days: [for (final x in d.days) x.date], date: day?.date ?? d.first, first: d.first, last: d.last, onPick: (x) => setState(() { _date = x; _at = null; _all = false; if (!d.days.any((y) => y.date == x)) _from = x; }))]),
          if (starts.isEmpty) Text('Nothing long enough is open with ${first(v.stylist.name)} that day. Try another.', style: muted(16)),
          for (final t in shown) Choose(on: t == at, title: longDay(day!.date), sub: '${first(v.stylist.name)}, done by ${clock(t + minutes)}', right: clock(t), onTap: () => setState(() => _at = t)),
          if (starts.length > shown.length) Align(alignment: Alignment.centerLeft, child: TextLink('More times', () => setState(() => _all = true))),
          if (v.paidCents > 0) Text('The ${money(v.paidCents)} you paid moves with you.', style: muted()),
        ],
      );
    },
  );
}

class ReviewScreen extends StatefulWidget {
  const ReviewScreen(this.v, {super.key});
  final Visit v;
  @override
  State<ReviewScreen> createState() => _ReviewScreenState();
}

class _ReviewScreenState extends State<ReviewScreen> {
  int _stars = 0;
  final _tags = <String>{};
  final _body = TextEditingController(), _other = TextEditingController();
  Uint8List? _photo;
  String _tip = '0';
  @override
  void dispose() { _body.dispose(); _other.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) {
    final v = widget.v, tags = App.read(context).config?.reviewTags, tip = double.tryParse(_tip == 'other' ? _other.text.trim() : _tip) ?? 0;
    return Load(
      'config',
      make: Config.from,
      frame: 'Not now',
      builder: (context, c, _) => Sheet(
        bar: 'Not now',
        foot: Foot([Btn.big(tip > 0 ? 'Post review and tip ${money((tip * 100).round())}' : 'Post review', _stars == 0 ? null : () async {
          final s = App.read(context), nav = Navigator.of(context), bar = ScaffoldMessenger.of(context);
          final out = await s.act('review', {'ref': v.ref, 'rating': _stars, 'body': _body.text, 'tags': _tags.toList(), 'tip': _tip, 'tipOther': _other.text.trim()}, photo: _photo);
          s.refreshMe().ignore();
          nav.pop();
          final pay = out['to'] as String?;
          tell(bar, pay == null ? '${out['ok']}' : 'Your review is up. Finish the tip on Stripe’s page.');
          if (pay != null) await launchUrl(Uri.parse(pay), mode: LaunchMode.inAppBrowserView);
        })]),
        children: [
          Row(children: [
            Photo(v.stylist.photo ?? v.salon.photo, size: 92, height: 116),
            const SizedBox(width: 16),
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text('How was it with ${first(v.stylist.name)}?', style: heading(30)), const SizedBox(height: 6), Text('${v.title}, ${dayMonthLong(v.date)}', style: muted())])),
          ]),
          Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
            for (var i = 1; i <= 5; i++) RoundButton('star', plural(i, 'star'), () => setState(() => _stars = i), size: 56, mark: 32, fill: i <= _stars, color: i <= _stars ? C.open : C.edge),
          ]),
          Text('What stood out?', style: strong()),
          Wrap(spacing: 8, runSpacing: 8, children: [for (final t in tags ?? c.reviewTags) Pill(t, on: _tags.contains(t), onTap: () => setState(() => _tags.remove(t) || _tags.add(t)))]),
          Field('In your words', _body, lines: 4, max: 1000, hint: 'What would you tell a friend?'),
          PhotoSlot(_photo, (x) => setState(() => _photo = x)),
          Text('Shows on ${v.salon.name}’s page with your first name.', style: muted(14)),
          if (v.canTip) TipPick(who: first(v.stylist.name), tip: _tip, other: _other, onChanged: (t) => setState(() => _tip = t)),
        ],
      ),
    );
  }
}

String _moneyWords(Deposit p) => [
  if (p.held > 0) 'The salon kept ${money(p.held)}.',
  if (p.back > 0) p.status == 'refunded' ? '${money(p.back)} has been sent back to your card. Banks can take a few days.' : '${money(p.back)} is being sent back to your card.',
].join(' ');

/// None, $3, $5, or an amount of their own.
class TipPick extends StatelessWidget {
  const TipPick({super.key, required this.who, required this.tip, required this.other, required this.onChanged, this.none = true});
  final String who, tip;
  final TextEditingController other;
  final ValueChanged<String> onChanged;
  final bool none;
  @override
  Widget build(BuildContext context) => Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
    Text('Tip $who', style: strong()),
    const SizedBox(height: 10),
    Wrap(spacing: 8, runSpacing: 8, children: [for (final (v, t) in [if (none) ('0', 'None'), ('3', r'$3'), ('5', r'$5'), ('other', 'Other')]) Pill(t, on: tip == v, onTap: () => onChanged(v))]),
    if (tip == 'other') Padding(padding: const EdgeInsets.only(top: 14), child: Field('Tip in dollars', other, type: const TextInputType.numberWithOptions(decimal: true), max: 6, onChanged: (_) => onChanged('other'))),
    const SizedBox(height: 10),
    Text('By card on Stripe’s page. It goes to the salon, marked for $who.', style: muted(14)),
  ]);
}

/// A tip after the review is already posted.
class TipScreen extends StatefulWidget {
  const TipScreen(this.v, {super.key});
  final Visit v;
  @override
  State<TipScreen> createState() => _TipScreenState();
}

class _TipScreenState extends State<TipScreen> {
  String _tip = '5';
  final _other = TextEditingController();
  @override
  void dispose() { _other.dispose(); super.dispose(); }
  @override
  Widget build(BuildContext context) {
    final who = first(widget.v.stylist.name), tip = double.tryParse(_tip == 'other' ? _other.text.trim() : _tip) ?? 0;
    return Sheet(
      bar: 'Not now',
      title: 'Thank $who',
      foot: Foot([Btn.big(tip > 0 ? 'Tip ${money((tip * 100).round())}' : 'Choose an amount', tip <= 0 ? null : () async {
        final nav = Navigator.of(context);
        final out = await App.read(context).act('tip', {'ref': widget.v.ref, 'tip': _tip, 'tipOther': _other.text.trim()});
        nav.pop();
        await launchUrl(Uri.parse(out['to'] as String), mode: LaunchMode.inAppBrowserView);
      })]),
      children: [Text('${widget.v.title}, ${dayMonthLong(widget.v.date)}', style: muted(16)), TipPick(who: who, tip: _tip, other: _other, none: false, onChanged: (t) => setState(() => _tip = t))],
    );
  }
}
