import 'dart:typed_data';

import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../theme.dart';
import 'icons.dart';
import 'ui.dart';

/// Lets someone choose a photo from their phone. Null when they change their mind.
Future<Uint8List?> pickPhoto({double size = 1600}) async {
  final XFile? x;
  try {
    x = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: size, maxHeight: size, imageQuality: 85);
  } catch (_) {
    throw const Problem('We couldn’t open your photos. Check that SaloonBooking may see them in Settings.');
  }
  return x?.readAsBytes();
}

/// The dashed "Add a photo" box, which turns into the photo once there is one.
class PhotoSlot extends StatelessWidget {
  const PhotoSlot(this.photo, this.onChanged, {super.key});
  final Uint8List? photo;
  final ValueChanged<Uint8List?> onChanged;

  Future<void> _pick(BuildContext context) async {
    try {
      final x = await pickPhoto();
      if (x != null) onChanged(x);
    } on Problem catch (e) {
      if (context.mounted) say(context, e.message);
    }
  }

  @override
  Widget build(BuildContext context) => photo == null
      ? Semantics(
          button: true,
          child: CustomPaint(
            foregroundPainter: const _Dashes(),
            child: Material(
              color: Colors.white,
              borderRadius: BorderRadius.circular(14),
              clipBehavior: Clip.antiAlias,
              child: InkWell(
                onTap: () => _pick(context),
                child: ConstrainedBox(constraints: const BoxConstraints(minHeight: 56), child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [const Ico('plus', size: 18, color: C.open), const SizedBox(width: 10), Text('Add a photo', style: strong())])),
              ),
            ),
          ),
        )
      : Row(children: [
          ClipRRect(borderRadius: BorderRadius.circular(12), child: Image.memory(photo!, width: 88, height: 110, fit: BoxFit.cover, semanticLabel: 'The photo you chose')),
          const SizedBox(width: 14),
          Expanded(child: Wrap(spacing: 8, runSpacing: 8, children: [Btn('Change photo', () => _pick(context), kind: Tone.line, height: 44), Btn('Remove', () => onChanged(null), kind: Tone.ghost, height: 44)])),
        ]);
}

class _Dashes extends CustomPainter {
  const _Dashes();
  @override
  void paint(Canvas canvas, Size size) {
    final edge = Path()..addRRect(RRect.fromRectAndRadius((Offset.zero & size).deflate(.5), const Radius.circular(14)));
    final pen = Paint()..style = PaintingStyle.stroke..color = C.edge..strokeWidth = 1.2;
    for (final m in edge.computeMetrics()) {
      for (var d = 0.0; d < m.length; d += 8) {
        canvas.drawPath(m.extractPath(d, d + 4), pen);
      }
    }
  }

  @override
  bool shouldRepaint(_Dashes old) => false;
}
