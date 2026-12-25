import 'dart:async';

import 'package:flutter/widgets.dart';

// Runs onPoll every `interval`, only while this widget is on screen and the app is in the
// foreground. A covered page or a hidden tab has its tickers off, which is how it is told.
class Poller extends StatefulWidget {
  const Poller({
    super.key,
    required this.interval,
    required this.onPoll,
    required this.child,
    this.onShow,
    this.onHide,
  });

  final Duration interval;
  // Must not overlap itself; the stores see to that.
  final VoidCallback onPoll;
  // Each time it comes on screen, and each time it leaves.
  final VoidCallback? onShow;
  final VoidCallback? onHide;
  final Widget child;

  @override
  State<Poller> createState() => _PollerState();
}

class _PollerState extends State<Poller> {
  late final AppLifecycleListener _lifecycle;
  Timer? _timer;
  bool _onScreen = false;

  @override
  void initState() {
    super.initState();
    _lifecycle = AppLifecycleListener(onStateChange: (_) => _update());
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _onScreen = TickerMode.valuesOf(context).enabled;
    _update();
  }

  void _update() {
    final app = WidgetsBinding.instance.lifecycleState;
    final active =
        _onScreen && (app == null || app == AppLifecycleState.resumed);
    if (active && _timer == null) {
      _timer = Timer.periodic(widget.interval, (_) => widget.onPoll());
      // Stores must not change while the tree is being built.
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted && _timer != null) widget.onShow?.call();
      });
    } else if (!active && _timer != null) {
      _stop();
    }
  }

  void _stop() {
    _timer?.cancel();
    _timer = null;
    widget.onHide?.call();
  }

  @override
  void dispose() {
    if (_timer != null) _stop();
    _lifecycle.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widget.child;
}
