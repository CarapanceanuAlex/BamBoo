import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../logic/payments.dart';
import '../router.dart';
import '../state/payments.dart';
import '../theme/theme.dart';
import 'button.dart';
import 'checkout.dart';

// Pages that show the outcome themselves.
const _ownNotice = {
  Routes.shop,
  Routes.subscription,
  Routes.paywall,
  Routes.paymentSuccess,
};

// Says that a plan was paid, over whatever the user is doing and without taking its place.
class PlanPaidBanner extends ConsumerWidget {
  const PlanPaidBanner({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final outcome = ref.watch(paymentsProvider.select((p) => p.plan.outcome));
    final router = ref.watch(routerProvider);
    return Stack(
      fit: StackFit.expand,
      children: [
        child,
        if (outcome is PlanPaid)
          ListenableBuilder(
            listenable: router.routerDelegate,
            builder: (context, _) {
              final matches = router.routerDelegate.currentConfiguration;
              if (matches.isEmpty ||
                  _ownNotice.contains(matches.last.matchedLocation)) {
                return const SizedBox.shrink();
              }
              return Align(
                alignment: Alignment.topCenter,
                child: SafeArea(
                  child: Padding(
                    padding: const EdgeInsets.all(Spacing.gutter),
                    // Above the navigator there is no text style of its own.
                    child: Material(
                      type: MaterialType.transparency,
                      child: NoticeCard(
                        lines: [paymentOutcomeText(PaymentKind.plan, outcome)],
                        action: Button(
                          label: 'OK',
                          small: true,
                          onPressed: () => ref
                              .read(paymentsProvider.notifier)
                              .dismiss(PaymentKind.plan),
                        ),
                      ),
                    ),
                  ),
                ),
              );
            },
          ),
      ],
    );
  }
}
