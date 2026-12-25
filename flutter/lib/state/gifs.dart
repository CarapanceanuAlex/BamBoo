import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_client.dart';
import 'session.dart';

// Whether the server has a GIF key; null until it has said. Only a definite answer is remembered.
class GifsEnabledNotifier extends Notifier<bool?> {
  bool _asking = false;

  @override
  bool? build() => null;

  Future<void> check() async {
    if (state != null || _asking) return;
    _asking = true;
    try {
      final token = await ref
          .read(sessionProvider.notifier)
          .getApiAccessToken();
      final enabled = await ref.read(apiClientProvider).gifsEnabled(token);
      if (ref.mounted) state = enabled;
    } catch (error) {
      debugPrint('Could not check for GIFs: $error');
    } finally {
      _asking = false;
    }
  }
}

final gifsEnabledProvider = NotifierProvider<GifsEnabledNotifier, bool?>(
  GifsEnabledNotifier.new,
);
