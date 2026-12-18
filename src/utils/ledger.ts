import type {
  CalculatedEntry,
  Language,
  LedgerEntry,
  PartySummary,
  TallySheetDoc,
  ThemeMode,
  WorkerMonthlySummary,
} from '../types/ledger';

export const STORAGE_KEYS = {
  ENTRIES: 'brick_kiln_ledger_entries_v1',
  RATE: 'brick_kiln_ledger_rate_v1',
  LANGUAGE: 'brick_kiln_ledger_lang_v1',
  THEME: 'brick_kiln_ledger_theme_v1',
  INITIALIZED: 'brick_kiln_ledger_initialized_v1',
} as const;

export const DEFAULT_RATE = 350;

const BENGALI_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

const BENGALI_WEEKDAYS = [
  'রবিবার',
  'সোমবার',
  'মঙ্গলবার',
  'বুধবার',
  'বৃহস্পতিবার',
  'শুক্রবার',
  'শনিবার',
];

const ENGLISH_WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

const BENGALI_MONTHS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

const ENGLISH_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function toBengaliDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => BENGALI_DIGITS[Number(d)] ?? d);
}

export function normalizeWorkerKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Generates a deterministic ASCII-safe Firestore document ID for any worker name
 * (including Bengali names) so each worker maps to one unique profile doc.
 */
export function makeDeterministicWorkerId(uid: string, workerKey: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < workerKey.length; i++) {
    const c = workerKey.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const hex1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const hex2 = (h2 >>> 0).toString(16).padStart(8, '0');
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16);
  return `w_${safeUid}_${hex1}${hex2}`;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export interface FormattedSheetDate {
  isoDate: string;
  year: string;
  month: string;
  day: string;
  weekday: string;
  fullText: string;
  shortText: string;
}

export function formatSheetDateParts(isoDate: string, lang: Language): FormattedSheetDate {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  const fallback = getTodayIsoDate();
  const effectiveIso = match ? isoDate : fallback;
  const [, yStr, mStr, dStr] = /^(\d{4})-(\d{2})-(\d{2})$/.exec(effectiveIso)!;

  const yearNum = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  const dayNum = Number(dStr);
  const dateObj = new Date(yearNum, monthIdx, dayNum);
  const weekdayIdx = dateObj.getDay();

  if (lang === 'bn') {
    const year = toBengaliDigits(yearNum);
    const month = BENGALI_MONTHS[monthIdx] ?? mStr;
    const day = toBengaliDigits(dayNum);
    const weekday = BENGALI_WEEKDAYS[weekdayIdx] ?? '';
    return {
      isoDate: effectiveIso,
      year,
      month,
      day,
      weekday,
      fullText: `${day} ${month} ${year}, ${weekday}`,
      shortText: `${day} ${month} (${weekday})`,
    };
  }

  const year = String(yearNum);
  const month = ENGLISH_MONTHS[monthIdx] ?? mStr;
  const day = String(dayNum);
  const weekday = ENGLISH_WEEKDAYS[weekdayIdx] ?? '';
  return {
    isoDate: effectiveIso,
    year,
    month,
    day,
    weekday,
    fullText: `${weekday}, ${month} ${day}, ${year}`,
    shortText: `${month.slice(0, 3)} ${day} (${weekday.slice(0, 3)})`,
  };
}

export function formatMonthKeyLabel(monthKey: string, lang: Language): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const yearNum = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  if (lang === 'bn') {
    return `${BENGALI_MONTHS[monthIdx] ?? match[2]} ${toBengaliDigits(yearNum)}`;
  }
  return `${ENGLISH_MONTHS[monthIdx] ?? match[2]} ${yearNum}`;
}

export function getWeekBoundsIso(referenceIsoDate: string): { start: string; end: string } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(referenceIsoDate);
  const d = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date();
  const endDate = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const startDate = new Date(endDate);
  startDate.setDate(endDate.getDate() - 6);

  const toIso = (dt: Date) =>
    `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;

  return { start: toIso(startDate), end: toIso(endDate) };
}

export function getDefaultSheetTitle(isoDate: string, lang: Language): string {
  const parts = formatSheetDateParts(isoDate, lang);
  return lang === 'bn'
    ? `দৈনিক টালি শিট (${parts.day} ${parts.month})`
    : `Daily Tally Sheet (${parts.month} ${parts.day})`;
}

export function normalizeNumericInput(raw: string): string {
  let result = '';
  let hasDot = false;

  for (const ch of raw) {
    const bnIndex = BENGALI_DIGITS.indexOf(ch);
    if (bnIndex !== -1) {
      result += String(bnIndex);
    } else if (ch >= '0' && ch <= '9') {
      result += ch;
    } else if ((ch === '.' || ch === '।') && !hasDot) {
      result += '.';
      hasDot = true;
    }
  }
  return result;
}

export function parsePositiveNumber(raw: string): number {
  const normalized = normalizeNumericInput(raw).trim();
  if (!normalized) return NaN;
  const num = Number(normalized);
  return Number.isFinite(num) ? num : NaN;
}

export function calculateBricks(qty1: number, qty2: number): number {
  const raw = qty1 * qty2;
  return Math.round(raw * 1000) / 1000;
}

export function calculateAmount(totalBricks: number, ratePerThousand: number): number {
  const raw = (totalBricks / 1000) * ratePerThousand;
  return Math.round(raw * 100) / 100;
}

export function formatCleanNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value * 100) / 100;
  if (Number.isInteger(rounded)) {
    return String(rounded);
  }
  return rounded.toFixed(2).replace(/\.?0+$/, '');
}

export function createSampleSeedRows(): Array<{ name: string; qty1: number; qty2: number }> {
  return Array.from({ length: 6 }, () => ({
    name: 'VISHNU',
    qty1: 12,
    qty2: 25,
  }));
}

export function createFirestoreId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '')
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`.slice(0, 120);
}

export function loadLegacyLocalEntries(): Array<{ name: string; qty1: number; qty2: number }> {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.ENTRIES);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        return parsed
          .filter(
            (item): item is { name: string; qty1: number; qty2: number } =>
              typeof item === 'object' &&
              item !== null &&
              typeof item.name === 'string' &&
              typeof item.qty1 === 'number' &&
              typeof item.qty2 === 'number' &&
              item.qty1 > 0 &&
              item.qty2 > 0
          )
          .map((item) => ({
            name: item.name,
            qty1: item.qty1,
            qty2: item.qty2,
          }));
      }
    }
  } catch {
    // Ignore storage errors
  }
  return [];
}

export function clearLegacyLocalEntries(): void {
  try {
    localStorage.removeItem(STORAGE_KEYS.ENTRIES);
  } catch {
    // Ignore storage errors
  }
}

export function loadInitialLanguage(): Language {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.LANGUAGE);
    if (saved === 'bn' || saved === 'en') {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return 'bn';
}

export function loadInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.THEME);
    if (saved === 'dark' || saved === 'light') {
      return saved;
    }
  } catch {
    // Ignore storage errors
  }
  return 'light';
}

export function buildPartySummaries(entries: CalculatedEntry[]): PartySummary[] {
  const map = new Map<string, PartySummary>();

  for (const entry of entries) {
    const key = entry.workerKey || normalizeWorkerKey(entry.name);
    const existing = map.get(key);
    if (existing) {
      existing.entryCount += 1;
      existing.totalBricks = Math.round((existing.totalBricks + entry.totalBricks) * 1000) / 1000;
      existing.totalAmount = Math.round((existing.totalAmount + entry.totalAmount) * 100) / 100;
    } else {
      map.set(key, {
        workerKey: key,
        name: entry.name.trim(),
        entryCount: 1,
        totalBricks: entry.totalBricks,
        totalAmount: entry.totalAmount,
      });
    }
  }

  return Array.from(map.values());
}

export function buildWorkerMonthlySummaries(
  entries: CalculatedEntry[],
  lang: Language
): WorkerMonthlySummary[] {
  const map = new Map<
    string,
    { dates: Set<string>; entryCount: number; totalBricks: number; totalAmount: number }
  >();

  for (const entry of entries) {
    const monthKey = entry.sheetDate.slice(0, 7);
    const existing = map.get(monthKey);
    if (existing) {
      existing.dates.add(entry.sheetDate);
      existing.entryCount += 1;
      existing.totalBricks = Math.round((existing.totalBricks + entry.totalBricks) * 1000) / 1000;
      existing.totalAmount = Math.round((existing.totalAmount + entry.totalAmount) * 100) / 100;
    } else {
      map.set(monthKey, {
        dates: new Set([entry.sheetDate]),
        entryCount: 1,
        totalBricks: entry.totalBricks,
        totalAmount: entry.totalAmount,
      });
    }
  }

  return Array.from(map.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([monthKey, val]) => ({
      monthKey,
      label: formatMonthKeyLabel(monthKey, lang),
      entryCount: val.entryCount,
      dayCount: val.dates.size,
      totalBricks: val.totalBricks,
      totalAmount: val.totalAmount,
    }));
}

export function toCalculatedEntries(
  entries: LedgerEntry[],
  overrideRate?: number
): CalculatedEntry[] {
  return entries.map((entry) => {
    const effectiveRate =
      typeof overrideRate === 'number' ? overrideRate : entry.ratePerThousand;
    const totalBricks = calculateBricks(entry.qty1, entry.qty2);
    const totalAmount = calculateAmount(totalBricks, effectiveRate);
    return {
      ...entry,
      totalBricks,
      totalAmount,
    };
  });
}

export function formatPlainTextLedger(
  entries: CalculatedEntry[],
  rate: number,
  lang: Language,
  sheetTitle?: string,
  sheetDate?: string
): string {
  const totalBricks = entries.reduce((sum, e) => sum + e.totalBricks, 0);
  const totalAmount = entries.reduce((sum, e) => sum + e.totalAmount, 0);

  const maxNameLen = Math.max(6, ...entries.map((e) => e.name.trim().length));
  const maxExprLen = Math.max(
    8,
    ...entries.map((e) => `${formatCleanNumber(e.qty1)}×${formatCleanNumber(e.qty2)}=`.length)
  );
  const maxBricksLen = Math.max(
    formatCleanNumber(totalBricks).length,
    ...entries.map((e) => formatCleanNumber(e.totalBricks).length)
  );

  const dateLine = sheetDate ? formatSheetDateParts(sheetDate, lang).fullText : '';
  const titlePrefix = sheetTitle ? `${sheetTitle} · ` : '';
  const header =
    lang === 'bn'
      ? `${titlePrefix}ইটভাটা লেজার (${dateLine ? `${dateLine} · ` : ''}দর: ${formatCleanNumber(rate)} টাকা / ১,০০০ ইট)`
      : `${titlePrefix}Brick Kiln Ledger (${dateLine ? `${dateLine} · ` : ''}Rate: ${formatCleanNumber(rate)} Tk / 1,000)`;

  const lines = entries.map((e) => {
    const nameCol = e.name.trim().padEnd(maxNameLen + 3, ' ');
    const expr = `${formatCleanNumber(e.qty1)}×${formatCleanNumber(e.qty2)}=`.padEnd(maxExprLen + 1, ' ');
    const bricks = formatCleanNumber(e.totalBricks).padStart(maxBricksLen, ' ');
    const amount = formatCleanNumber(e.totalAmount);
    return `${nameCol}${expr}${bricks} = ${amount}`;
  });

  const divider = '─'.repeat(Math.max(32, maxNameLen + maxExprLen + maxBricksLen + 12));
  const totalLabel = (lang === 'bn' ? 'সর্বমোট' : 'TOTAL').padEnd(maxNameLen + maxExprLen + 4, ' ');
  const totalLine = `${totalLabel}${formatCleanNumber(totalBricks).padStart(maxBricksLen, ' ')} = ${formatCleanNumber(totalAmount)} ${lang === 'bn' ? 'টাকা' : 'Tk'}`;

  return [header, '', ...lines, divider, totalLine].join('\n');
}

export function formatWorkerPlainTextFile(
  workerName: string,
  periodLabel: string,
  entries: CalculatedEntry[],
  lang: Language
): string {
  const totalBricks = entries.reduce((sum, e) => sum + e.totalBricks, 0);
  const totalAmount = entries.reduce((sum, e) => sum + e.totalAmount, 0);

  const header =
    lang === 'bn'
      ? `${workerName} — ${periodLabel}`
      : `${workerName} — ${periodLabel}`;

  const lines = entries.map((e) => {
    const dateShort = formatSheetDateParts(e.sheetDate, lang).shortText;
    return `${dateShort}   ${formatCleanNumber(e.qty1)}×${formatCleanNumber(e.qty2)}= ${formatCleanNumber(e.totalBricks)} = ${formatCleanNumber(e.totalAmount)} ${lang === 'bn' ? 'টাকা' : 'Tk'}`;
  });

  const divider = '─'.repeat(42);
  const totalLine =
    lang === 'bn'
      ? `সর্বমোট (${entries.length} লাইন): ${formatCleanNumber(totalBricks)} ইট = ${formatCleanNumber(totalAmount)} টাকা`
      : `TOTAL (${entries.length} lines): ${formatCleanNumber(totalBricks)} bricks = ${formatCleanNumber(totalAmount)} Tk`;

  return [header, '', ...lines, divider, totalLine].join('\n');
}

function escapeCsv(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function buildCsvContent(
  entries: CalculatedEntry[],
  rate: number,
  sheetTitle?: string,
  sheetDate?: string
): string {
  const dateParts = sheetDate ? formatSheetDateParts(sheetDate, 'en') : null;
  const metaRows: string[] = [];
  if (sheetTitle) {
    metaRows.push(`Sheet,${escapeCsv(sheetTitle)}`);
  }
  if (dateParts) {
    metaRows.push(`Date,${dateParts.isoDate} (${dateParts.weekday})`);
  }
  metaRows.push(`Rate per 1000,${formatCleanNumber(rate)}`);
  metaRows.push('');

  const rows: string[] = [
    ...metaRows,
    'Name,Pati,Line,Total Bricks,Rate per 1000,Total Amount',
    ...entries.map((e) =>
      [
        escapeCsv(e.name.trim()),
        formatCleanNumber(e.qty1),
        formatCleanNumber(e.qty2),
        formatCleanNumber(e.totalBricks),
        formatCleanNumber(rate),
        formatCleanNumber(e.totalAmount),
      ].join(',')
    ),
  ];

  const totalBricks = entries.reduce((sum, e) => sum + e.totalBricks, 0);
  const totalAmount = entries.reduce((sum, e) => sum + e.totalAmount, 0);
  rows.push(
    `TOTAL,,,${formatCleanNumber(totalBricks)},${formatCleanNumber(rate)},${formatCleanNumber(totalAmount)}`
  );

  return '\uFEFF' + rows.join('\n');
}

export function buildWorkerCsvContent(
  workerName: string,
  periodLabel: string,
  entries: CalculatedEntry[],
  phone?: string,
  address?: string,
  roleNote?: string
): string {
  const metaRows: string[] = [
    `Worker Name,${escapeCsv(workerName)}`,
    `Period,${escapeCsv(periodLabel)}`,
  ];
  if (phone) metaRows.push(`Phone,${escapeCsv(phone)}`);
  if (address) metaRows.push(`Address,${escapeCsv(address)}`);
  if (roleNote) metaRows.push(`Note,${escapeCsv(roleNote)}`);
  metaRows.push('');

  const rows: string[] = [
    ...metaRows,
    'Date,Weekday,Name,Pati,Line,Total Bricks,Rate per 1000,Total Amount',
    ...entries.map((e) => {
      const dateInfo = formatSheetDateParts(e.sheetDate, 'en');
      return [
        e.sheetDate,
        escapeCsv(dateInfo.weekday),
        escapeCsv(e.name),
        formatCleanNumber(e.qty1),
        formatCleanNumber(e.qty2),
        formatCleanNumber(e.totalBricks),
        formatCleanNumber(e.ratePerThousand),
        formatCleanNumber(e.totalAmount),
      ].join(',');
    }),
  ];

  const totalBricks = entries.reduce((sum, e) => sum + e.totalBricks, 0);
  const totalAmount = entries.reduce((sum, e) => sum + e.totalAmount, 0);
  rows.push(
    `TOTAL,,,,,${formatCleanNumber(totalBricks)},,${formatCleanNumber(totalAmount)}`
  );

  return '\uFEFF' + rows.join('\n');
}

export function buildAllSheetsCsvContent(sheets: TallySheetDoc[], lang: Language): string {
  const rows: string[] = [
    'Date,Weekday,Sheet Title,Rate per 1000,Lines,Total Bricks,Total Amount',
    ...sheets.map((s) => {
      const dateInfo = formatSheetDateParts(s.sheetDate, lang);
      return [
        s.sheetDate,
        escapeCsv(dateInfo.weekday),
        escapeCsv(s.title),
        formatCleanNumber(s.ratePerThousand),
        String(s.entryCount),
        formatCleanNumber(s.totalBricks),
        formatCleanNumber(s.totalAmount),
      ].join(',');
    }),
  ];

  const grandBricks = sheets.reduce((sum, s) => sum + s.totalBricks, 0);
  const grandAmount = sheets.reduce((sum, s) => sum + s.totalAmount, 0);
  const grandLines = sheets.reduce((sum, s) => sum + s.entryCount, 0);
  rows.push(
    `GRAND TOTAL,,,,${grandLines},${formatCleanNumber(grandBricks)},${formatCleanNumber(grandAmount)}`
  );

  return '\uFEFF' + rows.join('\n');
}
