import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../api/api_error.dart';
import '../router.dart';
import '../state/session.dart';
import '../theme/theme.dart';
import '../widgets/button.dart';
import '../widgets/decor.dart';
import '../widgets/field_error.dart';
import '../widgets/text_link.dart';

class WelcomeScreen extends ConsumerStatefulWidget {
  const WelcomeScreen({super.key});

  @override
  ConsumerState<WelcomeScreen> createState() => _WelcomeScreenState();
}

class _WelcomeScreenState extends ConsumerState<WelcomeScreen> {
  String _error = '';
  // Set on tap: only a user who asked to enter is moved on, not one who just restored a session.
  bool _entering = false;

  Future<void> _start({required bool signUp}) async {
    // A remembered session goes straight in.
    final session = ref.read(sessionProvider);
    if (session.signedIn) {
      context.go(homeFor(session));
      return;
    }
    setState(() {
      _error = '';
      _entering = true;
    });
    try {
      final loggedIn = await ref
          .read(sessionProvider.notifier)
          .logIn(signUp: signUp);
      // A cancelled login leaves the user here, free to tap again.
      if (!loggedIn) _entering = false;
    } catch (error) {
      _entering = false;
      if (mounted) setState(() => _error = userMessage(error));
    }
  }

  @override
  Widget build(BuildContext context) {
    ref.listen(sessionProvider, (_, session) {
      if (_entering && session.signedIn) context.go(homeFor(session));
    });
    final notice = ref.watch(sessionProvider.select((s) => s.notice));
    final message = _error.isNotEmpty ? _error : notice ?? '';
    final metrics = context.metrics;
    final colors = context.colors;
    final dark = Theme.of(context).brightness == Brightness.dark;
    // Scrolls only when large text leaves too little room.
    return CustomScrollView(
      slivers: [
        SliverFillRemaining(
          hasScrollBody: false,
          child: Padding(
            padding: EdgeInsets.fromLTRB(
              context.ui(48),
              sceneTop(context) + context.ui(Spacing.s6),
              context.ui(48),
              MediaQuery.paddingOf(context).bottom + context.ui(Spacing.s6),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: context.ui(Spacing.s6),
              children: [
                // The logo takes the space the text and buttons leave.
                Expanded(
                  child: SizedBox(
                    height: context.ui(120),
                    child: Center(
                      child: ConstrainedBox(
                        constraints: BoxConstraints.loose(
                          Size.square(context.ui(300)),
                        ),
                        child: Image.asset(
                          // The ink logo in light mode, the light one on the dark backdrop.
                          dark ? 'bamboo-light-logo.png' : 'bamboo-logo.png',
                          package: assetsPackage,
                          fit: BoxFit.contain,
                          semanticLabel: 'BamBoo logo',
                        ),
                      ),
                    ),
                  ),
                ),
                Text(
                  'Swipe, match and chat with pandas who love bamboo as much as you do.',
                  textAlign: TextAlign.center,
                  style: metrics.button.copyWith(color: colors.ink),
                ),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  spacing: context.ui(Spacing.s3),
                  children: [
                    Button(
                      label: 'Create account',
                      onPressed: () => _start(signUp: true),
                    ),
                    Button(
                      variant: ButtonVariant.secondary,
                      label: 'Log in',
                      onPressed: () => _start(signUp: false),
                    ),
                  ],
                ),
                if (message.isNotEmpty) Center(child: FieldError(message)),
                Center(
                  child: TextLink(
                    text: 'How it works',
                    link: true,
                    padding: EdgeInsets.symmetric(
                      horizontal: context.ui(Spacing.s3),
                    ),
                    style: metrics.label.copyWith(
                      decoration: TextDecoration.underline,
                    ),
                    onTap: () => context.push(Routes.onboarding),
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}
