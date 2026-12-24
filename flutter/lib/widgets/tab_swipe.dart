import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';

import '../logic/tab_swipe.dart';
import '../theme/theme.dart';

// Pointers that went down where a drag keeps to itself.
final _taken = <int>{};

// Around anything whose own sideways drag must win: the Discover card area and sideways scrollers
// on tab pages, also when they are too short to scroll.
class NoTabSwipe extends StatelessWidget {
  const NoTabSwipe({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) => Listener(
    // Heard before the swipe's own listener, which is further out.
    onPointerDown: (event) => _taken.add(event.pointer),
    child: child,
  );
}

// The tab pages, side by side while a sideways drag is under way. They all stay mounted; at rest
// only the one in view is painted, takes touches, is read out and runs its tickers.
class TabSwipe extends StatefulWidget {
  const TabSwipe({
    super.key,
    required this.index,
    required this.onSelect,
    required this.children,
  });

  final int index;
  // A released swipe lands on this tab.
  final ValueChanged<int> onSelect;
  final List<Widget> children;

  @override
  State<TabSwipe> createState() => _TabSwipeState();
}

class _TabSwipeState extends State<TabSwipe>
    with SingleTickerProviderStateMixin {
  late final _position = AnimationController.unbounded(
    vsync: this,
    value: widget.index.toDouble(),
  );
  // The tab the swipe started from, until it has landed; it and its neighbours are painted.
  int? _from;
  bool _dragging = false;
  // How far a landing still had to go when the finger caught it, in px.
  double _carried = 0;
  double _width = 1;
  // The tab a released swipe asked for, until the nav has it.
  int? _target;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // A page opened over the tabs mid-swipe (a banner tap): the release must not switch.
    if (!(ModalRoute.isCurrentOf(context) ?? true)) _cancel();
  }

  @override
  void didUpdateWidget(TabSwipe old) {
    super.didUpdateWidget(old);
    if (widget.index == old.index) return;
    // The keyboard does not follow to another tab.
    FocusManager.instance.primaryFocus?.unfocus();
    final swiped = widget.index == _target;
    _target = null;
    // Not the swipe's doing (nav tap, Back, a link): the page jumps there.
    if (!swiped) {
      _position.value = widget.index.toDouble();
      _from = null;
      _dragging = false;
    }
  }

  @override
  void dispose() {
    _position.dispose();
    super.dispose();
  }

  void _start() {
    _position.stop();
    _dragging = true;
    _carried = (widget.index - _position.value) * _width;
    setState(() => _from = widget.index);
  }

  void _update(double dx) {
    if (!_dragging) return;
    _position.value = dragPosition(
      widget.index,
      dx + _carried,
      _width,
      widget.children.length,
    );
  }

  void _end(double dx, double velocity) {
    if (!_dragging) return;
    _dragging = false;
    final to = releaseTarget(
      widget.index,
      dx,
      velocity,
      _width,
      widget.children.length,
    );
    if (reduceMotion(context)) {
      _position.value = to.toDouble();
      setState(() => _from = null);
    } else {
      _position
          .animateTo(
            to.toDouble(),
            duration: const Duration(milliseconds: 200),
            curve: Curves.easeOutCubic,
          )
          .then((_) {
            if (mounted) setState(() => _from = null);
          });
    }
    // The nav changes on release; the slide is the only motion.
    if (to == widget.index) return;
    _target = to;
    widget.onSelect(to);
  }

  // Taken by the system, or a page opened over it: settle back where it was.
  void _cancel() => _end(0, 0);

  Widget _page(int i) {
    final shown = i == widget.index;
    final from = _from;
    return Offstage(
      offstage: !shown && (from == null || (i - from).abs() > 1),
      child: TickerMode(
        enabled: shown,
        child: ExcludeFocus(
          excluding: !shown,
          child: IgnorePointer(
            ignoring: !shown,
            child: ExcludeSemantics(
              excluding: !shown,
              child: AnimatedBuilder(
                animation: _position,
                child: RepaintBoundary(child: widget.children[i]),
                builder: (context, child) => Transform.translate(
                  offset: Offset((i - _position.value) * _width, 0),
                  child: child,
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, constraints) {
      _width = constraints.maxWidth;
      return RawGestureDetector(
        behavior: HitTestBehavior.opaque,
        gestures: {
          _TabDragRecognizer:
              GestureRecognizerFactoryWithHandlers<_TabDragRecognizer>(
                _TabDragRecognizer.new,
                (recognizer) => recognizer
                  ..onStart = _start
                  ..onUpdate = _update
                  ..onEnd = _end
                  ..onCancel = _cancel,
              ),
        },
        // Dragging is a shortcut; the nav is the accessible way.
        excludeFromSemantics: true,
        child: Stack(
          fit: StackFit.expand,
          children: [for (var i = 0; i < widget.children.length; i++) _page(i)],
        ),
      );
    },
  );
}

// Claims a touch only once it has gone sideways, and lets go as soon as it goes up or down, so
// taps and page scrolls stay untouched. Anything inside that drags sideways is quicker.
class _TabDragRecognizer extends OneSequenceGestureRecognizer {
  VoidCallback? onStart;
  ValueChanged<double>? onUpdate;
  void Function(double dx, double velocity)? onEnd;
  VoidCallback? onCancel;

  int? _pointer;
  Offset _origin = Offset.zero;
  VelocityTracker? _velocity;
  // Set once the sideways travel is enough; `_from` is where the drag counts from.
  double? _from;

  @override
  bool isPointerAllowed(PointerDownEvent event) =>
      !_taken.remove(event.pointer) &&
      event.buttons == kPrimaryButton &&
      super.isPointerAllowed(event);

  @override
  void addAllowedPointer(PointerDownEvent event) {
    if (_pointer != null) {
      // A second finger is no swipe, unless one is already under way.
      if (_from == null) _give(GestureDisposition.rejected);
      return;
    }
    super.addAllowedPointer(event);
    _pointer = event.pointer;
    _origin = event.position;
    _velocity = VelocityTracker.withKind(event.kind);
  }

  void _give(GestureDisposition disposition) {
    final pointer = _pointer;
    resolve(disposition);
    if (disposition == GestureDisposition.rejected && pointer != null) {
      stopTrackingPointer(pointer);
    }
  }

  @override
  void handleEvent(PointerEvent event) {
    if (event.pointer != _pointer) return;
    if (event is PointerMoveEvent) {
      _velocity?.addPosition(event.timeStamp, event.position);
      final moved = event.position - _origin;
      final from = _from;
      if (from != null) {
        onUpdate?.call(event.position.dx - from);
      } else if (moved.dy.abs() > swipeFailPx) {
        _give(GestureDisposition.rejected);
      } else if (moved.dx.abs() >= swipeActivatePx) {
        _from = event.position.dx;
        _give(GestureDisposition.accepted);
        onStart?.call();
      }
    } else if (event is PointerUpEvent) {
      final from = _from;
      if (from == null) {
        _give(GestureDisposition.rejected);
      } else {
        _from = null;
        onEnd?.call(
          event.position.dx - from,
          _velocity?.getVelocity().pixelsPerSecond.dx ?? 0,
        );
        stopTrackingPointer(event.pointer);
      }
    } else if (event is PointerCancelEvent) {
      if (_from != null) {
        _from = null;
        onCancel?.call();
      }
      _give(GestureDisposition.rejected);
    }
  }

  // Alone in the arena it wins at once; the drag still waits for the sideways travel.
  @override
  void acceptGesture(int pointer) {}

  @override
  void rejectGesture(int pointer) => stopTrackingPointer(pointer);

  @override
  void didStopTrackingLastPointer(int pointer) {
    _pointer = null;
    _from = null;
    _velocity = null;
  }

  @override
  String get debugDescription => 'tab swipe';
}
