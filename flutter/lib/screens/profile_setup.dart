import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../router.dart';
import '../state/session.dart';
import '../theme/theme.dart';
import '../widgets/decor.dart';
import '../widgets/leave.dart';
import '../widgets/log_out_button.dart';
import '../widgets/profile_form.dart';
import '../widgets/profile_steps.dart';

// Used twice: setup in steps after sign-up, and "Edit profile" from Account as one form.
class ProfileSetupScreen extends ConsumerWidget {
  const ProfileSetupScreen({super.key, this.editing = false});

  final bool editing;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final profile = ref.watch(sessionProvider.select((s) => s.user?.profile));
    // With no profile there is nothing to edit, so the steps run.
    final edit = editing && profile != null;
    // Once the profile exists, on to the app.
    ref.listen(sessionProvider, (before, session) {
      if (edit || !session.ready || (before?.ready ?? false)) return;
      final router = GoRouter.of(context);
      router.go(Routes.discover);
      // The paywall once, on top of Discover: any way of leaving it lands on the tabs.
      WidgetsBinding.instance.addPostFrameCallback(
        (_) => router.push(Routes.paywallPage(welcome: true)),
      );
    });
    final colors = context.colors;
    final metrics = context.metrics;
    return SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(
        Spacing.gutter,
        sceneTop(context) + context.ui(Spacing.s3),
        Spacing.gutter,
        MediaQuery.paddingOf(context).bottom +
            MediaQuery.viewInsetsOf(context).bottom +
            context.ui(Spacing.s4),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: context.ui(Spacing.s4),
        children: [
          Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: context.ui(Spacing.s2),
            children: [
              Semantics(
                header: true,
                child: Text(
                  edit ? 'Edit profile' : 'Your panda profile',
                  style: metrics.title.copyWith(color: colors.ink),
                ),
              ),
              if (!edit)
                Text(
                  'This is what other pandas see when they find you.',
                  style: metrics.label.copyWith(
                    color: colors.muted,
                    fontWeight: FontWeight.w400,
                  ),
                ),
            ],
          ),
          if (edit)
            ProfileForm(
              initial: profile,
              onSubmit: ref.read(sessionProvider.notifier).saveProfile,
              onSaved: () => popOrAccount(context),
            )
          else ...[
            ProfileSteps(
              onSubmit: ref.read(sessionProvider.notifier).saveProfile,
            ),
            // Without it an account with no profile could not get back out.
            const LogOutButton(),
          ],
        ],
      ),
    );
  }
}
