import 'package:material_ui/material_ui.dart';

import '../format.dart';
import '../models.dart';
import '../theme.dart';
import '../widgets/ribbon.dart';
import '../widgets/ui.dart';
import 'book.dart';
import 'salon.dart';
import 'saved.dart';
import 'welcome.dart';

/// A look's photo with its name underneath.
class LookTile extends StatelessWidget {
  const LookTile(this.look, {super.key, required this.height, this.sub});
  final Look look;
  final double height;
  final String? sub;
  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: Semantics(
      button: true,
      child: InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: () => push(context, LookScreen(look.key)),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          ClipRRect(borderRadius: BorderRadius.circular(12), child: SizedBox(height: height, child: Pic(look.photo, pos: look.pos))),
          const SizedBox(height: 8),
          Text(look.name, style: strong(sub == null ? 15 : 16)),
          if (sub != null) Text(sub!, style: muted(14)),
        ]),
      ),
    ),
  );
}

class LooksScreen extends StatefulWidget {
  const LooksScreen({super.key});
  @override
  State<LooksScreen> createState() => _LooksScreenState();
}

class _LooksScreenState extends State<LooksScreen> {
  String _group = 'All';
  static const _tall = [230.0, 180.0, 190.0, 240.0, 210.0, 180.0];
  @override
  Widget build(BuildContext context) => Load(
    'config',
    make: Config.from,
    builder: (context, c, again) {
      final looks = c.looks.where((l) => _group == 'All' || l.group == _group).toList();
      Widget column(int from) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, spacing: 18, children: [for (var i = from; i < looks.length; i += 2) LookTile(looks[i], height: _tall[i % 6], sub: 'About ${length(looks[i].minutes)}')]);
      return Body(onRefresh: again, top: 20, [
        Row(children: [
          Expanded(child: Semantics(header: true, child: Text('Point at a look', style: heading(32)))),
          RoundButton('heart', 'Saved looks', () async { if (await needSignIn(context) && context.mounted) push(context, const SavedScreen()); }),
        ]),
        Strip([for (final g in ['All', ...c.lookGroups]) Pill(g, on: g == _group, onTap: () => setState(() => _group = g))]),
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [Expanded(child: column(0)), const SizedBox(width: 14), Expanded(child: Padding(padding: const EdgeInsets.only(top: 34), child: column(1)))]),
      ]);
    },
  );
}

class _One {
  _One.from(Json j) : look = Look.from(j['look']), saved = j['saved'], date = j['date'], found = listOf(j['found'], Found.from), parts = listOf(j['parts'], Part.from);
  final Look look;
  final bool saved;
  final String date;
  final List<Found> found;
  final List<Part> parts;
}

class LookScreen extends StatelessWidget {
  const LookScreen(this.id, {super.key});
  final String id;
  @override
  Widget build(BuildContext context) => Load(
    'look',
    query: {'key': id},
    make: _One.from,
    frame: 'Looks',
    builder: (context, d, _) => Cover(
      photo: d.look.photo,
      pos: d.look.pos,
      height: 380,
      actions: [SaveHeart(kind: 'look', id: d.look.key, on: d.saved)],
      foot: Foot([Btn.big('Find a time for this', () { App.read(context).wanted.value = d.look.service; home(context, tab: 1); })]),
      children: [
        Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(d.look.name, style: heading(36)), const SizedBox(height: 8), Text(d.look.about, style: muted(16))]),
        if (d.parts.isNotEmpty) PartsBar(d.parts),
        const Head('Who does it'),
        if (d.found.isEmpty) Text('No salon offers this yet. Try another look, or check back soon.', style: muted(16)),
        Column(children: [
          for (final f in d.found)
            InkWell(
              onTap: () => push(context, TimesScreen(f.slug, [f.serviceId], date: d.date)),
              child: Container(
                padding: const EdgeInsets.symmetric(vertical: 10),
                decoration: const BoxDecoration(border: Border(top: BorderSide(color: C.line))),
                child: Row(children: [
                  Photo(f.photo, size: 48),
                  const SizedBox(width: 12),
                  Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(f.name, style: strong()), Text(f.starts.isEmpty ? 'No room that day' : '${longDay(d.date)}, ${clock(f.starts.first)}', style: muted(14))])),
                  Text(money(f.cents), style: strong()),
                ]),
              ),
            ),
        ]),
      ],
    ),
  );
}

/// The steps of a visit side by side, each as wide as it is long.
class PartsBar extends StatelessWidget {
  const PartsBar(this.parts, {super.key});
  final List<Part> parts;
  @override
  Widget build(BuildContext context) => SizedBox(
    height: 62,
    child: Row(
      spacing: 3,
      children: [
        for (final p in parts)
          Expanded(
            flex: p.minutes + 25,
            child: CustomPaint(
              foregroundPainter: p.developing ? const DashedBorder(C.ink, 12) : null,
              child: Container(
                padding: const EdgeInsets.all(9),
                decoration: BoxDecoration(color: p.developing ? C.sand : C.ink, borderRadius: BorderRadius.circular(12)),
                child: Text('${p.developing ? 'Develop' : p.label}\n${length(p.minutes)}', maxLines: 3, overflow: TextOverflow.ellipsis, textScaler: TextScaler.noScaling, style: strong(13, p.developing ? C.ink : Colors.white).copyWith(height: 1.15)),
              ),
            ),
          ),
      ],
    ),
  );
}
