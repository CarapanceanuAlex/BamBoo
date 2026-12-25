import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_client.dart';
import '../models/user.dart';
import 'user_scope.dart';

// The user's own note; null when none or not loaded.
class MyStatusNotifier extends Notifier<MyStatus?> with UserScoped<MyStatus?> {
  int _saves = 0;
  bool _saved = false;

  @override
  MyStatus? build() {
    _saved = false;
    if (watchUser() != null) _load();
    return null;
  }

  Future<void> _load() async {
    final current = guard();
    try {
      final status = await ref.read(apiClientProvider).myStatus(await token());
      // A save made meanwhile is newer than this read.
      if (current() && !_saved) state = status;
    } catch (error) {
      debugPrint('Could not load your note: $error');
    }
  }

  // Empty text clears the note. Throws when the save fails.
  Future<void> save(String text) async {
    final current = guard();
    final save = ++_saves;
    final status = await ref
        .read(apiClientProvider)
        .setStatus(text, await token());
    if (!current() || save != _saves) return;
    _saved = true;
    state = status;
  }
}

final myStatusProvider = NotifierProvider<MyStatusNotifier, MyStatus?>(
  MyStatusNotifier.new,
);
