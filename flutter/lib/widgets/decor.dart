import 'package:flutter/material.dart';

import '../logic/tiers.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';

const assetsPackage = 'bamboo_assets';

// Fills its parent; scenes and the shell all start at the screen top, so their backdrops line up.
class SumiBackdrop extends StatelessWidget {
  const SumiBackdrop({super.key});

  @override
  Widget build(BuildContext context) {
    // A pre-inverted image for dark mode, not a filter.
    final dark = Theme.of(context).brightness == Brightness.dark;
    return IgnorePointer(
      child: Image.asset(
        dark ? 'sumi-backdrop-dark.png' : 'sumi-backdrop.png',
        package: assetsPackage,
        fit: BoxFit.cover,
        width: double.infinity,
        height: double.infinity,
        opacity: const AlwaysStoppedAnimation(0.4),
        excludeFromSemantics: true,
      ),
    );
  }
}

class BambooCanopy extends StatelessWidget {
  const BambooCanopy({super.key});

  @override
  Widget build(BuildContext context) {
    final corner = Image.asset(
      'bamboo-corner.png',
      package: assetsPackage,
      width: 76,
      height: 76,
      fit: BoxFit.contain,
      excludeFromSemantics: true,
    );
    return IgnorePointer(
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          corner,
          Transform.flip(flipX: true, child: corner),
        ],
      ),
    );
  }
}

class BambooTabStripe extends StatelessWidget {
  const BambooTabStripe({super.key});

  @override
  Widget build(BuildContext context) {
    return IgnorePointer(
      child: ExcludeSemantics(
        child: SizedBox(
          height: 24,
          // Wider than the screen on purpose; the scroll view only clips it.
          child: SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            physics: const NeverScrollableScrollPhysics(),
            child: Row(
              children: [
                for (var i = 0; i < 5; i++)
                  Image.asset(
                    'bamboo-border-tight.png',
                    package: assetsPackage,
                    width: 133,
                    height: 24,
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class InkSeal extends StatelessWidget {
  const InkSeal({super.key, required this.glyph});

  final String glyph;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return ExcludeSemantics(
      child: Container(
        width: context.ui(36),
        height: context.ui(36),
        alignment: Alignment.center,
        decoration: BoxDecoration(
          color: colors.ink,
          borderRadius: BorderRadius.circular(Radii.seal),
          boxShadow: [Shadows.seal.of(colors.shadowDeep)],
        ),
        child: Text(
          glyph,
          style: context.metrics.sealGlyph.copyWith(color: colors.card),
        ),
      ),
    );
  }
}

// Space between the status bar and every screen's content (the faded part of the top strip).
const shellTopSpacer = 42.0;

double sceneTop(BuildContext context) =>
    MediaQuery.paddingOf(context).top + shellTopSpacer;

// The scene's top strip: solid background over the status bar, then an ease-out fade over the spacer.
class TopFade extends StatelessWidget {
  const TopFade({super.key});

  @override
  Widget build(BuildContext context) {
    final color = context.colors.background;
    return IgnorePointer(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          ColoredBox(
            color: color,
            child: SizedBox(height: MediaQuery.paddingOf(context).top),
          ),
          DecoratedBox(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [
                  for (final t in const [0.0, 0.25, 0.5, 0.75, 1.0])
                    color.withValues(alpha: (1 - t) * (1 - t)),
                ],
              ),
            ),
            child: const SizedBox(height: shellTopSpacer),
          ),
        ],
      ),
    );
  }
}

// Seal of a paid member next to their name: gold star for Premium, green leaf for Bamboo+.
class TierBadge extends StatelessWidget {
  const TierBadge({super.key, required this.tier, this.small = false});

  final TierId? tier;
  // Beside a name in a list or header.
  final bool small;

  @override
  Widget build(BuildContext context) {
    final tier = this.tier;
    if (tier == null || tier == TierId.free) return const SizedBox.shrink();
    final colors = context.colors;
    final premium = tier == TierId.premium;
    return Semantics(
      label: premium ? 'Premium member' : 'Bamboo+ member',
      child: Container(
        width: small ? 18 : 22,
        height: small ? 18 : 22,
        decoration: BoxDecoration(
          color: premium ? colors.gold : colors.primary,
          shape: BoxShape.circle,
        ),
        child: Icon(
          premium ? MdiIcons.starFourPoints : MdiIcons.leaf,
          size: small ? 11 : 13,
          color: premium ? colors.onGold : colors.onPrimary,
        ),
      ),
    );
  }
}

enum CurrencyKind {
  bamboo('bamboo-currency.png'),
  coin('coin-currency.png'),
  lantern('lantern.png'),
  flute('flute.png');

  const CurrencyKind(this.asset);

  final String asset;
}

// The Shop's art: the bamboo bundle, the panda coin bought with (test) money, and the two items.
class CurrencyIcon extends StatelessWidget {
  const CurrencyIcon({super.key, required this.kind, required this.size});

  final CurrencyKind kind;
  final double size;

  @override
  Widget build(BuildContext context) => Image.asset(
    kind.asset,
    package: assetsPackage,
    width: size,
    height: size,
    excludeFromSemantics: true,
  );
}
