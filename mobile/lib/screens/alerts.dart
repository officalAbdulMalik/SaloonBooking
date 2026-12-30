import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../format.dart';
import '../models.dart';
import '../theme.dart';
import '../widgets/icons.dart';
import '../widgets/ui.dart';
import 'bookings.dart';
import 'chat.dart';
import 'services.dart';
import 'welcome.dart';
import 'work.dart';

/// Opens the app's own screen for an address on the website.
Future<void> openPath(BuildContext context, String path) async {
  final u = Uri.parse(path), p = u.pathSegments, s = App.read(context), nav = Navigator.of(context);
  void go(Widget w) => nav.push(MaterialPageRoute<void>(builder: (_) => w));
  switch (p) {
    case ['bookings', final ref]: go(VisitScreen(ref));
    case ['bookings']: home(context, tab: 3);
    case ['messages', final id]: go(ChatScreen(id));
    case ['salons', final slug, ...]: go(ServicesScreen(slug, picked: (u.queryParameters['services'] ?? '').split(',').where((x) => x.isNotEmpty).toList()));
    case ['invite'] || ['sign-in']: go(const JoinScreen());
    case ['panel', ...]:
      if (s.me?.work == null) return;
      await s.goTo(work: true);
      final id = u.queryParameters['id'], sel = u.queryParameters['sel'];
      if (p.last == 'messages' && id != null) go(ChatScreen(id, side: 'salon'));
      if (sel != null) go(ClientScreen(visit: sel));
      if (id == null && sel == null && nav.mounted) nav.popUntil((r) => r.isFirst);
  }
}

/// A gap held for this person, with the time running out.
class OfferCard extends StatefulWidget {
  const OfferCard(this.w, {super.key});
  final Waiting w;
  @override
  State<OfferCard> createState() => _OfferCardState();
}

class _OfferCardState extends State<OfferCard> {
  late final Timer _tick = Timer.periodic(const Duration(seconds: 1), (_) => setState(() {}));
  late final _whole = widget.w.offer!.until.difference(DateTime.now()).inSeconds;
  @override
  void initState() { super.initState(); _tick; _whole; }
  @override
  void dispose() { _tick.cancel(); super.dispose(); }

  Future<void> _answer(bool yes) async {
    final s = App.read(context), nav = Navigator.of(context);
    final out = await s.act('waitlist-answer', {'id': widget.w.id, 'take': yes ? 'yes' : 'no'});
    final p = Uri.parse(out['to'] ?? '/bookings').pathSegments;
    if (yes && p.length == 2) {
      s.tab.value = 3;
      nav.popUntil((r) => r.isFirst);
      nav.push(MaterialPageRoute<void>(builder: (_) => BookedScreen(p.last)));
    }
  }

  @override
  Widget build(BuildContext context) {
    final w = widget.w, o = w.offer!;
    final left = o.until.difference(DateTime.now()).inSeconds, gone = left <= 0;
    return InkBox(
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [Photo(w.salon.photo, size: 56), const SizedBox(width: 14), Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(w.salon.name, style: strong(18, Colors.white)), Text('${w.service}, ${longDay(w.date)}', style: plain(15, C.onInk))]))]),
        const SizedBox(height: 16),
        Row(crossAxisAlignment: CrossAxisAlignment.end, children: [Expanded(child: Text('${clock(o.start)} to ${clock(o.start + w.minutes)}', style: heading(34, color: Colors.white))), Text(money(w.cents), style: strong(18, Colors.white))]),
        const SizedBox(height: 16),
        ClipRRect(borderRadius: BorderRadius.circular(4), child: LinearProgressIndicator(value: _whole <= 0 ? 0 : (left / (_whole > 600 ? _whole : 600)).clamp(0, 1), minHeight: 8, color: C.mint, backgroundColor: const Color(0x33FFFFFF))),
        const SizedBox(height: 8),
        Text(gone ? 'This one has gone to the next person.' : left >= 60 ? 'Held for you for ${plural((left / 60).ceil(), 'more minute')}' : 'Held for you for less than a minute', style: plain(15, C.onInk)),
        if (!gone) ...[const SizedBox(height: 16), Row(spacing: 10, children: [Expanded(child: Btn('Take it', () => _answer(true), kind: Tone.white, wide: true)), Expanded(child: Btn('Pass', () => _answer(false), kind: Tone.outline, wide: true))])],
      ]),
    );
  }
}

class AlertsScreen extends StatelessWidget {
  const AlertsScreen({super.key});
  @override
  Widget build(BuildContext context) => Load(
    'alerts',
    every: const Duration(seconds: 30),
    frame: 'Home',
    make: (j) => (offers: listOf(j['offers'], Waiting.from), unread: j['unread'] as int, items: _news(j['items'])),
    builder: (context, d, _) => Sheet(
      bar: 'Home',
      title: d.offers.isEmpty ? 'Notifications' : 'A gap opened up',
      tabs: const Tabs(0),
      children: [
        for (final w in d.offers) OfferCard(w, key: ValueKey('${w.id}${w.offer!.start}')),
        Head(d.offers.isEmpty ? 'Latest' : 'Earlier', link: d.unread > 0 ? '${d.unread} unread' : 'Messages', onTap: () => push(context, const ChatsScreen())),
        if (d.items.isEmpty) Text('Nothing yet. Confirmations, messages and openings show up here.', style: muted(16)),
        Column(children: [for (final i in d.items) _Row(i)]),
      ],
    ),
  );
}

typedef _News = ({String kind, String title, String body, String path, DateTime at});
List<_News> _news(dynamic list) => listOf<_News>(list, (i) => (kind: i['kind'], title: i['title'], body: i['body'], path: i['path'], at: DateTime.parse(i['at'])));

/// The bell on the salon side: bookings, moves, cancellations and messages.
class WorkAlertsScreen extends StatelessWidget {
  const WorkAlertsScreen({super.key});
  @override
  Widget build(BuildContext context) => Load(
    'staff/alerts',
    every: const Duration(seconds: 30),
    frame: 'My day',
    make: (j) => _news(j['items']),
    builder: (context, list, _) => Sheet(
      bar: 'My day',
      title: 'Notifications',
      tabs: const WorkTabs(0),
      children: [if (list.isEmpty) Text('Nothing yet. New bookings, moves and cancellations show up here.', style: muted(16)) else Column(children: [for (final i in list) _Row(i)])],
    ),
  );
}

class _Row extends StatelessWidget {
  const _Row(this.i);
  final _News i;
  @override
  Widget build(BuildContext context) => InkWell(
              onTap: () => openPath(context, i.path),
              child: Container(
                padding: const EdgeInsets.symmetric(vertical: 14),
                decoration: const BoxDecoration(border: Border(top: BorderSide(color: C.line))),
                child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  CircleAvatar(radius: 22, backgroundColor: switch (i.kind) { 'review' => C.sand, 'trim' || 'cancelled' => C.quiet, _ => C.pale }, child: Ico(switch (i.kind) { 'chat' => 'chat', 'cancelled' => 'x', 'moved' => 'cal', 'review' => 'star', 'trim' => 'cut', 'invite' => 'users', 'live' => 'store', _ => 'check' })),
                  const SizedBox(width: 14),
                  Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(i.title, style: strong()), if (i.body.isNotEmpty) Text(i.body, maxLines: 2, overflow: TextOverflow.ellipsis, style: muted())])),
                  const SizedBox(width: 8),
                  Text(ago(i.at), style: muted(14)),
                ]),
              ),
  );
}
