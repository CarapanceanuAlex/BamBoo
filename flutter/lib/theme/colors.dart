import 'package:flutter/material.dart';

// Same names and values as ThemeColors in expo/src/theme.tsx.
class BambooColors extends ThemeExtension<BambooColors> {
  const BambooColors({
    required this.background,
    required this.card,
    required this.primary,
    required this.primaryDark,
    required this.onPrimary,
    required this.secondary,
    required this.accent,
    required this.gold,
    required this.onGold,
    required this.lucky,
    required this.ink,
    required this.muted,
    required this.border,
    required this.borderStrong,
    required this.danger,
    required this.cardOverlay,
    required this.shadow,
    required this.shadowDeep,
    required this.lanternGlyph,
    required this.lacquer,
    required this.paper,
  });

  final Color background;
  final Color card;
  final Color primary;
  final Color primaryDark;
  final Color onPrimary;
  final Color secondary;
  final Color accent;
  // Premium plan and its seal.
  final Color gold;
  final Color onGold;
  final Color lucky;
  final Color ink;
  final Color muted;
  final Color border;
  // Control borders (inputs, search bars): 3:1 against card and background.
  final Color borderStrong;
  final Color danger;
  final Color cardOverlay;
  final Color shadow;
  final Color shadowDeep;
  final Color lanternGlyph;
  // Red lacquer fill; text on it is lanternGlyph.
  final Color lacquer;
  // Warm paper card tint; ink and muted text only.
  final Color paper;

  static const light = BambooColors(
    background: Color(0xFFF8FAF1),
    card: Color(0xFFFFFEFB),
    primary: Color(0xFF206438),
    primaryDark: Color(0xFF194A2B),
    onPrimary: Color(0xFFFFFFFF),
    secondary: Color(0xFFDCECC5),
    accent: Color(0xFFA88339),
    gold: Color(0xFF946A08),
    onGold: Color(0xFFFFFFFF),
    lucky: Color(0xFFC4341B),
    ink: Color(0xFF202620),
    muted: Color(0xFF697267),
    border: Color(0xFFC7D4B8),
    borderStrong: Color(0xFF7F9071),
    danger: Color(0xFFB23E32),
    cardOverlay: Color.fromRGBO(255, 254, 251, 0.97),
    shadow: Color(0xFF293B2B),
    shadowDeep: Color(0xFF000000),
    lanternGlyph: Color(0xFFFFF4D4),
    lacquer: Color(0xFFA82A16),
    paper: Color(0xFFFFF3D9),
  );

  static const dark = BambooColors(
    background: Color(0xFF171D19),
    card: Color(0xFF222A24),
    primary: Color(0xFF8ABF91),
    primaryDark: Color(0xFF6BA575),
    onPrimary: Color(0xFF171D19),
    secondary: Color(0xFF303E33),
    accent: Color(0xFFB99B60),
    gold: Color(0xFFE0BD62),
    onGold: Color(0xFF171D19),
    lucky: Color(0xFFDB725C),
    ink: Color(0xFFE8EEE7),
    muted: Color(0xFFAAB5AA),
    border: Color(0xFF536354),
    borderStrong: Color(0xFF72857A),
    danger: Color(0xFFED8578),
    cardOverlay: Color.fromRGBO(34, 42, 36, 0.97),
    shadow: Color(0xFF000000),
    shadowDeep: Color(0xFF000000),
    lanternGlyph: Color(0xFFFFF4D4),
    lacquer: Color(0xFF8A2A1C),
    paper: Color(0xFF2B2A21),
  );

  // The two palettes are fixed and the app switches without a cross-fade.
  @override
  BambooColors copyWith() => this;

  @override
  BambooColors lerp(BambooColors? other, double t) =>
      other == null || t < 0.5 ? this : other;
}
