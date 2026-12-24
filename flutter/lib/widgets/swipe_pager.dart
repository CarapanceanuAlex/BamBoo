import 'package:flutter/material.dart';

import '../theme/theme.dart';

// Swipeable pages that fill their parent: a quarter of the width or a flick turns the page, the ends give a
// little. `index` is controlled: a Next button just sets it.
class SwipePager extends StatefulWidget {
  const SwipePager({
    super.key,
    required this.pages,
    required this.index,
    required this.onIndexChanged,
  });

  final List<Widget> pages;
  final int index;
  final ValueChanged<int> onIndexChanged;

  @override
  State<SwipePager> createState() => _SwipePagerState();
}

class _SwipePagerState extends State<SwipePager>
    with SingleTickerProviderStateMixin {
  // The position in pages.
  late final _position = AnimationController.unbounded(
    vsync: this,
    value: widget.index.toDouble(),
  );
  // The page the position is heading to.
  late int _target;
  double _drag = 0;

  @override
  void initState() {
    super.initState();
    _target = widget.index;
  }

  @override
  void didUpdateWidget(SwipePager old) {
    super.didUpdateWidget(old);
    // A swipe already settled itself.
    if (widget.index != _target) _slide(widget.index);
  }

  @override
  void dispose() {
    _position.dispose();
    super.dispose();
  }

  void _slide(int to) {
    _target = to;
    if (reduceMotion(context)) {
      _position.value = to.toDouble();
    } else {
      _position.animateTo(
        to.toDouble(),
        duration: const Duration(milliseconds: 260),
        curve: Curves.easeOutCubic,
      );
    }
  }

  void _update(DragUpdateDetails details, double width) {
    _drag += details.primaryDelta!;
    final last = widget.pages.length - 1;
    final pastEnd =
        (_target == 0 && _drag > 0) || (_target == last && _drag < 0);
    _position.value = _target - (pastEnd ? _drag / 3 : _drag) / width;
  }

  void _end(DragEndDetails details, double width) {
    final velocity = details.primaryVelocity ?? 0;
    final forward = _drag < -width / 4 || velocity < -500;
    final back = _drag > width / 4 || velocity > 500;
    final from = _target;
    final to = forward && from < widget.pages.length - 1
        ? from + 1
        : back && from > 0
        ? from - 1
        : from;
    _slide(to);
    if (to != from) widget.onIndexChanged(to);
  }

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final width = constraints.maxWidth;
        return ClipRect(
          child: GestureDetector(
            behavior: HitTestBehavior.opaque,
            onHorizontalDragStart: (_) {
              _position.stop();
              _drag = 0;
            },
            onHorizontalDragUpdate: (details) => _update(details, width),
            onHorizontalDragEnd: (details) => _end(details, width),
            onHorizontalDragCancel: () => _slide(_target),
            child: AnimatedBuilder(
              animation: _position,
              builder: (context, _) => Stack(
                fit: StackFit.expand,
                children: [
                  for (final (i, page) in widget.pages.indexed)
                    Transform.translate(
                      offset: Offset((i - _position.value) * width, 0),
                      // Only the page on screen is read out.
                      child: ExcludeSemantics(
                        excluding: i != widget.index,
                        child: page,
                      ),
                    ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }
}

// Page dots under a SwipePager: the current one is a wider bar.
class PagerDots extends StatelessWidget {
  const PagerDots({super.key, required this.count, required this.index});

  final int count;
  final int index;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      container: true,
      label: 'Page ${index + 1} of $count',
      child: Row(
        mainAxisAlignment: MainAxisAlignment.center,
        spacing: context.ui(Spacing.s2),
        children: [
          for (var i = 0; i < count; i++)
            Container(
              width: context.ui(i == index ? 24 : 8),
              height: context.ui(8),
              decoration: BoxDecoration(
                color: i == index
                    ? context.colors.primary
                    : context.colors.border,
                borderRadius: BorderRadius.circular(Radii.pill),
              ),
            ),
        ],
      ),
    );
  }
}
