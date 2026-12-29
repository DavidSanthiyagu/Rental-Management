/// Centralized Tamil-first UI copy.
/// Uses simple, everyday spoken Tamil words suitable for low-literacy users.
class TamilStrings {
  // App & Branch header
  static const String appTitle = 'வாடகை கடை';

  // 4 Primary Staff Actions (exact user-specified labels for the first two)
  static const String giveRent = 'வாடகை கொடுத்தல்';
  static const String returnItem = 'திரும்ப பெறுதல்';
  static const String pending = 'பாக்கி';
  static const String todayMoney = 'இன்றைய பணம்';

  // Simple voice hints (spoken on tap via TTS)
  static const String giveRentHint = 'புதிய வாடகை கொடுக்க இங்கே அழுத்தவும்';
  static const String returnHint = 'பொருட்களை திரும்ப பெற இங்கே அழுத்தவும்';
  static const String pendingHint = 'பாக்கி உள்ள வாடகைகளை பார்க்க';
  static const String todayMoneyHint = 'இன்றைய மொத்த பணம் பார்க்க';

  // Sync & Subscription status (non-technical wording for staff)
  static const String synced = 'பதிவு சேமிக்கப்பட்டது';
  static const String offlineSaving = 'இணையம் இல்லை — போனில் சேமிப்பு';
  static const String pendingSyncPrefix = 'அனுப்ப வேண்டியது';
  static const String lastSyncLabel = 'கடைசி சேமிப்பு';
  static const String graceWarning =
      'திட்டம் முடிந்துவிட்டது. உரிமையாளரிடம் சொல்லுங்கள்.';
  static const String expiredNewRentBlocked =
      'புதிய வாடகை நிறுத்தப்பட்டுள்ளது. திரும்ப பெறுதல் தொடரலாம்.';
  static const String clockWarning =
      'போனின் நேரத்தை சரிபார்த்து இணையத்தில் இணைக்கவும்.';

  // Give Rent (வாடகை கொடுத்தல்) flow
  static const String selectItems = 'பொருட்களை தேர்வு செய்க';
  static const String available = 'கையிருப்பு';
  static const String quantity = 'எண்ணிக்கை';
  static const String hourly = 'மணிநேரம்';
  static const String daily = 'நாள்';
  static const String deposit = 'முன்பணம்';
  static const String rentAmount = 'வாடகை';
  static const String total = 'மொத்தம்';
  static const String customerName = 'வாடிக்கையாளர் பெயர்';
  static const String customerPhone = 'போன் எண்';
  static const String saveRent = 'வாடகை பதிவு செய்';
  static const String paidNow = 'இப்போது வாங்கிய பணம்';
  static const String stockLimitWarning = 'இந்த போனில் கையிருப்பு போதாது';
  static const String selectAtLeastOneItem = 'குறைந்தது ஒரு பொருளை தேர்வு செய்க';
  static const String enterPhone = 'போன் எண்ணை உள்ளிடவும்';
  static const String savedSuccess = 'வெற்றிகரமாக சேமிக்கப்பட்டது!';

  // Return (திரும்ப பெறுதல்) flow
  static const String selectPendingRental = 'திரும்ப பெறும் வாடகை';
  static const String qtyRented = 'கொடுத்தது';
  static const String qtyReturned = 'திரும்பியது';
  static const String qtyReturnNow = 'இப்போது திரும்பு';
  static const String damageCount = 'சேதம்';
  static const String overdueFee = 'தாமதக் கட்டணம்';
  static const String damageFee = 'சேதக் கட்டணம்';
  static const String refundAmount = 'திருப்பிக் கொடுப்பது';
  static const String collectNow = 'வாங்க வேண்டிய பணம்';
  static const String takeDamagePhoto = 'சேத போட்டோ எடு';
  static const String photoAdded = 'போட்டோ சேர்க்கப்பட்டது';
  static const String confirmReturn = 'திரும்பப் பெறுதலை பதிவு செய்';
  static const String noPendingRentals = 'பாக்கி வாடகை இல்லை';

  // Pending (பாக்கி)
  static const String overdue = 'தாமதம்';
  static const String active = 'நடப்பில்';
  static const String partialReturn = 'பகுதி திரும்பியது';
  static const String balanceDue = 'பாக்கி பணம்';
  static const String returnButton = 'திரும்ப பெறு';

  // Today Money (இன்றைய பணம்)
  static const String cashReceived = 'ரொக்கம்';
  static const String upiReceived = 'யூபிஐ (UPI)';
  static const String refundsGiven = 'திருப்பி கொடுத்தது';
  static const String netCash = 'நிகர பணம்';
  static const String todayRentalsCount = 'இன்றைய வாடகைகள்';
  static const String todayReturnsCount = 'இன்றைய திரும்பல்';
  static const String syncNow = 'இப்போது அனுப்பு';

  // Payment methods
  static const String cash = 'ரொக்கம்';
  static const String upi = 'UPI';

  // Common
  static const String currencySymbol = '₹';
  static const String tapToHear = 'கேட்க';
  static const String ok = 'சரி';
  static const String cancel = 'ரத்து';
}
