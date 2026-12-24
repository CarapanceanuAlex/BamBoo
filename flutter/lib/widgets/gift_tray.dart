import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../logic/gifts.dart';
import '../models/message.dart';
import '../router.dart';
import '../state/wallet.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import 'button.dart';
import 'decor.dart';
import 'gift_card.dart';
import 'pressable.dart';
import 'slider.dart';

// Pick an item, choose how many with the slider, then send that many from your wallet.
class GiftTray extends ConsumerStatefulWidget {
  const GiftTray({
    super.key,
    required this.onGift,
    this.addsToDraft = false,
    this.onLeave,
  });

  final ValueChanged<Gift> onGift;
  // The gift waits in a draft ("Add") instead of being sent at once ("Send").
  final bool addsToDraft;
  // Called before the Shop opens, for a sheet that must get out of the way.
  final VoidCallback? onLeave;

  @override
  ConsumerState<GiftTray> createState() => _GiftTrayState();
}

class _GiftTrayState extends ConsumerState<GiftTray> {
  GiftKind? _selected;
  int _picked = 1;

  @override
  Widget build(BuildContext context) {
    final wallet = ref.watch(walletProvider);
    final colors = context.colors;
    final metrics = context.metrics;
    final label = metrics.label.copyWith(color: colors.ink);
    final caption = metrics.caption.copyWith(color: colors.muted);
    final owned = {
      GiftKind.bamboo: wallet?.bamboo ?? 0,
      GiftKind.lantern: wallet?.lanterns ?? 0,
      GiftKind.flute: wallet?.flutes ?? 0,
    };
    final selected = _selected;
    final most = selected == null ? 0 : min(owned[selected]!, maxGiftCount);
    // Clamped here so a wallet refresh that lowers the stock never sends too many.
    final count = max(1, min(_picked, most));
    final gap = context.ui(Spacing.s3);

    return Container(
      padding: EdgeInsets.symmetric(
        horizontal: Spacing.gutter,
        vertical: context.ui(Spacing.s3),
      ),
      decoration: BoxDecoration(
        border: Border(bottom: BorderSide(color: colors.border)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: gap,
        children: [
          Text('Send a gift', style: label),
          IntrinsicHeight(
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: context.ui(Spacing.s2),
              children: [
                for (final kind in GiftKind.values)
                  Expanded(child: _tile(context, kind, owned[kind]!)),
              ],
            ),
          ),
          if (selected != null) ...[
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text('How many?', style: label),
                Text('$count', style: label),
              ],
            ),
            Row(
              spacing: gap,
              children: [
                Text('1', style: caption),
                Expanded(
                  child: BambooSlider(
                    label: 'How many ${giftName(selected, one: false)} to send',
                    value: count,
                    min: 1,
                    max: max(most, 1),
                    onChanged: most > 1
                        ? (value) => setState(() => _picked = value)
                        : null,
                  ),
                ),
                Text('${max(most, 1)}', style: caption),
              ],
            ),
            Button(
              label:
                  '${widget.addsToDraft ? 'Add' : 'Send'} '
                  '${giftAmount(Gift(kind: selected, count: count))}',
              disabled: most < 1,
              onPressed: () =>
                  widget.onGift(Gift(kind: selected, count: count)),
            ),
          ],
          Button(
            label: 'Get more in the Shop',
            variant: ButtonVariant.secondary,
            icon: MdiIcons.store,
            onPressed: () {
              // Taken first: the sheet that holds the tray may be gone by then.
              final router = GoRouter.of(context);
              widget.onLeave?.call();
              router.go(Routes.shop);
            },
          ),
        ],
      ),
    );
  }

  Widget _tile(BuildContext context, GiftKind kind, int owned) {
    final colors = context.colors;
    final metrics = context.metrics;
    final empty = owned < 1;
    final on = _selected == kind;
    final radius = BorderRadius.circular(Radii.bubble);
    return Opacity(
      opacity: empty ? 0.4 : 1,
      child: Pressable(
        label: '${giftLabel(kind)}. You have $owned',
        selected: on,
        borderRadius: radius,
        onTap: empty
            ? null
            : () => setState(() {
                _selected = kind;
                _picked = 1;
              }),
        child: Container(
          padding: EdgeInsets.symmetric(
            horizontal: context.ui(Spacing.s1),
            vertical: context.ui(Spacing.s3),
          ),
          decoration: BoxDecoration(
            color: colors.background,
            border: Border.all(color: on ? colors.primary : colors.border),
            borderRadius: radius,
          ),
          child: Column(
            spacing: context.ui(Spacing.s1),
            children: [
              CurrencyIcon(kind: giftArt(kind), size: context.ui(44)),
              FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(
                  giftLabel(kind),
                  style: metrics.label.copyWith(color: colors.ink),
                ),
              ),
              Text(
                'You have $owned',
                textAlign: TextAlign.center,
                style: metrics.caption.copyWith(color: colors.muted),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
