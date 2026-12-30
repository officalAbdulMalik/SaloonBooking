import 'package:material_ui/material_ui.dart';

import '../format.dart';
import '../models.dart';
import '../theme.dart';
import '../widgets/icons.dart';
import '../widgets/ribbon.dart';
import '../widgets/ui.dart';
import 'alerts.dart';
import 'bookings.dart';
import 'find.dart';
import 'looks.dart';
import 'salon.dart';
import 'welcome.dart';

class _Home {
  _Home.from(Json j) : next = j['next'] == null ? null : Visit.from(j['next']), date = j['date'], service = j['service'], open = listOf(j['open'], Found.from), alerts = j['alerts'];
  final Visit? next;
  final String date, service;
  final List<Found> open;
  final int alerts;
}

class HomeScreen extends StatelessWidget {
  const HomeScreen({super.key});
  @override
  Widget build(BuildContext context) {
    final s = App.of(context), me = s.me;
    return Load(
      'home',
      make: _Home.from,
      builder: (context, d, again) => FutureBuilder(
        future: s.loadConfig(),
        builder: (context, config) => Body(
          onRefresh: again,
          top: 20,
          [
            Row(children: [
              if (me != null) ...[Avatar(me.name.isEmpty ? me.email : me.name, me.photo, size: 46), const SizedBox(width: 12)],
              Expanded(child: Semantics(header: true, child: Text(me == null || me.name.isEmpty ? 'Hello' : 'Hello, ${first(me.name)}', style: heading(26), maxLines: 1, overflow: TextOverflow.ellipsis))),
              if (s.signedIn) Badge(isLabelVisible: d.alerts > 0, smallSize: 10, backgroundColor: C.open, alignment: const Alignment(.5, -.5), child: RoundButton('bell', d.alerts > 0 ? 'Notifications, ${d.alerts} new' : 'Notifications', () => push(context, const AlertsScreen()))) else Btn('Sign in', () { push(context, const SignInScreen()); }, kind: Tone.line),
            ]),
            CardBox(onTap: () => s.tab.value = 1, edge: C.edge, child: Row(children: [const Ico('search', color: C.open), const SizedBox(width: 10), Expanded(child: Text('When are you free?', style: muted(16)))])),
            if (d.next case final v?) _Next(v),
            Head('Open ${_when(d.date, config.data?.today)}', link: 'See all', onTap: () => s.tab.value = 1),
            if (d.open.isEmpty) Text('Nothing open in the next few days. Check back soon.', style: muted(16)),
            if (d.open.isNotEmpty) Strip(gap: 12, [for (final f in d.open) _OpenCard(f, d.date, d.service)]),
            Head('Looks to try', link: 'More looks', onTap: () => s.tab.value = 2),
            if (config.data case final c?)
              Strip(gap: 12, [for (final l in c.looks) SizedBox(width: 112, child: LookTile(l, height: 146))]),
          ],
        ),
      ),
    );
  }

  String _when(String date, String? today) => date == today ? 'today' : today != null && date == addDays(today, 1) ? 'tomorrow' : 'on ${weekdayName(date)}';
}

class _Next extends StatelessWidget {
  const _Next(this.v);
  final Visit v;
  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    child: Material(
      color: C.ink,
      borderRadius: BorderRadius.circular(16),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => push(context, VisitScreen(v.ref)),
        child: Column(children: [
          SizedBox(height: 132, child: Pic(v.salon.photo)),
          Padding(
            padding: const EdgeInsets.fromLTRB(18, 18, 18, 20),
            child: Column(children: [
              Row(children: [
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text('${weekdayName(v.date)}, ${clock(v.start)}', style: heading(26, color: Colors.white)), const SizedBox(height: 4), Text('${v.title} with ${first(v.stylist.name)}', style: plain(15, C.onInk))])),
                const SizedBox(width: 10),
                Avatar(v.stylist.name, v.stylist.photo),
              ]),
              const SizedBox(height: 12),
              Ribbon([Piece(v.start, v.end, Kind.you, label: 'You')], height: 30, dark: true, range: rangeFor([Span(v.start, v.end)])),
            ]),
          ),
        ]),
      ),
    ),
  );
}

class _OpenCard extends StatelessWidget {
  const _OpenCard(this.f, this.date, this.service);
  final Found f;
  final String date, service;
  @override
  Widget build(BuildContext context) => SizedBox(
    width: 244,
    child: CardBox(
      pad: 0,
      onTap: () => push(context, SalonScreen(f.slug)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        SizedBox(height: 124, child: Pic(f.photo)),
        Padding(
          padding: const EdgeInsets.all(14),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Row(children: [Expanded(child: Text(f.name, maxLines: 1, overflow: TextOverflow.ellipsis, style: strong())), const SizedBox(width: 8), Text(f.area, style: muted(14))]),
            const SizedBox(height: 10),
            Ribbon(openPieces(context, f, date), height: 30),
            const SizedBox(height: 10),
            Text('$service from ${money(f.cents)}', style: muted(14)),
          ]),
        ),
      ]),
    ),
  );
}
