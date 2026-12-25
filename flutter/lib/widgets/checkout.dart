// What the Shop and the paywall share around a Mollie checkout: the confirm sheet and the notice.
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../logic/payments.dart';
import '../state/payments.dart';
import '../theme/theme.dart';
import 'app_modal.dart';
import 'button.dart';
import 'card.dart';
import 'field_error.dart';

Future<void> showCheckout(
  BuildContext context, {
  required Product product,
  required String title,
  required String banner,
  required String message,
}) => showAppModal<void>(
  context,
  (_) => _Checkout(
    product: product,
    title: title,
    banner: banner,
    message: message,
  ),
);

class _Checkout extends ConsumerStatefulWidget {
  const _Checkout({
    required this.product,
    required this.title,
    required this.banner,
    required this.message,
  });

  final Product product;
  final String title;
  final String banner;
  final String message;

  @override
  ConsumerState<_Checkout> createState() => _CheckoutState();
}

class _CheckoutState extends ConsumerState<_Checkout> {
  @override
  void initState() {
    super.initState();
    // A refusal from an earlier sheet is old news.
    Future.microtask(() {
      if (!mounted) return;
      ref
          .read(paymentsProvider.notifier)
          .clearStartFailure(widget.product.kind);
    });
  }

  Future<void> _pay(bool replace) async {
    final done = await ref
        .read(paymentsProvider.notifier)
        .start(widget.product, replace: replace);
    if (!done || !mounted) return;
    if (ModalRoute.of(context)?.isCurrent ?? false) {
      Navigator.of(context).pop();
    }
  }

  @override
  Widget build(BuildContext context) {
    final kind = widget.product.kind;
    final slot = ref.watch(paymentsProvider.select((p) => p.slot(kind)));
    final colors = context.colors;
    final metrics = context.metrics;
    final body = metrics.body.copyWith(color: colors.ink);
    final failure = slot.startFailure;
    final pending = failure is StillPending;
    return AppModal(
      title: widget.title,
      primaryAction: ModalAction(
        label: pending ? 'Start a new payment' : 'Pay with Mollie (test)',
        loading: slot.busy,
        onPressed: () => _pay(pending),
      ),
      secondaryActions: [
        ModalAction(
          label: 'Cancel',
          onPressed: () => Navigator.of(context).pop(),
        ),
      ],
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: context.ui(Spacing.s3),
        children: [
          Container(
            padding: EdgeInsets.all(context.ui(Spacing.s3)),
            decoration: BoxDecoration(
              border: Border.all(color: colors.gold, width: 2),
              borderRadius: BorderRadius.circular(Radii.md),
            ),
            child: Text(
              widget.banner,
              style: body.copyWith(fontWeight: FontWeight.w800),
            ),
          ),
          Text(widget.message, style: body),
          if (pending)
            const FieldError(
              'Your last payment is still pending. Check again first, or start a new one.',
            )
          else if (failure is NotStarted)
            FieldError(failure.message),
        ],
      ),
    );
  }
}

// How the last checkout ended, and how the pending ones stand; nothing to say shows nothing.
class PaymentNoticeCard extends ConsumerWidget {
  const PaymentNoticeCard({super.key, required this.kind});

  final PaymentKind kind;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final slot = ref.watch(paymentsProvider.select((p) => p.slot(kind)));
    final PaymentSlot(:outcome, :status) = slot;
    if (outcome == null && status == null) return const SizedBox.shrink();
    return NoticeCard(
      lines: [
        if (outcome != null) paymentOutcomeText(kind, outcome),
        if (status != null) paymentStatusText(kind, status),
      ],
      action: status == null
          ? null
          : Button(
              label: 'Check again',
              small: true,
              loading: slot.busy,
              onPressed: () => ref.read(paymentsProvider.notifier).check(kind),
            ),
    );
  }
}

class NoticeCard extends StatelessWidget {
  const NoticeCard({super.key, required this.lines, this.action});

  final List<String> lines;
  final Widget? action;

  @override
  Widget build(BuildContext context) => BambooCard(
    padding: EdgeInsets.all(context.ui(Spacing.s4)),
    child: Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: context.ui(Spacing.s2),
      children: [
        for (final line in lines)
          Semantics(
            liveRegion: true,
            child: Text(
              line,
              style: context.metrics.label.copyWith(color: context.colors.ink),
            ),
          ),
        ?action,
      ],
    ),
  );
}
