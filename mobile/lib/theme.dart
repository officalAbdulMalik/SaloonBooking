import 'package:cupertino_ui/cupertino_ui.dart' show CupertinoPageTransitionsBuilder;
import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

/// The approved design's colours. The same names are used on the website, in src/app/globals.css.
abstract final class C {
  static const ink = Color(0xFF151715);
  static const muted = Color(0xFF5C605C);
  static const line = Color(0xFFE4E6E2);
  static const edge = Color(0xFFC3C7C2);
  static const ground = Color(0xFFF6F7F5);
  static const open = Color(0xFF1E6A50);
  static const deep = Color(0xFF16503C);
  static const pale = Color(0xFFE5F0EA);
  static const soft = Color(0xFFBFD8CC);
  static const mint = Color(0xFFA9D8C3);
  static const sand = Color(0xFFF2EEE5);
  static const dash = Color(0xFF8A7F66);
  static const booked = Color(0xFFD9E0DB);
  static const alert = Color(0xFFB83A28);
  static const warn = Color(0xFFFBF0D3);
  static const warnInk = Color(0xFF694C00);
  static const quiet = Color(0xFFEDEFEB);
  static const onInk = Color(0xFFD5D9D6);
}

const _numbers = [FontFeature.tabularFigures()];

TextStyle heading(double size, {Color color = C.ink}) =>
    TextStyle(fontFamily: 'Instrument Sans', fontSize: size, fontWeight: FontWeight.w600, height: size >= 30 ? 1.1 : 1.2, letterSpacing: size * -.035, color: color);
TextStyle strong([double size = 16, Color color = C.ink]) => TextStyle(fontFamily: 'Instrument Sans', fontSize: size, fontWeight: FontWeight.w600, height: 1.35, letterSpacing: 0, color: color, fontFeatures: _numbers);
TextStyle plain([double size = 16, Color color = C.ink]) => TextStyle(fontFamily: 'Instrument Sans', fontSize: size, fontWeight: FontWeight.w400, height: 1.45, letterSpacing: 0, color: color, fontFeatures: _numbers);
TextStyle muted([double size = 15]) => plain(size, C.muted);

final appTheme = _build();
ThemeData _build() {
  OutlineInputBorder border(Color c, [double w = 1]) => OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: BorderSide(color: c, width: w));
  return ThemeData(
    useMaterial3: true,
    fontFamily: 'Instrument Sans',
    scaffoldBackgroundColor: Colors.white,
    colorScheme: const ColorScheme.light(primary: C.open, onPrimary: Colors.white, secondary: C.ink, surface: Colors.white, onSurface: C.ink, error: C.alert, outline: C.edge, surfaceTint: Colors.transparent),
    textTheme: TextTheme(bodyMedium: plain(), bodyLarge: plain(), titleMedium: strong()),
    splashFactory: InkSparkle.splashFactory,
    dividerTheme: const DividerThemeData(color: C.line, thickness: 1, space: 1),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Colors.white,
      hintStyle: plain(16, C.muted),
      contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      enabledBorder: border(C.edge),
      focusedBorder: border(C.open, 2),
      errorBorder: border(C.alert),
      focusedErrorBorder: border(C.alert, 2),
      border: border(C.edge),
    ),
    checkboxTheme: CheckboxThemeData(shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(5)), side: const BorderSide(color: Color(0xFF8A8F8A)), fillColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? C.open : Colors.white)),
    snackBarTheme: SnackBarThemeData(behavior: SnackBarBehavior.floating, backgroundColor: C.ink, contentTextStyle: strong(15, Colors.white), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10))),
    pageTransitionsTheme: const PageTransitionsTheme(builders: {TargetPlatform.iOS: CupertinoPageTransitionsBuilder(), TargetPlatform.android: PredictiveBackPageTransitionsBuilder()}),
  );
}

const darkStatus = SystemUiOverlayStyle(statusBarColor: Colors.transparent, statusBarIconBrightness: Brightness.dark, statusBarBrightness: Brightness.light);
const lightStatus = SystemUiOverlayStyle(statusBarColor: Colors.transparent, statusBarIconBrightness: Brightness.light, statusBarBrightness: Brightness.dark);
