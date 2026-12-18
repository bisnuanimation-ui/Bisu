import type { Language } from '../types/ledger';

export interface TranslationStrings {
  brandTitle: string;
  print: string;
  navDailyChart: string;
  navSheets: string;
  navProfiles: string;
  navAdmin: string;
  navSettings: string;
  signInTitle: string;
  signInSubtitle: string;
  signInButton: string;
  signingIn: string;
  signOut: string;
  authErrorPrefix: string;
  savedSheetsTitle: string;
  newSheetButton: string;
  downloadAllCsv: string;
  noSheetsYet: string;
  sheetTitleLabel: string;
  sheetTitlePlaceholder: string;
  sheetDateLabel: string;
  prevDay: string;
  nextDay: string;
  todayLabel: string;
  quickPickNamesLabel: string;
  yearLabel: string;
  monthLabel: string;
  dayLabel: string;
  weekdayLabel: string;
  deleteSheetAction: string;
  confirmDeleteSheet: string;
  importLocalBanner: (count: number) => string;
  importLocalButton: string;
  dismissImport: string;
  rateSettingLabel: string;
  ratePerThousandUnit: string;
  rateHint: string;
  currencyUnit: string;
  currencyShort: string;
  bricksUnit: string;
  formHeading: string;
  nameLabel: string;
  namePlaceholder: string;
  qty1Label: string;
  qty1Placeholder: string;
  qty2Label: string;
  qty2Placeholder: string;
  addButton: string;
  previewLabel: string;
  sheetTitle: string;
  dailyPlateChartTitle: string;
  saveChartButton: string;
  savingChartButton: string;
  chartSavedNotice: string;
  entriesCount: (n: number) => string;
  sheetsCount: (n: number) => string;
  workersCount: (n: number) => string;
  daysCount: (n: number) => string;
  rateMeta: (rate: string) => string;
  searchPlaceholder: string;
  searchWorkerPlaceholder: string;
  clearFilter: string;
  copyText: string;
  copied: string;
  exportCsv: string;
  clearAll: string;
  confirmClear: string;
  cancel: string;
  colDate: string;
  colName: string;
  colCalc: string;
  colBricks: string;
  colAmount: string;
  colCount: string;
  grandTotal: string;
  filteredTotal: string;
  allEntriesTotal: string;
  totalBricksLabel: string;
  totalAmountLabel: string;
  editAction: string;
  deleteAction: string;
  saveAction: string;
  cancelAction: string;
  emptyTitle: string;
  emptyDesc: string;
  loadSample: string;
  noMatchTitle: string;
  noMatchDesc: string;
  partySummaryTitle: string;
  partySummaryHint: string;
  allParties: string;
  validationName: string;
  validationNumbers: string;
  keepNameToggle: string;
  formulaNote: string;
  loadingSheets: string;
  loadingEntries: string;
  syncErrorTitle: string;
  workersDirectoryTitle: string;
  workersDirectoryHint: string;
  noWorkersYet: string;
  backToAllProfiles: string;
  openFullSheet: string;
  biodataTitle: string;
  editBiodata: string;
  saveBiodata: string;
  savedNotice: string;
  phoneLabel: string;
  phonePlaceholder: string;
  addressLabel: string;
  addressPlaceholder: string;
  roleNoteLabel: string;
  roleNotePlaceholder: string;
  periodAll: string;
  periodWeek: string;
  periodMonth: string;
  selectMonthLabel: string;
  monthlySummaryTitle: string;
  workerFileTitle: (name: string) => string;
  lifetimeStatsLabel: string;
  lastWorkedLabel: string;
  settingsTitle: string;
  languageLabel: string;
  themeLabel: string;
  themeLight: string;
  themeDark: string;
  accountLabel: string;
  toolsLabel: string;
  printCurrentView: string;
  useOfflineModeButton: string;
  offlineModeSubtitle: string;
  offlineModeBadge: string;
  offlineAccountNote: string;
  switchToGoogleSync: string;
  wheelModeLabel: string;
  keypadModeLabel: string;
  presetCodesLabel: string;
  savePresetButton: string;
  keepNumbersToggle: string;
  tapWheelNumberHint: string;
  adminPanelTitle: string;
  exportPdf: string;
  downloadMonthlyPdf: string;
  downloadDailyPdf: string;
  downloadPdfReadyLabel: string;
}

export const TRANSLATIONS: Record<Language, TranslationStrings> = {
  bn: {
    brandTitle: 'ইটভাটা লেজার',
    print: 'প্রিন্ট',
    navDailyChart: 'দৈনিক চার্ট',
    navSheets: 'শিটসমূহ',
    navProfiles: 'প্রোফাইল',
    navAdmin: 'অ্যাডমিন',
    navSettings: 'সেটিংস',
    signInTitle: 'আপনার গুগল অ্যাকাউন্ট দিয়ে লগইন করুন',
    signInSubtitle:
      'তৈরি করা প্রতিটি শিট, তারিখ, পাতি-লাইন হিসাব ও শ্রমিকদের আলাদা বায়োডাটা ও মাসিক ফাইল সরাসরি ফায়ারবেস ডাটাবেজে সেভ থাকবে।',
    signInButton: 'গুগল দিয়ে লগইন করুন',
    signingIn: 'লগইন হচ্ছে...',
    signOut: 'লগআউট',
    authErrorPrefix: 'লগইন করা যায়নি:',
    savedSheetsTitle: 'সংরক্ষিত শিটসমূহ',
    newSheetButton: 'নতুন শিট',
    downloadAllCsv: 'সব শিট CSV ডাউনলোড',
    noSheetsYet: 'ডাটাবেজে এখনো কোনো শিট নেই। দৈনিক চার্টে হিসাব যোগ করুন বা "নতুন শিট" চাপুন।',
    sheetTitleLabel: 'শিটের নাম / বিবরণ',
    sheetTitlePlaceholder: 'যেমন: সকালের হিসাব বা ভাটা ১',
    sheetDateLabel: 'তারিখ',
    prevDay: 'আগের দিন',
    nextDay: 'পরের দিন',
    todayLabel: 'আজ',
    quickPickNamesLabel: 'সংরক্ষিত নাম (ট্যাপ করে সিলেক্ট করুন)',
    yearLabel: 'সাল',
    monthLabel: 'মাস',
    dayLabel: 'তারিখ',
    weekdayLabel: 'বার',
    deleteSheetAction: 'শিট মুছুন',
    confirmDeleteSheet: 'মুছবেন?',
    importLocalBanner: (count) =>
      `এই ব্রাউজারে আগের ${count}টি হিসাব পাওয়া গেছে। চাইলে সেগুলো ডাটাবেজে নতুন শিটে সংরক্ষণ করতে পারেন।`,
    importLocalButton: 'ডাটাবেজে সেভ করুন',
    dismissImport: 'বাদ দিন',
    rateSettingLabel: 'দর (প্রতি ১,০০০ ইট)',
    ratePerThousandUnit: 'টাকা / ১,০০০',
    rateHint: 'দর বদলালে সব হিসাব স্বয়ংক্রিয়ভাবে আপডেট হবে',
    currencyUnit: 'টাকা',
    currencyShort: '৳',
    bricksUnit: 'ইট',
    formHeading: 'নতুন হিসাব যোগ করুন',
    nameLabel: 'নাম / বিবরণ',
    namePlaceholder: 'যেমন: VISHNU',
    qty1Label: 'কয় পাতি',
    qty1Placeholder: '12',
    qty2Label: 'কত লাইন',
    qty2Placeholder: '25',
    addButton: 'যোগ করো',
    previewLabel: 'তাৎক্ষণিক হিসাব',
    sheetTitle: 'টালি শিট',
    dailyPlateChartTitle: 'এই দিনের পূর্ণ চার্ট (সব নামের তালিকা)',
    saveChartButton: 'টেবিল সেভ ও প্রোফাইলে পাঠান',
    savingChartButton: 'ডাটাবেজে সেভ হচ্ছে...',
    chartSavedNotice: 'ডাটাবেজে সেভ হয়েছে এবং সব প্রোফাইল আপডেট করা হয়েছে',
    entriesCount: (n) => `${n}টি লাইন`,
    sheetsCount: (n) => `${n}টি শিট`,
    workersCount: (n) => `${n} জন`,
    daysCount: (n) => `${n} দিন`,
    rateMeta: (rate) => `দর: ${rate} টাকা`,
    searchPlaceholder: 'নাম খুঁজুন...',
    searchWorkerPlaceholder: 'প্রোফাইল খুঁজুন...',
    clearFilter: 'ফিল্টার সরান',
    copyText: 'কপি',
    copied: 'কপি হয়েছে',
    exportCsv: 'CSV',
    clearAll: 'সব মুছুন',
    confirmClear: 'নিশ্চিত মুছুন',
    cancel: 'বাতিল',
    colDate: 'তারিখ ও বার',
    colName: 'নাম / বিবরণ',
    colCalc: 'পাতি × লাইন',
    colBricks: 'মোট ইট',
    colAmount: 'মোট টাকা',
    colCount: 'বার',
    grandTotal: 'সর্বমোট',
    filteredTotal: 'ফিল্টার মোট',
    allEntriesTotal: 'সকল এন্ট্রির সর্বমোট',
    totalBricksLabel: 'সর্বমোট ইট',
    totalAmountLabel: 'সর্বমোট টাকা',
    editAction: 'এডিট',
    deleteAction: 'ডিলিট',
    saveAction: 'সেভ',
    cancelAction: 'বাতিল',
    emptyTitle: 'এই শিটে এখনো কোনো হিসাব নেই',
    emptyDesc: 'উপরের ফর্মে নাম, কয় পাতি ও কত লাইন দিয়ে "যোগ করো" বাটনে চাপুন।',
    loadSample: 'নমুনা হিসাব লোড করুন',
    noMatchTitle: 'এই নামে কোনো হিসাব পাওয়া যায়নি',
    noMatchDesc: 'অন্য নাম দিয়ে খুঁজুন অথবা ফিল্টার সরান।',
    partySummaryTitle: 'নাম অনুযায়ী দৈনিক তালিকা',
    partySummaryHint: 'যেকোনো নামে ট্যাপ করলে তার প্রোফাইল ও মাসিক ফাইল খুলবে',
    allParties: 'সবাই',
    validationName: 'অনুগ্রহ করে নাম বা বিবরণ লিখুন।',
    validationNumbers: 'কয় পাতি ও কত লাইন অবশ্যই শূন্যের বেশি হতে হবে।',
    keepNameToggle: 'যোগ করার পর নাম রাখো',
    formulaNote: 'সূত্র: মোট ইট = পাতি × লাইন · টাকা = (মোট ইট ÷ 1000) × দর',
    loadingSheets: 'ডাটাবেজ থেকে শিট লোড হচ্ছে...',
    loadingEntries: 'হিসাব লোড হচ্ছে...',
    syncErrorTitle: 'ডাটাবেজে সমস্যা হয়েছে',
    workersDirectoryTitle: 'প্রোফাইল তালিকা',
    workersDirectoryHint: 'যেকোনো নামে ট্যাপ করলে তার বায়োডাটা, সাপ্তাহিক ও মাসিক ফাইল দেখবে',
    noWorkersYet: 'এখনো কোনো প্রোফাইল তৈরি হয়নি। দৈনিক চার্টে নাম যোগ করে সেভ করুন।',
    backToAllProfiles: 'সব প্রোফাইল',
    openFullSheet: 'দৈনিক চার্টে দেখুন',
    biodataTitle: 'ব্যক্তিগত বায়োডাটা',
    editBiodata: 'এডিট',
    saveBiodata: 'সেভ করুন',
    savedNotice: 'সেভ হয়েছে',
    phoneLabel: 'মোবাইল নম্বর',
    phonePlaceholder: '017xxxxxxxx',
    addressLabel: 'ঠিকানা / গ্রাম',
    addressPlaceholder: 'গ্রাম, থানা',
    roleNoteLabel: 'কাজের ধরন / নোট',
    roleNotePlaceholder: 'যেমন: ইট কাটার মিস্ত্রি',
    periodAll: 'সব',
    periodWeek: 'সপ্তাহ (৭ দিন)',
    periodMonth: 'মাসিক',
    selectMonthLabel: 'মাস বাছাই',
    monthlySummaryTitle: 'মাস অনুযায়ী হিসাব',
    workerFileTitle: (name) => `${name}-এর ফাইল`,
    lifetimeStatsLabel: 'মোট দিন',
    lastWorkedLabel: 'সর্বশেষ কাজ',
    settingsTitle: 'অ্যাপ সেটিংস ও অ্যাকাউন্ট',
    languageLabel: 'ভাষা নির্বাচন করুন',
    themeLabel: 'রাতের মোড (নাইট থিম)',
    themeLight: 'দিনের আলো',
    themeDark: 'রাতের মোড',
    accountLabel: 'গুগল অ্যাকাউন্ট',
    toolsLabel: 'প্রিন্ট ও রিপোর্ট',
    printCurrentView: 'বর্তমান পৃষ্ঠা প্রিন্ট করুন',
    useOfflineModeButton: 'ইন্টারনেট ছাড়া অফলাইনে ব্যবহার করুন',
    offlineModeSubtitle: 'কোনো লগইন ছাড়াই ফোনের মেমোরিতে শিট ও প্রোফাইল সেভ থাকবে',
    offlineModeBadge: 'অফলাইন লোকাল মোড',
    offlineAccountNote: 'সব হিসাব আপনার ডিভাইসে সুরক্ষিত আছে। চাইলে গুগল অ্যাকাউন্টে লগইন করতে পারেন।',
    switchToGoogleSync: 'গুগল অ্যাকাউন্ট দিয়ে লগইন করুন',
    wheelModeLabel: 'চাকা (Wheel)',
    keypadModeLabel: 'কিবোর্ড',
    presetCodesLabel: 'সেভ করা কোড / সংখ্যা',
    savePresetButton: '+ কোড সেভ',
    keepNumbersToggle: 'যোগ করার পর সংখ্যা রাখো',
    tapWheelNumberHint: 'চাকা ঘোরান বা মাঝের সংখ্যায় ট্যাপ করে লিখুন',
    adminPanelTitle: 'অ্যাডমিন প্যানেল ও সকল ডেটা',
    exportPdf: 'PDF',
    downloadMonthlyPdf: 'মাসিক লিস্ট PDF',
    downloadDailyPdf: 'দৈনিক সব লিস্ট PDF',
    downloadPdfReadyLabel: 'PDF ডাউনলোড লিংক তৈরি হয়েছে — সেভ করতে নিচের লিংকে ট্যাপ করুন:',
  },
  en: {
    brandTitle: 'Brick Kiln Ledger',
    print: 'Print',
    navDailyChart: 'Daily Chart',
    navSheets: 'Sheets',
    navProfiles: 'Profiles',
    navAdmin: 'Admin',
    navSettings: 'Settings',
    signInTitle: 'Sign in with your Google account',
    signInSubtitle:
      'Every daily tally sheet, automatic date, Pati × Line entry, and individual worker biodata & monthly file is saved in Firebase.',
    signInButton: 'Sign in with Google',
    signingIn: 'Signing in...',
    signOut: 'Sign out',
    authErrorPrefix: 'Sign-in failed:',
    savedSheetsTitle: 'Saved Sheets',
    newSheetButton: 'New Sheet',
    downloadAllCsv: 'Download All Sheets CSV',
    noSheetsYet: 'No sheets saved in Firebase yet. Add entries on the Daily Chart or tap "New Sheet".',
    sheetTitleLabel: 'Sheet Name',
    sheetTitlePlaceholder: 'e.g. Morning Shift',
    sheetDateLabel: 'Date',
    prevDay: 'Previous day',
    nextDay: 'Next day',
    todayLabel: 'Today',
    quickPickNamesLabel: 'Saved names (tap to select)',
    yearLabel: 'Year',
    monthLabel: 'Month',
    dayLabel: 'Date',
    weekdayLabel: 'Day',
    deleteSheetAction: 'Delete sheet',
    confirmDeleteSheet: 'Delete?',
    importLocalBanner: (count) =>
      `Found ${count} previous local entries in this browser. Save them as a new cloud sheet.`,
    importLocalButton: 'Save to Database',
    dismissImport: 'Dismiss',
    rateSettingLabel: 'Rate (per 1,000 bricks)',
    ratePerThousandUnit: 'Tk / 1,000',
    rateHint: 'Changing the rate recalculates automatically',
    currencyUnit: 'Tk',
    currencyShort: '৳',
    bricksUnit: 'bricks',
    formHeading: 'Add New Entry',
    nameLabel: 'Name / Description',
    namePlaceholder: 'e.g. VISHNU',
    qty1Label: 'Pati',
    qty1Placeholder: '12',
    qty2Label: 'Line',
    qty2Placeholder: '25',
    addButton: 'Add',
    previewLabel: 'Live preview',
    sheetTitle: 'Tally Sheet',
    dailyPlateChartTitle: 'Full Day Chart (All Names Table)',
    saveChartButton: 'Save Chart & Sync Profiles',
    savingChartButton: 'Saving to Firebase...',
    chartSavedNotice: 'Saved to Firebase and synced to all worker profiles',
    entriesCount: (n) => `${n} ${n === 1 ? 'line' : 'lines'}`,
    sheetsCount: (n) => `${n} ${n === 1 ? 'sheet' : 'sheets'}`,
    workersCount: (n) => `${n} ${n === 1 ? 'person' : 'people'}`,
    daysCount: (n) => `${n} ${n === 1 ? 'day' : 'days'}`,
    rateMeta: (rate) => `Rate: ${rate} Tk`,
    searchPlaceholder: 'Filter by name...',
    searchWorkerPlaceholder: 'Search profiles...',
    clearFilter: 'Clear filter',
    copyText: 'Copy',
    copied: 'Copied',
    exportCsv: 'CSV',
    clearAll: 'Clear',
    confirmClear: 'Confirm',
    cancel: 'Cancel',
    colDate: 'Date & Day',
    colName: 'Name / Description',
    colCalc: 'Pati × Line',
    colBricks: 'Bricks',
    colAmount: 'Amount',
    colCount: 'Rows',
    grandTotal: 'Grand Total',
    filteredTotal: 'Filtered Total',
    allEntriesTotal: 'All entries total',
    totalBricksLabel: 'Total Bricks',
    totalAmountLabel: 'Total Amount',
    editAction: 'Edit',
    deleteAction: 'Delete',
    saveAction: 'Save',
    cancelAction: 'Cancel',
    emptyTitle: 'No entries in this sheet yet',
    emptyDesc: 'Enter a name, Pati, and Line above and tap Add.',
    loadSample: 'Load sample rows',
    noMatchTitle: 'No matching entries found',
    noMatchDesc: 'Try a different name or clear the filter.',
    partySummaryTitle: 'Daily Summary by Name',
    partySummaryHint: 'Tap any name to open their biodata & monthly file',
    allParties: 'All',
    validationName: 'Please enter a name or description.',
    validationNumbers: 'Pati and Line must both be greater than 0.',
    keepNameToggle: 'Keep name after adding',
    formulaNote: 'Formula: Bricks = Pati × Line · Amount = (Bricks ÷ 1000) × Rate',
    loadingSheets: 'Loading sheets from Firebase...',
    loadingEntries: 'Loading entries...',
    syncErrorTitle: 'Database Error',
    workersDirectoryTitle: 'Profiles',
    workersDirectoryHint: 'Tap any person to view their biodata, weekly, and monthly file',
    noWorkersYet: 'No profiles yet. Add entries in Daily Chart and save to create profiles.',
    backToAllProfiles: 'All Profiles',
    openFullSheet: 'Open in Daily Chart',
    biodataTitle: 'Biodata',
    editBiodata: 'Edit',
    saveBiodata: 'Save',
    savedNotice: 'Saved',
    phoneLabel: 'Phone',
    phonePlaceholder: '017xxxxxxxx',
    addressLabel: 'Address',
    addressPlaceholder: 'Village, Upazila',
    roleNoteLabel: 'Role / Note',
    roleNotePlaceholder: 'e.g. Brick maker',
    periodAll: 'All',
    periodWeek: 'Week (7d)',
    periodMonth: 'Monthly',
    selectMonthLabel: 'Select Month',
    monthlySummaryTitle: 'Monthly Breakdown',
    workerFileTitle: (name) => `${name} File`,
    lifetimeStatsLabel: 'Total Days',
    lastWorkedLabel: 'Last Active',
    settingsTitle: 'Settings & Account',
    languageLabel: 'Language',
    themeLabel: 'Night Mode',
    themeLight: 'Light',
    themeDark: 'Night',
    accountLabel: 'Google Account',
    toolsLabel: 'Print & Export',
    printCurrentView: 'Print Current View',
    useOfflineModeButton: 'Use Offline (No Login)',
    offlineModeSubtitle: 'Saves all sheets and worker profiles directly on your phone without internet',
    offlineModeBadge: 'Offline Local Mode',
    offlineAccountNote: 'Your ledger is saved directly on this device. You can sign in with Google anytime.',
    switchToGoogleSync: 'Sign in with Google',
    wheelModeLabel: 'Wheel',
    keypadModeLabel: 'Keypad',
    presetCodesLabel: 'Saved Codes / Presets',
    savePresetButton: '+ Save Code',
    keepNumbersToggle: 'Keep numbers after adding',
    tapWheelNumberHint: 'Scroll wheel or tap center number to type',
    adminPanelTitle: 'Admin Panel & All Data',
    exportPdf: 'PDF',
    downloadMonthlyPdf: 'Monthly List PDF',
    downloadDailyPdf: 'Full Daily List PDF',
    downloadPdfReadyLabel: 'PDF download link ready — tap below to save:',
  },
};
