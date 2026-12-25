import 'dart:math';

import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter/physics.dart';
import 'package:flutter/semantics.dart';

import '../logic/deck_ads.dart';
import '../logic/distance.dart';
import '../logic/interests.dart';
import '../logic/swipe.dart';
import '../logic/tiers.dart';
import '../models/panda.dart';
import '../theme/theme.dart';
import 'ad_card.dart';
import 'panda_card.dart';

const _levelTime = Duration(milliseconds: 220);
// Pause on the stamp when a button or action (not a drag) triggers the swipe.
const _stampBeat = Duration(milliseconds: 170);
const _flyTime = Duration(milliseconds: 250);
const _fadeTime = Duration(milliseconds: 200);
const _spring = SpringDescription(mass: 4, stiffness: 900, damping: 120);

// What a screen reader says for a panda card.
String pandaLabel(Panda panda) {
  final distance = panda.distanceKm;
  return '${panda.name}, ${panda.age}, ${distance == null ? '' : '${distanceAway(distance)} '}'
      'in ${panda.location}. ${panda.trait ?? ''} ${panda.bio} '
      'Interests: ${interestLabels(panda.interests).join(', ')}.';
}

// How far a card has to travel to count as gone, and what the commit ratio is measured against.
double swipeSpan(BuildContext context) =>
    min(MediaQuery.sizeOf(context).width, appMaxWidth);

// One card of the pack. Only the top one (index 0) takes drags and is read out. Dragging only moves
// layers around the card, the card itself is not rebuilt.
class SwipeCard extends StatefulWidget {
  const SwipeCard({
    super.key,
    required this.item,
    required this.index,
    required this.drag,
    required this.lead,
    required this.blockedPerk,
    required this.onSwiped,
    required this.onBlocked,
    required this.onCommit,
    required this.onOpenProfile,
    required this.onShop,
  });

  final DeckItem item;
  final int index;
  // This card's own drag, so a card still flying off never moves another.
  final ValueNotifier<Offset> drag;
  // The top card's drag; the cards behind read it to step forward.
  final ValueNotifier<Offset> lead;
  // The plan limit a swipe would hit right now: the card springs back and onBlocked fires.
  final Perk? Function(SwipeDirection direction) blockedPerk;
  final ValueChanged<SwipeDirection> onSwiped;
  final ValueChanged<Perk> onBlocked;
  // Fires once a swipe is accepted, as the card starts to leave (burst and haptics).
  final ValueChanged<SwipeDirection> onCommit;
  final ValueChanged<Panda> onOpenProfile;
  final VoidCallback onShop;

  @override
  State<SwipeCard> createState() => SwipeCardState();
}

class SwipeCardState extends State<SwipeCard> with TickerProviderStateMixin {
  // Displayed depth in the pack; a new card starts one level deeper and fades in.
  late final _level = AnimationController.unbounded(
    vsync: this,
    value: widget.index == 0 ? 0 : widget.index + 1,
  );
  late final _enter = AnimationController(vsync: this, duration: _levelTime);
  // Carries the drag to where it settles: back home, or off the screen.
  late final AnimationController _move =
      AnimationController.unbounded(vsync: this)..addListener(() {
        widget.drag.value = Offset.lerp(_from, _to, _move.value)!;
      });
  late final _fly = AnimationController(vsync: this);
  // The stamp of a button swipe.
  late final _force = AnimationController(vsync: this, duration: _stampBeat);
  // A card that comes back on top (undo) drops in from slightly above.
  late final double _rise = widget.index == 0 ? 24 : 0;
  Offset _from = Offset.zero;
  Offset _to = Offset.zero;
  SwipeDirection? _forced;
  SwipeDirection? _leaving;
  bool _entered = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_entered) return;
    _entered = true;
    if (reduceMotion(context)) {
      _level.value = widget.index.toDouble();
      _enter.animateTo(1, duration: _fadeTime);
    } else {
      _level.animateTo(widget.index.toDouble(), duration: _levelTime);
      _enter.forward();
    }
  }

  @override
  void didUpdateWidget(SwipeCard oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.index == widget.index) return;
    // Pushed back by a returning card mid-gesture: it must not keep that offset for later.
    if (oldWidget.index == 0 && _leaving == null) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted || _leaving != null) return;
        _move.stop();
        widget.drag.value = Offset.zero;
      });
    }
    final target = widget.index.toDouble();
    if (reduceMotion(context)) {
      _level.value = target;
      return;
    }
    // Start from the depth shown now, drag lift included, so the deck's reset can't jump it.
    _level.value = max(
      0,
      _level.value - packLift(oldWidget.lead.value, swipeSpan(context)),
    );
    _level.animateTo(target, duration: _levelTime);
  }

  @override
  void dispose() {
    for (final controller in [_level, _enter, _move, _fly, _force]) {
      controller.dispose();
    }
    super.dispose();
  }

  void _springBack() {
    if (reduceMotion(context)) {
      widget.drag.value = Offset.zero;
      return;
    }
    _from = widget.drag.value;
    _to = Offset.zero;
    _move.value = 0;
    _move.animateWith(SpringSimulation(_spring, 0, 1, 0));
  }

  // A choice from a button, the profile page or a screen reader.
  void swipe(SwipeDirection direction) => _flyOff(direction, staged: true);

  Future<void> _flyOff(SwipeDirection direction, {bool staged = false}) async {
    if (_leaving != null) return;
    final perk = widget.blockedPerk(direction);
    if (perk != null) {
      _springBack();
      widget.onBlocked(perk);
      return;
    }
    final reduced = reduceMotion(context);
    final height = MediaQuery.sizeOf(context).height;
    setState(() => _leaving = direction);
    _move.stop();
    if (staged) {
      _forced = direction;
      await _force.forward(from: 0);
      if (!mounted) return;
    }
    widget.onCommit(direction);
    if (reduced) {
      // Fade in place instead of sliding off.
      await _fly.animateTo(1, duration: _fadeTime);
    } else {
      final from = widget.drag.value;
      _from = from;
      _to = direction == SwipeDirection.superlike
          ? Offset(from.dx, -height)
          : Offset(
              (direction == SwipeDirection.like ? 1 : -1) *
                  swipeSpan(context) *
                  1.5,
              from.dy,
            );
      _move.value = 0;
      _fly.animateTo(1, duration: _flyTime);
      await _move.animateTo(1, duration: _flyTime, curve: Curves.easeInOut);
    }
    if (!mounted) return;
    widget.onSwiped(direction);
    // A card the deck keeps (a like that failed at once) must come back.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      widget.drag.value = Offset.zero;
      _fly.value = 0;
      _force.value = 0;
      _forced = null;
      setState(() => _leaving = null);
    });
  }

  void _dragEnd(DragEndDetails details) {
    if (_leaving != null) return;
    final direction = swipeDecision(
      widget.drag.value,
      details.velocity.pixelsPerSecond,
      swipeSpan(context),
    );
    direction == null ? _springBack() : _flyOff(direction);
  }

  @override
  Widget build(BuildContext context) {
    final active = widget.index == 0;
    final reduced = reduceMotion(context);
    final span = swipeSpan(context);
    final item = widget.item;
    final panda = item is PandaItem ? item.panda : null;

    final card = RepaintBoundary(
      child: switch (item) {
        PandaItem() => PandaCard(panda: item.panda, compact: true),
        AdItem() => AdCard(planTier: item.planTier, onShop: widget.onShop),
      },
    );
    final content = DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(Radii.card),
        boxShadow: [Shadows.swipe.of(context.colors.shadow)],
      ),
      child: Stack(
        fit: StackFit.expand,
        children: [
          card,
          if (active && panda != null)
            for (final direction in SwipeDirection.values)
              _Stamp(
                direction: direction,
                drag: widget.drag,
                force: _force,
                forced: () => _forced,
                span: span,
              ),
        ],
      ),
    );

    final moving = AnimatedBuilder(
      animation: Listenable.merge([widget.drag, _fly]),
      child: content,
      builder: (context, child) {
        // A leaving card keeps flying even when a returning one has taken the top.
        final offset = active || _leaving != null
            ? widget.drag.value
            : Offset.zero;
        final flown = _fly.value;
        final side = switch (_leaving) {
          SwipeDirection.like => 1,
          SwipeDirection.pass => -1,
          _ => 0,
        };
        final degrees = offset.dx / 20 + (reduced ? 0 : side * flown * 10);
        return Opacity(
          opacity: 1 - (reduced ? 0.5 : 0.25) * flown,
          child: Transform.translate(
            offset: offset,
            child: Transform.rotate(
              angle: degrees * pi / 180,
              child: Transform.scale(
                scale: reduced ? 1 : 1 - 0.08 * flown,
                child: child,
              ),
            ),
          ),
        );
      },
    );

    final gestured = GestureDetector(
      behavior: HitTestBehavior.opaque,
      excludeFromSemantics: true,
      // The distance covered before the drag was recognised counts too.
      dragStartBehavior: DragStartBehavior.down,
      onTap: active && panda != null
          ? () {
              if (_leaving == null) widget.onOpenProfile(panda);
            }
          : null,
      onPanStart: active ? (_) => _move.stop() : null,
      onPanUpdate: active
          ? (details) {
              if (_leaving == null) widget.drag.value += details.delta;
            }
          : null,
      onPanEnd: active ? _dragEnd : null,
      onPanCancel: active
          ? () {
              if (_leaving == null) _springBack();
            }
          : null,
      child: moving,
    );

    // An ad is left open to screen readers, so they can reach its button; the deck's buttons dismiss it.
    final described = Semantics(
      container: active && panda != null,
      excludeSemantics: active && panda != null,
      label: active && panda != null ? pandaLabel(panda) : null,
      customSemanticsActions: active && panda != null
          ? {
              CustomSemanticsAction(label: 'Like ${panda.name}'): () =>
                  swipe(SwipeDirection.like),
              CustomSemanticsAction(label: 'Pass on ${panda.name}'): () =>
                  swipe(SwipeDirection.pass),
              CustomSemanticsAction(label: 'Super-like ${panda.name}'): () =>
                  swipe(SwipeDirection.superlike),
              CustomSemanticsAction(
                label: "View ${panda.name}'s profile",
              ): () =>
                  widget.onOpenProfile(panda),
            }
          : null,
      child: gestured,
    );

    return IgnorePointer(
      ignoring: !active,
      child: ExcludeSemantics(
        excluding: !active,
        child: AnimatedBuilder(
          animation: Listenable.merge([_level, _enter, widget.lead]),
          child: described,
          builder: (context, child) {
            final lift = reduced ? 0.0 : packLift(widget.lead.value, span);
            final depth = max(0.0, _level.value - lift);
            final enter = _enter.value;
            final rise = reduced ? 0.0 : (1 - enter) * _rise;
            final grow = reduced ? 1.0 : 0.95 + 0.05 * enter;
            return Transform.translate(
              offset: Offset(0, depth * levelOffset - rise),
              child: Transform.scale(
                // Anchored at the bottom so lower levels peek out under the top card.
                alignment: Alignment.bottomCenter,
                scale: (1 - depth * levelShrink) * grow,
                child: Opacity(
                  opacity: packOpacity(depth) * enter,
                  child: child,
                ),
              ),
            );
          },
        ),
      ),
    );
  }
}

// Ink-seal stamp: grows in from 1.4x as the drag nears the commit point, then punches once it lands.
class _Stamp extends StatefulWidget {
  const _Stamp({
    required this.direction,
    required this.drag,
    required this.force,
    required this.forced,
    required this.span,
  });

  final SwipeDirection direction;
  final ValueNotifier<Offset> drag;
  final Animation<double> force;
  final SwipeDirection? Function() forced;
  final double span;

  @override
  State<_Stamp> createState() => _StampState();
}

class _StampState extends State<_Stamp> with SingleTickerProviderStateMixin {
  late final _punch = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 270),
  );
  late final _punchScale = TweenSequence([
    TweenSequenceItem(tween: Tween(begin: 1.0, end: 1.18), weight: 70),
    TweenSequenceItem(
      tween: Tween(
        begin: 1.18,
        end: 1.0,
      ).chain(CurveTween(curve: Curves.easeOutBack)),
      weight: 200,
    ),
  ]).animate(_punch);
  bool _landed = false;

  double get _progress => max(
    swipeProgress(widget.direction, widget.drag.value, widget.span),
    widget.forced() == widget.direction ? widget.force.value : 0,
  );

  void _check() {
    final landed = _progress >= 1;
    if (landed && !_landed && !reduceMotion(context)) _punch.forward(from: 0);
    _landed = landed;
  }

  @override
  void initState() {
    super.initState();
    widget.drag.addListener(_check);
    widget.force.addListener(_check);
  }

  @override
  void didUpdateWidget(_Stamp oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.drag == widget.drag) return;
    oldWidget.drag.removeListener(_check);
    widget.drag.addListener(_check);
  }

  @override
  void dispose() {
    widget.drag.removeListener(_check);
    widget.force.removeListener(_check);
    _punch.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final (text, color, turn, alignment) = switch (widget.direction) {
      SwipeDirection.like => ('LIKE', colors.primary, -12, Alignment.topLeft),
      SwipeDirection.pass => ('PASS', colors.danger, 12, Alignment.topRight),
      SwipeDirection.superlike => (
        'SUPER',
        colors.accent,
        0,
        Alignment.topCenter,
      ),
    };
    final reduced = reduceMotion(context);
    final seal = Transform.rotate(
      angle: turn * pi / 180,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
        decoration: BoxDecoration(
          color: colors.card,
          border: Border.all(color: color, width: 4),
          borderRadius: BorderRadius.circular(Radii.card),
        ),
        child: Text(
          text,
          style: context.metrics.cardName.copyWith(color: color),
        ),
      ),
    );
    return IgnorePointer(
      child: ExcludeSemantics(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(24, 32, 24, 0),
          child: Align(
            alignment: alignment,
            child: AnimatedBuilder(
              animation: Listenable.merge([widget.drag, widget.force, _punch]),
              child: seal,
              builder: (context, child) {
                final progress = _progress;
                return Opacity(
                  opacity: progress,
                  child: Transform.scale(
                    scale: reduced
                        ? 1
                        : (1.4 - 0.4 * progress) * _punchScale.value,
                    child: child,
                  ),
                );
              },
            ),
          ),
        ),
      ),
    );
  }
}
