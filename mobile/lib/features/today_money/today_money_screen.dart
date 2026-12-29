import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/localization/tamil_strings.dart';
import '../../core/state/offline_rental_store.dart';
import '../../core/theme/app_theme.dart';

/// Daily cash/UPI summary screen (**இன்றைய பணம்**) + manual sync trigger.
class TodayMoneyScreen extends StatelessWidget {
  const TodayMoneyScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final store = context.watch<OfflineRentalStore>();

    return Scaffold(
      appBar: AppBar(
        backgroundColor: AppTheme.todayMoneyTeal,
        foregroundColor: Colors.white,
        title: const Text(
          TamilStrings.todayMoney,
          style: TextStyle(color: Colors.white),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Card(
            color: AppTheme.todayMoneyTealLight,
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 28, horizontal: 16),
              child: Column(
                children: [
                  const Text(
                    TamilStrings.netCash,
                    style: TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                      color: AppTheme.todayMoneyTeal,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    '${TamilStrings.currencySymbol}${store.todayNetMoney.toStringAsFixed(0)}',
                    style: const TextStyle(
                      fontSize: 42,
                      fontWeight: FontWeight.w900,
                      color: AppTheme.todayMoneyTeal,
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: _MoneyStatCard(
                  label: TamilStrings.cashReceived,
                  value:
                      '${TamilStrings.currencySymbol}${store.todayCashIn.toStringAsFixed(0)}',
                  icon: Icons.payments_rounded,
                  color: AppTheme.giveRentGreen,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: _MoneyStatCard(
                  label: TamilStrings.upiReceived,
                  value:
                      '${TamilStrings.currencySymbol}${store.todayUpiIn.toStringAsFixed(0)}',
                  icon: Icons.qr_code_2_rounded,
                  color: AppTheme.returnBlue,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: _MoneyStatCard(
                  label: TamilStrings.refundsGiven,
                  value:
                      '${TamilStrings.currencySymbol}${store.todayRefundsOut.toStringAsFixed(0)}',
                  icon: Icons.undo_rounded,
                  color: AppTheme.dangerRed,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: _MoneyStatCard(
                  label: TamilStrings.todayRentalsCount,
                  value: '${store.todayRentalsCount}',
                  icon: Icons.shopping_bag_rounded,
                  color: AppTheme.pendingAmber,
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Card(
            child: ListTile(
              leading: Icon(
                store.queuedSyncCount == 0
                    ? Icons.cloud_done_rounded
                    : Icons.cloud_upload_rounded,
                color: store.queuedSyncCount == 0
                    ? AppTheme.giveRentGreen
                    : AppTheme.pendingAmber,
                size: 32,
              ),
              title: Text(
                store.queuedSyncCount == 0
                    ? TamilStrings.synced
                    : '${TamilStrings.pendingSyncPrefix}: ${store.queuedSyncCount}',
                style: const TextStyle(fontWeight: FontWeight.w700),
              ),
              subtitle: store.lastSuccessfulSyncAt != null
                  ? Text(
                      '${TamilStrings.lastSyncLabel}: ${store.lastSuccessfulSyncAt!.hour.toString().padLeft(2, '0')}:${store.lastSuccessfulSyncAt!.minute.toString().padLeft(2, '0')}',
                    )
                  : null,
            ),
          ),
          const SizedBox(height: 14),
          ElevatedButton.icon(
            style: ElevatedButton.styleFrom(
              backgroundColor: AppTheme.todayMoneyTeal,
              foregroundColor: Colors.white,
            ),
            onPressed: () => store.syncNow(),
            icon: const Icon(Icons.sync_rounded),
            label: const Text(TamilStrings.syncNow),
          ),
        ],
      ),
    );
  }
}

class _MoneyStatCard extends StatelessWidget {
  final String label;
  final String value;
  final IconData icon;
  final Color color;

  const _MoneyStatCard({
    required this.label,
    required this.value,
    required this.icon,
    required this.color,
  });

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          children: [
            Icon(icon, color: color, size: 30),
            const SizedBox(height: 8),
            Text(
              value,
              style: TextStyle(
                fontSize: 22,
                fontWeight: FontWeight.w800,
                color: color,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              label,
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 13, color: AppTheme.textMuted),
            ),
          ],
        ),
      ),
    );
  }
}
