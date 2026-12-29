import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../../core/localization/tamil_strings.dart';
import '../../core/models/rental_models.dart';
import '../../core/state/offline_rental_store.dart';
import '../../core/theme/app_theme.dart';

/// Photo/icon-led Return screen (**திரும்ப பெறுதல்**).
/// Supports partial return, damage quantity, optional damage photo,
/// overdue/damage fees, and refund/collection — ALWAYS allowed offline
/// even after subscription grace expiry.
class ReturnScreen extends StatefulWidget {
  final String? initialRentalId;

  const ReturnScreen({super.key, this.initialRentalId});

  @override
  State<ReturnScreen> createState() => _ReturnScreenState();
}

class _ReturnScreenState extends State<ReturnScreen> {
  String? _selectedRentalId;
  final Map<String, int> _returnQty = {};
  final Map<String, int> _damageQty = {};
  final TextEditingController _overdueFeeController = TextEditingController(text: '0');
  final TextEditingController _damageFeeController = TextEditingController(text: '0');
  final TextEditingController _collectController = TextEditingController(text: '0');
  final TextEditingController _refundController = TextEditingController(text: '0');
  PaymentMethod _method = PaymentMethod.cash;
  String? _damagePhotoPath;

  @override
  void initState() {
    super.initState();
    _selectedRentalId = widget.initialRentalId;
  }

  @override
  void dispose() {
    _overdueFeeController.dispose();
    _damageFeeController.dispose();
    _collectController.dispose();
    _refundController.dispose();
    super.dispose();
  }

  void _selectRental(RentalOrder order) {
    setState(() {
      _selectedRentalId = order.id;
      _returnQty.clear();
      _damageQty.clear();
      for (final item in order.items) {
        if (item.qtyOutstanding > 0) {
          _returnQty[item.id] = item.qtyOutstanding;
        }
      }
      _collectController.text = order.balanceDue.toStringAsFixed(0);
    });
  }

  Future<void> _captureDamagePhoto() async {
    try {
      final picker = ImagePicker();
      final photo = await picker.pickImage(
        source: ImageSource.camera,
        imageQuality: 60,
      );
      if (photo != null) {
        setState(() => _damagePhotoPath = photo.path);
      }
    } catch (_) {
      // Safe fallback when camera is unavailable in emulator
    }
  }

  void _confirmReturn(OfflineRentalStore store, RentalOrder order) {
    store.processReturn(
      rentalId: order.id,
      returnQtyByItemId: _returnQty,
      damageQtyByItemId: _damageQty,
      overdueFee: double.tryParse(_overdueFeeController.text.trim()) ?? 0,
      damageFee: double.tryParse(_damageFeeController.text.trim()) ?? 0,
      collectedNow: double.tryParse(_collectController.text.trim()) ?? 0,
      refundNow: double.tryParse(_refundController.text.trim()) ?? 0,
      paymentMethod: _method,
      damagePhotoPath: _damagePhotoPath,
    );
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        backgroundColor: AppTheme.returnBlue,
        content: Text(TamilStrings.savedSuccess),
      ),
    );
    Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final store = context.watch<OfflineRentalStore>();
    final pending = store.pendingRentals;

    if (pending.isEmpty) {
      return Scaffold(
        appBar: AppBar(
          backgroundColor: AppTheme.returnBlue,
          foregroundColor: Colors.white,
          title: const Text(
            TamilStrings.returnItem,
            style: TextStyle(color: Colors.white),
          ),
        ),
        body: const Center(
          child: Text(
            TamilStrings.noPendingRentals,
            style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700),
          ),
        ),
      );
    }

    RentalOrder? selectedOrder;
    if (_selectedRentalId != null) {
      final matches = pending.where((r) => r.id == _selectedRentalId);
      if (matches.isNotEmpty) {
        selectedOrder = matches.first;
      }
    }
    if (selectedOrder == null) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted && _selectedRentalId == null) {
          _selectRental(pending.first);
        }
      });
      selectedOrder = pending.first;
    }

    return Scaffold(
      appBar: AppBar(
        backgroundColor: AppTheme.returnBlue,
        foregroundColor: Colors.white,
        title: const Text(
          TamilStrings.returnItem,
          style: TextStyle(color: Colors.white),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(
            TamilStrings.selectPendingRental,
            style: Theme.of(context).textTheme.titleMedium,
          ),
          const SizedBox(height: 8),
          SizedBox(
            height: 84,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              itemCount: pending.length,
              separatorBuilder: (_, __) => const SizedBox(width: 10),
              itemBuilder: (context, index) {
                final order = pending[index];
                final isSelected = order.id == selectedOrder?.id;
                return ChoiceChip(
                  selected: isSelected,
                  selectedColor: AppTheme.returnBlueLight,
                  onSelected: (_) => _selectRental(order),
                  label: Padding(
                    padding: const EdgeInsets.symmetric(vertical: 8, horizontal: 4),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          order.customerName,
                          style: TextStyle(
                            fontWeight: FontWeight.w800,
                            color: order.isOverdue
                                ? AppTheme.dangerRed
                                : AppTheme.textDark,
                          ),
                        ),
                        Text(
                          '${order.totalOutstandingQty} | ${order.customerPhone}',
                          style: const TextStyle(fontSize: 12),
                        ),
                      ],
                    ),
                  ),
                );
              },
            ),
          ),
          const SizedBox(height: 16),
          ...selectedOrder.items.map((item) {
            final retQty = _returnQty[item.id] ?? item.qtyOutstanding;
            final dmgQty = _damageQty[item.id] ?? 0;

            return Card(
              margin: const EdgeInsets.only(bottom: 12),
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  children: [
                    Row(
                      children: [
                        CircleAvatar(
                          backgroundColor: item.tileColor.withOpacity(0.14),
                          child: Icon(item.icon, color: item.tileColor),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                item.productNameTa,
                                style: const TextStyle(
                                  fontWeight: FontWeight.w700,
                                  fontSize: 16,
                                ),
                              ),
                              Text(
                                '${TamilStrings.qtyRented}: ${item.qtyRented} | ${TamilStrings.qtyReturned}: ${item.qtyReturned}',
                                style: const TextStyle(
                                  color: AppTheme.textMuted,
                                  fontSize: 13,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    _CounterRow(
                      label: TamilStrings.qtyReturnNow,
                      value: retQty,
                      color: AppTheme.returnBlue,
                      onMinus: () {
                        if (retQty > 0) {
                          setState(() => _returnQty[item.id] = retQty - 1);
                        }
                      },
                      onPlus: () {
                        if (retQty < item.qtyOutstanding) {
                          setState(() => _returnQty[item.id] = retQty + 1);
                        }
                      },
                    ),
                    const SizedBox(height: 8),
                    _CounterRow(
                      label: TamilStrings.damageCount,
                      value: dmgQty,
                      color: AppTheme.dangerRed,
                      onMinus: () {
                        if (dmgQty > 0) {
                          setState(() => _damageQty[item.id] = dmgQty - 1);
                        }
                      },
                      onPlus: () {
                        if (dmgQty < retQty) {
                          setState(() => _damageQty[item.id] = dmgQty + 1);
                        }
                      },
                    ),
                  ],
                ),
              ),
            );
          }),
          OutlinedButton.icon(
            onPressed: _captureDamagePhoto,
            icon: Icon(
              _damagePhotoPath == null
                  ? Icons.camera_alt_rounded
                  : Icons.check_circle_rounded,
            ),
            label: Text(
              _damagePhotoPath == null
                  ? TamilStrings.takeDamagePhoto
                  : TamilStrings.photoAdded,
            ),
          ),
          const SizedBox(height: 14),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _overdueFeeController,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(
                            labelText: TamilStrings.overdueFee,
                            border: OutlineInputBorder(),
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: TextField(
                          controller: _damageFeeController,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(
                            labelText: TamilStrings.damageFee,
                            border: OutlineInputBorder(),
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _collectController,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(
                            labelText: TamilStrings.collectNow,
                            border: OutlineInputBorder(),
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: TextField(
                          controller: _refundController,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(
                            labelText: TamilStrings.refundAmount,
                            border: OutlineInputBorder(),
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: ChoiceChip(
                          label: const Text(TamilStrings.cash),
                          selected: _method == PaymentMethod.cash,
                          onSelected: (_) =>
                              setState(() => _method = PaymentMethod.cash),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: ChoiceChip(
                          label: const Text(TamilStrings.upi),
                          selected: _method == PaymentMethod.upi,
                          onSelected: (_) =>
                              setState(() => _method = PaymentMethod.upi),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 16),
          ElevatedButton.icon(
            style: ElevatedButton.styleFrom(
              backgroundColor: AppTheme.returnBlue,
              foregroundColor: Colors.white,
            ),
            onPressed: () => _confirmReturn(store, selectedOrder!),
            icon: const Icon(Icons.assignment_turned_in_rounded),
            label: const Text(TamilStrings.confirmReturn),
          ),
          const SizedBox(height: 20),
        ],
      ),
    );
  }
}

class _CounterRow extends StatelessWidget {
  final String label;
  final int value;
  final Color color;
  final VoidCallback onMinus;
  final VoidCallback onPlus;

  const _CounterRow({
    required this.label,
    required this.value,
    required this.color,
    required this.onMinus,
    required this.onPlus,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(label, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 15)),
        Row(
          children: [
            IconButton.filledTonal(
              onPressed: onMinus,
              icon: const Icon(Icons.remove_rounded),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 14),
              child: Text(
                '$value',
                style: TextStyle(
                  fontSize: 20,
                  fontWeight: FontWeight.w800,
                  color: color,
                ),
              ),
            ),
            IconButton.filledTonal(
              onPressed: onPlus,
              icon: const Icon(Icons.add_rounded),
            ),
          ],
        ),
      ],
    );
  }
}
