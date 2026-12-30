/// Days are plain 'YYYY-MM-DD' text and times are minutes after midnight, both on the salon's own clock.
/// The server does the time zone work, so nothing here depends on where the phone is.
library;

const _days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const _months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

DateTime day(String date) => DateTime.parse('${date}T12:00:00Z');
String dateOf(DateTime d) => '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';
String addDays(String date, int n) => dateOf(day(date).add(Duration(days: n)));

String weekdayName(String date) => _days[day(date).weekday - 1];
String longDay(String date) => '${weekdayName(date)} ${day(date).day} ${_months[day(date).month - 1]}';
String shortDay(String date) => '${weekdayName(date).substring(0, 3)} ${day(date).day}';
String dayMonth(String date) => '${day(date).day} ${_months[day(date).month - 1].substring(0, 3)}';
String dayMonthLong(String date) => '${day(date).day} ${_months[day(date).month - 1]}';
String monthName(String date) => _months[day(date).month - 1];

/// 780 becomes "1:00". Like the design, it leaves out am and pm because a salon day never repeats an hour.
String clock(int min) => '${(min ~/ 60 % 24 + 11) % 12 + 1}:${(min % 60).toString().padLeft(2, '0')}';
String length(int min) {
  final h = min ~/ 60, m = min % 60;
  return [if (h > 0) '$h h', if (m > 0 || h == 0) '$m min'].join(' ');
}

String money(int cents) {
  final whole = (cents ~/ 100).toString().replaceAllMapped(RegExp(r'\B(?=(\d{3})+$)'), (_) => ',');
  return '\$$whole${cents % 100 == 0 ? '' : '.${(cents % 100).toString().padLeft(2, '0')}'}';
}

String first(String name) => name.split(' ').first;
String lower(String s) => s.isEmpty ? s : s[0].toLowerCase() + s.substring(1);
String plural(int n, String one, [String? many]) => '$n ${n == 1 ? one : many ?? '${one}s'}';

/// When something happened, the way a message list shows it: a time today, a weekday this week, then a date.
String ago(DateTime at, {DateTime? now}) {
  final a = at.toLocal(), n = now ?? DateTime.now();
  final days = DateTime(n.year, n.month, n.day).difference(DateTime(a.year, a.month, a.day)).inDays;
  if (days <= 0) return clock(a.hour * 60 + a.minute);
  if (days < 7) return _days[a.weekday - 1].substring(0, 3);
  return '${a.day} ${_months[a.month - 1].substring(0, 3)}';
}
