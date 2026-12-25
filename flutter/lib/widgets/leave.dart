import 'package:flutter/widgets.dart';
import 'package:go_router/go_router.dart';

import '../router.dart';

// Back where the page was opened from; Account when it was opened by its address.
void popOrAccount(BuildContext context) =>
    context.canPop() ? context.pop() : context.go(Routes.account);

// After a save: leaving waits for the rebuild that lets the page go again.
void afterRebuild(BuildContext context, VoidCallback leave) {
  WidgetsBinding.instance.addPostFrameCallback((_) {
    if (context.mounted) leave();
  });
}
