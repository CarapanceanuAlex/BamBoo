import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'router.dart';
import 'state/auth_client.dart';
import 'state/payments.dart';
import 'state/session.dart';
import 'state/settings.dart';
import 'theme/theme.dart';
import 'widgets/currency_burst.dart';
import 'widgets/plan_paid_banner.dart';
import 'widgets/decor.dart';
import 'widgets/error_state.dart';
import 'widgets/loading_state.dart';
import 'widgets/log_out_button.dart';

class BambooApp extends ConsumerStatefulWidget {
  const BambooApp({super.key});

  @override
  ConsumerState<BambooApp> createState() => _BambooAppState();
}

// Any app or web page can send a bamboo:// link, so none navigates: it only brings the app forward
// and has the pending payments looked up. Registered at the root, ahead of the router's observer.
class _BambooAppState extends ConsumerState<BambooApp>
    with WidgetsBindingObserver {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  Future<bool> didPushRouteInformation(RouteInformation routeInformation) {
    ref.read(paymentsProvider.notifier).checkAll();
    return SynchronousFuture(true);
  }

  @override
  Widget build(BuildContext context) {
    final settings = ref.watch(settingsProvider);
    final configured = ref.watch(authClientProvider) != null;
    ThemeData theme(Brightness brightness) => buildTheme(
      brightness,
      textScale: settings.textScale,
      uiScale: settings.uiScale,
    );
    final light = theme(Brightness.light);
    final dark = theme(Brightness.dark);
    if (!configured) {
      return MaterialApp(
        title: 'BamBoo',
        debugShowCheckedModeBanner: false,
        theme: light,
        darkTheme: dark,
        themeMode: settings.themeMode,
        home: const _Frame(
          child: Center(
            child: ErrorState(
              title: 'Auth0 is not configured',
              message: 'Set AUTH0_DOMAIN and AUTH0_CLIENT_ID in flutter/.env.local and run with --dart-define-from-file=.env.local.',
            ),
          ),
        ),
      );
    }
    return MaterialApp.router(
      title: 'BamBoo',
      debugShowCheckedModeBanner: false,
      theme: light,
      darkTheme: dark,
      themeMode: settings.themeMode,
      themeAnimationStyle: AnimationStyle.noAnimation,
      routerConfig: ref.watch(routerProvider),
      builder: (_, child) => _Frame(
        child: CurrencyBurst(
          child: PlanPaidBanner(child: _SessionCover(child: child!)),
        ),
      ),
    );
  }
}

// The app column: at most 448 wide, on the sumi backdrop, clear of side cutouts.
class _Frame extends StatelessWidget {
  const _Frame({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: dark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark,
      child: ColoredBox(
        color: context.colors.background,
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: appMaxWidth),
            child: ClipRect(
              child: Material(
                color: context.colors.background,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    const SumiBackdrop(),
                    SafeArea(top: false, bottom: false, child: child),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

// Covers the router while the session loads or failed to; the screen underneath keeps its state.
class _SessionCover extends ConsumerWidget {
  const _SessionCover({required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final status = ref.watch(sessionProvider.select((s) => s.status));
    final cover = switch (status) {
      SessionStatus.loading => const LoadingState(),
      SessionStatus.error => Center(
        child: SingleChildScrollView(
          padding: EdgeInsets.all(context.ui(Spacing.s6)),
          child: Column(
            spacing: context.ui(Spacing.s3),
            children: [
              ErrorState(
                message: 'Your profile could not be loaded.',
                onRetry: ref.read(sessionProvider.notifier).retry,
              ),
              const LogOutButton(),
            ],
          ),
        ),
      ),
      _ => null,
    };
    return Stack(
      fit: StackFit.expand,
      children: [
        child,
        if (cover != null)
          BlockSemantics(
            child: ColoredBox(color: context.colors.background, child: cover),
          ),
      ],
    );
  }
}
