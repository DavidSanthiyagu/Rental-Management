export const ta = {
  appName: 'வாடகை மேலாண்மை',
  home: 'முகப்பு',
  giveRent: 'வாடகை கொடுத்தல்',
  returnItem: 'திரும்ப பெறுதல்',
  pending: 'பாக்கி',
  todayMoney: 'இன்றைய பணம்',
  orders: 'ஆர்டர்கள்',

  // Sync / connectivity
  online: 'இணையம் உள்ளது',
  offline: 'ஆஃப்லைன்',
  syncNow: 'இப்போது ஒத்திசை',
  syncing: 'ஒத்திசைக்கிறது...',
  syncQueued: (n: number) => `${n} பதிவுகள் காத்திருக்கின்றன`,
  lastSync: 'கடைசி ஒத்திசைவு',
  synced: 'ஒத்திசைந்தது',
  pendingSync: 'காத்திருப்பு',
  conflictReview: 'சரிபார்ப்பு தேவை',

  // Non-technical subscription warnings
  graceWarning: (days: number) =>
    `திட்டக் காலம் முடிந்தது. ${days} நாட்கள் சலுகைக் காலம் உள்ளது. உரிமையாளரைத் தொடர்பு கொள்ளவும்.`,
  expiredBlockedNew:
    'புதிய வாடகை மட்டும் நிறுத்தப்பட்டுள்ளது. திரும்ப பெறுதல், பாக்கி மற்றும் பணப் பதிவுகள் எப்போதும் இயங்கும்.',
  offlineAllowanceWarning:
    'நீண்ட நேரமாக இணையம் இல்லை. தயவுசெய்து ஒருமுறை இணையத்துடன் இணைக்கவும்.',
  clockSuspectWarning:
    'மொபைல் தேதி/நேரம் தவறாக இருக்கலாம். சரிபார்க்கவும்.',

  // Give rent
  selectItems: 'பொருட்களைத் தேர்ந்தெடுக்கவும்',
  availableQty: (n: number) => `கையிருப்பு: ${n}`,
  modeDaily: 'நாள்',
  modeHourly: 'மணி',
  durationDays: 'எத்தனை நாட்கள்?',
  durationHours: 'எத்தனை மணி நேரம்?',
  customerName: 'வாடிக்கையாளர் பெயர் *',
  customerNameRequired: 'வாடிக்கையாளர் பெயர் அவசியம்.',
  customerPhone: 'போன் எண்',
  customerPhoto: 'வாடிக்கையாளர் படம் (விருப்பம்)',
  depositTotal: 'டெபாசிட்',
  rentTotal: 'வாடகை தொகை',
  paidNow: 'இப்போது வாங்கிய பணம்',
  cash: 'ரொக்கம்',
  upi: 'UPI',
  nextSummary: 'சுருக்கம் பார்',
  summaryTitle: 'வாடகை சுருக்கம்',
  backEdit: 'மாற்று',
  optionalPayment: 'முன்பணம்',
  optionalDeposit: 'டெபாசிட்',
  cancel: 'ரத்து செய்',
  submitRental: 'உறுதி செய்து சேமி',
  saveOffline: 'ஆஃப்லைனில் சேமி',
  savedSuccess: 'வாடகை சேமிக்கப்பட்டது!',
  noItemsSelected: 'குறைந்தது ஒரு பொருளைத் தேர்ந்தெடுக்கவும்.',
  priceSnapshotNote: 'விலை இப்போது உறுதி செய்யப்படும்',

  // Return
  pickRental: 'திரும்பப் பெற வேண்டிய வாடகையைத் தேர்ந்தெடுக்கவும்',
  returnQty: 'திரும்பப் பெறும் எண்ணிக்கை',
  damageQty: 'சேதம்',
  damagePhoto: 'சேதப் படம் (விருப்பம்)',
  overdueFee: 'தாமதக் கட்டணம்',
  damageFee: 'சேதக் கட்டணம்',
  collectNow: 'இப்போது வசூல்',
  refundNow: 'திரும்பக் கொடுத்த பணம்',
  completeReturn: 'திரும்ப பெறுதலை உறுதி செய்',
  returnSuccess: 'திரும்பப் பெறுதல் சேமிக்கப்பட்டது!',
  givenAt: 'கொடுத்த நேரம்',
  returnAt: 'திரும்பும் நேரம்',
  autoRentCalc: 'தானியங்கி வாடகை கணக்கு',
  alreadyPaid: 'ஏற்கனவே செலுத்தியது',
  balanceDue: 'மீதி தொகை',
  useAutoAmount: 'தானியங்கி தொகையைப் பயன்படுத்து',

  // Pending
  overdueBadge: 'தாமதம்',
  activeBadge: 'நடப்பில்',
  partialBadge: 'பாதி திரும்பியது',
  noPending: 'பாக்கி எதுவும் இல்லை!',
  remainingItems: (n: number) => `பாக்கி: ${n}`,

  // Today money
  cashIn: 'ரொக்க வரவு',
  upiIn: 'UPI வரவு',
  refundOut: 'திரும்பக் கொடுத்தது',
  netToday: 'இன்றைய நிகர பணம்',
  todayRentals: 'இன்றைய வாடகை',
  todayReturns: 'இன்றைய திரும்பல்',
  outboxQueue: 'ஒத்திசைவு வரிசை',
  allSynced: 'எல்லா பதிவுகளும் ஒத்திசைந்தன.',

  // Demo helpers
  priceSourceLabels: {
    branch_product_override: 'கிளை-பொருள் விலை',
    global_product_override: 'பொருள் விலை',
    branch_default: 'கிளை இயல்புநிலை',
    business_default: 'நிறுவன இயல்புநிலை',
  },
} as const;
