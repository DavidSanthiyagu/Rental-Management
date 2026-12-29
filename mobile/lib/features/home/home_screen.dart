import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/localization/tamil_strings.dart';
import '../../core/services/tamil_voice_helper.dart';
import '../../core/state/offline_rental_store.dart';
import '../../core/theme/app_theme.dart';
import '../give_rent/give_rent_screen.dart';
import '../pending/pending_screen.dart';
import '../returns/return_screen.dart';
import '../today_money/today_money_screen.dart';

/// Main Tamil-first home screen for low-literacy staff.
/// Displays ONLY 4 large, color-coded, photo/icon-led tiles + voice cue buttons.
class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  final TamilVoiceHelper _voice = TamilVoiceHelper();

  @override
  void dispose() {
    _voice.stop();
    super.dispose();
  }

  void _openGiveRent(OfflineRentalStore store) {
    final decision = store.entitlementDecision;
    if (!decision.canCreateNewRental) {
      _voice.speak(TamilStrings.expiredNewRentBlocked);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          backgroundColor: AppTheme.dangerRed,
          content: Text(TamilStrings.expiredNewRentBlocked),
        ),
      );
      return;
    }
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => const GiveRentScreen()),
    );
  }

  void _openReturn() {
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => const ReturnScreen()),
    );
  }

  void _openPending() {
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => const PendingScreen()),
    );
  }

  void _openTodayMoney() {
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => const TodayMoneyScreen()),
    );
  }

  @override
  Widget build(BuildContext context) {
    final store = context.watch<OfflineRentalStore>();
    final decision = store.entitlementDecision;
    final queuedCount = store.queuedSyncCount;

    return Scaffold(
      appBar: AppBar(
        title: const Row(
          children: [
            Icon(Icons.storefront_rounded, color: AppTheme.giveRentGreen, size: 28),
            SizedBox(width: 10),
            Text(TamilStrings.appTitle),
          ],
        ),
        actions: [
          IconButton(
            tooltip: TamilStrings.syncNow,
            onPressed: () => store.syncNow(),
            icon: Icon(
              queuedCount == 0
                  ? Icons.cloud_done_rounded
                  : Icons.cloud_upload_rounded,
              color: queuedCount == 0
                  ? AppTheme.giveRentGreen
                  : AppTheme.pendingAmber,
              size: 28,
            ),
          ),
          const SizedBox(width: 4),
        ],
      ),
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              _StatusBanner(
                queuedCount: queuedCount,
                showGraceWarning: decision.showGraceWarning,
                canCreateNewRental: decision.canCreateNewRental,
                clockSuspect: decision.clockSuspect,
              ),
              const SizedBox(height: 16),
              Expanded(
                child: GridView.count(
                  crossAxisCount: 2,
                  mainAxisSpacing: 16,
                  crossAxisSpacing: 16,
                  childAspectRatio: 0.86,
                  children: [
                    _BigActionTile(
                      label: TamilStrings.giveRent,
                      icon: Icons.add_shopping_cart_rounded,
                      color: decision.canCreateNewRental
                          ? AppTheme.giveRentGreen
                          : Colors.grey.shade600,
                      bgColor: decision.canCreateNewRental
                          ? AppTheme.giveRentGreenLight
                          : Colors.grey.shade200,
                      onTap: () => _openGiveRent(store),
                      onSpeak: () => _voice.speak(TamilStrings.giveRentHint),
                    ),
                    _BigActionTile(
                      label: TamilStrings.returnItem,
                      icon: Icons.assignment_return_rounded,
                      color: AppTheme.returnBlue,
                      bgColor: AppTheme.returnBlueLight,
                      badgeText:
                          store.pendingCount > 0 ? '${store.pendingCount}' : null,
                      onTap: _openReturn,
                      onSpeak: () => _voice.speak(TamilStrings.returnHint),
                    ),
                    _BigActionTile(
                      label: TamilStrings.pending,
                      icon: Icons.schedule_rounded,
                      color: store.overdueCount > 0
                          ? AppTheme.dangerRed
                          : AppTheme.pendingAmber,
                      bgColor: store.overdueCount > 0
                          ? AppTheme.dangerRedLight
                          : AppTheme.pendingAmberLight,
                      badgeText: '${store.pendingCount}',
                      onTap: _openPending,
                      onSpeak: () => _voice.speak(TamilStrings.pendingHint),
                    ),
                    _BigActionTile(
                      label: TamilStrings.todayMoney,
                      icon: Icons.currency_rupee_rounded,
                      color: AppTheme.todayMoneyTeal,
                      bgColor: AppTheme.todayMoneyTealLight,
                      subtitleText:
                          '${TamilStrings.currencySymbol}${store.todayNetMoney.toStringAsFixed(0)}',
                      onTap: _openTodayMoney,
                      onSpeak: () => _voice.speak(TamilStrings.todayMoneyHint),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _StatusBanner extends StatelessWidget {
  final int queuedCount;
  final bool showGraceWarning;
  final bool canCreateNewRental;
  final bool clockSuspect;

  const _StatusBanner({
    required this.queuedCount,
    required this.showGraceWarning,
    required this.canCreateNewRental,
    required this.clockSuspect,
  });

  @override
  Widget build(BuildContext context) {
    final bool isWarning = showGraceWarning || clockSuspect || queuedCount > 0;
    final Color bg = !canCreateNewRental
        ? AppTheme.dangerRedLight
        : isWarning
            ? AppTheme.pendingAmberLight
            : AppTheme.giveRentGreenLight;
    final Color fg = !canCreateNewRental
        ? AppTheme.dangerRed
        : isWarning
            ? AppTheme.pendingAmber
            : AppTheme.giveRentGreen;

    String text;
    IconData icon;
    if (!canCreateNewRental) {
      text = TamilStrings.expiredNewRentBlocked;
      icon = Icons.info_outline_rounded;
    } else if (clockSuspect) {
      text = TamilStrings.clockWarning;
      icon = Icons.access_time_rounded;
    } else if (showGraceWarning) {
      text = TamilStrings.graceWarning;
      icon = Icons.warning_amber_rounded;
    } else if (queuedCount > 0) {
      text = '${TamilStrings.pendingSyncPrefix}: $queuedCount';
      icon = Icons.cloud_off_rounded;
    } else {
      text = TamilStrings.synced;
      icon = Icons.cloud_done_rounded;
    }

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: fg.withOpacity(0.35)),
      ),
      child: Row(
        children: [
          Icon(icon, color: fg, size: 22),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              text,
              style: TextStyle(
                color: fg,
                fontWeight: FontWeight.w700,
                fontSize: 14,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _BigActionTile extends StatelessWidget {
  final String label;
  final IconData icon;
  final Color color;
  final Color bgColor;
  final String? badgeText;
  final String? subtitleText;
  final VoidCallback onTap;
  final VoidCallback onSpeak;

  const _BigActionTile({
    required this.label,
    required this.icon,
    required this.color,
    required this.bgColor,
    required this.onTap,
    required this.onSpeak,
    this.badgeText,
    this.subtitleText,
  });

  @override
  Widget build(BuildContext context) {
    return Material(
      color: bgColor,
      borderRadius: BorderRadius.circular(24),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(24),
        child: Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(24),
            border: Border.all(color: color.withOpacity(0.3), width: 2),
          ),
          child: Stack(
            children: [
              // Speaker icon for low-literacy tap-to-hear Tamil prompt
              Positioned(
                top: 0,
                left: 0,
                child: InkResponse(
                  onTap: onSpeak,
                  radius: 22,
                  child: Container(
                    padding: const EdgeInsets.all(6),
                    decoration: BoxDecoration(
                      color: Colors.white.withOpacity(0.85),
                      shape: BoxShape.circle,
                    ),
                    child: Icon(Icons.volume_up_rounded, size: 20, color: color),
                  ),
                ),
              ),
              if (badgeText != null)
                Positioned(
                  top: 0,
                  right: 0,
                  child: Container(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                    decoration: BoxDecoration(
                      color: color,
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      badgeText!,
                      style: const TextStyle(
                        color: Colors.white,
                        fontWeight: FontWeight.w800,
                        fontSize: 14,
                      ),
                    ),
                  ),
                ),
              Center(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      padding: const EdgeInsets.all(18),
                      decoration: const BoxDecoration(
                        color: Colors.white,
                        shape: BoxShape.circle,
                      ),
                      child: Icon(icon, size: 44, color: color),
                    ),
                    const SizedBox(height: 14),
                    Text(
                      label,
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        color: color,
                        fontSize: 18,
                        fontWeight: FontWeight.w800,
                        height: 1.25,
                      ),
                    ),
                    if (subtitleText != null) ...[
                      const SizedBox(height: 4),
                      Text(
                        subtitleText!,
                        style: TextStyle(
                          color: color.withOpacity(0.9),
                          fontSize: 18,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
