import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'screens/account.dart';
import 'screens/bamboon.dart';
import 'screens/chat.dart';
import 'screens/discover.dart';
import 'screens/downgrade.dart';
import 'screens/earnings.dart';
import 'screens/likes.dart';
import 'screens/matches.dart';
import 'screens/new_post.dart';
import 'screens/onboarding.dart';
import 'screens/payment_success.dart';
import 'screens/paywall.dart';
import 'screens/profile.dart';
import 'screens/profile_setup.dart';
import 'screens/report.dart';
import 'screens/settings/account.dart';
import 'screens/settings/blocked.dart';
import 'screens/settings/notifications.dart';
import 'screens/settings/preferences.dart';
import 'screens/settings/privacy.dart';
import 'screens/settings/subscription.dart';
import 'screens/shop.dart';
import 'screens/tab_shell.dart';
import 'logic/payments.dart';
import 'logic/tiers.dart';
import 'screens/welcome.dart';
import 'state/onboarding.dart';
import 'state/payments.dart';
import 'state/session.dart';
import 'theme/theme.dart';
import 'widgets/pushed_scene.dart';
import 'widgets/tab_swipe.dart';

// Where a profile was opened from; decides its buttons and where a block leads.
enum ProfileSource { discover, chat }

abstract final class Routes {
  static const welcome = '/';
  static const onboarding = '/onboarding';
  static const profileSetup = '/profile-setup';
  static const editProfile = '/profile-setup?edit=1';
  static const accountDetails = '/settings/account';
  static const preferences = '/settings/preferences';
  static const notifications = '/settings/notifications';
  static const privacy = '/settings/privacy';
  static const blocked = '/settings/blocked';
  static const subscription = '/settings/subscription';
  static const discover = '/discover';
  static const matches = '/matches';
  static const bamboon = '/bamboon';
  // Where the Bamboon tab used to live.
  static const mood = '/mood';
  static const newPost = '/new-post';
  static const earnings = '/earnings';
  static const shop = '/shop';
  static const account = '/account';
  static const profile = '/profile';

  static const likes = '/likes';
  static const chatPattern = '/chat/:id';
  static const report = '/report';
  // PaymentKind.returnUrl names the paywall and shop paths.
  static const paywall = '/paywall';
  static const downgrade = '/downgrade';
  static const paymentSuccess = '/payment-success';

  static String paywallPage({Perk? perk, TierId? plan, bool welcome = false}) =>
      Uri(
        path: paywall,
        queryParameters: {
          'perk': ?perk?.name,
          'plan': ?plan?.name,
          if (welcome) 'welcome': '1',
        },
      ).toString();

  static String paymentSuccessPage(TierId tier) => Uri(
    path: paymentSuccess,
    queryParameters: {'tier': tier.name},
  ).toString();

  static String chat(String matchId) => '/chat/${Uri.encodeComponent(matchId)}';

  static String profilePage(String pandaId, {ProfileSource? from}) => Uri(
    path: profile,
    queryParameters: {'id': pandaId, 'from': ?from?.name},
  ).toString();

  // Opened from a chat, or from a profile that was itself opened from `profileFrom`.
  static String reportPage(
    String pandaId, {
    bool fromChat = false,
    ProfileSource? profileFrom,
  }) => Uri(
    path: report,
    queryParameters: {
      'id': pandaId,
      'from': fromChat ? 'chat' : 'profile',
      'profileFrom': ?profileFrom?.name,
    },
  ).toString();

  static String earningsPage(String postId) =>
      Uri(path: earnings, queryParameters: {'post': postId}).toString();
}

// Where a signed-in user belongs: profile setup, or the app.
String homeFor(Session session) =>
    session.ready ? Routes.discover : Routes.profileSetup;

// The guards of expo/src/app/_layout.tsx. Returns where to go instead, or null to stay.
String? appRedirect(Session session, bool onboardingSeen, String location) {
  // The route stays while restoring; the loading cover hides it until the session is known.
  if (session.status == SessionStatus.loading) return null;
  switch (location) {
    case Routes.welcome:
      // The slides are for signed-out first launches.
      return !onboardingSeen && session.status == SessionStatus.signedOut
          ? Routes.onboarding
          : null;
    case Routes.onboarding:
      return null;
    case Routes.profileSetup:
      return session.signedIn ? null : Routes.welcome;
    default:
      if (session.ready) return null;
      return session.signedIn ? Routes.profileSetup : Routes.welcome;
  }
}

// Landing and tabs fade and are transparent, so the shell backdrop shows through.
Page<void> _fadePage(GoRouterState state, Widget child) => CustomTransitionPage(
  key: state.pageKey,
  child: child,
  transitionsBuilder: (_, animation, _, child) =>
      FadeTransition(opacity: animation, child: child),
);

// go_router only detects the material_ui package's app, so pushed pages name their page type.
Page<T> _pushedPage<T>(
  BuildContext context,
  GoRouterState state,
  Widget child, {
  bool padTop = true,
  // Rises from the bottom, like the sheets in Expo.
  bool sheet = false,
  bool dimmed = false,
}) {
  final scene = PushedScene(padTop: padTop, dimmed: dimmed, child: child);
  return reduceMotion(context)
      ? NoTransitionPage<T>(key: state.pageKey, child: scene)
      : MaterialPage<T>(
          key: state.pageKey,
          fullscreenDialog: sheet,
          child: scene,
        );
}

final routerProvider = Provider<GoRouter>((ref) {
  final refresh = ValueNotifier(0);
  ref.listen(sessionProvider, (_, _) => refresh.value++);
  ref.listen(onboardingProvider, (_, _) => refresh.value++);

  // The order is the tab order of the bottom nav.
  StatefulShellBranch tab(String path, Widget screen) => StatefulShellBranch(
    // All there from the start, so any of them can slide in.
    preload: true,
    routes: [
      GoRoute(
        path: path,
        pageBuilder: (_, state) =>
            NoTransitionPage(key: state.pageKey, child: screen),
      ),
    ],
  );

  final router = GoRouter(
    // A link that started the app is not read either: every start is the normal one.
    initialLocation: Routes.welcome,
    overridePlatformDefaultLocation: true,
    refreshListenable: refresh,
    redirect: (_, state) => appRedirect(
      ref.read(sessionProvider),
      ref.read(onboardingProvider),
      state.matchedLocation,
    ),
    routes: [
      GoRoute(
        path: Routes.welcome,
        pageBuilder: (_, state) => _fadePage(state, const WelcomeScreen()),
      ),
      GoRoute(
        path: Routes.onboarding,
        pageBuilder: (context, state) =>
            _pushedPage(context, state, const OnboardingScreen()),
      ),
      GoRoute(
        path: Routes.profileSetup,
        pageBuilder: (context, state) => _pushedPage(
          context,
          state,
          ProfileSetupScreen(editing: state.uri.queryParameters['edit'] == '1'),
          padTop: false,
        ),
      ),
      for (final (path, screen) in const [
        (Routes.accountDetails, AccountDetailsScreen()),
        (Routes.preferences, PreferencesScreen()),
        (Routes.notifications, NotificationsScreen()),
        (Routes.privacy, PrivacyScreen()),
        (Routes.blocked, BlockedScreen()),
        (Routes.subscription, SubscriptionScreen()),
      ])
        GoRoute(
          path: path,
          pageBuilder: (context, state) =>
              _pushedPage(context, state, screen, padTop: false),
        ),
      GoRoute(
        path: Routes.profile,
        // The page's result is the swipe chosen on it.
        pageBuilder: (context, state) => _pushedPage<SwipeDirection>(
          context,
          state,
          ProfileScreen(
            pandaId: state.uri.queryParameters['id'] ?? '',
            from: ProfileSource.values
                .asNameMap()[state.uri.queryParameters['from']],
          ),
          padTop: false,
        ),
      ),
      GoRoute(
        path: Routes.chatPattern,
        pageBuilder: (context, state) {
          final id = state.pathParameters['id']!;
          return _pushedPage(
            context,
            state,
            ChatScreen(key: ValueKey(id), matchId: id),
            dimmed: true,
          );
        },
      ),
      GoRoute(
        path: Routes.report,
        pageBuilder: (context, state) => _pushedPage(
          context,
          state,
          ReportScreen(
            pandaId: state.uri.queryParameters['id'] ?? '',
            fromChat: state.uri.queryParameters['from'] == 'chat',
            profileFrom: ProfileSource.values
                .asNameMap()[state.uri.queryParameters['profileFrom']],
          ),
        ),
      ),
      GoRoute(
        path: Routes.likes,
        pageBuilder: (context, state) =>
            _pushedPage(context, state, const LikesScreen(), padTop: false),
      ),
      GoRoute(
        path: Routes.paywall,
        pageBuilder: (context, state) {
          final query = state.uri.queryParameters;
          return _pushedPage(
            context,
            state,
            PaywallScreen(
              perk: Perk.values.asNameMap()[query['perk']],
              plan: TierId.values.asNameMap()[query['plan']],
              welcome: query['welcome'] == '1',
            ),
            padTop: false,
            sheet: true,
          );
        },
      ),
      GoRoute(
        path: Routes.downgrade,
        pageBuilder: (context, state) =>
            _pushedPage(context, state, const DowngradeScreen(), sheet: true),
      ),
      GoRoute(
        path: Routes.paymentSuccess,
        pageBuilder: (context, state) => _pushedPage(
          context,
          state,
          PaymentSuccessScreen(
            tier: TierId.values.asNameMap()[state.uri.queryParameters['tier']],
          ),
          sheet: true,
        ),
      ),
      GoRoute(path: Routes.mood, redirect: (_, _) => Routes.bamboon),
      GoRoute(
        path: Routes.newPost,
        pageBuilder: (context, state) => _pushedPage(
          context,
          state,
          const NewPostScreen(),
          padTop: false,
          sheet: true,
        ),
      ),
      GoRoute(
        path: Routes.earnings,
        pageBuilder: (context, state) => _pushedPage(
          context,
          state,
          EarningsScreen(highlight: state.uri.queryParameters['post']),
          padTop: false,
        ),
      ),
      StatefulShellRoute(
        navigatorContainerBuilder: (_, shell, children) => TabSwipe(
          index: shell.currentIndex,
          onSelect: shell.goBranch,
          children: children,
        ),
        pageBuilder: (_, state, shell) =>
            _fadePage(state, TabShell(shell: shell)),
        branches: [
          tab(Routes.discover, const DiscoverScreen()),
          tab(Routes.matches, const MatchesScreen()),
          tab(Routes.bamboon, const BamboonScreen()),
          tab(Routes.shop, const ShopScreen()),
          tab(Routes.account, const AccountScreen()),
        ],
      ),
    ],
  );
  // A paid plan is celebrated only where it was bought; elsewhere it is a notice.
  ref.listen(paymentsProvider.select((p) => p.paidPlan), (_, paid) {
    if (paid == null) return;
    // After the confirm sheet has closed itself.
    WidgetsBinding.instance
      ..addPostFrameCallback((_) {
        final matches = router.routerDelegate.currentConfiguration;
        final onPaywall = matches.matches.any(
          (match) => match.matchedLocation == Routes.paywall,
        );
        if (!onPaywall) return;
        ref.read(paymentsProvider.notifier).dismiss(PaymentKind.plan);
        final page = Routes.paymentSuccessPage(paid.tier);
        // It takes the paywall's place, so Back skips it.
        if (matches.last.matchedLocation == Routes.paywall) {
          router.pushReplacement(page);
        } else {
          router.push(page);
        }
      })
      ..scheduleFrame();
  });
  ref.onDispose(() {
    router.dispose();
    refresh.dispose();
  });
  return router;
});
