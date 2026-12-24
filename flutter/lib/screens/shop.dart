import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../api/api_error.dart';
import '../logic/payments.dart';
import '../logic/shop.dart';
import '../logic/tiers.dart';
import '../models/wallet.dart';
import '../router.dart';
import '../state/subscription.dart';
import '../state/wallet.dart';
import '../theme/icons.dart';
import '../theme/theme.dart';
import '../widgets/bamboo_counter.dart';
import '../widgets/bamboo_flight.dart';
import '../widgets/bottom_nav.dart';
import '../widgets/button.dart';
import '../widgets/checkout.dart';
import '../widgets/count_up.dart';
import '../widgets/currency_burst.dart';
import '../widgets/current_pill.dart';
import '../widgets/decor.dart';
import '../widgets/error_state.dart';
import '../widgets/field_error.dart';
import '../widgets/loading_state.dart';
import '../widgets/pressable.dart';
import '../widgets/shop_decor.dart';
import '../widgets/ticking.dart';

const _claim = 'claim';
const _lantern = 'useLantern';
const _flute = 'useFlute';

// Under this card width the button goes below its item.
const _sideBySide = 280.0;

CurrencyKind _art(ExchangeKind kind) => switch (kind) {
  ExchangeKind.bamboo => CurrencyKind.bamboo,
  ExchangeKind.lantern => CurrencyKind.lantern,
  ExchangeKind.flute => CurrencyKind.flute,
};

class ShopScreen extends ConsumerStatefulWidget {
  const ShopScreen({super.key});

  @override
  ConsumerState<ShopScreen> createState() => _ShopScreenState();
}

class _ShopScreenState extends ConsumerState<ShopScreen> {
  final _counter = GlobalKey();
  final _flight = GlobalKey<BambooFlightState>();
  // Where bundles start from: the Claim button and the exchange buttons.
  final _claimKey = GlobalKey();
  final _exchangeKeys = {
    for (final item in ExchangeItem.values) item: GlobalKey(),
  };
  // The one spend that is out, and the one that was refused with why.
  Object? _busy;
  ({Object id, String message})? _failed;

  WalletNotifier get _wallet => ref.read(walletStoreProvider.notifier);

  Future<void> _run(Object id, Future<void> Function() action) async {
    // Checked before any await, so a double tap cannot spend twice.
    if (_busy != null) return;
    setState(() {
      _busy = id;
      _failed = null;
    });
    ({Object id, String message})? failed;
    try {
      await action();
    } catch (error) {
      failed = (id: id, message: userMessage(error));
    }
    if (mounted) {
      setState(() {
        _busy = null;
        _failed = failed;
      });
    }
  }

  // The balance after an answer: a repeated clientId may have charged nothing this time.
  int _bambooNow(int before) => ref.read(walletProvider)?.bamboo ?? before;

  // Holds the old number while the request is out, so the counter never jumps ahead.
  Future<void> _holding(int bamboo, Future<void> Function() request) async {
    final flight = _flight.currentState!..hold(bamboo);
    try {
      await request();
    } catch (_) {
      flight.release();
      rethrow;
    }
  }

  Future<void> _claimDaily(int bamboo) => _run(_claim, () async {
    final flight = _flight.currentState!;
    final from = flight.centerOf(_claimKey);
    await _holding(bamboo, _wallet.claimDaily);
    flight.fly(from: from, start: bamboo, end: _bambooNow(bamboo));
  });

  // Bamboo bundles fly into the counter like the claim; lanterns and flutes just land in Treasures.
  Future<void> _exchange(ExchangeItem item, int bamboo) => _run(item, () async {
    final burst = ref.read(currencyBurstProvider.notifier);
    if (item.kind != ExchangeKind.bamboo) {
      await _wallet.exchange(item);
      burst.fire(_art(item.kind));
      return;
    }
    final flight = _flight.currentState!;
    final from = flight.centerOf(_exchangeKeys[item]!);
    await _holding(bamboo, () => _wallet.exchange(item));
    burst.fire(CurrencyKind.bamboo);
    flight.fly(from: from, start: bamboo, end: _bambooNow(bamboo));
  });

  Future<void> _buy(ShopItem item, int bamboo) => _run(item, () async {
    final flight = _flight.currentState!;
    await _holding(bamboo, () => _wallet.buy(item));
    flight.drain(start: bamboo, end: _bambooNow(bamboo));
  });

  // Shown in the card that was refused, so it is seen where the tap was.
  Widget? _error(Object id) =>
      _failed?.id == id ? FieldError(_failed!.message) : null;

  @override
  Widget build(BuildContext context) {
    final load = ref.watch(walletStoreProvider);
    final wallet = load.value;
    if (wallet == null) {
      return Center(
        child: SingleChildScrollView(
          child: load.failed
              ? ErrorState(
                  emoji: 'expressionless',
                  message: 'Could not load your bamboo.',
                  onRetry: _wallet.reload,
                )
              : const LoadingState(label: 'Opening the shop…'),
        ),
      );
    }
    return BambooFlight(
      key: _flight,
      counterKey: _counter,
      builder: (context, flight) => SingleChildScrollView(
        padding: EdgeInsets.fromLTRB(
          Spacing.gutter,
          sceneTop(context) + context.ui(Spacing.s3),
          Spacing.gutter,
          bottomNavHeight(context) + context.ui(24),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: context.ui(Spacing.s3),
          children: _content(context, wallet, flight),
        ),
      ),
    );
  }

  List<Widget> _content(
    BuildContext context,
    Wallet wallet,
    FlightView flight,
  ) {
    final colors = context.colors;
    final metrics = context.metrics;
    return [
      Row(
        spacing: context.ui(Spacing.s3),
        children: [
          Flexible(
            child: BambooCounter(
              link: false,
              flight: flight,
              bambooKey: _counter,
            ),
          ),
          Expanded(
            child: Text(
              'Test mode — no real money.',
              textAlign: TextAlign.right,
              style: metrics.caption.copyWith(
                color: colors.muted,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ],
      ),
      for (final kind in PaymentKind.values) PaymentNoticeCard(kind: kind),
      _Hero(wallet),
      _daily(context, wallet),
      const _SectionTitle('Exchange'),
      for (final item in ExchangeItem.values)
        _exchangeCard(context, item, wallet),
      const _SectionTitle('Spend'),
      for (final item in ShopItem.values) _spendCard(context, item, wallet),
      const _SectionTitle('Your treasures'),
      ..._treasures(context, wallet),
      const _SectionTitle('Get coins'),
      for (final pack in CoinPack.values) _packCard(context, pack),
      const _SectionTitle('Plans'),
      for (final tier in TierId.values) _planCard(context, tier),
    ];
  }

  Widget _daily(BuildContext context, Wallet wallet) {
    final colors = context.colors;
    final metrics = context.metrics;
    final title = metrics.body.copyWith(
      color: colors.ink,
      fontWeight: FontWeight.w800,
    );
    if (!wallet.canClaim) {
      final wait = untilReset(wallet.nextDailyClaimAt, DateTime.now());
      return _PaperCard(
        children: [
          Text('Daily bamboo', style: title),
          Text(
            'You claimed today. Come back tomorrow${wait.isEmpty ? '.' : ' (in $wait).'}',
            style: metrics.caption.copyWith(color: colors.muted),
          ),
          ?_error(_claim),
        ],
      );
    }
    final cream = colors.lanternGlyph;
    final busy = _busy == _claim;
    final radius = BorderRadius.circular(Radii.pill);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: context.ui(Spacing.s2),
      children: [
        Container(
          padding: EdgeInsets.all(context.ui(Spacing.s4)),
          decoration: BoxDecoration(
            color: colors.lacquer,
            border: Border.all(color: colors.accent, width: 2),
            borderRadius: BorderRadius.circular(Radii.card),
            boxShadow: [Shadows.section.of(colors.shadow)],
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: context.ui(Spacing.s2),
            children: [
              Row(
                spacing: context.ui(Spacing.s3),
                children: [
                  ExcludeSemantics(
                    child: Container(
                      width: context.ui(44),
                      height: context.ui(44),
                      alignment: Alignment.center,
                      decoration: BoxDecoration(
                        color: cream,
                        border: Border.all(color: colors.accent),
                        shape: BoxShape.circle,
                      ),
                      child: Text(
                        '福',
                        style: metrics.sealGlyph.copyWith(
                          color: colors.lacquer,
                        ),
                      ),
                    ),
                  ),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Daily bamboo',
                          style: metrics.section.copyWith(color: cream),
                        ),
                        Text(
                          'Claim $dailyBamboo free bamboo once a day.',
                          style: metrics.caption.copyWith(color: cream),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              Pressable(
                key: _claimKey,
                label: 'Claim $dailyBamboo bamboo',
                borderRadius: radius,
                onTap: busy ? null : () => _claimDaily(wallet.bamboo),
                child: Container(
                  constraints: const BoxConstraints(minHeight: minTouchTarget),
                  padding: EdgeInsets.symmetric(
                    horizontal: context.ui(Spacing.s4),
                    vertical: context.ui(Spacing.s2),
                  ),
                  decoration: BoxDecoration(color: cream, borderRadius: radius),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    spacing: context.ui(Spacing.s2),
                    children: [
                      if (busy)
                        SizedBox.square(
                          dimension: context.ui(20),
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: colors.lacquer,
                          ),
                        )
                      else
                        Icon(
                          MdiIcons.giftOutline,
                          size: context.ui(20),
                          color: colors.lacquer,
                        ),
                      Flexible(
                        child: Text(
                          'Claim $dailyBamboo bamboo',
                          textAlign: TextAlign.center,
                          style: metrics.button.copyWith(color: colors.lacquer),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ),
        ?_error(_claim),
      ],
    );
  }

  Widget _exchangeCard(BuildContext context, ExchangeItem item, Wallet wallet) {
    final short = item.cost - wallet.coins;
    return _PaperCard(
      children: [
        _ItemRow(
          art: CurrencyIcon(
            kind: _art(item.kind),
            size: context.ui(item.kind == ExchangeKind.bamboo ? 48 : 56),
          ),
          title: item.label,
          note: item.note,
          button: Button(
            key: _exchangeKeys[item],
            shiny: true,
            inline: true,
            variant: ButtonVariant.gold,
            leading: CurrencyIcon(
              kind: CurrencyKind.coin,
              size: context.ui(24),
            ),
            label: '${item.cost}',
            semanticLabel: 'Get ${item.label} for ${item.cost} coins',
            disabled: short > 0,
            loading: _busy == item,
            onPressed: () => _exchange(item, wallet.bamboo),
          ),
        ),
        if (short > 0)
          _muted(context, 'Not enough coins: you need $short more.'),
        ?_error(item),
      ],
    );
  }

  Widget _spendCard(BuildContext context, ShopItem item, Wallet wallet) {
    final colors = context.colors;
    final short = item.cost - wallet.bamboo;
    return _PaperCard(
      children: [
        _ItemRow(
          art: Container(
            width: context.ui(40),
            height: context.ui(40),
            decoration: BoxDecoration(
              color: colors.lacquer,
              shape: BoxShape.circle,
            ),
            child: Icon(
              item.kind == Perk.superLikes
                  ? MdiIcons.star
                  : MdiIcons.undoVariant,
              size: context.ui(22),
              color: colors.lanternGlyph,
            ),
          ),
          title: item.label,
          button: Button(
            shiny: true,
            inline: true,
            variant: ButtonVariant.gold,
            leading: CurrencyIcon(
              kind: CurrencyKind.bamboo,
              size: context.ui(24),
            ),
            label: '${item.cost}',
            semanticLabel: 'Buy ${item.label} for ${item.cost} bamboo',
            disabled: short > 0,
            loading: _busy == item,
            onPressed: () => _buy(item, wallet.bamboo),
          ),
        ),
        if (short > 0)
          _muted(context, 'Not enough bamboo: you need $short more.'),
        ?_error(item),
      ],
    );
  }

  // Owned lanterns and flutes, with the time left while one is active.
  List<Widget> _treasures(BuildContext context, Wallet wallet) {
    final boost = ref.watch(planProvider).subscription?.boost;
    final until = wallet.likesUnlockedUntil;
    bool lit() =>
        boost != null &&
        boostPhase(boost, DateTime.now()).phase == BoostPhase.active;
    bool playing() => isFluteActive(until, DateTime.now());

    // What differs between the two treasures.
    final treasures = [
      (
        id: _lantern,
        kind: ExchangeKind.lantern,
        count: wallet.lanterns,
        name: 'Lanterns',
        icon: MdiIcons.fire,
        running: lit,
        left: () => boostPhase(boost!, DateTime.now()).left,
        idle: 'Shows your profile first for 30 minutes.',
        lit: 'Lit: you are shown first for',
        use: 'Light a lantern',
        again: 'Light another',
        // A running boost can be extended.
        stacks: true,
        spend: ref.read(subscriptionProvider.notifier).lightLantern,
      ),
      (
        id: _flute,
        kind: ExchangeKind.flute,
        count: wallet.flutes,
        name: 'Flutes',
        icon: MdiIcons.music,
        running: playing,
        left: () => until!.difference(DateTime.now()),
        idle: 'Shows who liked you for 24 hours.',
        lit: 'Playing: you can see who liked you for',
        use: 'Play the flute',
        again: 'Playing',
        stacks: false,
        spend: _wallet.playFlute,
      ),
    ];

    return [
      for (final item in treasures)
        EverySecond(
          key: ValueKey(item.id),
          active: item.running,
          builder: (context) {
            final running = item.running();
            final blocked = running && !item.stacks;
            return _PaperCard(
              children: [
                Row(
                  spacing: context.ui(Spacing.s3),
                  children: [
                    CurrencyIcon(kind: _art(item.kind), size: context.ui(56)),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '${item.name}: ${item.count}',
                            style: context.metrics.body.copyWith(
                              color: context.colors.ink,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                          _muted(
                            context,
                            running
                                ? '${item.lit} ${formatCountdown(item.left())} more.'
                                : item.idle,
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                Button(
                  shiny: true,
                  small: true,
                  variant: ButtonVariant.gold,
                  icon: item.icon,
                  label: running ? item.again : item.use,
                  disabled: item.count < 1 || blocked,
                  loading: _busy == item.id,
                  onPressed: () => _run(item.id, item.spend),
                ),
                if (item.count < 1 && !blocked)
                  _muted(context, 'You have none. Get one in the Exchange.'),
                ?_error(item.id),
              ],
            );
          },
        ),
    ];
  }

  Widget _packCard(BuildContext context, CoinPack pack) {
    final colors = context.colors;
    final metrics = context.metrics;
    final tag = pack.tag;
    final card = _PaperCard(
      border: pack.best
          ? Border.all(color: colors.gold, width: 2)
          : Border.all(color: colors.accent),
      // A soft gold glow for the best-value pack.
      shadow: pack.best
          ? BoxShadow(
              color: colors.gold.withValues(alpha: 0.45),
              blurRadius: 14,
            )
          : null,
      children: [
        _ItemRow(
          art: CurrencyIcon(kind: CurrencyKind.coin, size: context.ui(72)),
          titleWidget: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: context.ui(Spacing.s1),
            children: [
              Text(
                '${pack.coins} coins',
                style: metrics.heading.copyWith(color: colors.ink),
              ),
              // The best-value pack wears the sticker instead of a text tag.
              if (tag != null && !pack.best)
                Container(
                  padding: EdgeInsets.symmetric(
                    horizontal: context.ui(Spacing.s2),
                    vertical: 2,
                  ),
                  decoration: BoxDecoration(
                    color: colors.lacquer,
                    borderRadius: BorderRadius.circular(Radii.seal),
                  ),
                  child: WaveText(
                    tag,
                    style: metrics.meta.copyWith(
                      color: colors.lanternGlyph,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
            ],
          ),
          button: Button(
            shiny: true,
            inline: true,
            variant: ButtonVariant.gold,
            label: pack.priceLabel,
            semanticLabel: 'Buy ${pack.coins} coins for ${pack.priceLabel}',
            onPressed: () => showCheckout(
              context,
              product: PackProduct(pack),
              title: 'Get ${pack.coins} coins?',
              banner: 'Test mode — no real money',
              message:
                  '${pack.coins} coins cost ${pack.priceLabel}. You pay on the Mollie test page; no real card is needed.',
            ),
          ),
        ),
      ],
    );
    return pack.best ? _stickered(context, card) : card;
  }

  Widget _stickered(BuildContext context, Widget card, {bool right = false}) =>
      Stack(
        clipBehavior: Clip.none,
        children: [
          card,
          Positioned(
            top: -context.ui(21),
            left: right ? null : -context.ui(8),
            right: right ? -context.ui(8) : null,
            child: BestSellerSticker(right: right),
          ),
        ],
      );

  Widget _planCard(BuildContext context, TierId tier) {
    final colors = context.colors;
    final metrics = context.metrics;
    final current = tier == ref.watch(planProvider.select((p) => p.tier));
    final bonus = monthlyBonus(tier);
    final card = _PaperCard(
      border: Border.all(
        color: switch (tier) {
          TierId.free => colors.borderStrong,
          TierId.plus => colors.primary,
          TierId.premium => colors.gold,
        },
        width: 2,
      ),
      children: [
        Wrap(
          spacing: context.ui(Spacing.s2),
          runSpacing: context.ui(Spacing.s1),
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            Text(
              tier.label,
              style: metrics.section.copyWith(color: colors.ink),
            ),
            TierBadge(tier: tier, small: true),
            if (current) const CurrentPill(),
          ],
        ),
        Text(
          formatPrice(tier),
          style: metrics.button.copyWith(color: colors.ink),
        ),
        if (bonus > 0) _muted(context, '+$bonus bamboo every month'),
        if (!current)
          Button(
            shiny: tier != TierId.free,
            small: true,
            variant: tier == TierId.free
                ? ButtonVariant.secondary
                : ButtonVariant.gold,
            label: tier == TierId.free ? 'Switch to Free' : 'Get ${tier.label}',
            onPressed: () => context.push(
              tier == TierId.free
                  ? Routes.downgrade
                  : Routes.paywallPage(plan: tier),
            ),
          ),
      ],
    );
    return tier == TierId.plus ? _stickered(context, card, right: true) : card;
  }
}

Widget _muted(BuildContext context, String text) => Text(
  text,
  style: context.metrics.caption.copyWith(color: context.colors.muted),
);

// Warm paper card with a gold hairline; the Shop's card look.
class _PaperCard extends StatelessWidget {
  const _PaperCard({required this.children, this.border, this.shadow});

  final List<Widget> children;
  final BoxBorder? border;
  final BoxShadow? shadow;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Container(
      padding: EdgeInsets.all(context.ui(Spacing.s4)),
      decoration: BoxDecoration(
        color: colors.paper,
        border: border ?? Border.all(color: colors.accent),
        borderRadius: BorderRadius.circular(Radii.card),
        boxShadow: [shadow ?? Shadows.section.of(colors.shadow)],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: context.ui(Spacing.s2),
        children: children,
      ),
    );
  }
}

// Art, name and button on one line; the button drops below when they cannot share it.
class _ItemRow extends StatelessWidget {
  const _ItemRow({
    required this.art,
    required this.button,
    this.title,
    this.titleWidget,
    this.note,
  });

  final Widget art;
  final Widget button;
  final String? title;
  final Widget? titleWidget;
  final String? note;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, box) {
      final text =
          titleWidget ??
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                title!,
                style: context.metrics.body.copyWith(
                  color: context.colors.ink,
                  fontWeight: FontWeight.w700,
                ),
              ),
              if (note case final note?) _muted(context, note),
            ],
          );
      final beside = box.maxWidth >= context.ui(_sideBySide);
      final row = Row(
        spacing: context.ui(Spacing.s3),
        children: [
          art,
          Expanded(child: text),
          if (beside) button,
        ],
      );
      return beside
          ? row
          : Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: context.ui(Spacing.s2),
              children: [
                row,
                Align(alignment: Alignment.centerRight, child: button),
              ],
            );
    },
  );
}

// Lantern dot, title and a thin gold line that runs to the edge.
class _SectionTitle extends StatelessWidget {
  const _SectionTitle(this.title);

  final String title;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    return Padding(
      padding: EdgeInsets.only(top: context.ui(Spacing.s4)),
      child: LayoutBuilder(
        builder: (context, box) => Row(
          spacing: context.ui(Spacing.s3),
          children: [
            Container(
              width: 10,
              height: 10,
              decoration: BoxDecoration(
                color: colors.lacquer,
                shape: BoxShape.circle,
              ),
            ),
            // Wraps at large text, and leaves the line the rest.
            ConstrainedBox(
              constraints: BoxConstraints(
                maxWidth: box.maxWidth - 10 - 2 * context.ui(Spacing.s3),
              ),
              child: Semantics(
                header: true,
                child: Text(
                  title,
                  style: context.metrics.section.copyWith(color: colors.ink),
                ),
              ),
            ),
            Expanded(child: Container(height: 1, color: colors.accent)),
          ],
        ),
      ),
    );
  }
}

// The market's front: balances, extras and items owned.
class _Hero extends StatelessWidget {
  const _Hero(this.wallet);

  final Wallet wallet;

  @override
  Widget build(BuildContext context) {
    final colors = context.colors;
    final metrics = context.metrics;
    Widget balance(
      CurrencyKind kind,
      int value,
      int shown,
      String name,
    ) => Semantics(
      container: true,
      excludeSemantics: true,
      label: '$value $name',
      child: Row(
        mainAxisSize: MainAxisSize.min,
        spacing: context.ui(Spacing.s3),
        children: [
          CurrencyIcon(kind: kind, size: context.ui(64)),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('$shown', style: metrics.title.copyWith(color: colors.ink)),
              Text(name, style: metrics.caption.copyWith(color: colors.muted)),
            ],
          ),
        ],
      ),
    );
    Widget pill(Widget art, String text) => Container(
      padding: EdgeInsets.symmetric(
        horizontal: context.ui(Spacing.s3),
        vertical: context.ui(Spacing.s1),
      ),
      decoration: BoxDecoration(
        color: colors.card,
        border: Border.all(color: colors.accent),
        borderRadius: BorderRadius.circular(Radii.pill),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        spacing: context.ui(Spacing.s1),
        children: [
          art,
          Flexible(
            child: Text(text, style: metrics.label.copyWith(color: colors.ink)),
          ),
        ],
      ),
    );
    Widget icon(IconData data) =>
        Icon(data, size: context.ui(16), color: colors.accent);
    Widget item(CurrencyKind kind) =>
        CurrencyIcon(kind: kind, size: context.ui(20));
    final radius = BorderRadius.circular(Radii.card);

    return DecoratedBox(
      decoration: BoxDecoration(
        borderRadius: radius,
        boxShadow: [Shadows.section.of(colors.shadow)],
      ),
      child: Container(
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(color: colors.paper, borderRadius: radius),
        foregroundDecoration: BoxDecoration(
          border: Border.all(color: colors.accent, width: 2),
          borderRadius: radius,
        ),
        child: Stack(
          children: [
            const Positioned.fill(child: SumiBackdrop()),
            const Positioned.fill(child: Mist()),
            const Positioned(top: 0, left: 0, right: 0, child: BambooCanopy()),
            Padding(
              padding: EdgeInsets.fromLTRB(
                context.ui(Spacing.s4),
                context.ui(Spacing.s5),
                context.ui(Spacing.s4),
                context.ui(Spacing.s4),
              ),
              child: SizedBox(
                width: double.infinity,
                child: Column(
                  spacing: context.ui(Spacing.s3),
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      spacing: context.ui(Spacing.s2),
                      children: [
                        // A small red seal stamp.
                        ExcludeSemantics(
                          child: Container(
                            width: context.ui(32),
                            height: context.ui(32),
                            alignment: Alignment.center,
                            decoration: BoxDecoration(
                              color: colors.lacquer,
                              borderRadius: BorderRadius.circular(Radii.seal),
                            ),
                            child: Text(
                              '竹',
                              style: metrics.label.copyWith(
                                color: colors.lanternGlyph,
                              ),
                            ),
                          ),
                        ),
                        Flexible(
                          child: Semantics(
                            header: true,
                            child: Text(
                              'Bamboo Market',
                              textAlign: TextAlign.center,
                              style: metrics.heading.copyWith(
                                color: colors.ink,
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                    Wrap(
                      alignment: WrapAlignment.center,
                      spacing: context.ui(Spacing.s6),
                      runSpacing: context.ui(Spacing.s2),
                      children: [
                        balance(
                          CurrencyKind.bamboo,
                          wallet.bamboo,
                          wallet.bamboo,
                          'bamboo',
                        ),
                        CountUp(
                          wallet.coins,
                          builder: (shown) => balance(
                            CurrencyKind.coin,
                            wallet.coins,
                            shown,
                            'coins',
                          ),
                        ),
                      ],
                    ),
                    Wrap(
                      alignment: WrapAlignment.center,
                      spacing: context.ui(Spacing.s2),
                      runSpacing: context.ui(Spacing.s2),
                      children: [
                        pill(
                          icon(MdiIcons.star),
                          'Extra super-likes: ${wallet.extraSuperLikes}',
                        ),
                        pill(
                          icon(MdiIcons.undoVariant),
                          'Extra undos: ${wallet.extraUndos}',
                        ),
                        pill(
                          item(CurrencyKind.lantern),
                          'Lanterns: ${wallet.lanterns}',
                        ),
                        pill(
                          item(CurrencyKind.flute),
                          'Flutes: ${wallet.flutes}',
                        ),
                      ],
                    ),
                    Text(
                      'Extras are used after your daily limit is reached.',
                      textAlign: TextAlign.center,
                      style: metrics.caption.copyWith(color: colors.muted),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
