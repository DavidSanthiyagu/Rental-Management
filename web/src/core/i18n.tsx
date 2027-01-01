import React, { createContext, useContext, useEffect, useState } from 'react';
import { ta } from './tamil';

export type Language = 'ta' | 'en';

export type Strings = {
  [K in keyof typeof ta]: (typeof ta)[K] extends (...args: infer A) => string
    ? (...args: A) => string
    : (typeof ta)[K] extends Record<string, string>
    ? Record<keyof (typeof ta)[K], string>
    : string;
};

const en: Strings = {
  appName: 'Makizh - Vadakai',
  home: 'Home',
  giveRent: 'Give Rent',
  returnItem: 'Return',
  pending: 'Pending',
  todayMoney: 'Today Money',
  orders: 'Orders',

  online: 'Online',
  offline: 'Offline',
  syncNow: 'Sync Now',
  syncing: 'Syncing...',
  syncQueued: (n: number) => `${n} pending`,
  lastSync: 'Last sync',
  synced: 'Synced',
  pendingSync: 'Pending',
  conflictReview: 'Review needed',

  graceWarning: (days: number) =>
    `Plan expired. ${days} grace day(s) remaining. Please contact the owner.`,
  expiredBlockedNew:
    'New rentals are paused. Returns, pending items, and payment records always stay open.',
  offlineAllowanceWarning:
    'Offline for a long time. Please connect to the internet once to verify.',
  clockSuspectWarning:
    'Device date/time looks incorrect. Please verify your clock.',

  selectItems: 'Select Items',
  availableQty: (n: number) => `Available: ${n}`,
  modeDaily: 'Day',
  modeHourly: 'Hour',
  durationDays: 'How many days?',
  durationHours: 'How many hours?',
  customerName: 'Customer name *',
  customerNameRequired: 'Customer name is required.',
  customerPhone: 'Phone number',
  customerPhoto: 'Customer photo (optional)',
  depositTotal: 'Deposit',
  rentTotal: 'Rent Total',
  paidNow: 'Paid now',
  cash: 'Cash',
  upi: 'UPI',
  nextSummary: 'Next: Summary',
  summaryTitle: 'Rental Summary',
  backEdit: 'Back & Edit',
  optionalPayment: 'Advance payment',
  optionalDeposit: 'Deposit',
  cancel: 'Cancel',
  submitRental: 'Submit & Save Rental',
  saveOffline: 'Save Offline',
  savedSuccess: 'Rental saved!',
  noItemsSelected: 'Select at least one item.',
  priceSnapshotNote: 'Price is locked at checkout',

  pickRental: 'Choose a rental to return',
  returnQty: 'Return qty',
  damageQty: 'Damaged',
  damagePhoto: 'Damage photo (optional)',
  overdueFee: 'Overdue fee',
  damageFee: 'Damage fee',
  collectNow: 'Collect now',
  refundNow: 'Refund now',
  completeReturn: 'Confirm Return',
  returnSuccess: 'Return saved!',
  givenAt: 'Given at',
  returnAt: 'Return time',
  autoRentCalc: 'Auto-calculated rent',
  alreadyPaid: 'Already paid',
  balanceDue: 'Balance due',
  useAutoAmount: 'Use auto',

  overdueBadge: 'Overdue',
  activeBadge: 'Active',
  partialBadge: 'Partial',
  noPending: 'No pending rentals!',
  remainingItems: (n: number) => `Pending: ${n}`,

  cashIn: 'Cash In',
  upiIn: 'UPI In',
  refundOut: 'Refunds',
  netToday: 'Net Today',
  todayRentals: 'Today Rentals',
  todayReturns: 'Today Returns',
  outboxQueue: 'Sync Queue',
  allSynced: 'All records are synced.',

  priceSourceLabels: {
    branch_product_override: 'Branch-item rate',
    global_product_override: 'Item rate',
    branch_default: 'Branch default',
    business_default: 'Business default',
  },
};

const STORAGE_KEY = 'rental_pwa_lang';

interface LanguageContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  t: Strings;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Language>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved === 'en' || saved === 'ta' ? saved : 'ta';
    } catch {
      return 'ta';
    }
  });

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Ignore storage write failures (private browsing)
    }
  }, [lang]);

  const setLang = (next: Language) => setLangState(next);
  const toggleLang = () => setLangState((prev) => (prev === 'ta' ? 'en' : 'ta'));
  const t = lang === 'ta' ? ta : en;

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used inside LanguageProvider');
  return ctx;
}
