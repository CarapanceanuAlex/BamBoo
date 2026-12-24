import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/scheduler.dart';

// Rebuilds with the time since it appeared, for looping decoration. Muted while its page is hidden.
class Elapsed extends StatefulWidget {
  const Elapsed({super.key, required this.builder});

  final Widget Function(BuildContext context, Duration elapsed) builder;

  @override
  State<Elapsed> createState() => _ElapsedState();
}

class _ElapsedState extends State<Elapsed> with SingleTickerProviderStateMixin {
  final _elapsed = ValueNotifier(Duration.zero);
  late final Ticker _ticker;

  @override
  void initState() {
    super.initState();
    _ticker = createTicker((elapsed) => _elapsed.value = elapsed)..start();
  }

  @override
  void dispose() {
    _ticker.dispose();
    _elapsed.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => ValueListenableBuilder(
    valueListenable: _elapsed,
    builder: (context, elapsed, _) => widget.builder(context, elapsed),
  );
}

// Rebuilds every second for a countdown, only while it runs and its page is on screen.
class EverySecond extends StatefulWidget {
  const EverySecond({super.key, required this.active, required this.builder});

  // Asked at every tick, so the last one stops itself.
  final bool Function() active;
  final WidgetBuilder builder;

  @override
  State<EverySecond> createState() => _EverySecondState();
}

class _EverySecondState extends State<EverySecond> {
  Timer? _timer;

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (widget.active() && TickerMode.valuesOf(context).enabled) {
      _timer ??= Timer.periodic(
        const Duration(seconds: 1),
        (_) => setState(() {}),
      );
    } else {
      _timer?.cancel();
      _timer = null;
    }
    return widget.builder(context);
  }
}
