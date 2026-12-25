import 'dart:async';

import 'package:flutter/foundation.dart';

// Likes on their way. They go one at a time per item, so the server ends on the last tap.
class PendingLikes {
  final _wanted = <String, bool>{};
  final _confirmed = <String, bool>{};
  final _latest = <String, int>{};
  final _queues = <String, Future<void>>{};
  // The last like the server took per item, and when in the order of things.
  final _saved = <String, ({int at, bool liked})>{};
  int _sequence = 0;

  // Taken before a list read, to hand to `shown` with its answer.
  int get mark => _sequence;

  // What a list read from `mark` on should show: a tap on its way, or one saved since the read
  // began, which the answer may not hold yet. Null when the read can be trusted.
  bool? shown(String id, int mark) {
    final saved = _saved[id];
    return _wanted[id] ??
        (saved != null && saved.at > mark ? saved.liked : null);
  }

  // Answers what to go back to when the latest tap could not be saved, else null.
  Future<bool?> set(String id, bool liked, Future<void> Function() send) async {
    _confirmed.putIfAbsent(id, () => !liked);
    _wanted[id] = liked;
    final turn = _latest[id] = ++_sequence;
    final before = _queues[id];
    final done = Completer<void>();
    _queues[id] = done.future;
    bool? forget() {
      _wanted.remove(id);
      _latest.remove(id);
      _queues.remove(id);
      return _confirmed.remove(id);
    }

    try {
      if (before != null) await before;
      await send();
      _saved[id] = (at: ++_sequence, liked: liked);
      if (_latest[id] == turn) {
        forget();
      } else {
        _confirmed[id] = liked;
      }
      return null;
    } catch (error) {
      debugPrint('Could not save a like: ${error.runtimeType}');
      return _latest[id] == turn ? forget() : null;
    } finally {
      done.complete();
    }
  }
}
