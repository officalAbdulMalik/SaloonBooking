import 'package:flutter_svg/flutter_svg.dart';
import 'package:material_ui/material_ui.dart';

import '../theme.dart';

/// The design's own icon set, the same drawings the website uses.
class Ico extends StatelessWidget {
  const Ico(this.name, {super.key, this.size = 20, this.color = C.ink, this.fill = false, this.weight = 1.8});
  final String name;
  final double size, weight;
  final Color color;
  final bool fill;

  @override
  Widget build(BuildContext context) {
    final hex = '#${(color.toARGB32() & 0xFFFFFF).toRadixString(16).padLeft(6, '0')}';
    return ExcludeSemantics(
      child: SvgPicture.string(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${fill ? hex : 'none'}" stroke="$hex" stroke-width="$weight" stroke-linecap="round" stroke-linejoin="round">${_paths[name]}</svg>',
        width: size,
        height: size,
      ),
    );
  }
}

const _paths = {
  'bell': '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 20.500a2.200 2.200 0 0 0 4 0" />',
  'search': '<circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" />',
  'pin': '<path d="M12 21c4.5-5 7-8.4 7-11.5a7 7 0 0 0-14 0C5 12.6 7.500 16 12 21z" /><circle cx="12" cy="9.5" r="2.5" />',
  'cal': '<rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M8 3v4M16 3v4" />',
  'clock': '<circle cx="12" cy="12" r="8.5" /><path d="M12 7v5l3 2" />',
  'user': '<circle cx="12" cy="8" r="4" /><path d="M4.500 20.500c1-4 4-6 7.500-6s6.500 2 7.500 6" />',
  'users': '<circle cx="9" cy="8.5" r="3.5" /><path d="M2.500 20c.8-3.700 3.300-5.500 6.500-5.500s5.700 1.800 6.500 5.500M16 5.300a3.500 3.500 0 0 1 0 6.400M18 14.900c2 .8 3.200 2.500 3.700 5.100" />',
  'check': '<path d="M5 12.500l4.500 4.500L19 7.500" />',
  'right': '<path d="M9 5l7 7-7 7" />',
  'left': '<path d="M15 5l-7 7 7 7" />',
  'minus': '<path d="M5 12h14" />',
  'plus': '<path d="M12 5v14M5 12h14" />',
  'x': '<path d="M6 6l12 12M18 6L6 18" />',
  'heart': '<path d="M12 20S4 15 4 9.300A4.300 4.300 0 0 1 12 7a4.300 4.300 0 0 1 8 2.300C20 15 12 20 12 20z" />',
  'cut': '<circle cx="6.5" cy="6.5" r="2.8" /><circle cx="6.5" cy="17.5" r="2.8" /><path d="M9 8l11 9M9 16l11-9" />',
  'grid': '<rect x="4" y="4" width="7" height="7" rx="1" /><rect x="13" y="4" width="7" height="7" rx="1" /><rect x="4" y="13" width="7" height="7" rx="1" /><rect x="13" y="13" width="7" height="7" rx="1" />',
  'chart': '<path d="M4 20h16M7 16v-5M12 16V6M17 16v-8" />',
  'card': '<rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 10.500h18" />',
  'store': '<path d="M4 10v10h16V10M3 10l2-6h14l2 6zM10 20v-5h4v5" />',
  'gear': '<circle cx="12" cy="12" r="3" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M5.600 18.400l2.100-2.100M16.300 7.700l2.100-2.100" />',
  'star': '<path d="M12 4l2.400 5.200 5.600.6-4.200 3.800 1.200 5.600L12 16.300 7 19.200l1.200-5.600L4 9.800l5.600-.6z" />',
  'phone': '<path d="M6 4h3l1.500 5-2 1.500a11 11 0 0 0 5 5l1.500-2 5 1.500v3a2 2 0 0 1-2 2A15 15 0 0 1 4 6a2 2 0 0 1 2-2z" />',
  'mail': '<rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 7 9-7" />',
  'chat': '<path d="M4 5h16v11H11l-5 4v-4H4z" />',
  'out': '<path d="M14 5H6v14h8M10 12h11M17 8l4 4-4 4" />',
  'down': '<path d="M5 9l7 7 7-7" />',
};

/// Google's mark, drawn as their sign-in rules ask.
class GoogleMark extends StatelessWidget {
  const GoogleMark({super.key});
  @override
  Widget build(BuildContext context) => ExcludeSemantics(
    child: SvgPicture.string(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.100-.4-4.500H24v9h12.600c-.5 2.900-2.200 5.400-4.700 7v5.900h7.600c4.500-4.100 7-10.200 7-17.400z"/><path fill="#34A853" d="M24 47c6.300 0 11.600-2.100 15.500-5.600l-7.600-5.900c-2.100 1.400-4.800 2.300-7.900 2.300-6.100 0-11.300-4.100-13.100-9.700H3v6.100C6.900 41.900 14.800 47 24 47z"/><path fill="#FBBC05" d="M10.900 28.100c-.5-1.400-.7-2.800-.7-4.100s.3-2.800.7-4.100v-6.100H3C1.400 16.900.5 20.300.5 24s.9 7.100 2.500 10.200z"/><path fill="#EA4335" d="M24 10.200c3.400 0 6.500 1.200 8.900 3.500l6.700-6.700C35.600 3.200 30.300 1 24 1 14.800 1 6.900 6.100 3 13.800l7.900 6.100c1.800-5.600 7-9.700 13.100-9.700z"/></svg>',
      width: 18,
      height: 18,
    ),
  );
}
