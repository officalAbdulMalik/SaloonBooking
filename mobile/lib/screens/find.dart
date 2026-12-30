import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../format.dart';
import '../models.dart';
import '../theme.dart';
import '../widgets/icons.dart';
import '../widgets/ribbon.dart';
import '../widgets/ui.dart';
import 'book.dart';
import 'salon.dart';

/// A salon's open pieces for one service. Tapping one starts a booking there.
List<Piece> openPieces(BuildContext context, Found f, String date, {Span? window}) => [
  for (final p in f.pieces)
    if (_firstFit(f, p, window) case final at?)
      Piece.span(p, Kind.open, label: clock(at), onTap: () => push(context, TimesScreen(f.slug, [f.serviceId], date: date, start: at)))
    else
      Piece.span(p, Kind.soft),
];
int? _firstFit(Found f, Span piece, Span? w) {
  for (final t in f.starts) {
    if (t >= piece.start && t < piece.end && (w == null || t >= w.start && t + f.minutes <= w.end)) return t;
  }
  return null;
}

class _Results {
  _Results.from(Json j) : service = j['service'], date = j['date'], first = j['first'], last = j['last'], found = listOf(j['found'], Found.from);
  final String service, date, first, last;
  final List<Found> found;
}

class FindScreen extends StatefulWidget {
  const FindScreen({super.key});
  @override
  State<FindScreen> createState() => _FindScreenState();
}

class _FindScreenState extends State<FindScreen> {
  static const _popular = ['Cut and finish', 'Root colour', 'Skin fade', 'Balayage', 'Gel manicure', 'Blow dry'];
  late final Session _s = App.read(context);
  String? _service, _date, _area;
  Span _window = const Span(720, 1080);

  @override
  void initState() {
    super.initState();
    _service = _s.wanted.value;
    _s.wanted.addListener(_asked);
  }

  @override
  void dispose() {
    _s.wanted.removeListener(_asked);
    super.dispose();
  }

  void _asked() {
    if (_s.wanted.value == null) return;
    setState(() { _service = _s.wanted.value; _date = null; });
    _s.wanted.value = null;
  }

  Future<void> _filter(Config c, String service) async {
    final out = await showModalBottomSheet<(String, String?)>(context: context, isScrollControlled: true, backgroundColor: Colors.white, builder: (_) => _Filters(c, service, _area));
    if (out != null) setState(() { _service = out.$1; _area = out.$2; });
  }

  @override
  Widget build(BuildContext context) {
    final me = App.of(context).me;
    return Load(
      'config',
      make: Config.from,
      builder: (context, c, _) => Load(
        'find',
        query: {'service': _service, 'date': _date, 'area': _area},
        make: _Results.from,
        builder: (context, d, again) {
          final service = _service ?? d.service;
          final fits = d.found.where((f) => f.starts.any((t) => t >= _window.start && t + f.minutes <= _window.end)).toList();
          final pills = {service, ..._popular.where(c.services.contains)}.take(6);
          return Body(onRefresh: again, top: 20, gap: 16, [
            Row(children: [const Expanded(child: Align(alignment: Alignment.centerLeft, child: Logo())), if (me != null) Semantics(button: true, label: 'You', child: GestureDetector(onTap: () => _s.tab.value = 4, child: Avatar(me.name, me.photo, size: 40)))]),
            Semantics(header: true, liveRegion: true, child: Text('${plural(fits.length, 'salon has', 'salons have')} room for you', style: heading(28))),
            Strip([
              for (final p in pills) Pill(p, on: p == service, onTap: () => setState(() => _service = p)),
              Pill(_area ?? 'More', on: _area != null, onTap: () => _filter(c, service)),
            ]),
            Row(children: [
              Expanded(
                child: Semantics(
                  button: true,
                  label: 'Change the day',
                  child: InkWell(
                    onTap: () async { final x = await pickDay(context, date: d.date, first: d.first, last: d.last); if (x != null) setState(() => _date = x); },
                    child: ConstrainedBox(constraints: const BoxConstraints(minHeight: 44), child: Row(children: [Flexible(child: Text(longDay(d.date), style: strong(15))), const SizedBox(width: 6), const Ico('down', size: 16)])),
                  ),
                ),
              ),
              Text('Drag either end', style: muted(14)),
            ]),
            WindowSlider(value: _window, onChanged: (v) => setState(() => _window = v)),
            for (final f in fits) _Row(f, d.date, _window),
            if (fits.isEmpty)
              Empty(
                'Nothing fits those hours',
                d.found.isEmpty ? 'No salon ${_area == null ? '' : 'in $_area '}offers ${lower(service)} yet.' : 'Widen the hours, try another day, or open a salon to join its waitlist.',
                action: d.found.isEmpty ? null : Wrap(spacing: 8, runSpacing: 8, children: [
                  Btn('Show the whole day', () => setState(() => _window = wholeDay)),
                  Btn('Next day', () => setState(() => _date = addDays(d.date, 1)), kind: Tone.line),
                  for (final f in d.found.take(3)) Btn(f.name, () { push(context, TimesScreen(f.slug, [f.serviceId], date: d.date)); }, kind: Tone.line),
                ]),
              ),
          ]);
        },
      ),
    );
  }
}

class _Row extends StatelessWidget {
  const _Row(this.f, this.date, this.window);
  final Found f;
  final String date;
  final Span window;
  @override
  Widget build(BuildContext context) => CardBox(
    pad: 14,
    onTap: () => push(context, SalonScreen(f.slug)),
    child: Column(children: [
      Row(children: [
        Photo(f.photo),
        const SizedBox(width: 12),
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(f.name, style: heading(18)), const SizedBox(height: 2), Text(f.area, style: muted(14))])),
        Column(crossAxisAlignment: CrossAxisAlignment.end, children: [Text(money(f.cents), style: strong(17)), if (f.rating != null) Text('${f.rating!.toStringAsFixed(1)} stars', style: muted(14))]),
      ]),
      const SizedBox(height: 10),
      Ribbon(openPieces(context, f, date, window: window), window: window),
    ]),
  );
}

class _Filters extends StatefulWidget {
  const _Filters(this.config, this.service, this.area);
  final Config config;
  final String service;
  final String? area;
  @override
  State<_Filters> createState() => _FiltersState();
}

class _FiltersState extends State<_Filters> {
  late String _service = widget.service;
  late String? _area = widget.area;
  @override
  Widget build(BuildContext context) => SafeArea(
    child: ConstrainedBox(
      constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * .8),
      child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Flexible(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 24, 20, 8),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('Service', style: heading(22)),
              const SizedBox(height: 12),
              Wrap(spacing: 8, runSpacing: 8, children: [for (final s in widget.config.services) Pill(s, on: s == _service, onTap: () => setState(() => _service = s))]),
              const SizedBox(height: 24),
              Text('Where', style: heading(22)),
              const SizedBox(height: 12),
              Wrap(spacing: 8, runSpacing: 8, children: [Pill('Anywhere', on: _area == null, onTap: () => setState(() => _area = null)), for (final a in widget.config.areas) Pill(a, on: a == _area, onTap: () => setState(() => _area = a))]),
            ]),
          ),
        ),
        Padding(padding: const EdgeInsets.fromLTRB(20, 12, 20, 12), child: Btn.big('Show salons', () => Navigator.pop(context, (_service, _area)))),
      ]),
    ),
  );
}
