import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_client.dart';
import 'matches.dart';
import 'pandas.dart';
import 'subscription.dart';
import 'user_scope.dart';
import 'wallet.dart';

@immutable
class Likes {
  const Likes({this.received, this.failed = false});

  // Null until loaded.
  final LikesReceived? received;
  final bool failed;
}

// Who liked the user. Read again when the plan, a match, a block or a flute changes the answer.
class LikesNotifier extends Notifier<Likes> with UserScoped<Likes> {
  int _request = 0;
  Timer? _expiry;

  @override
  Likes build() {
    _expiry?.cancel();
    ref.onDispose(() => _expiry?.cancel());
    if (watchUser() == null) return const Likes();
    void changed(Object? previous, Object? next) => refresh();
    ref.listen(planProvider.select((p) => p.tier), changed);
    ref.listen(matchesProvider.select((m) => m.matches.length), changed);
    ref.listen(matchesProvider.select((m) => m.blockedIds.length), changed);
    ref.listen(walletProvider.select((w) => w?.likesUnlockedUntil), (_, until) {
      _watchFlute(until);
      refresh();
    });
    _watchFlute(ref.read(walletProvider)?.likesUnlockedUntil);
    refresh();
    return const Likes();
  }

  // Locks the list again when the flute runs out.
  void _watchFlute(DateTime? until) {
    _expiry?.cancel();
    if (until == null) return;
    final wait = until.difference(DateTime.now());
    if (wait.isNegative) return;
    _expiry = Timer(wait + const Duration(milliseconds: 500), () {
      ref.notifyListeners();
      refresh();
    });
  }

  // The latest request wins.
  Future<void> refresh() async {
    // Listeners may fire while build is still running.
    await null;
    final current = guard();
    final request = ++_request;
    try {
      final received = await ref
          .read(apiClientProvider)
          .likesReceived(await token());
      if (!current() || request != _request) return;
      ref.read(pandasProvider.notifier).remember(received.pandas);
      state = Likes(received: received);
    } catch (error) {
      debugPrint('Could not load who liked you: $error');
      if (current() && request == _request) {
        state = Likes(received: state.received, failed: true);
      }
    }
  }
}

final likesProvider = NotifierProvider<LikesNotifier, Likes>(LikesNotifier.new);
