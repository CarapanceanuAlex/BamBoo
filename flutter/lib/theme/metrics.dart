import 'package:flutter/material.dart';

import '../scale.dart';

// Spacing steps and the screen gutter, before UI size.
abstract final class Spacing {
  static const s1 = 4.0;
  static const s2 = 8.0;
  static const s3 = 12.0;
  static const s4 = 16.0;
  static const s5 = 20.0;
  static const s6 = 24.0;
  static const s7 = 28.0;
  static const gutter = 18.0;
}

abstract final class Radii {
  static const card = 7.0;
  // Nested around a card: 7 + padding + border.
  static const frame = 11.0;
  static const md = 6.0;
  static const bubble = 16.0;
  static const composer = 24.0;
  static const seal = 3.0;
  static const pill = 999.0;
}

const appMaxWidth = 448.0;
const modalMaxWidth = 400.0;
const minTouchTarget = 44.0;

// iOS reports Reduce Motion apart from disableAnimations (Android's "Remove animations").
bool reduceMotion(BuildContext context) =>
    MediaQuery.disableAnimationsOf(context) ||
    View.of(context).platformDispatcher.accessibilityFeatures.reduceMotion;

// The named type scale and the UI size helper; follows the user's Text size and UI size.
class AppMetrics extends ThemeExtension<AppMetrics> {
  const AppMetrics({required this.textScale, required this.uiScale});

  final double textScale;
  final double uiScale;

  double ui(double px) => scaled(px, uiScale);

  TextStyle _style(double px, FontWeight weight) =>
      TextStyle(fontSize: px * textScale, fontWeight: weight);

  TextStyle get title => _style(29, FontWeight.w800);
  TextStyle get cardName => _style(28, FontWeight.w800);
  TextStyle get heading => _style(22, FontWeight.w800);
  TextStyle get section => _style(20, FontWeight.w800);
  TextStyle get lead => _style(18, FontWeight.w800);
  TextStyle get button => _style(16, FontWeight.w700);
  TextStyle get body => _style(15, FontWeight.w400);
  // Reading text with its paired 22px line.
  TextStyle get bodyLeading => body.copyWith(height: 22 / 15);
  TextStyle get label => _style(14, FontWeight.w700);
  TextStyle get caption => _style(13, FontWeight.w400);
  TextStyle get meta => _style(12, FontWeight.w700);
  TextStyle get micro => _style(11, FontWeight.w700);
  TextStyle get sealGlyph => _style(19, FontWeight.w800);
  TextStyle get heroGlyph => _style(96, FontWeight.w800);

  @override
  AppMetrics copyWith() => this;

  @override
  AppMetrics lerp(AppMetrics? other, double t) =>
      other == null || t < 0.5 ? this : other;
}
