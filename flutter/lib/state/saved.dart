import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_client.dart';
import '../api/api_error.dart';
import 'user_scope.dart';

// value is null until loaded; error says why the last save was taken back.
typedef Saved<T> = ({bool failed, T? value, String? error});

bool _same(Object? a, Object? b) =>
    a is List && b is List ? listEquals(a, b) : a == b;

// One settings object the user saves as a whole. A change shows at once. Saves go one at a time,
// so the newest choice is the last to reach the server.
abstract class SavedNotifier<T> extends Notifier<Saved<T>>
    with UserScoped<Saved<T>> {
  // What the server is known to have.
  T? _confirmed;
  // Which save last set each field: only that one may take it back.
  final _setBy = <Object?, int>{};
  int _save = 0;
  Future<void> _queue = Future.value();

  @protected
  Future<T> fetch(ApiClient api, String token);

  @protected
  Future<void> put(ApiClient api, T value, String token);

  @protected
  Map<Object?, Object?> fields(T value);

  @protected
  T fromFields(Map<Object?, Object?> fields);

  @override
  Saved<T> build() {
    _setBy.clear();
    _queue = Future.value();
    if (watchUser() != null) _load();
    return (failed: false, value: null, error: null);
  }

  Future<void> _load() async {
    final current = guard();
    try {
      final value = await fetch(ref.read(apiClientProvider), await token());
      if (!current()) return;
      _confirmed = value;
      state = (failed: false, value: value, error: null);
    } catch (_) {
      if (current()) state = (failed: true, value: null, error: null);
    }
  }

  void reload() {
    state = (failed: false, value: null, error: null);
    newRun();
    _load();
  }

  // For a page being left, so the message is not shown again.
  void clearError() {
    if (!ref.mounted || state.error == null) return;
    state = (failed: state.failed, value: state.value, error: null);
  }

  // Never throws. A failed save takes back the fields no later save has set, and answers why.
  Future<String?> save(T next) async {
    final before = state.value;
    if (before == null) return null;
    final current = guard();
    final id = ++_save;
    final old = fields(before);
    final changed = [
      for (final MapEntry(:key, :value) in fields(next).entries)
        if (!_same(old[key], value)) key,
    ];
    for (final field in changed) {
      _setBy[field] = id;
    }
    state = (failed: false, value: next, error: null);
    final turn = _queue;
    final done = Completer<void>();
    _queue = done.future;
    try {
      await turn;
      if (!current()) return null;
      // The latest value, so a change that failed meanwhile is not sent again.
      final body = state.value as T;
      await put(ref.read(apiClientProvider), body, await token());
      if (current()) _confirmed = body;
      return null;
    } catch (error) {
      if (!current()) return null;
      final lost = [
        for (final field in changed)
          if (_setBy[field] == id) field,
      ];
      // A newer choice replaced all of it, and reports for itself.
      if (lost.isEmpty && changed.isNotEmpty) return null;
      final confirmed = fields(_confirmed as T);
      final message = userMessage(error, 'Could not save.');
      state = (
        failed: false,
        value: fromFields({
          ...fields(state.value as T),
          for (final field in lost) field: confirmed[field],
        }),
        error: message,
      );
      return message;
    } finally {
      done.complete();
    }
  }
}
