import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../models/panda.dart';
import 'user_scope.dart';

// Signed photo URLs change on every read; keeping the last ones for a while stops avatars reloading.
const _photoLife = Duration(minutes: 30);

// The profiles the backend sent this user, so a screen that only knows an id can show them.
class PandasNotifier extends Notifier<Map<String, Panda>>
    with UserScoped<Map<String, Panda>> {
  final _signedAt = <String, DateTime>{};

  @override
  Map<String, Panda> build() {
    // Distances and visibility were the last viewer's.
    watchUser();
    _signedAt.clear();
    return const {};
  }

  void remember(Iterable<Panda> pandas) {
    if (pandas.isEmpty) return;
    final now = DateTime.now();
    final next = {...state};
    for (final panda in pandas) {
      final known = next[panda.id];
      final signed = _signedAt[panda.id];
      final keep =
          known != null &&
          signed != null &&
          now.difference(signed) < _photoLife &&
          known.photos.map((p) => p.id).join(',') ==
              panda.photos.map((p) => p.id).join(',');
      if (!keep) _signedAt[panda.id] = now;
      next[panda.id] = keep ? panda.withPhotos(known.photos) : panda;
    }
    state = next;
  }
}

final pandasProvider = NotifierProvider<PandasNotifier, Map<String, Panda>>(
  PandasNotifier.new,
);
