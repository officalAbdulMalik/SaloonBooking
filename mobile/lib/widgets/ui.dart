import 'dart:async';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../models.dart';
import '../theme.dart';
import 'icons.dart';

/// Hands the session down the tree without rebuilding everything under it.
class App extends InheritedNotifier<Session> {
  const App({super.key, required Session session, required super.child}) : super(notifier: session);
  static Session of(BuildContext context) => context.dependOnInheritedWidgetOfExactType<App>()!.notifier!;
  static Session read(BuildContext context) => context.getInheritedWidgetOfExactType<App>()!.notifier!;
}

Future<T?> push<T>(BuildContext context, Widget screen) => Navigator.of(context).push<T>(MaterialPageRoute(builder: (_) => screen));
void say(BuildContext context, String words) => tell(ScaffoldMessenger.of(context), words);

/// The same, for when the screen that asked has already closed. The newest message replaces the last one.
void tell(ScaffoldMessengerState bar, String words) => bar
  ..clearSnackBars()
  ..showSnackBar(SnackBar(content: Text(words)));

/// Back to the first screen, on the tab given.
void home(BuildContext context, {int? tab, int? workTab}) {
  final s = App.read(context);
  if (tab != null) s.tab.value = tab;
  if (workTab != null) s.workTab.value = workTab;
  Navigator.of(context).popUntil((r) => r.isFirst);
}

// Buttons

enum Tone { solid, line, ghost, white, outline }

class Btn extends StatefulWidget {
  const Btn(this.label, this.onTap, {super.key, this.kind = Tone.solid, this.icon, this.wide = false, this.height = 48});

  /// The big button at the foot of a screen.
  const Btn.big(this.label, this.onTap, {super.key, this.kind = Tone.solid, this.icon}) : wide = true, height = 52;
  final String label;
  final String? icon;
  final Tone kind;
  final bool wide;
  final double height;

  /// While this is running the button waits, so a double tap can't do something twice.
  final FutureOr<void> Function()? onTap;
  @override
  State<Btn> createState() => _BtnState();
}

class _BtnState extends State<Btn> {
  bool _busy = false;
  Future<void> _go() async {
    if (_busy) return;
    final out = widget.onTap!();
    if (out is! Future<void>) return;
    setState(() => _busy = true);
    try {
      await out;
    } on Problem catch (e) {
      if (mounted) say(context, e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final (bg, fg, edge) = switch (widget.kind) {
      Tone.solid => (C.ink, Colors.white, C.ink),
      Tone.line => (Colors.white, C.ink, C.edge),
      Tone.ghost => (Colors.transparent, C.ink, Colors.transparent),
      Tone.white => (Colors.white, C.ink, Colors.white),
      Tone.outline => (Colors.transparent, Colors.white, const Color(0x99FFFFFF)),
    };
    final off = widget.onTap == null;
    final b = Semantics(
      button: true,
      enabled: !off,
      child: Opacity(
        opacity: off ? .4 : 1,
        child: Material(
          color: bg,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10), side: BorderSide(color: edge)),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: off ? null : _go,
            child: ConstrainedBox(
              constraints: BoxConstraints(minHeight: widget.height),
              child: Padding(
                padding: EdgeInsets.symmetric(horizontal: widget.kind == Tone.ghost ? 8 : 16, vertical: 8),
                child: Row(
                  mainAxisSize: widget.wide ? MainAxisSize.max : MainAxisSize.min,
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    if (_busy)
                      Padding(padding: const EdgeInsets.only(right: 10), child: SizedBox.square(dimension: 16, child: CircularProgressIndicator(strokeWidth: 2, color: fg)))
                    else if (widget.icon != null)
                      Padding(padding: const EdgeInsets.only(right: 8), child: Ico(widget.icon!, size: 18, color: fg)),
                    Flexible(child: Text(widget.label, textAlign: TextAlign.center, style: strong(widget.height >= 52 ? 16 : 15, fg))),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
    return widget.wide ? SizedBox(width: double.infinity, child: b) : b;
  }
}

/// A choice in a row of choices: a service, a day, a tag.
class Pill extends StatelessWidget {
  const Pill(this.label, {super.key, required this.on, required this.onTap, this.green = false});
  final String label;
  final bool on, green;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    selected: on,
    child: Material(
      color: on ? C.ink : Colors.white,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10), side: BorderSide(color: on ? C.ink : (green ? const Color(0xFF8FBFA9) : C.edge))),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: ConstrainedBox(constraints: BoxConstraints(minHeight: 44, minWidth: green ? 72 : 0), child: Padding(padding: const EdgeInsets.symmetric(horizontal: 16), child: Center(widthFactor: 1, child: Text(label, style: strong(15, on ? Colors.white : (green ? C.deep : C.ink)))))),
      ),
    ),
  );
}

/// A row that scrolls sideways out to the edges of the screen.
class Strip extends StatelessWidget {
  const Strip(this.children, {super.key, this.gap = 8});
  final List<Widget> children;
  final double gap;
  @override
  Widget build(BuildContext context) => OverflowRow(gap: gap, children: children);
}

class OverflowRow extends StatelessWidget {
  const OverflowRow({super.key, required this.children, required this.gap});
  final List<Widget> children;
  final double gap;
  @override
  Widget build(BuildContext context) => SingleChildScrollView(
    scrollDirection: Axis.horizontal,
    padding: const EdgeInsets.symmetric(horizontal: 20),
    child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [for (final (i, c) in children.indexed) Padding(padding: EdgeInsets.only(left: i == 0 ? 0 : gap), child: c)]),
  );
}

class RoundButton extends StatelessWidget {
  const RoundButton(this.icon, this.label, this.onTap, {super.key, this.color = C.ink, this.bg = Colors.white, this.fill = false, this.size = 44, this.mark = 20});
  final String icon, label;
  final VoidCallback onTap;
  final Color color, bg;
  final bool fill;
  final double size, mark;
  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    label: label,
    child: Material(color: bg, shape: const CircleBorder(), clipBehavior: Clip.antiAlias, child: InkWell(onTap: onTap, child: SizedBox.square(dimension: size, child: Center(child: Ico(icon, size: mark, color: color, fill: fill))))),
  );
}

// Pictures

/// Turns "50% 12%" or "center 25%" into the part of the photo to keep in view.
Alignment focus(String pos) {
  double one(String s) => s == 'center' ? 0 : (double.tryParse(s.replaceAll('%', '')) ?? 50) / 50 - 1;
  final p = pos.split(' ');
  return Alignment(one(p.first), one(p.last));
}

class Pic extends StatelessWidget {
  const Pic(this.path, {super.key, this.pos = 'center center', this.label});
  final String? path, label;
  final String pos;
  @override
  Widget build(BuildContext context) {
    const blank = ColoredBox(color: Color(0xFFDDE1DC), child: SizedBox.expand());
    if (path == null) return const ColoredBox(color: C.quiet, child: Center(child: Ico('store', color: C.muted, size: 24)));
    return Image.network(
      App.read(context).asset(path!),
      fit: BoxFit.cover,
      width: double.infinity,
      height: double.infinity,
      alignment: focus(pos),
      cacheWidth: 1000,
      semanticLabel: label,
      excludeFromSemantics: label == null,
      gaplessPlayback: true,
      frameBuilder: (_, child, frame, now) => frame == null && !now ? blank : child,
      errorBuilder: (_, _, _) => blank,
    );
  }
}

class Photo extends StatelessWidget {
  const Photo(this.path, {super.key, this.size = 52, this.radius = 14, this.height, this.pos = 'center center'});
  final String? path;
  final double size, radius;
  final double? height;
  final String pos;
  @override
  Widget build(BuildContext context) => ClipRRect(borderRadius: BorderRadius.circular(radius), child: SizedBox(width: size, height: height ?? size, child: Pic(path, pos: pos)));
}

class Avatar extends StatelessWidget {
  const Avatar(this.name, this.photo, {super.key, this.size = 44});
  final String name;
  final String? photo;
  final double size;
  @override
  Widget build(BuildContext context) {
    final letters = name.trim().split(RegExp(r'\s+')).where((w) => w.isNotEmpty).take(2).map((w) => w[0].toUpperCase()).join();
    return ExcludeSemantics(
      child: ClipOval(child: SizedBox.square(dimension: size, child: photo != null ? Pic(photo) : ColoredBox(color: C.pale, child: Center(child: Text(letters, textScaler: TextScaler.noScaling, style: strong(size * .36, C.deep)))))),
    );
  }
}

class Logo extends StatelessWidget {
  const Logo({super.key, this.light = false, this.size = 18});
  final bool light;
  final double size;
  @override
  Widget build(BuildContext context) => FittedBox(fit: BoxFit.scaleDown, child: Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      CustomPaint(size: Size.square(size + 6), painter: _Mark(light ? Colors.white : C.ink, light ? C.mint : C.open)),
      const SizedBox(width: 9),
      Text('SaloonBooking', style: TextStyle(fontSize: size, fontWeight: FontWeight.w700, letterSpacing: -.36, color: light ? Colors.white : C.ink)),
    ],
  ));
}

class _Mark extends CustomPainter {
  const _Mark(this.bar, this.split);
  final Color bar, split;
  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 26);
    void r(double x, double y, double w, Color c) => canvas.drawRRect(RRect.fromRectAndRadius(Rect.fromLTWH(x, y, w, 5), const Radius.circular(2.5)), Paint()..color = c);
    r(1, 4, 24, bar);
    r(1, 11, 10, bar);
    r(13, 11, 12, split);
    r(1, 18, 24, bar);
  }

  @override
  bool shouldRepaint(_Mark old) => old.bar != bar;
}

// Boxes

class CardBox extends StatelessWidget {
  const CardBox({super.key, required this.child, this.pad = 16, this.color = Colors.white, this.edge = C.line, this.onTap});
  final Widget child;
  final double pad;
  final Color color, edge;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) => Material(
    color: color,
    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: BorderSide(color: edge)),
    clipBehavior: Clip.antiAlias,
    child: Semantics(button: onTap != null ? true : null, child: InkWell(onTap: onTap, child: SizedBox(width: double.infinity, child: Padding(padding: EdgeInsets.all(pad), child: child)))),
  );
}

/// The black card from the design, for the one thing that matters most on a screen.
class InkBox extends StatelessWidget {
  const InkBox({super.key, required this.child, this.pad = 20});
  final Widget child;
  final double pad;
  @override
  Widget build(BuildContext context) => Container(width: double.infinity, padding: EdgeInsets.all(pad), decoration: BoxDecoration(color: C.ink, borderRadius: BorderRadius.circular(16)), child: child);
}

class Note extends StatelessWidget {
  const Note({super.key, this.title, required this.text, this.color = C.sand, this.ink = C.ink});
  final String? title;
  final String text;
  final Color color, ink;
  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    padding: const EdgeInsets.all(16),
    decoration: BoxDecoration(color: color, borderRadius: BorderRadius.circular(16)),
    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [if (title != null) Text(title!, style: strong(16, ink)), Text(text, style: plain(15, ink))]),
  );
}

class Tag extends StatelessWidget {
  const Tag(this.text, {super.key, this.bg = C.pale, this.fg = C.deep});
  Tag.status(String status, {super.key})
    : text = switch (status) { 'unpaid' => 'Waiting for payment', 'pending' => 'Waiting for the salon', 'confirmed' => 'Confirmed', 'arrived' => 'In the chair', 'done' => 'Finished', 'no_show' => 'Missed', _ => 'Cancelled' },
      bg = switch (status) { 'confirmed' || 'arrived' => C.pale, 'done' || 'cancelled' => C.quiet, _ => C.warn },
      fg = switch (status) { 'confirmed' || 'arrived' => C.deep, 'done' || 'cancelled' => C.muted, _ => C.warnInk };
  final String text;
  final Color bg, fg;
  @override
  Widget build(BuildContext context) => Container(padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4), decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(6)), child: Text(text, style: strong(13, fg)));
}

/// A heading with an optional link on the right.
class Head extends StatelessWidget {
  const Head(this.title, {super.key, this.link, this.onTap});
  final String title;
  final String? link;
  final VoidCallback? onTap;
  @override
  Widget build(BuildContext context) => Row(
    children: [
      Expanded(child: Semantics(header: true, child: Text(title, style: heading(22)))),
      if (link != null) TextLink(link!, onTap!),
    ],
  );
}

class TextLink extends StatelessWidget {
  const TextLink(this.label, this.onTap, {super.key});
  final String label;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    child: InkWell(onTap: onTap, child: ConstrainedBox(constraints: const BoxConstraints(minHeight: 44), child: Center(widthFactor: 1, child: Text(label, style: strong(15, C.deep).copyWith(decoration: TextDecoration.underline, decorationColor: C.deep))))),
  );
}

/// Rows of "With: Ama Boateng".
class Facts extends StatelessWidget {
  const Facts(this.rows, {super.key, this.label = 88, this.first = true});
  final List<(String, String)> rows;
  final double label;
  final bool first;
  @override
  Widget build(BuildContext context) => Column(
    children: [
      for (final (i, (k, v)) in rows.indexed)
        Container(
          padding: const EdgeInsets.symmetric(vertical: 12),
          decoration: BoxDecoration(border: Border(top: i == 0 && !first ? BorderSide.none : const BorderSide(color: C.line))),
          child: MergeSemantics(child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [SizedBox(width: label, child: Text(k, style: muted(16))), Expanded(child: Text(v, style: strong()))])),
        ),
    ],
  );
}

class Amount extends StatelessWidget {
  const Amount(this.left, this.right, {super.key, this.bold = false});
  final String left, right;
  final bool bold;
  @override
  Widget build(BuildContext context) => Padding(padding: const EdgeInsets.symmetric(vertical: 3), child: MergeSemantics(child: Row(children: [Expanded(child: Text(left, style: bold ? strong() : plain())), Text(right, style: bold ? strong() : plain())])));
}

/// One option out of several, with a round mark.
class Choose extends StatelessWidget {
  const Choose({super.key, required this.on, required this.title, required this.sub, required this.onTap, this.right});
  final bool on;
  final String title, sub;
  final String? right;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: Semantics(
      inMutuallyExclusiveGroup: true,
      checked: on,
      child: CardBox(
        pad: 0,
        color: on ? C.pale : Colors.white,
        edge: on ? C.open : C.line,
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 11),
          child: Row(
            children: [
              Container(width: 20, height: 20, alignment: Alignment.center, decoration: BoxDecoration(shape: BoxShape.circle, color: Colors.white, border: Border.all(color: on ? C.open : const Color(0xFF8A8F8A))), child: on ? const CircleAvatar(radius: 5.5, backgroundColor: C.open) : null),
              const SizedBox(width: 14),
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(title, style: strong()), Text(sub, style: muted(14))])),
              if (right != null) Text(right!, style: heading(22)),
            ],
          ),
        ),
      ),
    ),
  );
}

class Field extends StatelessWidget {
  const Field(this.label, this.controller, {super.key, this.hint, this.help, this.lines = 1, this.type, this.max = 80, this.autofill, this.secret = false, this.action, this.onDone, this.onChanged});
  final String label;
  final TextEditingController controller;
  final String? hint, help;
  final int lines, max;
  final TextInputType? type;
  final String? autofill;
  final bool secret;
  final TextInputAction? action;
  final VoidCallback? onDone;
  final ValueChanged<String>? onChanged;
  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      ExcludeSemantics(child: Text(label, style: strong())),
      const SizedBox(height: 8),
      Semantics(
        label: label,
        child: TextField(
          controller: controller,
          decoration: InputDecoration(hintText: hint),
          minLines: lines,
          maxLines: secret ? 1 : lines,
          keyboardType: type ?? (lines > 1 ? TextInputType.multiline : TextInputType.text),
          inputFormatters: [LengthLimitingTextInputFormatter(max)],
          autofillHints: autofill == null ? null : [autofill!],
          obscureText: secret,
          autocorrect: !secret && type != TextInputType.emailAddress,
          textInputAction: action,
          textCapitalization: secret || type == TextInputType.emailAddress ? TextCapitalization.none : (lines > 1 ? TextCapitalization.sentences : TextCapitalization.words),
          onSubmitted: onDone == null ? null : (_) => onDone!(),
          onChanged: onChanged,
          style: plain(),
        ),
      ),
      if (help != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text(help!, style: muted(14))),
    ],
  );
}

class Toggle extends StatelessWidget {
  const Toggle(this.title, this.sub, this.on, this.onChanged, {super.key});
  final String title, sub;
  final bool on;
  final ValueChanged<bool>? onChanged;
  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: InkWell(
      onTap: onChanged == null ? null : () => onChanged!(!on),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 10),
        child: Row(
          children: [
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(title, style: strong()), Text(sub, style: muted(14))])),
            Checkbox(value: on, onChanged: onChanged == null ? null : (v) => onChanged!(v!)),
          ],
        ),
      ),
    ),
  );
}

class Empty extends StatelessWidget {
  const Empty(this.title, this.text, {super.key, this.action});
  final String title, text;
  final Widget? action;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 28),
    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [Text(title, style: heading(22)), const SizedBox(height: 6), Text(text, style: muted(16)), if (action != null) Padding(padding: const EdgeInsets.only(top: 16), child: action)]),
  );
}

// Screens

/// The strip with a back arrow at the top of a pushed screen.
class TopBar extends StatelessWidget {
  const TopBar(this.title, {super.key, this.actions = const []});
  final String title;
  final List<Widget> actions;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.fromLTRB(20, 12, 20, 4),
    child: Row(
      children: [
        RoundButton('left', 'Back', () => Navigator.of(context).maybePop()),
        const SizedBox(width: 12),
        Expanded(child: Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: strong(17))),
        ...actions,
      ],
    ),
  );
}

/// The white panel that holds a screen's main button.
class Foot extends StatelessWidget {
  const Foot(this.children, {super.key});
  final List<Widget> children;
  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: const BoxDecoration(color: Colors.white, borderRadius: BorderRadius.vertical(top: Radius.circular(18)), boxShadow: [BoxShadow(color: Color(0x14101814), blurRadius: 24, offset: Offset(0, -10))]),
    child: SafeArea(top: false, minimum: const EdgeInsets.only(bottom: 20), child: Padding(padding: const EdgeInsets.fromLTRB(20, 18, 20, 0), child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: children))),
  );
}

/// Keeps a screen's main button in reach while someone types, and short messages float above it.
class AboveKeyboard extends StatelessWidget {
  const AboveKeyboard(this.child, {super.key});
  final Widget child;
  @override
  Widget build(BuildContext context) => Padding(padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom), child: child);
}

/// A pushed screen: back bar, title, a scrolling body and an optional foot.
class Sheet extends StatelessWidget {
  const Sheet({super.key, required this.bar, this.title, required this.children, this.foot, this.tabs, this.actions = const [], this.gap = 18});
  final String bar;
  final String? title;
  final List<Widget> children;
  final Widget? foot, tabs;
  final List<Widget> actions;
  final double gap;
  @override
  Widget build(BuildContext context) => Scaffold(
    bottomNavigationBar: tabs ?? (foot == null ? null : AboveKeyboard(foot!)),
    body: AnnotatedRegion(
      value: darkStatus,
      child: SafeArea(
        bottom: false,
        child: Column(
          children: [
            TopBar(bar, actions: actions),
            Expanded(child: Body([if (title != null) Semantics(header: true, child: Text(title!, style: heading(32))), ...children], gap: gap)),
          ],
        ),
      ),
    ),
  );
}

/// A scrolling column with the design's margins. Strips reach past them to the edges of the screen.
class Body extends StatelessWidget {
  const Body(this.children, {super.key, this.gap = 18, this.top = 10, this.onRefresh, this.controller});
  final List<Widget> children;
  final double gap, top;
  final Future<void> Function()? onRefresh;
  final ScrollController? controller;
  @override
  Widget build(BuildContext context) {
    final list = SingleChildScrollView(
      controller: controller,
      physics: const AlwaysScrollableScrollPhysics(),
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
      padding: EdgeInsets.only(top: top, bottom: 28),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [for (final (i, c) in children.indexed) Padding(padding: EdgeInsets.only(top: i == 0 ? 0 : gap, left: c is Strip ? 0 : 20, right: c is Strip ? 0 : 20), child: c)]),
    );
    return onRefresh == null ? list : RefreshIndicator(onRefresh: onRefresh!, color: C.open, backgroundColor: Colors.white, child: list);
  }
}

/// Fetches something and shows it. Keeps the old answer on screen while a new one is on its way.
class Load<T> extends StatefulWidget {
  const Load(this.path, {super.key, this.query = const {}, required this.make, required this.builder, this.every, this.frame});
  final String path;
  final Map<String, String?> query;
  final T Function(Json) make;
  final Widget Function(BuildContext context, T data, Future<void> Function() again) builder;

  /// Asks again this often while the screen is open.
  final Duration? every;

  /// Puts a back bar around the waiting and error states of a full screen.
  final String? frame;
  @override
  State<Load<T>> createState() => _LoadState<T>();
}

class _LoadState<T> extends State<Load<T>> {
  T? _data;
  Problem? _problem;
  int _asked = 0;
  bool _busy = false;
  Timer? _timer;
  Session? _s;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_s != null) return;
    _s = App.read(context)..changes.addListener(_fetch);
    _fetch();
    if (widget.every != null) _timer = Timer.periodic(widget.every!, (_) => _fetch(quiet: true));
  }

  @override
  void didUpdateWidget(Load<T> old) {
    super.didUpdateWidget(old);
    if (old.path != widget.path || '${old.query}' != '${widget.query}') _fetch();
  }

  @override
  void dispose() {
    _s?.changes.removeListener(_fetch);
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _fetch({bool quiet = false}) async {
    if (quiet && _busy) return;
    final mine = ++_asked;
    _busy = true;
    try {
      final data = widget.make(await _s!.get(widget.path, widget.query));
      if (mounted && mine == _asked) setState(() { _data = data; _problem = null; });
    } on Problem catch (e) {
      if (mounted && mine == _asked && !(quiet && _data != null)) setState(() { _problem = e; if (e.missing) _data = null; });
    } finally {
      if (mine == _asked) _busy = false;
    }
  }

  @override
  Widget build(BuildContext context) {
    final data = _data;
    if (data != null) return widget.builder(context, data, _fetch);
    final Widget wait = _problem == null
        ? const Center(child: Padding(padding: EdgeInsets.all(40), child: CircularProgressIndicator(color: C.open, strokeWidth: 3)))
        : Center(child: Padding(padding: const EdgeInsets.all(28), child: Column(mainAxisSize: MainAxisSize.min, children: [Text(_problem!.message, textAlign: TextAlign.center, style: plain()), const SizedBox(height: 16), Btn('Try again', () { setState(() => _problem = null); return _fetch(); }, kind: Tone.line)])));
    if (widget.frame == null) return wait;
    return Scaffold(body: SafeArea(child: Column(children: [TopBar(widget.frame!), Expanded(child: wait)])));
  }
}

class Tabs extends StatelessWidget {
  const Tabs(this.current, {super.key});
  final int current;
  static const items = [('Home', 'store'), ('Find', 'search'), ('Looks', 'star'), ('Bookings', 'cal'), ('You', 'user')];
  @override
  Widget build(BuildContext context) => _TabRow(items: items, current: current, dark: false, onTap: (i) => home(context, tab: i));
}

class WorkTabs extends StatelessWidget {
  const WorkTabs(this.current, {super.key});
  final int current;
  static const items = [('My day', 'clock'), ('Clients', 'users'), ('Gaps', 'plus'), ('Hours', 'cal')];
  @override
  Widget build(BuildContext context) => _TabRow(items: items, current: current, dark: true, onTap: (i) => home(context, workTab: i));
}

class _TabRow extends StatelessWidget {
  const _TabRow({required this.items, required this.current, required this.dark, required this.onTap});
  final List<(String, String)> items;
  final int current;
  final bool dark;
  final ValueChanged<int> onTap;
  @override
  Widget build(BuildContext context) => DecoratedBox(
    decoration: BoxDecoration(color: dark ? C.ink : Colors.white, border: Border(top: BorderSide(color: dark ? C.ink : C.line))),
    child: SafeArea(
      top: false,
      child: Material(
        color: Colors.transparent,
        child: Row(
          children: [
            for (final (i, (name, icon)) in items.indexed)
              Expanded(
                child: Semantics(
                  button: true,
                  selected: i == current,
                  child: InkWell(
                    onTap: () => onTap(i),
                    child: SizedBox(
                      height: 72,
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Ico(icon, size: 22, color: _tint(i)),
                          const SizedBox(height: 4),
                          Text(name, maxLines: 1, textScaler: MediaQuery.textScalerOf(context).clamp(maxScaleFactor: 1.15), style: strong(13, _tint(i))),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    ),
  );
  Color _tint(int i) => dark ? (i == current ? Colors.white : const Color(0xFFB9BEBA)) : (i == current ? C.open : C.muted);
}

Future<bool> sure(BuildContext context, {required String title, required String text, required String yes, String no = 'Go back'}) async =>
    await showModalBottomSheet<bool>(
      context: context,
      backgroundColor: Colors.white,
      builder: (c) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 24, 20, 16),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [Text(title, style: heading(24)), const SizedBox(height: 8), Text(text, style: muted(16)), const SizedBox(height: 20), Btn.big(yes, () => Navigator.pop(c, true)), const SizedBox(height: 8), Btn.big(no, () => Navigator.pop(c, false), kind: Tone.line)]),
        ),
      ),
    ) ??
    false;

Future<String?> pickDay(BuildContext context, {required String date, required String first, required String last}) async {
  DateTime d(String s) => DateTime.parse(s);
  final x = await showDatePicker(context: context, initialDate: d(date), firstDate: d(first), lastDate: d(last));
  return x == null ? null : '${x.year}-${x.month.toString().padLeft(2, '0')}-${x.day.toString().padLeft(2, '0')}';
}
