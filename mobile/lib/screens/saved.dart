import 'package:material_ui/material_ui.dart';

import '../format.dart';
import '../models.dart';
import '../theme.dart';
import '../widgets/ribbon.dart';
import '../widgets/ui.dart';
import 'looks.dart';
import 'salon.dart';
import 'services.dart';
import 'welcome.dart';

/// Keeps or lets go of a salon or a look. Changes at once, and changes back if the server says no.
class SaveHeart extends StatefulWidget {
  const SaveHeart({super.key, required this.kind, required this.id, required this.on, this.bg = Colors.white});
  final String kind, id;
  final bool on;
  final Color bg;
  @override
  State<SaveHeart> createState() => _SaveHeartState();
}

class _SaveHeartState extends State<SaveHeart> {
  late bool _on = widget.on;
  bool _busy = false;
  @override
  void didUpdateWidget(SaveHeart old) {
    super.didUpdateWidget(old);
    if (!_busy) _on = widget.on;
  }

  Future<void> _tap() async {
    if (_busy || !await needSignIn(context) || !mounted) return;
    final s = App.read(context);
    _busy = true;
    setState(() => _on = !_on);
    try {
      await s.act('save', {'kind': widget.kind, 'key': widget.id});
      await s.refreshMe();
    } catch (e) {
      if (mounted) { setState(() => _on = !_on); say(context, '$e'); }
    } finally {
      _busy = false;
    }
  }

  @override
  Widget build(BuildContext context) => RoundButton('heart', _on ? 'Saved, tap to remove' : 'Save', _tap, fill: _on, color: _on ? C.open : C.ink, bg: widget.bg);
}

class _Kept {
  _Kept.from(Json j) : place = Place.from(j), next = j['next'] == null ? null : OpenDay.from(j['next']);
  final Place place;
  final OpenDay? next;
}

class SavedScreen extends StatelessWidget {
  const SavedScreen({super.key});
  @override
  Widget build(BuildContext context) => Load(
    'saved',
    frame: 'Saved',
    make: (j) => (looks: listOf(j['looks'], Look.from), salons: listOf(j['salons'], _Kept.from)),
    builder: (context, d, _) => Sheet(
      bar: 'Back',
      title: 'Saved',
      tabs: const Tabs(4),
      children: [
        Head('Looks', link: 'Browse looks', onTap: () => home(context, tab: 2)),
        if (d.looks.isEmpty) Text('Tap the heart on a look to keep it here.', style: muted(16)) else Strip(gap: 12, [for (final l in d.looks) SizedBox(width: 140, child: LookTile(l, height: 186))]),
        const Head('Salons'),
        if (d.salons.isEmpty) Text('Tap the heart on a salon’s page to keep it here.', style: muted(16)),
        for (final k in d.salons)
          CardBox(
            pad: 14,
            onTap: () => push(context, SalonScreen(k.place.slug)),
            child: Column(children: [
              Row(children: [
                Photo(k.place.photo),
                const SizedBox(width: 12),
                Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(k.place.name, style: strong(17)), Text(k.next == null ? 'Nothing open this week' : 'Next open ${weekdayName(k.next!.date)}, ${clock(k.next!.pieces.first.start)}', style: muted(14))])),
                SaveHeart(key: ValueKey(k.place.slug), kind: 'salon', id: k.place.slug, on: true, bg: C.pale),
              ]),
              const SizedBox(height: 12),
              Ribbon(height: 34, range: rangeFor(k.next?.pieces ?? const []), [for (final p in k.next?.pieces ?? const <Span>[]) Piece.span(p, Kind.open, label: clock(p.start), onTap: () => push(context, ServicesScreen(k.place.slug, date: k.next!.date)))]),
            ]),
          ),
      ],
    ),
  );
}
