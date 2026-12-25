import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../router.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import 'pressable.dart';

// The 26px icon button of a pushed page's header.
class HeaderButton extends StatelessWidget {
  const HeaderButton({
    super.key,
    required this.label,
    required this.icon,
    required this.onTap,
  });

  final String label;
  final IconData icon;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Pressable(
    label: label,
    onTap: onTap,
    borderRadius: BorderRadius.circular(Radii.pill),
    child: SizedBox.square(
      dimension: minTouchTarget,
      child: Icon(icon, size: context.ui(26), color: context.colors.primary),
    ),
  );
}

// Back to where the page was opened from; Discover for a deep link.
void goBack(BuildContext context) =>
    context.canPop() ? context.pop() : context.go(Routes.discover);

// Back arrow, left-aligned title and an optional button on the right.
class ScreenHeader extends StatelessWidget {
  const ScreenHeader({
    super.key,
    required this.title,
    this.trailing,
    this.onBack,
  });

  final String title;
  final Widget? trailing;
  // Replaces going back.
  final VoidCallback? onBack;

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.symmetric(vertical: context.ui(Spacing.s3)),
    child: Row(
      spacing: context.ui(Spacing.s1),
      children: [
        HeaderButton(
          label: 'Back',
          icon: MdiIcons.arrowLeft,
          onTap: onBack ?? () => goBack(context),
        ),
        Expanded(
          child: Semantics(
            header: true,
            child: Text(
              title,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: context.metrics.title.copyWith(color: context.colors.ink),
            ),
          ),
        ),
        ?trailing,
      ],
    ),
  );
}
