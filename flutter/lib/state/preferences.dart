import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../api/api_client.dart';
import '../models/preferences.dart';
import 'saved.dart';

// The one copy of the discovery filters: Discover's sheet and the preferences page both use it.
class DiscoveryNotifier extends SavedNotifier<DiscoveryPreferences> {
  @override
  Future<DiscoveryPreferences> fetch(ApiClient api, String token) =>
      api.getPreferences(token);

  @override
  Future<void> put(ApiClient api, DiscoveryPreferences value, String token) =>
      api.updatePreferences(value, token);

  @override
  Map<Object?, Object?> fields(DiscoveryPreferences value) => value.toJson();

  @override
  DiscoveryPreferences fromFields(Map<Object?, Object?> fields) =>
      DiscoveryPreferences.fromJson(fields);
}

final discoveryProvider =
    NotifierProvider<DiscoveryNotifier, Saved<DiscoveryPreferences>>(
      DiscoveryNotifier.new,
    );
