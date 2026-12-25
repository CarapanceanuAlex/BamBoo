import 'package:flutter/material.dart';

import '../theme/theme.dart';
import 'notification_banner.dart';
import 'plan_paid_banner.dart';

// What lies over every screen at the top, one under the other so both stay readable.
class TopNotices extends StatelessWidget {
  const TopNotices({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) => Stack(
    fit: StackFit.expand,
    children: [
      child,
      Align(
        alignment: Alignment.topCenter,
        child: SafeArea(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Padding(
                padding: EdgeInsets.symmetric(
                  horizontal: context.ui(Spacing.s3),
                ),
                child: const NotificationBanner(),
              ),
              const Flexible(
                child: SingleChildScrollView(child: PlanPaidBanner()),
              ),
            ],
          ),
        ),
      ),
    ],
  );
}
