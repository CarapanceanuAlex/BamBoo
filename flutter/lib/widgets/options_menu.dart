import 'dart:math';

import 'package:flutter/material.dart';

import '../theme/theme.dart';
import 'pressable.dart';

typedef OptionsMenuItem = ({
  String label,
  IconData icon,
  // Shown dimmed and not pressable, e.g. at the photo limit.
  bool enabled,
  VoidCallback onTap,
});

const _gap = 8.0;

// A small popover above the button that owns `anchor`. The chosen item runs once the menu is gone.
Future<void> showOptionsMenu(
  BuildContext anchor,
  List<OptionsMenuItem> items,
) async {
  final origin = (anchor.findRenderObject()! as RenderBox).localToGlobal(
    Offset.zero,
  );
  final chosen = await showGeneralDialog<OptionsMenuItem>(
    context: anchor,
    barrierDismissible: true,
    barrierLabel: 'Close menu',
    barrierColor: Colors.transparent,
    transitionDuration: reduceMotion(anchor)
        ? Duration.zero
        : const Duration(milliseconds: 150),
    pageBuilder: (context, _, _) => Stack(
      children: [
        Positioned(
          left: max(origin.dx, _gap),
          bottom: max(MediaQuery.sizeOf(context).height - origin.dy, 0) + _gap,
          child: _Menu(items: items),
        ),
      ],
    ),
  );
  if (chosen != null && anchor.mounted) chosen.onTap();
}

class _Menu extends StatelessWidget {
  const _Menu({required this.items});

  final List<OptionsMenuItem> items;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Container(
      constraints: BoxConstraints(minWidth: context.ui(176)),
      padding: EdgeInsets.all(context.ui(Spacing.s1)),
      decoration: BoxDecoration(
        color: colors.card,
        border: Border.all(color: colors.border),
        borderRadius: BorderRadius.circular(Radii.bubble),
        boxShadow: [
          BoxShadow(
            color: colors.shadow.withValues(alpha: 0.25),
            offset: const Offset(0, 4),
            blurRadius: 16,
          ),
        ],
      ),
      child: Material(
        type: MaterialType.transparency,
        child: IntrinsicWidth(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            mainAxisSize: MainAxisSize.min,
            children: [
              for (final item in items)
                Opacity(
                  opacity: item.enabled ? 1 : 0.4,
                  child: Pressable(
                    label: item.label,
                    onTap: item.enabled
                        ? () => Navigator.of(context).pop(item)
                        : null,
                    borderRadius: BorderRadius.circular(12),
                    child: Container(
                      constraints: const BoxConstraints(
                        minHeight: minTouchTarget,
                      ),
                      padding: EdgeInsets.symmetric(
                        horizontal: context.ui(Spacing.s3),
                      ),
                      child: Row(
                        spacing: context.ui(Spacing.s3),
                        children: [
                          Icon(
                            item.icon,
                            size: context.ui(22),
                            color: colors.primary,
                          ),
                          Text(
                            item.label,
                            style: context.metrics.button.copyWith(
                              color: colors.ink,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
