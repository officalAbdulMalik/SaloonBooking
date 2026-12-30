import 'package:material_ui/material_ui.dart';

import 'api.dart';
import 'screens/account.dart';
import 'screens/bookings.dart';
import 'screens/find.dart';
import 'screens/home.dart';
import 'screens/looks.dart';
import 'screens/welcome.dart';
import 'screens/work.dart';
import 'screens/work_hours.dart';
import 'theme.dart';
import 'widgets/ui.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(SaloonBooking(session: Session()..start()));
}

class SaloonBooking extends StatefulWidget {
  const SaloonBooking({super.key, required this.session});
  final Session session;
  @override
  State<SaloonBooking> createState() => _SaloonBookingState();
}

class _SaloonBookingState extends State<SaloonBooking> {
  final _nav = GlobalKey<NavigatorState>();
  late (bool, bool) _was = _where;
  (bool, bool) get _where => (widget.session.inside, widget.session.atWork);

  @override
  void initState() {
    super.initState();
    widget.session.addListener(_moved);
  }

  @override
  void dispose() {
    widget.session.removeListener(_moved);
    super.dispose();
  }

  /// Signing out, or changing sides, closes whatever was open on top.
  void _moved() {
    if (_where == _was) return;
    _was = _where;
    _nav.currentState?.popUntil((r) => r.isFirst);
  }

  @override
  Widget build(BuildContext context) => App(
    session: widget.session,
    child: MaterialApp(navigatorKey: _nav, title: 'SaloonBooking', theme: appTheme, debugShowCheckedModeBanner: false, home: const _Root()),
  );
}

class _Root extends StatelessWidget {
  const _Root();
  @override
  Widget build(BuildContext context) {
    final s = App.of(context);
    if (!s.ready) return const ColoredBox(color: C.ink, child: Center(child: Logo(light: true, size: 22)));
    if (!s.inside) return const WelcomeScreen();
    if (s.atWork) return _Shell(key: const ValueKey('work'), tab: s.workTab, bar: WorkTabs.new, screens: const [DayScreen(), ClientsScreen(), GapsScreen(), HoursScreen()]);
    return _Shell(key: ValueKey(s.signedIn), tab: s.tab, bar: Tabs.new, screens: const [HomeScreen(), FindScreen(), LooksScreen(), BookingsScreen(), YouScreen()]);
  }
}

/// The tab bar and its screens. A screen is made the first time it's opened, then kept.
class _Shell extends StatefulWidget {
  const _Shell({super.key, required this.tab, required this.bar, required this.screens});
  final ValueNotifier<int> tab;
  final Widget Function(int) bar;
  final List<Widget> screens;
  @override
  State<_Shell> createState() => _ShellState();
}

class _ShellState extends State<_Shell> {
  final _seen = <int>{};
  @override
  Widget build(BuildContext context) => ValueListenableBuilder(
    valueListenable: widget.tab,
    builder: (context, tab, _) {
      _seen.add(tab);
      return PopScope(
        canPop: tab == 0,
        onPopInvokedWithResult: (done, _) { if (!done) widget.tab.value = 0; },
        child: Scaffold(
          bottomNavigationBar: widget.bar(tab),
          body: AnnotatedRegion(value: darkStatus, child: SafeArea(bottom: false, child: IndexedStack(index: tab, children: [for (final (i, s) in widget.screens.indexed) _seen.contains(i) ? s : const SizedBox()]))),
        ),
      );
    },
  );
}
