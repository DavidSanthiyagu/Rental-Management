import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/localization/tamil_strings.dart';
import '../../core/models/rental_models.dart';
import '../../core/state/offline_rental_store.dart';
import '../../core/theme/app_theme.dart';

/// Photo/icon-led Give Rent screen (**வாடகை கொடுத்தல்**).
/// Staff tap product cards and use big +/- buttons — minimal typing required.
class GiveRentScreen extends StatefulWidget {
  const GiveRentScreen({super.key});

  @override
  State<GiveRentScreen> createState() => _GiveRentScreenState();
}

class _GiveRentScreenState extends State<GiveRentScreen> {
  final Map<String, int> _selectedQty = {};
  RentalMode _mode = RentalMode.daily;
  int _durationUnits = 1;
  PaymentMethod _paymentMethod = PaymentMethod.cash;
  final TextEditingController _nameController = TextEditingController();
  final TextEditingController _phoneController = TextEditingController();
  final TextEditingController _paidController = TextEditingController();

  @override
  void dispose() {
    _nameController.dispose();
    _phoneController.dispose();
    _paidController.dispose();
    super.dispose();
  }

  void _changeQty(RentalProduct product, int delta) {
    final current = _selectedQty[product.id] ?? 0;
    final next = current + delta;
    if (next < 0) return;
    if (next > product.availableOfflineQty) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          backgroundColor: AppTheme.pendingAmber,
          content: Text('${TamilStrings.stockLimitWarning} (${product.nameTa})'),
        ),
      );
      return;
    }
    setState(() {
      if (next == 0) {
        _selectedQty.remove(product.id);
      } else {
        _selectedQty[product.id] = next;
      }
    });
  }

  double _estimatedRent(OfflineRentalStore store) {
    double sum = 0;
    for (final entry in _selectedQty.entries) {
      final p = store.products.firstWhere((item) => item.id == entry.key);
      final snap = store.pricingEngine.snapshotFor(product: p, mode: _mode);
      sum += snap.unitRate * entry.value * _durationUnits;
    }
    return sum;
  }

  double _estimatedDeposit(OfflineRentalStore store) {
    double sum = 0;
    for (final entry in _selectedQty.entries) {
      final p = store.products.firstWhere((item) => item.id == entry.key);
      sum += p.defaultDeposit * entry.value;
    }
    return sum;
  }

  void _save(OfflineRentalStore store) {
    if (_selectedQty.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text(TamilStrings.selectAtLeastOneItem)),
      );
      return;
    }
    if (_phoneController.text.trim().isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text(TamilStrings.enterPhone)),
      );
      return;
    }

    final paidNow = double.tryParse(_paidController.text.trim()) ?? 0;
    try {
      store.createRental(
        customerName: _nameController.text,
        customerPhone: _phoneController.text,
        selectedQtyByProductId: _selectedQty,
        mode: _mode,
        durationUnits: _durationUnits.toDouble(),
        paidNow: paidNow,
        paymentMethod: _paymentMethod,
      );
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          backgroundColor: AppTheme.giveRentGreen,
          content: Text(TamilStrings.savedSuccess),
        ),
      );
      Navigator.of(context).pop();
    } catch (_) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          backgroundColor: AppTheme.dangerRed,
          content: Text(TamilStrings.expiredNewRentBlocked),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final store = context.watch<OfflineRentalStore>();
    final rentTotal = _estimatedRent(store);
    final depositTotal = _estimatedDeposit(store);

    return Scaffold(
      appBar: AppBar(
        backgroundColor: AppTheme.giveRentGreen,
        foregroundColor: Colors.white,
        title: const Text(
          TamilStrings.giveRent,
          style: TextStyle(color: Colors.white),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          // Hourly / Daily selector
          Row(
            children: [
              Expanded(
                child: ChoiceChip(
                  label: const Padding(
                    padding: EdgeInsets.symmetric(vertical: 8),
                    child: Text(TamilStrings.daily, style: TextStyle(fontSize: 16)),
                  ),
                  selected: _mode == RentalMode.daily,
                  onSelected: (_) => setState(() => _mode = RentalMode.daily),
                  selectedColor: AppTheme.giveRentGreenLight,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: ChoiceChip(
                  label: const Padding(
                    padding: EdgeInsets.symmetric(vertical: 8),
                    child: Text(TamilStrings.hourly, style: TextStyle(fontSize: 16)),
                  ),
                  selected: _mode == RentalMode.hourly,
                  onSelected: (_) => setState(() => _mode = RentalMode.hourly),
                  selectedColor: AppTheme.giveRentGreenLight,
                ),
              ),
              const SizedBox(width: 10),
              Container(
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: Colors.grey.shade300),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    IconButton(
                      onPressed: () {
                        if (_durationUnits > 1) {
                          setState(() => _durationUnits -= 1);
                        }
                      },
                      icon: const Icon(Icons.remove_rounded),
                    ),
                    Text(
                      '$_durationUnits',
                      style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 18),
                    ),
                    IconButton(
                      onPressed: () => setState(() => _durationUnits += 1),
                      icon: const Icon(Icons.add_rounded),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Text(
            TamilStrings.selectItems,
            style: Theme.of(context).textTheme.titleMedium,
          ),
          const SizedBox(height: 10),
          GridView.builder(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            itemCount: store.products.length,
            gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
              crossAxisCount: 2,
              mainAxisSpacing: 12,
              crossAxisSpacing: 12,
              childAspectRatio: 0.88,
            ),
            itemBuilder: (context, index) {
              final product = store.products[index];
              final qty = _selectedQty[product.id] ?? 0;
              final snapshot = store.pricingEngine.snapshotFor(
                product: product,
                mode: _mode,
              );

              return Card(
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(16),
                  side: BorderSide(
                    color: qty > 0
                        ? AppTheme.giveRentGreen
                        : const Color(0xFFE5E7EB),
                    width: qty > 0 ? 2.5 : 1,
                  ),
                ),
                child: Padding(
                  padding: const EdgeInsets.all(10),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Column(
                        children: [
                          Container(
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(
                              color: product.tileColor.withOpacity(0.12),
                              shape: BoxShape.circle,
                            ),
                            child: Icon(
                              product.icon,
                              size: 36,
                              color: product.tileColor,
                            ),
                          ),
                          const SizedBox(height: 6),
                          Text(
                            product.nameTa,
                            textAlign: TextAlign.center,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontWeight: FontWeight.w700,
                              fontSize: 15,
                            ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            '${TamilStrings.currencySymbol}${snapshot.unitRate.toStringAsFixed(0)} | ${TamilStrings.available}: ${product.availableOfflineQty}',
                            style: const TextStyle(
                              fontSize: 12,
                              color: AppTheme.textMuted,
                            ),
                          ),
                        ],
                      ),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          _StepButton(
                            icon: Icons.remove_rounded,
                            color: AppTheme.dangerRed,
                            onTap: () => _changeQty(product, -1),
                          ),
                          Text(
                            '$qty',
                            style: const TextStyle(
                              fontSize: 20,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                          _StepButton(
                            icon: Icons.add_rounded,
                            color: AppTheme.giveRentGreen,
                            onTap: () => _changeQty(product, 1),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              );
            },
          ),
          const SizedBox(height: 18),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                children: [
                  TextField(
                    controller: _phoneController,
                    keyboardType: TextInputType.phone,
                    decoration: const InputDecoration(
                      labelText: TamilStrings.customerPhone,
                      prefixIcon: Icon(Icons.phone_rounded),
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _nameController,
                    decoration: const InputDecoration(
                      labelText: TamilStrings.customerName,
                      prefixIcon: Icon(Icons.person_rounded),
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _paidController,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(
                      labelText: TamilStrings.paidNow,
                      prefixIcon: Icon(Icons.currency_rupee_rounded),
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: ChoiceChip(
                          label: const Text(TamilStrings.cash),
                          selected: _paymentMethod == PaymentMethod.cash,
                          onSelected: (_) =>
                              setState(() => _paymentMethod = PaymentMethod.cash),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: ChoiceChip(
                          label: const Text(TamilStrings.upi),
                          selected: _paymentMethod == PaymentMethod.upi,
                          onSelected: (_) =>
                              setState(() => _paymentMethod = PaymentMethod.upi),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 14),
          Card(
            color: AppTheme.giveRentGreenLight,
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        '${TamilStrings.rentAmount}: ${TamilStrings.currencySymbol}${rentTotal.toStringAsFixed(0)}',
                        style: const TextStyle(
                          fontSize: 17,
                          fontWeight: FontWeight.w800,
                          color: AppTheme.giveRentGreen,
                        ),
                      ),
                      Text(
                        '${TamilStrings.deposit}: ${TamilStrings.currencySymbol}${depositTotal.toStringAsFixed(0)}',
                        style: const TextStyle(color: AppTheme.textDark),
                      ),
                    ],
                  ),
                  Text(
                    '${TamilStrings.currencySymbol}${(rentTotal + depositTotal).toStringAsFixed(0)}',
                    style: const TextStyle(
                      fontSize: 22,
                      fontWeight: FontWeight.w800,
                      color: AppTheme.giveRentGreen,
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 14),
          ElevatedButton.icon(
            style: ElevatedButton.styleFrom(
              backgroundColor: AppTheme.giveRentGreen,
              foregroundColor: Colors.white,
            ),
            onPressed: () => _save(store),
            icon: const Icon(Icons.check_circle_rounded),
            label: const Text(TamilStrings.saveRent),
          ),
          const SizedBox(height: 20),
        ],
      ),
    );
  }
}

class _StepButton extends StatelessWidget {
  final IconData icon;
  final Color color;
  final VoidCallback onTap;

  const _StepButton({
    required this.icon,
    required this.color,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(10),
      child: Container(
        padding: const EdgeInsets.all(6),
        decoration: BoxDecoration(
          color: color.withOpacity(0.12),
          borderRadius: BorderRadius.circular(10),
        ),
        child: Icon(icon, color: color, size: 24),
      ),
    );
  }
}
