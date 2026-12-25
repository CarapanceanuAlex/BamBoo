import 'dart:async';
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';

import '../router.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import 'decor.dart';
import 'pressable.dart';
import 'shine.dart';

// The nav stays at default size (docs/design-system.md), so these are fixed.
const _navBaseHeight = 83.0;

double _safeBottom(BuildContext context) =>
    max(MediaQuery.paddingOf(context).bottom, 12);

// Tab pages pad their bottom by this so content clears the nav.
double bottomNavHeight(BuildContext context) =>
    _navBaseHeight + _safeBottom(context);

class BottomNav extends StatelessWidget {
  const BottomNav({
    super.key,
    required this.index,
    required this.onSelect,
    required this.onNewPost,
  });

  final int index;
  final ValueChanged<int> onSelect;
  // The Bamboon button, tapped while Bamboon is open.
  final VoidCallback onNewPost;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final tabs = [
      (Routes.discover, 'Discover', MdiIcons.compassOutline),
      (Routes.matches, 'Matches', MdiIcons.heartOutline),
      (Routes.bamboon, 'Bamboon', MdiIcons.plusCircleOutline),
      (Routes.shop, 'Shop', MdiIcons.storefrontOutline),
      (Routes.account, 'Account', MdiIcons.accountOutline),
    ];
    return Container(
      height: bottomNavHeight(context),
      decoration: BoxDecoration(
        color: colors.card,
        boxShadow: [Shadows.tab.of(colors.shadow)],
        border: Border(top: BorderSide(color: colors.border)),
      ),
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          const Positioned(
            top: -16,
            left: 0,
            right: 0,
            child: BambooTabStripe(),
          ),
          Positioned(
            left: 4,
            right: 4,
            bottom: _safeBottom(context),
            height: _navBaseHeight,
            child: Semantics(
              role: SemanticsRole.tabBar,
              container: true,
              explicitChildNodes: true,
              child: Row(
                children: [
                  for (final (i, (route, label, icon)) in tabs.indexed)
                    Expanded(
                      // The raised circle reaches into the top padding, and must take taps there.
                      child: route == Routes.bamboon
                          ? _BamboonTab(
                              active: i == index,
                              label: label,
                              icon: icon,
                              onOpenTab: () => onSelect(i),
                              onNewPost: onNewPost,
                            )
                          : Padding(
                              padding: const EdgeInsets.only(top: 8),
                              child: Center(
                                child: _tab(context, i, label, icon),
                              ),
                            ),
                    ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _tab(BuildContext context, int i, String label, IconData icon) {
    final colors = context.colors;
    final active = i == index;
    final color = active ? colors.primary : colors.muted;
    final radius = BorderRadius.circular(Radii.md);
    return Pressable(
      label: label,
      selected: active,
      tab: true,
      borderRadius: radius,
      onTap: () => onSelect(i),
      child: Container(
        // Fills its fifth of the bar; the Center around it would shrink it to the label.
        width: double.infinity,
        height: 54,
        decoration: BoxDecoration(
          color: active ? colors.secondary : null,
          borderRadius: radius,
        ),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          spacing: 3,
          children: [
            Icon(icon, size: 21, color: color),
            _NavLabel(label, color: color),
          ],
        ),
      ),
    );
  }
}

// Shrinks instead of wrapping at the large text sizes.
class _NavLabel extends StatelessWidget {
  const _NavLabel(this.label, {required this.color});

  final String label;
  final Color color;

  @override
  Widget build(BuildContext context) => FittedBox(
    fit: BoxFit.scaleDown,
    child: Text(
      label,
      maxLines: 1,
      style: context.metrics.meta.copyWith(color: color),
    ),
  );
}

const _popTime = Duration(milliseconds: 320);
// Taps before this are ignored even without the animation.
const _minPopTime = Duration(milliseconds: 250);
const _circle = 60.0;
const _lift = 14.0;

// While Bamboon is open its button morphs into the raised "+" that opens New post; it stays the
// Bamboon tab for screen readers.
class _BamboonTab extends StatefulWidget {
  const _BamboonTab({
    required this.active,
    required this.label,
    required this.icon,
    required this.onOpenTab,
    required this.onNewPost,
  });

  final bool active;
  final String label;
  final IconData icon;
  final VoidCallback onOpenTab;
  final VoidCallback onNewPost;

  @override
  State<_BamboonTab> createState() => _BamboonTabState();
}

class _BamboonTabState extends State<_BamboonTab>
    with SingleTickerProviderStateMixin {
  late final _progress = AnimationController(
    vsync: this,
    duration: _popTime,
    reverseDuration: const Duration(milliseconds: 200),
    value: widget.active ? 1 : 0,
  );
  // Runs while the circle pops in, so a quick double tap does not open New post.
  Timer? _popping;
  bool _pressed = false;

  @override
  void didUpdateWidget(_BamboonTab old) {
    super.didUpdateWidget(old);
    if (widget.active == old.active) return;
    final reduced = reduceMotion(context);
    _popping?.cancel();
    if (widget.active) {
      _popping = Timer(reduced ? _minPopTime : _popTime, () {});
    }
    if (reduced) {
      _progress.value = widget.active ? 1 : 0;
    } else if (widget.active) {
      _progress.forward();
    } else {
      _progress.reverse();
    }
  }

  @override
  void dispose() {
    _popping?.cancel();
    _progress.dispose();
    super.dispose();
  }

  void _tap() {
    if (!widget.active) {
      widget.onOpenTab();
    } else if (!(_popping?.isActive ?? false)) {
      widget.onNewPost();
    }
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Pressable(
      label: widget.active ? '${widget.label}, new post' : widget.label,
      selected: widget.active,
      tab: true,
      onTap: _tap,
      // The circle squishes instead of dimming.
      onHighlight: widget.active
          ? (pressed) => setState(() => _pressed = pressed)
          : null,
      child: SizedBox.expand(
        child: Padding(
          padding: const EdgeInsets.only(top: 8),
          child: AnimatedBuilder(
            animation: _progress,
            builder: (context, _) {
              final t = _progress.value;
              // The overshoot makes the circle pop on the way in.
              final pop = widget.active
                  ? Curves.easeOutBack.transform(t)
                  : Curves.easeInQuad.transform(t);
              return Stack(
                alignment: Alignment.center,
                clipBehavior: Clip.none,
                children: [
                  Opacity(
                    opacity: (1 - t / 0.45).clamp(0, 1),
                    child: Transform.scale(
                      scale: 1 - 0.4 * t,
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        spacing: 3,
                        children: [
                          Icon(widget.icon, size: 21, color: colors.muted),
                          _NavLabel(widget.label, color: colors.muted),
                        ],
                      ),
                    ),
                  ),
                  if (t > 0)
                    Opacity(
                      opacity: (t / 0.35).clamp(0, 1),
                      child: Transform.translate(
                        offset: Offset(0, -_lift * pop),
                        child: Transform.scale(
                          scale: 0.35 + 0.65 * pop,
                          child: AnimatedScale(
                            scale: _pressed && !reduceMotion(context)
                                ? 0.92
                                : 1,
                            duration: Duration(
                              milliseconds: _pressed ? 80 : 120,
                            ),
                            child: const _NewPostCircle(),
                          ),
                        ),
                      ),
                    ),
                ],
              );
            },
          ),
        ),
      ),
    );
  }
}

// A glowing circle with a gold ring and a shine, so it reads as the main action.
class _NewPostCircle extends StatelessWidget {
  const _NewPostCircle();

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Container(
      width: _circle,
      height: _circle,
      decoration: BoxDecoration(
        color: colors.primary,
        shape: BoxShape.circle,
        border: Border.all(color: colors.gold, width: 3),
        boxShadow: [
          BoxShadow(
            color: colors.primary.withValues(alpha: 0.55),
            offset: const Offset(0, 4),
            blurRadius: 16,
          ),
        ],
      ),
      child: Stack(
        alignment: Alignment.center,
        children: [
          const Positioned.fill(child: Shine(compact: true)),
          Icon(MdiIcons.plusThick, size: 30, color: colors.onPrimary),
        ],
      ),
    );
  }
}
