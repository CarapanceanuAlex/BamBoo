import 'package:flutter/cupertino.dart' show CupertinoPageTransitionsBuilder;
import 'package:flutter/material.dart';

import 'colors.dart';
import 'metrics.dart';

export 'colors.dart';
export 'metrics.dart';
export 'shadows.dart';

ThemeData buildTheme(
  Brightness brightness, {
  required double textScale,
  required double uiScale,
}) {
  final colors = brightness == Brightness.dark
      ? BambooColors.dark
      : BambooColors.light;
  final metrics = AppMetrics(textScale: textScale, uiScale: uiScale);
  return ThemeData(
    brightness: brightness,
    colorScheme:
        ColorScheme.fromSeed(
          seedColor: colors.primary,
          brightness: brightness,
        ).copyWith(
          primary: colors.primary,
          onPrimary: colors.onPrimary,
          surface: colors.background,
          onSurface: colors.ink,
          error: colors.danger,
        ),
    scaffoldBackgroundColor: colors.background,
    textTheme: TextTheme(
      bodyMedium: metrics.body.copyWith(color: colors.ink),
      bodyLarge: metrics.body.copyWith(color: colors.ink),
    ),
    // Pages push in from the right on both platforms; Android's default is a zoom.
    pageTransitionsTheme: const PageTransitionsTheme(
      builders: {
        TargetPlatform.android: CupertinoPageTransitionsBuilder(),
        TargetPlatform.iOS: CupertinoPageTransitionsBuilder(),
      },
    ),
    extensions: [colors, metrics],
  );
}

extension BambooTheme on BuildContext {
  BambooColors get colors => Theme.of(this).extension<BambooColors>()!;
  AppMetrics get metrics => Theme.of(this).extension<AppMetrics>()!;
  // A layout number scaled by the UI size.
  double ui(double px) => metrics.ui(px);
}
