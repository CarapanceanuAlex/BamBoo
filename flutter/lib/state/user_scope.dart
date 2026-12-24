import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'session.dart';

// For a store that belongs to one user: it starts over with the user and drops late results.
mixin UserScoped<T> on Notifier<T> {
  int _run = 0;

  // Call from build. Starts a new run and returns the user's id, null when signed out.
  String? watchUser() {
    newRun();
    return ref.watch(sessionProvider.select((s) => s.user?.id));
  }

  // Makes every earlier guard stale.
  void newRun() => _run++;

  // Take before an await; false afterwards once the result no longer belongs here.
  bool Function() guard() {
    final run = _run;
    return () => ref.mounted && run == _run;
  }

  Future<String> token() =>
      ref.read(sessionProvider.notifier).getApiAccessToken();
}
