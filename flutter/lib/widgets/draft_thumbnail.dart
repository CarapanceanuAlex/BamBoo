import 'package:flutter/material.dart';

import '../theme/icons.dart';
import '../theme/theme.dart';
import 'pressable.dart';

// Something waiting to be sent: its picture, with an X in the corner.
class DraftThumbnail extends StatelessWidget {
  const DraftThumbnail({
    super.key,
    required this.width,
    required this.height,
    required this.color,
    required this.removeLabel,
    required this.onRemove,
    required this.child,
  });

  final double width;
  final double height;
  // Behind the picture while it loads.
  final Color color;
  final String removeLabel;
  final VoidCallback onRemove;
  final Widget child;

  @override
  Widget build(BuildContext context) => Container(
    width: width,
    height: height,
    clipBehavior: Clip.antiAlias,
    decoration: BoxDecoration(
      color: color,
      border: Border.all(color: context.colors.border),
      borderRadius: BorderRadius.circular(Radii.md),
    ),
    child: Stack(
      fit: StackFit.expand,
      children: [
        child,
        Positioned(
          top: 0,
          right: 0,
          // A small dot with a full-size target.
          child: Pressable(
            label: removeLabel,
            onTap: onRemove,
            child: SizedBox.square(
              dimension: minTouchTarget,
              child: Align(
                alignment: Alignment.topRight,
                child: Container(
                  width: context.ui(24),
                  height: context.ui(24),
                  margin: EdgeInsets.all(context.ui(Spacing.s1)),
                  decoration: BoxDecoration(
                    color: context.colors.card,
                    shape: BoxShape.circle,
                  ),
                  child: Icon(
                    MdiIcons.close,
                    size: context.ui(14),
                    color: context.colors.ink,
                  ),
                ),
              ),
            ),
          ),
        ),
      ],
    ),
  );
}
