import 'package:material_ui/material_ui.dart';

import '../format.dart';
import '../models.dart';
import '../theme.dart';
import '../widgets/icons.dart';
import '../widgets/ribbon.dart';
import '../widgets/ui.dart';
import 'chat.dart';
import 'saved.dart';
import 'services.dart';

class _Salon {
  _Salon.from(Json j)
    : place = Place.from(j['salon']), gallery = List<String>.from(j['salon']['gallery']), rating = (j['rating']?['score'] as num?)?.toDouble(), count = j['rating']?['count'] ?? 0, saved = j['saved'],
      chairs = listOf(j['chairs'], Face.from), menu = listOf(j['menu'], MenuItem.from), week = listOf(j['week'], OpenDay.from), hours = [for (final h in j['hours'] as List) Span.maybe(h)], weekday = j['weekday'], now = j['now'],
      reviews = listOf(j['reviews'], (r) => (name: r['name'] as String, title: r['title'] as String, body: r['body'] as String, photo: r['photo'] as String?, rating: r['rating'] as int, at: r['at'] as String));
  final Place place;
  final List<String> gallery;
  final double? rating;
  final int count, weekday, now;
  final bool saved;
  final List<Face> chairs;
  final List<MenuItem> menu;
  final List<OpenDay> week;
  final List<Span?> hours;
  final List<({String name, String title, String body, String? photo, int rating, String at})> reviews;

  String get openNow {
    final h = hours[weekday];
    if (h != null && now < h.start) return 'Opens at ${clock(h.start)}';
    if (h != null && now < h.end) return 'Open until ${clock(h.end)}';
    return 'Closed now';
  }
}

/// A photo with a rounded panel pulled up over it.
class Cover extends StatelessWidget {
  const Cover({super.key, required this.photo, this.pos = 'center center', required this.height, required this.children, this.actions = const [], this.foot});
  final String? photo;
  final String pos;
  final double height;
  final List<Widget> children, actions;
  final Widget? foot;
  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: C.ground,
    bottomNavigationBar: foot,
    body: AnnotatedRegion(
      value: lightStatus,
      child: Column(children: [
        Expanded(
          child: Stack(children: [
            SingleChildScrollView(
              child: Stack(children: [
                SizedBox(height: height, child: Pic(photo, pos: pos)),
                Container(
                  margin: EdgeInsets.only(top: height - 46),
                  width: double.infinity,
                  decoration: const BoxDecoration(color: C.ground, borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
                  child: Padding(padding: const EdgeInsets.fromLTRB(0, 26, 0, 30), child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [for (final (i, c) in children.indexed) Padding(padding: EdgeInsets.only(top: i == 0 ? 0 : 20, left: c is Strip ? 0 : 20, right: c is Strip ? 0 : 20), child: c)])),
                ),
              ]),
            ),
            SafeArea(child: Padding(padding: const EdgeInsets.fromLTRB(20, 12, 20, 0), child: Row(spacing: 8, children: [RoundButton('left', 'Back', () => Navigator.maybePop(context)), const Spacer(), ...actions]))),
          ]),
        ),
      ]),
    ),
  );
}

class SalonScreen extends StatelessWidget {
  const SalonScreen(this.slug, {super.key});
  final String slug;
  static const _week = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  @override
  Widget build(BuildContext context) => Load(
    'salon',
    query: {'slug': slug},
    make: _Salon.from,
    frame: 'Salon',
    builder: (context, d, _) {
      final p = d.place;
      final best = d.week.where((w) => w.pieces.isNotEmpty).firstOrNull;
      final range = rangeFor([...d.hours, for (final w in d.week) ...w.pieces]);
      void book({String? date, List<String> services = const []}) => push(context, ServicesScreen(slug, date: date, picked: services));
      return Cover(
        photo: p.photo,
        height: 250,
        actions: [RoundButton('chat', 'Message', () => openChat(context, slug)), SaveHeart(kind: 'salon', id: slug, on: d.saved)],
        foot: Foot([Btn.big('Book a time', () => book())]),
        children: [
          Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Semantics(header: true, child: Text(p.name, style: heading(34))),
            const SizedBox(height: 8),
            Wrap(spacing: 14, runSpacing: 4, children: [
              if (d.rating != null) MergeSemantics(child: Row(mainAxisSize: MainAxisSize.min, children: [const Ico('star', size: 16, color: C.open), const SizedBox(width: 5), Text(d.rating!.toStringAsFixed(1), style: strong(15)), Text(' (${d.count})', style: muted())])),
              Text(p.address, style: muted()),
              Text(d.openNow, style: muted()),
            ]),
          ]),
          CardBox(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Text(best == null ? 'Nothing open this week' : 'Open on ${weekdayName(best.date)}', style: strong()),
              const SizedBox(height: 10),
              Ribbon(hours: true, range: range, [for (final x in best?.pieces ?? const <Span>[]) Piece.span(x, Kind.open, label: clock(x.start), onTap: () => book(date: best!.date))]),
              for (final w in d.week.where((w) => w != best && w.pieces.isNotEmpty))
                Padding(padding: const EdgeInsets.only(top: 8), child: InkWell(onTap: () => book(date: w.date), child: Row(children: [SizedBox(width: 54, child: Text(shortDay(w.date), style: strong(14))), Expanded(child: Ribbon(height: 24, range: range, [for (final x in w.pieces) Piece.span(x, Kind.open)]))]))),
            ]),
          ),
          const Head('The chairs'),
          Strip(gap: 20, [for (final c in d.chairs) MergeSemantics(child: Column(children: [Avatar(c.name, c.photo, size: 64), const SizedBox(height: 6), Text(first(c.name), style: strong(14))]))]),
          Head('Services', link: 'All services', onTap: () => book()),
          Column(children: [
            for (final m in d.menu.take(4))
              InkWell(
                onTap: () => book(services: [m.id]),
                child: Container(padding: const EdgeInsets.symmetric(vertical: 12), decoration: const BoxDecoration(border: Border(top: BorderSide(color: C.line))), child: Row(children: [Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(m.name, style: strong()), Text(length(m.minutes), style: muted(14))])), Text(money(m.cents), style: strong())])),
              ),
          ]),
          if (d.gallery.isNotEmpty) ...[const Head('Their work'), Strip(gap: 12, [for (final (i, g) in d.gallery.indexed) ClipRRect(borderRadius: BorderRadius.circular(12), child: SizedBox(width: 200, height: 160, child: Pic(g, label: 'Work from ${p.name}, photo ${i + 1}')))])],
          if (d.reviews.isNotEmpty) ...[
            const Head('Reviews'),
            for (final r in d.reviews) MergeSemantics(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text('${r.name}, ${lower(r.title)}', style: strong()), if (r.body.isNotEmpty) ...[const SizedBox(height: 4), Text(r.body, style: plain())], if (r.photo != null) Padding(padding: const EdgeInsets.only(top: 8), child: ClipRRect(borderRadius: BorderRadius.circular(12), child: SizedBox(width: 130, height: 160, child: Pic(r.photo, label: 'Photo from ${r.name}')))), const SizedBox(height: 4), Text('${r.rating} out of 5, ${dayMonthLong(r.at)}', style: muted(14))])),
          ],
          const Head('Hours'),
          CardBox(child: Column(children: [for (final w in const [1, 2, 3, 4, 5, 6, 0]) Amount(_week[w], d.hours[w] == null ? 'Closed' : '${clock(d.hours[w]!.start)} to ${clock(d.hours[w]!.end)}', bold: w == d.weekday)])),
          if (p.about.isNotEmpty) Note(title: 'Good to know', text: p.about),
          Text('Free to move or cancel until ${p.cancelHours} hours before.', style: muted(14)),
        ],
      );
    },
  );
}
