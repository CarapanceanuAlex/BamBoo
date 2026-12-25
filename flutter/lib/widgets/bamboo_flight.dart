import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../logic/bamboo_flight.dart';
import '../theme/theme.dart';
import 'decor.dart';

const _staggerMs = 70;
const _flightMs = 700;
const _drainStepMs = 45;

// What the counter shows while bamboo moves. Nulls and zeros mean the plain wallet.
@immutable
class FlightView {
  const FlightView({
    this.bamboo,
    this.landings = 0,
    this.spends = 0,
    this.spent = 0,
  });

  // Shown instead of the wallet's number.
  final int? bamboo;
  // Counts up with every bundle that lands, to bump the counter.
  final int landings;
  // Counts up with every purchase; `spent` floats away from the counter.
  final int spends;
  final int spent;
}

typedef _Flight = ({Offset from, Offset to, int count, int start, int end});

// Bamboo moving in and out of the counter on the page that owns it. Under reduced motion the number just changes.
class BambooFlight extends StatefulWidget {
  const BambooFlight({
    super.key,
    required this.counterKey,
    required this.builder,
  });

  // The part of the counter the bundles fly into.
  final GlobalKey counterKey;
  final Widget Function(BuildContext context, FlightView view) builder;

  @override
  State<BambooFlight> createState() => BambooFlightState();
}

class BambooFlightState extends State<BambooFlight>
    with SingleTickerProviderStateMixin {
  late final _time = AnimationController(vsync: this)..addListener(_tick);
  FlightView _view = const FlightView();
  _Flight? _flight;
  // Set while counting a purchase down.
  ({int from, int to, int steps})? _drain;
  int _landed = 0;

  @override
  void dispose() {
    _time.dispose();
    super.dispose();
  }

  void _show({int? bamboo, int? landings, int? spends, int? spent}) => setState(
    () => _view = FlightView(
      bamboo: bamboo,
      landings: landings ?? _view.landings,
      spends: spends ?? _view.spends,
      spent: spent ?? _view.spent,
    ),
  );

  void _stop() {
    _time.stop();
    _flight = null;
    _drain = null;
  }

  // Freezes the shown number before a wallet change lands, so it never flashes the new one.
  void hold(int value) {
    if (!mounted) return;
    _stop();
    _show(bamboo: value);
  }

  void release() {
    if (!mounted) return;
    _stop();
    _show();
  }

  // The middle of a widget, in this page's coordinates; the page's own middle when it is not laid out.
  Offset centerOf(GlobalKey key) {
    final box = context.findRenderObject()! as RenderBox;
    final target = key.currentContext?.findRenderObject();
    return target is RenderBox && target.attached && target.hasSize
        ? box.globalToLocal(
            target.localToGlobal(target.size.center(Offset.zero)),
          )
        : box.size.center(Offset.zero);
  }

  // Bundles from `from` into the counter, which counts up to `to` as they land.
  void fly({required Offset from, required int start, required int end}) {
    if (!mounted) return;
    if (reduceMotion(context) || end <= start) return release();
    _stop();
    final count = bundleCount(end - start);
    _landed = 0;
    _flight = (
      from: from,
      to: centerOf(widget.counterKey),
      count: count,
      start: start,
      end: end,
    );
    _show(bamboo: start);
    _time.duration = Duration(
      milliseconds: (count - 1) * _staggerMs + _flightMs,
    );
    _time.forward(from: 0).then((_) => release());
  }

  // After a purchase: the number counts down and "−amount" floats away.
  void drain({required int start, required int end}) {
    if (!mounted) return;
    final steps = (start - end).clamp(0, 10);
    if (reduceMotion(context) || steps == 0) return release();
    _stop();
    _drain = (from: start, to: end, steps: steps);
    HapticFeedback.lightImpact().ignore();
    _show(bamboo: start, spends: _view.spends + 1, spent: start - end);
    _time.duration = Duration(milliseconds: steps * _drainStepMs);
    _time.forward(from: 0).then((_) => release());
  }

  void _tick() {
    final elapsed = _time.value * _time.duration!.inMilliseconds;
    if (_drain case final drain?) {
      final step = elapsed ~/ _drainStepMs;
      final next = countUpValue(drain.from, drain.to, step, drain.steps);
      if (next != _view.bamboo) _show(bamboo: next);
    } else if (_flight case final flight?) {
      var landed = 0;
      while (landed < flight.count &&
          elapsed >= landed * _staggerMs + _flightMs) {
        landed++;
      }
      if (landed == _landed) return;
      _landed = landed;
      HapticFeedback.selectionClick().ignore();
      _show(
        bamboo: countUpValue(flight.start, flight.end, landed, flight.count),
        landings: _view.landings + 1,
      );
    }
  }

  @override
  Widget build(BuildContext context) => Stack(
    fit: StackFit.expand,
    children: [
      widget.builder(context, _view),
      if (_flight case final flight?)
        IgnorePointer(
          child: ExcludeSemantics(
            child: AnimatedBuilder(
              animation: _time,
              builder: (context, _) => Stack(
                children: [
                  for (var i = 0; i < flight.count; i++) _bundle(flight, i),
                ],
              ),
            ),
          ),
        ),
    ],
  );

  Widget _bundle(_Flight flight, int i) {
    final elapsed = _time.value * _time.duration!.inMilliseconds;
    final linear = (elapsed - i * _staggerMs) / _flightMs;
    if (linear <= 0 || linear >= 1) return const SizedBox.shrink();
    final t = Curves.easeInOutQuad.transform(linear);
    final size = context.ui(28);
    final at = arcPoint(
      flight.from,
      flight.to,
      t,
      70 + (i % 3) * 25,
      spreadFor(i, flight.count) * 90,
    );
    return Positioned(
      left: at.dx - size / 2,
      top: at.dy - size / 2,
      child: Transform.scale(
        scale: 1 - 0.4 * t,
        child: CurrencyIcon(kind: CurrencyKind.bamboo, size: size),
      ),
    );
  }
}
