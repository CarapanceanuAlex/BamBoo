const _months = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

// "24 December 2026", in the device's time zone.
String longDate(DateTime date) {
  final local = date.toLocal();
  return '${local.day} ${_months[local.month - 1]} ${local.year}';
}

// Compact age for notes: "now", "5m", "2h", "3d".
String timeAgo(DateTime then, DateTime now) {
  final minutes = now.difference(then).inMinutes;
  if (minutes < 1) return 'now';
  if (minutes < 60) return '${minutes}m';
  final hours = minutes ~/ 60;
  if (hours < 24) return '${hours}h';
  return '${hours ~/ 24}d';
}

// Post and comment age as a phrase: "Just now", "2h ago".
String timeAgoLabel(DateTime then, DateTime now) {
  final short = timeAgo(then, now);
  return short == 'now' ? 'Just now' : '$short ago';
}
