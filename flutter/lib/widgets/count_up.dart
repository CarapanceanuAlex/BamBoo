import 'package:flutter/material.dart';

import '../theme/theme.dart';

// Shows `value`, stepping from the old number when it changes. No animation on first build.
class CountUp extends StatelessWidget {
  const CountUp(this.value, {super.key, required this.builder});

  final int value;
  final Widget Function(int shown) builder;

  @override
  Widget build(BuildContext context) {
    if (reduceMotion(context)) return builder(value);
    return TweenAnimationBuilder<int>(
      tween: IntTween(end: value),
      duration: const Duration(milliseconds: 540),
      builder: (_, shown, _) => builder(shown),
    );
  }
}
