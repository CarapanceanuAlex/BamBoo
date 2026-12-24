// How a perk's value animates on the upgrade and downgrade pages, as expo/src/perkValue.ts.
import 'dart:math';

typedef PerkTween = ({
  int from,
  int to,
  // Text around the number, e.g. "Back to 3 per day".
  String Function(int n) render,
  // Shown when the count ends; may differ from render(to), e.g. "Unlimited".
  String last,
});

({int n, String rest})? _leadingNumber(String? text) {
  final match = text == null ? null : RegExp(r'^(\d+)(.*)$').firstMatch(text);
  return match == null ? null : (n: int.parse(match[1]!), rest: match[2]!);
}

// From the Free value up to the plan's. "Unlimited" races up past the Free number, then shows the word.
PerkTween? upgradeTween(String? freeValue, String planValue) {
  final from = _leadingNumber(freeValue);
  if (from == null) return null;
  final to = _leadingNumber(planValue);
  if (to != null) {
    return to.n > from.n
        ? (
            from: from.n,
            to: to.n,
            render: (n) => '$n${to.rest}',
            last: planValue,
          )
        : null;
  }
  return (
    from: from.n,
    to: from.n * 4,
    render: (n) => '$n${from.rest}',
    last: planValue,
  );
}

// Counts down to the Free value, from the plan's number or (for "Unlimited") from triple the Free one.
PerkTween? downgradeTween(String planValue, String? freeValue) {
  final to = _leadingNumber(freeValue);
  if (to == null) return null;
  final start = _leadingNumber(planValue)?.n ?? to.n * 3;
  if (start <= to.n) return null;
  return (
    from: start,
    to: to.n,
    render: (n) => 'Back to $n${to.rest}',
    last: 'Back to $freeValue',
  );
}

// Ease-out step between from and to; the last step lands exactly on `to`.
int tweenValue(int from, int to, int step, int steps) {
  final t = min(1.0, step / steps);
  return (from + (to - from) * (1 - pow(1 - t, 3))).round();
}
