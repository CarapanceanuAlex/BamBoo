import 'package:flutter/material.dart' show ThemeMode;
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../storage/preferences.dart';

class SettingsNotifier extends Notifier<Preferences> {
  @override
  Preferences build() => loadPreferences(ref.watch(preferencesProvider));

  void setThemeMode(ThemeMode mode) => _save((
    themeMode: mode,
    textScale: state.textScale,
    uiScale: state.uiScale,
  ));

  void setTextScale(double scale) => _save((
    themeMode: state.themeMode,
    textScale: scale,
    uiScale: state.uiScale,
  ));

  void setUiScale(double scale) => _save((
    themeMode: state.themeMode,
    textScale: state.textScale,
    uiScale: scale,
  ));

  void _save(Preferences next) {
    state = next;
    savePreferences(ref.read(preferencesProvider), next);
  }
}

final settingsProvider = NotifierProvider<SettingsNotifier, Preferences>(
  SettingsNotifier.new,
);
