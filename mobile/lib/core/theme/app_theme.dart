import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

/// High-contrast, large-touch-target theme designed for low-literacy
/// Tamil-first users on budget Android phones (works identically on iOS).
class AppTheme {
  // Semantic action colors — staff learn the 4 actions by color + icon + Tamil label
  static const Color giveRentGreen = Color(0xFF1B8A4E);
  static const Color giveRentGreenLight = Color(0xFFE6F5EC);

  static const Color returnBlue = Color(0xFF1565C0);
  static const Color returnBlueLight = Color(0xFFE3F0FC);

  static const Color pendingAmber = Color(0xFFD97706);
  static const Color pendingAmberLight = Color(0xFFFEF3C7);

  static const Color todayMoneyTeal = Color(0xFF0F766E);
  static const Color todayMoneyTealLight = Color(0xFFE0F2F1);

  // Status colors
  static const Color dangerRed = Color(0xFFC62828);
  static const Color dangerRedLight = Color(0xFFFDE8E8);
  static const Color surfaceBg = Color(0xFFF6F7F9);
  static const Color cardWhite = Colors.white;
  static const Color textDark = Color(0xFF1A1D21);
  static const Color textMuted = Color(0xFF5F6672);

  static ThemeData buildLightTheme() {
    final baseText = GoogleFonts.notoSansTamilTextTheme();

    return ThemeData(
      useMaterial3: true,
      scaffoldBackgroundColor: surfaceBg,
      colorScheme: ColorScheme.fromSeed(
        seedColor: giveRentGreen,
        brightness: Brightness.light,
        surface: surfaceBg,
      ),
      textTheme: baseText.copyWith(
        headlineMedium: baseText.headlineMedium?.copyWith(
          fontSize: 26,
          fontWeight: FontWeight.w700,
          color: textDark,
        ),
        titleLarge: baseText.titleLarge?.copyWith(
          fontSize: 21,
          fontWeight: FontWeight.w700,
          color: textDark,
        ),
        titleMedium: baseText.titleMedium?.copyWith(
          fontSize: 18,
          fontWeight: FontWeight.w600,
          color: textDark,
        ),
        bodyLarge: baseText.bodyLarge?.copyWith(
          fontSize: 16,
          fontWeight: FontWeight.w500,
          color: textDark,
        ),
        bodyMedium: baseText.bodyMedium?.copyWith(
          fontSize: 14,
          color: textMuted,
        ),
      ),
      appBarTheme: AppBarTheme(
        backgroundColor: cardWhite,
        foregroundColor: textDark,
        elevation: 0,
        centerTitle: false,
        titleTextStyle: GoogleFonts.notoSansTamil(
          fontSize: 20,
          fontWeight: FontWeight.w700,
          color: textDark,
        ),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          minimumSize: const Size.fromHeight(56),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(16),
          ),
          textStyle: GoogleFonts.notoSansTamil(
            fontSize: 18,
            fontWeight: FontWeight.w700,
          ),
        ),
      ),
      cardTheme: CardThemeData(
        color: cardWhite,
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(18),
          side: const BorderSide(color: Color(0xFFE5E7EB), width: 1),
        ),
      ),
    );
  }
}
