import 'package:material_ui/material_ui.dart';

import '../format.dart';
import '../models.dart';
import '../theme.dart';

/// One line is one day. Green is open, ink is yours, hatching is taken or closed.
enum Kind { open, pale, soft, mine, wait, booked, you }

class Piece {
  const Piece(this.start, this.end, this.kind, {this.label, this.onTap, this.say});
  Piece.span(Span s, this.kind, {this.label, this.onTap, this.say}) : start = s.start, end = s.end;
  final int start, end;
  final Kind kind;
  final String? label, say;
  final VoidCallback? onTap;
}

/// The usual nine to eight, stretched when somebody starts earlier or finishes later.
const wholeDay = Span(540, 1200);
Span rangeFor(Iterable<Span?> spans) => spans.fold(wholeDay, (r, s) => s == null ? r : Span(s.start < r.start ? s.start ~/ 60 * 60 : r.start, s.end > r.end ? (s.end / 60).ceil() * 60 : r.end));

class Hours extends StatelessWidget {
  const Hours({super.key, this.range = wholeDay});
  final Span range;
  @override
  Widget build(BuildContext context) => ExcludeSemantics(
    child: Row(children: [for (var h = range.start; h < range.end; h += 60) Expanded(child: Text(clock(h).split(':').first, maxLines: 1, textScaler: TextScaler.noScaling, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: C.muted, height: 1.4)))]),
  );
}

class Ribbon extends StatelessWidget {
  const Ribbon(this.pieces, {super.key, this.range = wholeDay, this.height = 40, this.hours = false, this.dark = false, this.window});
  final List<Piece> pieces;
  final Span range;
  final double height;
  final bool hours, dark;

  /// The hours someone said they are free, drawn as a frame around that part of the line.
  final Span? window;

  @override
  Widget build(BuildContext context) {
    final words = pieces.isEmpty ? 'Nothing open' : pieces.map((p) => '${p.say ?? _word[p.kind]} ${clock(p.start)} to ${clock(p.end)}').join(', ');
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: [
        if (hours) ...[Hours(range: range), const SizedBox(height: 6)],
        Semantics(
          label: words,
          container: true,
          child: SizedBox(
            height: height + (window == null ? 0 : 10),
            child: LayoutBuilder(
              builder: (context, box) {
                double x(int min) => (min.clamp(range.start, range.end) - range.start) / range.minutes * box.maxWidth;
                final edge = window == null ? 0.0 : 5.0;
                return Stack(
                  children: [
                    if (window case final w?) Positioned(left: x(w.start), width: x(w.end) - x(w.start), top: 0, bottom: 0, child: const DecoratedBox(decoration: BoxDecoration(color: C.sand, borderRadius: BorderRadius.all(Radius.circular(8))))),
                    Positioned(left: 0, right: 0, top: edge, bottom: edge, child: ClipRRect(borderRadius: BorderRadius.circular(6), child: dark ? const ColoredBox(color: Color(0x24FFFFFF)) : const Hatch())),
                    if (window case final w?)
                      Positioned(left: x(w.start), width: x(w.end) - x(w.start), top: 0, bottom: 0, child: const IgnorePointer(child: DecoratedBox(decoration: BoxDecoration(border: Border.fromBorderSide(BorderSide(color: C.ink, width: 2)), borderRadius: BorderRadius.all(Radius.circular(8)))))),
                    for (final p in pieces)
                      if (x(p.end) > x(p.start)) Positioned(left: x(p.start), width: (x(p.end) - x(p.start) - 2).clamp(3, double.infinity), top: edge, bottom: edge, child: _PieceBox(p)),
                  ],
                );
              },
            ),
          ),
        ),
      ],
    );
  }
}

const _word = {Kind.open: 'Open', Kind.pale: 'Open', Kind.soft: 'Open', Kind.mine: 'You', Kind.you: 'You', Kind.wait: 'Waiting', Kind.booked: 'Booked'};
const _fill = {Kind.open: C.open, Kind.pale: C.pale, Kind.soft: C.soft, Kind.mine: C.ink, Kind.you: Colors.white, Kind.wait: C.sand, Kind.booked: C.ink};

class _PieceBox extends StatelessWidget {
  const _PieceBox(this.p);
  final Piece p;
  @override
  Widget build(BuildContext context) {
    final light = const {Kind.open, Kind.mine, Kind.booked}.contains(p.kind);
    final box = Container(
      alignment: Alignment.center,
      decoration: BoxDecoration(color: _fill[p.kind], borderRadius: BorderRadius.circular(6)),
      // Shows a label only when its piece is wide enough to hold it.
      child: p.label == null ? null : LayoutBuilder(builder: (_, b) => b.maxWidth < p.label!.length * 7.5 + 4 ? const SizedBox() : Center(child: Text(p.label!, maxLines: 1, textScaler: TextScaler.noScaling, style: strong(13, light ? Colors.white : C.ink)))),
    );
    final drawn = p.kind == Kind.wait ? CustomPaint(foregroundPainter: const DashedBorder(C.ink, 6), child: box) : box;
    return ExcludeSemantics(child: p.onTap == null ? drawn : GestureDetector(behavior: HitTestBehavior.opaque, onTap: p.onTap, child: drawn));
  }
}

/// The fine diagonal lines that mean taken or closed.
class Hatch extends StatelessWidget {
  const Hatch({super.key});
  @override
  Widget build(BuildContext context) => const RepaintBoundary(child: CustomPaint(painter: _HatchPainter(), child: SizedBox.expand()));
}

class _HatchPainter extends CustomPainter {
  const _HatchPainter();
  @override
  void paint(Canvas canvas, Size size) {
    canvas.drawRect(Offset.zero & size, Paint()..color = const Color(0xFFF3F4F1));
    canvas.clipRect(Offset.zero & size);
    final pen = Paint()..color = const Color(0xFFE3E5E1)..strokeWidth = 1;
    for (var x = -size.height; x < size.width; x += 8.5) {
      canvas.drawLine(Offset(x, size.height), Offset(x + size.height, 0), pen);
    }
  }

  @override
  bool shouldRepaint(_HatchPainter old) => false;
}

class DashedBorder extends CustomPainter {
  const DashedBorder(this.color, this.radius);
  final Color color;
  final double radius;
  @override
  void paint(Canvas canvas, Size size) {
    final pen = Paint()..color = color..style = PaintingStyle.stroke..strokeWidth = 1;
    final path = Path()..addRRect(RRect.fromRectAndRadius((Offset.zero & size).deflate(.5), Radius.circular(radius)));
    for (final m in path.computeMetrics()) {
      for (var d = 0.0; d < m.length; d += 6) {
        canvas.drawPath(m.extractPath(d, d + 3), pen);
      }
    }
  }

  @override
  bool shouldRepaint(DashedBorder old) => old.color != color || old.radius != radius;
}

/// "When can you go?" Two handles on one line. Works by dragging, and by swiping up or down with a screen reader.
class WindowSlider extends StatefulWidget {
  const WindowSlider({super.key, required this.value, required this.onChanged, this.range = wholeDay, this.least = 30});
  final Span value, range;
  final int least;
  final ValueChanged<Span> onChanged;
  @override
  State<WindowSlider> createState() => _WindowSliderState();
}

class _WindowSliderState extends State<WindowSlider> {
  bool? _low; // which handle is being dragged

  void _put(bool low, int min) {
    final v = widget.value, r = widget.range;
    final m = (min / 15).round() * 15;
    final next = low ? Span(m.clamp(r.start, v.end - widget.least), v.end) : Span(v.start, m.clamp(v.start + widget.least, r.end));
    if (next.start != v.start || next.end != v.end) widget.onChanged(next);
  }

  Widget _handle(bool low, double x) {
    final at = low ? widget.value.start : widget.value.end;
    return Positioned(
      left: x - 13,
      top: 0,
      bottom: 0,
      width: 26,
      child: Semantics(
        slider: true,
        label: low ? 'Earliest you can start' : 'Latest you can finish',
        value: clock(at),
        increasedValue: clock(at + 15),
        decreasedValue: clock(at - 15),
        onIncrease: () => _put(low, at + 15),
        onDecrease: () => _put(low, at - 15),
        child: Container(
          decoration: BoxDecoration(color: C.ink, borderRadius: BorderRadius.circular(8)),
          alignment: Alignment.center,
          child: Container(width: 9, height: 32, decoration: BoxDecoration(border: Border.all(color: Colors.white, width: 2))),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) => Column(
    mainAxisSize: MainAxisSize.min,
    children: [
      Hours(range: widget.range),
      const SizedBox(height: 6),
      SizedBox(
        height: 52,
        child: LayoutBuilder(
          builder: (context, box) {
            final v = widget.value, r = widget.range;
            double x(int min) => (min - r.start) / r.minutes * box.maxWidth;
            int at(double dx) => (r.start + dx / box.maxWidth * r.minutes).round();
            return GestureDetector(
              behavior: HitTestBehavior.opaque,
              onHorizontalDragStart: (d) => _low = (d.localPosition.dx - x(v.start)).abs() < (d.localPosition.dx - x(v.end)).abs(),
              onHorizontalDragUpdate: (d) => _put(_low!, at(d.localPosition.dx)),
              onTapUp: (d) => _put((d.localPosition.dx - x(v.start)).abs() < (d.localPosition.dx - x(v.end)).abs(), at(d.localPosition.dx)),
              child: Stack(
                clipBehavior: Clip.none,
                children: [
                  Positioned.fill(child: DecoratedBox(decoration: BoxDecoration(color: C.ground, border: Border.all(color: C.line), borderRadius: BorderRadius.circular(8)))),
                  Positioned(left: x(v.start), width: x(v.end) - x(v.start), top: 0, bottom: 0, child: Container(color: C.sand, alignment: Alignment.center, child: FittedBox(fit: BoxFit.scaleDown, child: Padding(padding: const EdgeInsets.symmetric(horizontal: 16), child: Text('${clock(v.start)} to ${clock(v.end)}', style: strong(15)))))),
                  _handle(true, x(v.start)),
                  _handle(false, x(v.end)),
                ],
              ),
            );
          },
        ),
      ),
    ],
  );
}
