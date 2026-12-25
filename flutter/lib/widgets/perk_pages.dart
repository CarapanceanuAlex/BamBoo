// Full-screen perk pages (payment success, leaving a plan): a panda photo on top, the perk below.
import 'dart:math';

import 'package:flutter/material.dart';

import '../logic/perk_value.dart';
import '../logic/tiers.dart';
import '../models/photo.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import 'card_fill.dart';
import 'photo_image.dart';

const _icons = {
  Perk.likes: MdiIcons.heart,
  Perk.superLikes: MdiIcons.star,
  Perk.undos: MdiIcons.undoVariant,
  Perk.whoLikedYou: MdiIcons.eye,
  Perk.noAds: MdiIcons.advertisementsOff,
  Perk.impostorRadar: MdiIcons.incognito,
  Perk.bambooBonus: MdiIcons.grass,
  Perk.boost: MdiIcons.rocketLaunch,
  Perk.goldSeal: MdiIcons.seal,
};

// One page: the photo takes the free space, and large text on a small phone scrolls.
class PhotoPage extends StatelessWidget {
  const PhotoPage({
    super.key,
    required this.photo,
    required this.children,
    this.spacing = Spacing.s3,
  });

  final Photo photo;
  final List<Widget> children;
  // Before UI size.
  final double spacing;

  @override
  Widget build(BuildContext context) => CardFill(
    scrolls: true,
    spacing: context.ui(spacing),
    children: [
      SizedBox(height: context.ui(Spacing.s1)),
      Expanded(
        child: SizedBox(
          height: 120,
          child: ClipRRect(
            borderRadius: BorderRadius.circular(Radii.card),
            // Ink ground while the photo loads, or if it never does.
            child: ColoredBox(
              color: context.colors.ink,
              child: PhotoImage(photo.url, label: photo.alt),
            ),
          ),
        ),
      ),
      // Required wherever the photo shows.
      PhotoCredit(photo, links: true),
      ...children,
    ],
  );
}

// A centered heading of a perk page.
class PageTitle extends StatelessWidget {
  const PageTitle(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) => Semantics(
    header: true,
    child: Text(
      text,
      textAlign: TextAlign.center,
      style: context.metrics.title.copyWith(color: context.colors.ink),
    ),
  );
}

// One perk of `tier`. `losing`: the page tells what Free has instead. `active`: on screen now.
class PerkPage extends StatelessWidget {
  const PerkPage({
    super.key,
    required this.perk,
    required this.tier,
    required this.photo,
    required this.active,
    this.losing = false,
  });

  final Perk perk;
  final TierId tier;
  final Photo photo;
  final bool active;
  final bool losing;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final premium = perk.unlockedBy == TierId.premium;
    // Counted perks say what the plan gives now; "Included" ones need no line.
    final now = losing && perk.valueFor(TierId.free) != null
        ? 'Now: ${perk.valueFor(tier)}. '
        : '';
    return PhotoPage(
      photo: photo,
      children: [
        Center(
          child: Container(
            width: context.ui(72),
            height: context.ui(72),
            decoration: BoxDecoration(
              color: premium ? colors.gold : colors.primary,
              shape: BoxShape.circle,
            ),
            child: Icon(
              _icons[perk],
              size: context.ui(36),
              color: premium ? colors.onGold : colors.onPrimary,
            ),
          ),
        ),
        PageTitle(perk.label),
        _PerkValue(perk: perk, tier: tier, losing: losing, active: active),
        Padding(
          padding: EdgeInsets.symmetric(horizontal: context.ui(Spacing.s4)),
          child: Text(
            '$now${perk.pitch}',
            textAlign: TextAlign.center,
            style: context.metrics.button.copyWith(
              color: colors.ink,
              fontWeight: FontWeight.w400,
            ),
          ),
        ),
      ],
    );
  }
}

const _steps = 20;

// The perk's value, animated the first time its page is on screen: counting up then a pop on an
// upgrade; counting down, turning red, then a shake when switching down.
class _PerkValue extends StatefulWidget {
  const _PerkValue({
    required this.perk,
    required this.tier,
    required this.losing,
    required this.active,
  });

  final Perk perk;
  final TierId tier;
  final bool losing;
  final bool active;

  @override
  State<_PerkValue> createState() => _PerkValueState();
}

class _PerkValueState extends State<_PerkValue> with TickerProviderStateMixin {
  late final _count = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 800),
  );
  late final _kick = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 420),
  );
  late final _plan = widget.perk.valueFor(widget.tier) ?? '';
  late final _free = widget.perk.valueFor(TierId.free);
  late final _tween = widget.losing
      ? downgradeTween(_plan, _free)
      : upgradeTween(_free, _plan);
  bool _played = false;

  String get _last => !widget.losing
      ? _plan
      : _free == null
      ? 'Gone on Free'
      : 'Back to $_free';

  void _play() {
    if (!widget.active || _played || reduceMotion(context)) return;
    _played = true;
    if (_tween == null) {
      _kick.forward();
    } else {
      _count.forward().then((_) {
        if (mounted) _kick.forward();
      });
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _play();
  }

  @override
  void didUpdateWidget(_PerkValue old) {
    super.didUpdateWidget(old);
    // Swiped away mid-count: land on the final value rather than freezing halfway.
    if (!widget.active && _count.isAnimating) _count.value = 1;
    _play();
  }

  @override
  void dispose() {
    _count.dispose();
    _kick.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final reduced = reduceMotion(context);
    // Screen readers get the final value, not every step.
    return Semantics(
      label: _last,
      excludeSemantics: true,
      child: AnimatedBuilder(
        animation: Listenable.merge([_count, _kick]),
        builder: (context, _) {
          final tween = _tween;
          final step = (_count.value * _steps).floor();
          final done = reduced || tween == null || step >= _steps;
          final k = _kick.value;
          return Transform.translate(
            offset: Offset(
              widget.losing ? sin(k * 4 * pi) * 4 * (1 - k) : 0,
              0,
            ),
            child: Transform.scale(
              scale: widget.losing ? 1 : 1 + 0.25 * sin(k * pi),
              child: Text(
                done
                    ? _last
                    : tween.render(
                        tweenValue(tween.from, tween.to, step, _steps),
                      ),
                textAlign: TextAlign.center,
                style: context.metrics.lead.copyWith(
                  fontWeight: FontWeight.w700,
                  color: widget.losing
                      ? Color.lerp(
                          colors.ink,
                          colors.danger,
                          done ? 1 : step / _steps,
                        )
                      : colors.primary,
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}
