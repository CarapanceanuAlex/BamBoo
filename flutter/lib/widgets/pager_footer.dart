import 'package:flutter/material.dart';

import '../theme/icons.dart';
import '../theme/theme.dart';
import 'pressable.dart';
import 'swipe_pager.dart';

// Dots and a Next link under a full-screen pager; no link on the last page.
class PagerFooter extends StatelessWidget {
  const PagerFooter({
    super.key,
    required this.count,
    required this.index,
    required this.onNext,
  });

  final int count;
  final int index;
  final VoidCallback onNext;

  @override
  Widget build(BuildContext context) => ConstrainedBox(
    constraints: const BoxConstraints(minHeight: minTouchTarget),
    child: Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      spacing: context.ui(Spacing.s2),
      children: [
        // Many pages at the largest size would not fit beside the link.
        Flexible(
          child: FittedBox(
            fit: BoxFit.scaleDown,
            child: PagerDots(count: count, index: index),
          ),
        ),
        if (index < count - 1)
          Pressable(
            label: 'Next',
            onTap: onNext,
            child: ConstrainedBox(
              constraints: const BoxConstraints(
                minWidth: minTouchTarget,
                minHeight: minTouchTarget,
              ),
              child: Padding(
                padding: EdgeInsets.symmetric(
                  horizontal: context.ui(Spacing.s2),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  spacing: context.ui(Spacing.s1),
                  children: [
                    Text(
                      'Next',
                      style: context.metrics.body.copyWith(
                        color: context.colors.primary,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    Icon(
                      MdiIcons.chevronRight,
                      size: context.ui(20),
                      color: context.colors.primary,
                    ),
                  ],
                ),
              ),
            ),
          ),
      ],
    ),
  );
}
