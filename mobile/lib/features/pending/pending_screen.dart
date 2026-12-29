import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/localization/tamil_strings.dart';
import '../../core/models/rental_models.dart';
import '../../core/state/offline_rental_store.dart';
import '../../core/theme/app_theme.dart';
import '../returns/return_screen.dart';

/// Visual Pending rentals screen (**பாக்கி**) with color-coded overdue badges.
class PendingScreen extends StatelessWidget {
  const PendingScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final store = context.watch<OfflineRentalStore>();
    final pending = store.pendingRentals;

    return Scaffold(
      appBar: AppBar(
        backgroundColor: AppTheme.pendingAmber,
        foregroundColor: Colors.white,
        title: const Text(
          TamilStrings.pending,
          style: TextStyle(color: Colors.white),
        ),
      ),
      body: pending.isEmpty
          ? const Center(
              child: Text(
                TamilStrings.noPendingRentals,
                style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700),
              ),
            )
          : ListView.separated(
              padding: const EdgeInsets.all(16),
              itemCount: pending.length,
              separatorBuilder: (_, __) => const SizedBox(height: 12),
              itemBuilder: (context, index) {
                final order = pending[index];
                final isOverdue = order.isOverdue;
                final badgeColor =
                    isOverdue ? AppTheme.dangerRed : AppTheme.returnBlue;
                final badgeText = isOverdue
                    ? TamilStrings.overdue
                    : order.status == RentalStatus.partialReturn
                        ? TamilStrings.partialReturn
                        : TamilStrings.active;

                return Card(
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(18),
                    side: BorderSide(
                      color: badgeColor.withOpacity(0.4),
                      width: 1.5,
                    ),
                  ),
                  child: Padding(
                    padding: const EdgeInsets.all(14),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text(
                              order.customerName,
                              style: const TextStyle(
                                fontSize: 18,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                            Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 10,
                                vertical: 4,
                              ),
                              decoration: BoxDecoration(
                                color: badgeColor.withOpacity(0.14),
                                borderRadius: BorderRadius.circular(999),
                              ),
                              child: Text(
                                badgeText,
                                style: TextStyle(
                                  color: badgeColor,
                                  fontWeight: FontWeight.w700,
                                  fontSize: 13,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 4),
                        Text(
                          order.customerPhone,
                          style: const TextStyle(color: AppTheme.textMuted),
                        ),
                        const SizedBox(height: 10),
                        Wrap(
                          spacing: 8,
                          runSpacing: 6,
                          children: order.items
                              .where((i) => i.qtyOutstanding > 0)
                              .map(
                                (i) => Chip(
                                  avatar: Icon(i.icon, size: 18, color: i.tileColor),
                                  label: Text('${i.productNameTa} × ${i.qtyOutstanding}'),
                                ),
                              )
                              .toList(),
                        ),
                        const SizedBox(height: 12),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text(
                              '${TamilStrings.balanceDue}: ${TamilStrings.currencySymbol}${order.balanceDue.toStringAsFixed(0)}',
                              style: TextStyle(
                                fontSize: 16,
                                fontWeight: FontWeight.w800,
                                color: order.balanceDue > 0
                                    ? AppTheme.dangerRed
                                    : AppTheme.giveRentGreen,
                              ),
                            ),
                            ElevatedButton.icon(
                              style: ElevatedButton.styleFrom(
                                minimumSize: const Size(140, 44),
                                backgroundColor: AppTheme.returnBlue,
                                foregroundColor: Colors.white,
                              ),
                              onPressed: () {
                                Navigator.of(context).push(
                                  MaterialPageRoute(
                                    builder: (_) =>
                                        ReturnScreen(initialRentalId: order.id),
                                  ),
                                );
                              },
                              icon: const Icon(Icons.assignment_return_rounded, size: 20),
                              label: const Text(TamilStrings.returnButton),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                );
              },
            ),
    );
  }
}
