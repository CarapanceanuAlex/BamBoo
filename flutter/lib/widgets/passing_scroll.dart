import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';

// A vertical scroller inside a vertical pager: a drag that cannot scroll it any further that way
// moves the pager instead, so tall content never traps a swipe.
class PassingScroll extends StatefulWidget {
  const PassingScroll({super.key, required this.child});

  final Widget child;

  @override
  State<PassingScroll> createState() => _PassingScrollState();
}

class _PassingScrollState extends State<PassingScroll> {
  final _inner = ScrollController();
  DragStartDetails? _start;
  // Whichever of the two this drag moves, settled by its first move.
  Drag? _drag;

  @override
  void dispose() {
    _drag?.cancel();
    _inner.dispose();
    super.dispose();
  }

  void _update(DragUpdateDetails details) {
    if (_drag == null) {
      final own = _inner.position;
      // A finger moving up scrolls forward.
      final more = details.delta.dy < 0
          ? own.extentAfter > 0
          : own.extentBefore > 0;
      final outer = Scrollable.maybeOf(context, axis: Axis.vertical)?.position;
      _drag = (more ? own : outer ?? own).drag(_start!, () => _drag = null);
    }
    _drag?.update(details);
  }

  @override
  Widget build(BuildContext context) => GestureDetector(
    onVerticalDragStart: (details) => _start = details,
    onVerticalDragUpdate: _update,
    onVerticalDragEnd: (details) => _drag?.end(details),
    onVerticalDragCancel: () => _drag?.cancel(),
    child: SingleChildScrollView(
      controller: _inner,
      // The drags above move it.
      physics: const NeverScrollableScrollPhysics(),
      child: widget.child,
    ),
  );
}
