import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_client.dart';
import '../models/settings.dart';
import 'saved.dart';

// A group of on/off settings, each saved as soon as it is flipped.
abstract class TogglesNotifier<K extends Enum>
    extends SavedNotifier<Map<K, bool>> {
  @override
  Map<Object?, Object?> fields(Map<K, bool> value) => value;

  @override
  Map<K, bool> fromFields(Map<Object?, Object?> fields) => Map.from(fields);

  // The outcome shows in the state.
  void toggle(K key, bool on) {
    final current = state.value;
    if (current != null) save({...current, key: on});
  }
}

class PrivacyNotifier extends TogglesNotifier<PrivacyKey> {
  @override
  Future<Map<PrivacyKey, bool>> fetch(ApiClient api, String token) =>
      api.getPrivacy(token);

  @override
  Future<void> put(ApiClient api, Map<PrivacyKey, bool> value, String token) =>
      api.updatePrivacy(value, token);
}

class NotificationsNotifier extends TogglesNotifier<NotificationKey> {
  @override
  Future<Map<NotificationKey, bool>> fetch(ApiClient api, String token) =>
      api.getNotificationSettings(token);

  @override
  Future<void> put(
    ApiClient api,
    Map<NotificationKey, bool> value,
    String token,
  ) => api.updateNotificationSettings(value, token);
}

final privacyProvider =
    NotifierProvider<PrivacyNotifier, Saved<Map<PrivacyKey, bool>>>(
      PrivacyNotifier.new,
    );

final notificationsProvider =
    NotifierProvider<NotificationsNotifier, Saved<Map<NotificationKey, bool>>>(
      NotificationsNotifier.new,
    );
