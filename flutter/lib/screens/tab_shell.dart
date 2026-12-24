import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../router.dart';
import '../widgets/bottom_nav.dart';
import '../widgets/decor.dart';

class TabShell extends StatelessWidget {
  const TabShell({super.key, required this.shell});

  final StatefulNavigationShell shell;

  @override
  Widget build(BuildContext context) {
    // Back goes to Discover first, then leaves the app.
    return PopScope(
      canPop: shell.currentIndex == 0,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) shell.goBranch(0);
      },
      child: Stack(
        children: [
          Positioned.fill(child: shell),
          const Positioned(top: 0, left: 0, right: 0, child: TopFade()),
          const Positioned(top: 0, left: 0, right: 0, child: BambooCanopy()),
          Positioned(
            left: 0,
            right: 0,
            bottom: 0,
            child: BottomNav(
              index: shell.currentIndex,
              onSelect: shell.goBranch,
              onNewPost: () => context.push(Routes.newPost),
            ),
          ),
        ],
      ),
    );
  }
}
