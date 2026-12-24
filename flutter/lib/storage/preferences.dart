import 'dart:convert';

import 'package:flutter/material.dart' show ThemeMode;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../scale.dart';

// Loaded in main() before the first frame; null when the device store is unreadable.
final preferencesProvider = Provider<SharedPreferences?>((ref) => null);

// Versioned keys so a future shape change can migrate instead of crashing.
const _preferencesKey = 'bamboo.preferences.v1';
const _onboardingKey = 'bamboo.onboardingSeen.v1';

typedef Preferences = ({ThemeMode themeMode, double textScale, double uiScale});

const Preferences defaultPreferences = (
  themeMode: ThemeMode.system,
  textScale: defaultScale,
  uiScale: defaultScale,
);

// Never throws: missing, corrupt or unreadable data falls back to defaults.
Preferences loadPreferences(SharedPreferences? store) {
  try {
    final raw = store?.getString(_preferencesKey);
    if (raw == null) return defaultPreferences;
    final parsed = jsonDecode(raw);
    if (parsed is! Map) return defaultPreferences;
    double scale(Object? value) =>
        isScaleValue(value) ? (value! as num).toDouble() : defaultScale;
    return (
      themeMode:
          ThemeMode.values.asNameMap()[parsed['themeMode']] ?? ThemeMode.system,
      textScale: scale(parsed['textScale']),
      uiScale: scale(parsed['uiScale']),
    );
  } catch (_) {
    return defaultPreferences;
  }
}

// Never throws: a failed write only loses persistence, not the in-memory setting.
Future<void> savePreferences(
  SharedPreferences? store,
  Preferences preferences,
) async {
  try {
    await store?.setString(
      _preferencesKey,
      jsonEncode({
        'themeMode': preferences.themeMode.name,
        'textScale': preferences.textScale,
        'uiScale': preferences.uiScale,
      }),
    );
  } catch (_) {}
}

// An unreadable store counts as seen, so a broken device is not nagged on every launch.
bool loadOnboardingSeen(SharedPreferences? store) {
  try {
    return store == null || store.getString(_onboardingKey) == '1';
  } catch (_) {
    return true;
  }
}

Future<void> saveOnboardingSeen(SharedPreferences? store) async {
  try {
    await store?.setString(_onboardingKey, '1');
  } catch (_) {}
}
