import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_error.dart';
import '../logic/tiers.dart';
import '../state/subscription.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import 'button.dart';
import 'field_error.dart';
import 'ticking.dart';

// Premium: start the weekly boost and watch its countdown.
class BoostRow extends ConsumerStatefulWidget {
  const BoostRow({super.key, required this.boost});

  final Boost boost;

  @override
  ConsumerState<BoostRow> createState() => _BoostRowState();
}

class _BoostRowState extends ConsumerState<BoostRow> {
  bool _busy = false;
  String _error = '';

  Future<void> _start() async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _error = '';
    });
    var error = '';
    try {
      await ref.read(subscriptionProvider.notifier).startBoost();
    } catch (e) {
      error = userMessage(e, 'Could not start your boost.');
    }
    if (mounted) {
      setState(() {
        _busy = false;
        _error = error;
      });
    }
  }

  @override
  Widget build(BuildContext context) => EverySecond(
    active: () =>
        boostPhase(widget.boost, DateTime.now()).phase != BoostPhase.ready,
    builder: (context) {
      final colors = context.colors;
      final metrics = context.metrics;
      final (:phase, :left) = boostPhase(widget.boost, DateTime.now());
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: context.ui(Spacing.s2),
        children: [
          Text(
            'Weekly boost',
            style: metrics.body.copyWith(
              color: colors.ink,
              fontWeight: FontWeight.w800,
            ),
          ),
          Text(switch (phase) {
            BoostPhase.active =>
              'You are shown first to others for ${formatCountdown(left)} more.',
            BoostPhase.cooldown => 'Next boost in ${formatCountdown(left)}.',
            BoostPhase.ready => 'Be shown first to others for 30 minutes.',
          }, style: metrics.caption.copyWith(color: colors.muted)),
          if (phase == BoostPhase.ready)
            Button(
              variant: ButtonVariant.gold,
              icon: MdiIcons.rocketLaunch,
              label: 'Boost now',
              small: true,
              loading: _busy,
              onPressed: _start,
            ),
          if (_error.isNotEmpty) FieldError(_error),
        ],
      );
    },
  );
}
