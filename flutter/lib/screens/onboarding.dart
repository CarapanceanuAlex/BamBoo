import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../router.dart';
import '../state/onboarding.dart';
import '../theme/theme.dart';
import '../widgets/button.dart';
import '../widgets/decor.dart';
import '../widgets/swipe_pager.dart';
import '../widgets/text_link.dart';

const _slides = [
  (
    emoji: 'inlove',
    title: 'Swipe pandas you like',
    text:
        'Swipe right to like, left to pass, or send a super-like to stand out.',
  ),
  (
    emoji: 'kissy_with_love',
    title: 'Match and chat',
    text: 'When the feeling is mutual it is a match. Say hello and start chatting.',
  ),
  (
    emoji: 'scared_surprised',
    title: 'Spot the impostors',
    text: 'BamBoo is for giant pandas only, but red pandas sneak in. Report them to keep it honest.',
  ),
];

// Three intro slides, shown once per device and again from the welcome screen's "How it works".
class OnboardingScreen extends ConsumerStatefulWidget {
  const OnboardingScreen({super.key});

  @override
  ConsumerState<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends ConsumerState<OnboardingScreen> {
  int _index = 0;

  void _finish() {
    ref.read(onboardingProvider.notifier).markSeen();
    // Opened from the welcome screen there is one to go back to; on first launch there is not.
    if (context.canPop()) {
      context.pop();
    } else {
      context.go(Routes.welcome);
    }
  }

  @override
  Widget build(BuildContext context) {
    final metrics = context.metrics;
    final last = _index == _slides.length - 1;
    return Padding(
      padding: EdgeInsets.fromLTRB(
        Spacing.gutter,
        context.ui(Spacing.s3),
        Spacing.gutter,
        MediaQuery.paddingOf(context).bottom + 16,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SizedBox(
            height: max(context.ui(44), minTouchTarget),
            child: last
                ? null
                : Align(
                    alignment: Alignment.centerRight,
                    child: TextLink(
                      text: 'Skip',
                      padding: EdgeInsets.symmetric(
                        horizontal: context.ui(Spacing.s3),
                      ),
                      style: metrics.body.copyWith(fontWeight: FontWeight.w700),
                      onTap: _finish,
                    ),
                  ),
          ),
          Expanded(
            child: SwipePager(
              index: _index,
              onIndexChanged: (index) => setState(() => _index = index),
              pages: [for (final slide in _slides) _page(context, slide)],
            ),
          ),
          PagerDots(count: _slides.length, index: _index),
          SizedBox(height: context.ui(Spacing.s5)),
          Button(
            label: last ? 'Get started' : 'Next',
            onPressed: last ? _finish : () => setState(() => _index++),
          ),
        ],
      ),
    );
  }

  Widget _page(
    BuildContext context,
    ({String emoji, String title, String text}) slide,
  ) {
    final metrics = context.metrics;
    final colors = context.colors;
    return Center(
      // Scrolls only when a small screen and large text leave too little room.
      child: SingleChildScrollView(
        padding: EdgeInsets.symmetric(horizontal: context.ui(Spacing.s4)),
        child: Column(
          children: [
            Image.asset(
              'emojis/${slide.emoji}.png',
              package: assetsPackage,
              width: 140,
              height: 140,
              excludeFromSemantics: true,
            ),
            SizedBox(height: context.ui(Spacing.s6)),
            Semantics(
              header: true,
              child: Text(
                slide.title,
                textAlign: TextAlign.center,
                style: metrics.title.copyWith(color: colors.primary),
              ),
            ),
            SizedBox(height: context.ui(Spacing.s4)),
            Text(
              slide.text,
              textAlign: TextAlign.center,
              style: metrics.body.copyWith(
                fontSize: metrics.button.fontSize,
                height: context.ui(24) / metrics.button.fontSize!,
                color: colors.ink,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
