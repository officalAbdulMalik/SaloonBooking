import 'package:material_ui/material_ui.dart';

import '../format.dart';
import '../models.dart';
import '../theme.dart';
import '../widgets/icons.dart';
import '../widgets/ui.dart';
import 'book.dart';

/// A service with a box to tick.
class ServiceRow extends StatelessWidget {
  const ServiceRow(this.m, {super.key, required this.on, required this.onTap});
  final MenuItem m;
  final bool on;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: Semantics(
      checked: on,
      enabled: onTap != null,
      child: CardBox(
        pad: 0,
        color: on ? C.pale : Colors.white,
        edge: on ? C.open : C.line,
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 9),
          child: Row(children: [
            Container(width: 24, height: 24, alignment: Alignment.center, decoration: BoxDecoration(color: on ? C.open : Colors.white, borderRadius: BorderRadius.circular(5), border: Border.all(color: on ? C.open : const Color(0xFF8A8F8A))), child: on ? const Ico('check', size: 16, color: Colors.white, weight: 3) : null),
            const SizedBox(width: 12),
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(m.name, style: strong()), Text(length(m.minutes), style: muted(14))])),
            Text(money(m.cents), style: strong()),
          ]),
        ),
      ),
    ),
  );
}

class ServicesScreen extends StatefulWidget {
  const ServicesScreen(this.slug, {super.key, this.picked = const [], this.date});
  final String slug;
  final List<String> picked;
  final String? date;
  @override
  State<ServicesScreen> createState() => _ServicesScreenState();
}

class _ServicesScreenState extends State<ServicesScreen> {
  late final _picked = [...widget.picked];
  String? _group;
  @override
  Widget build(BuildContext context) => Load(
    'salon',
    query: {'slug': widget.slug},
    frame: 'Services',
    make: (j) => (name: j['salon']['name'] as String, menu: listOf(j['menu'], MenuItem.from)),
    builder: (context, d, _) {
      final groups = {for (final m in d.menu) m.category}.toList();
      final group = _group ?? d.menu.where((m) => _picked.contains(m.id)).firstOrNull?.category ?? groups.firstOrNull;
      final chosen = [for (final id in _picked) ...d.menu.where((m) => m.id == id)];
      return Sheet(
        bar: d.name,
        title: 'What are you having?',
        gap: 12,
        foot: Foot([
          Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text('In the chair', style: muted(14)), Text(chosen.isEmpty ? 'Nothing added' : length(chosen.fold(0, (n, m) => n + m.minutes)), style: strong(18))])),
            Text(money(chosen.fold(0, (n, m) => n + m.cents)), style: heading(28)),
          ]),
          const SizedBox(height: 12),
          Btn.big('Pick a time', chosen.isEmpty ? null : () { push(context, TimesScreen(widget.slug, [for (final m in chosen) m.id], date: widget.date)); }),
        ]),
        children: [
          if (groups.length > 1) Strip([for (final g in groups) Pill(g, on: g == group, onTap: () => setState(() => _group = g))]),
          for (final m in d.menu.where((m) => m.category == group))
            ServiceRow(m, on: _picked.contains(m.id), onTap: !_picked.contains(m.id) && _picked.length >= 6 ? null : () => setState(() { _group = group; if (!_picked.remove(m.id)) _picked.add(m.id); })),
          CardBox(
            color: const Color(0xFFECEFEC),
            edge: const Color(0xFFECEFEC),
            pad: 14,
            onTap: () => home(context, tab: 2),
            child: Row(children: [
              const Photo('/photos/look-waves.jpg', size: 56, height: 68, radius: 12, pos: '50% 25%'),
              const SizedBox(width: 14),
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text('Not sure what it’s called?', style: strong()), Text('Pick it from the looks', style: plain(14))])),
              const Ico('right'),
            ]),
          ),
        ],
      );
    },
  );
}
