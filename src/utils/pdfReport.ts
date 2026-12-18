import { jsPDF } from 'jspdf';
import type {
  CalculatedEntry,
  Language,
  TallySheetDoc,
  WorkerMonthlySummary,
} from '../types/ledger';
import { formatCleanNumber, formatSheetDateParts } from './ledger';

export interface GeneratedPdfResult {
  blob: Blob;
  url: string;
  filename: string;
}

const PAGE_W = 1240;
const PAGE_H = 1754;
const MARGIN_X = 64;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const FONT_SANS = '"Hind Siliguri", "Plus Jakarta Sans", system-ui, sans-serif';
const FONT_MONO = '"JetBrains Mono", ui-monospace, monospace';

async function waitForFonts(): Promise<void> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with fallback system fonts
    }
  }
}

function createPageCanvas(): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
} {
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_W;
  canvas.height = PAGE_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas for PDF generation.');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);
  ctx.textBaseline = 'middle';
  return { canvas, ctx };
}

function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

function drawHorizontalRule(
  ctx: CanvasRenderingContext2D,
  y: number,
  color = '#E2E8F0',
  lineWidth = 1.5
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(MARGIN_X, y);
  ctx.lineTo(PAGE_W - MARGIN_X, y);
  ctx.stroke();
  ctx.restore();
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
  stroke?: string
): void {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.restore();
}

function drawPageHeader(
  ctx: CanvasRenderingContext2D,
  brandTitle: string,
  reportTitle: string,
  subtitle: string
): number {
  drawRoundedRect(ctx, MARGIN_X, 48, CONTENT_W, 96, 14, '#0F172A');

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 28px ${FONT_SANS}`;
  ctx.textAlign = 'left';
  ctx.fillText(fitText(ctx, brandTitle, 440), MARGIN_X + 28, 84);

  ctx.fillStyle = '#94A3B8';
  ctx.font = `500 18px ${FONT_SANS}`;
  ctx.fillText(fitText(ctx, subtitle, 560), MARGIN_X + 28, 118);

  ctx.fillStyle = '#34D399';
  ctx.font = `700 22px ${FONT_SANS}`;
  ctx.textAlign = 'right';
  ctx.fillText(fitText(ctx, reportTitle, 480), PAGE_W - MARGIN_X - 28, 96);

  ctx.textAlign = 'left';
  return 172;
}

function drawFooter(
  ctx: CanvasRenderingContext2D,
  pageIndex: number,
  totalPages: number,
  generatedLabel: string
): void {
  drawHorizontalRule(ctx, PAGE_H - 74, '#CBD5E1', 1);
  ctx.fillStyle = '#64748B';
  ctx.font = `500 17px ${FONT_SANS}`;
  ctx.textAlign = 'left';
  ctx.fillText(generatedLabel, MARGIN_X, PAGE_H - 46);

  ctx.textAlign = 'right';
  ctx.font = `600 17px ${FONT_MONO}`;
  ctx.fillText(`${pageIndex} / ${totalPages}`, PAGE_W - MARGIN_X, PAGE_H - 46);
  ctx.textAlign = 'left';
}

function canvasesToPdfBlob(
  pages: HTMLCanvasElement[],
  generatedLabel: string,
  filename: string
): GeneratedPdfResult {
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'a4',
    compress: true,
  });

  const totalPages = pages.length;
  pages.forEach((canvas, idx) => {
    const ctx = canvas.getContext('2d');
    if (ctx) {
      drawFooter(ctx, idx + 1, totalPages, generatedLabel);
    }
    if (idx > 0) {
      pdf.addPage('a4', 'portrait');
    }
    const imgData = canvas.toDataURL('image/png');
    pdf.addImage(imgData, 'PNG', 0, 0, 595.28, 841.89, undefined, 'FAST');
  });

  const blob = pdf.output('blob');
  const url = URL.createObjectURL(blob);
  return { blob, url, filename };
}

function sanitizeFileSlug(input: string): string {
  return (
    input
      .trim()
      .replace(/[^a-zA-Z0-9\u0980-\u09FF_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'report'
  );
}

export async function generateWorkerPdfReport(params: {
  mode: 'monthly' | 'daily';
  workerName: string;
  phone?: string;
  address?: string;
  roleNote?: string;
  periodLabel: string;
  periodSlug: string;
  entries: CalculatedEntry[];
  monthlySummaries?: WorkerMonthlySummary[];
  lang: Language;
}): Promise<GeneratedPdfResult> {
  await waitForFonts();

  const brand = params.lang === 'bn' ? 'ইটভাটা লেজার' : 'Brick Kiln Ledger';
  const reportTitle =
    params.mode === 'monthly'
      ? params.lang === 'bn'
        ? 'মাসিক হিসাব তালিকা (PDF)'
        : 'Monthly Statement (PDF)'
      : params.lang === 'bn'
        ? 'সম্পূর্ণ দৈনিক তালিকা (PDF)'
        : 'Full Daily List (PDF)';
  const generatedLabel =
    params.lang === 'bn'
      ? `তৈরির তারিখ: ${new Date().toLocaleDateString('bn-BD')}`
      : `Generated: ${new Date().toISOString().slice(0, 10)}`;

  const pages: HTMLCanvasElement[] = [];
  let page = createPageCanvas();
  pages.push(page.canvas);

  let y = drawPageHeader(
    page.ctx,
    brand,
    reportTitle,
    `${params.workerName} · ${params.periodLabel}`
  );

  // Worker Biodata & Totals Summary Box
  const bioParts: string[] = [];
  if (params.phone) bioParts.push(`${params.lang === 'bn' ? 'মোবাইল' : 'Phone'}: ${params.phone}`);
  if (params.address) bioParts.push(`${params.lang === 'bn' ? 'ঠিকানা' : 'Address'}: ${params.address}`);
  if (params.roleNote) bioParts.push(`${params.lang === 'bn' ? 'নোট' : 'Note'}: ${params.roleNote}`);

  const totalBricks = params.entries.reduce((s, e) => s + e.totalBricks, 0);
  const totalAmount = params.entries.reduce((s, e) => s + e.totalAmount, 0);
  const uniqueDays = new Set(params.entries.map((e) => e.sheetDate)).size;

  const boxH = bioParts.length > 0 ? 156 : 120;
  drawRoundedRect(page.ctx, MARGIN_X, y, CONTENT_W, boxH, 12, '#F8FAFC', '#CBD5E1');

  page.ctx.fillStyle = '#0F172A';
  page.ctx.font = `700 26px ${FONT_SANS}`;
  page.ctx.fillText(fitText(page.ctx, params.workerName, 740), MARGIN_X + 24, y + 32);

  page.ctx.fillStyle = '#475569';
  page.ctx.font = `600 19px ${FONT_SANS}`;
  page.ctx.textAlign = 'right';
  page.ctx.fillText(
    fitText(page.ctx, params.periodLabel, 340),
    PAGE_W - MARGIN_X - 24,
    y + 32
  );
  page.ctx.textAlign = 'left';

  if (bioParts.length > 0) {
    page.ctx.fillStyle = '#475569';
    page.ctx.font = `500 18px ${FONT_SANS}`;
    page.ctx.fillText(
      fitText(page.ctx, bioParts.join('  ·  '), CONTENT_W - 48),
      MARGIN_X + 24,
      y + 66
    );
  }

  const statY = y + (bioParts.length > 0 ? 112 : 80);
  const kpiItems = [
    {
      label: params.lang === 'bn' ? 'মোট দিন' : 'Total Days',
      val: `${uniqueDays}`,
      color: '#0F172A',
    },
    {
      label: params.lang === 'bn' ? 'মোট লাইন' : 'Lines',
      val: `${params.entries.length}`,
      color: '#0F172A',
    },
    {
      label: params.lang === 'bn' ? 'মোট ইট' : 'Total Bricks',
      val: formatCleanNumber(totalBricks),
      color: '#0F172A',
    },
    {
      label: params.lang === 'bn' ? 'মোট টাকা' : 'Total Amount',
      val: `${formatCleanNumber(totalAmount)} ${params.lang === 'bn' ? 'টাকা' : 'Tk'}`,
      color: '#047857',
    },
  ];
  const colStep = (CONTENT_W - 48) / 4;
  kpiItems.forEach((item, i) => {
    const kx = MARGIN_X + 24 + colStep * i;
    page.ctx.fillStyle = '#64748B';
    page.ctx.font = `500 16px ${FONT_SANS}`;
    page.ctx.fillText(item.label, kx, statY - 10);
    page.ctx.fillStyle = item.color;
    page.ctx.font = `700 22px ${FONT_MONO}`;
    page.ctx.fillText(fitText(page.ctx, item.val, colStep - 12), kx, statY + 18);
  });

  y += boxH + 28;

  const ensureSpace = (needed: number, tableHeaderDrawer?: () => void) => {
    if (y + needed <= PAGE_H - 96) return;
    page = createPageCanvas();
    pages.push(page.canvas);
    y = drawPageHeader(
      page.ctx,
      brand,
      reportTitle,
      `${params.workerName} · ${params.periodLabel}`
    );
    if (tableHeaderDrawer) {
      tableHeaderDrawer();
    }
  };

  // Optional Monthly Summary Breakdown Table (especially useful in monthly mode)
  if (params.monthlySummaries && params.monthlySummaries.length > 0 && params.mode === 'monthly') {
    page.ctx.fillStyle = '#0F172A';
    page.ctx.font = `700 21px ${FONT_SANS}`;
    page.ctx.fillText(
      params.lang === 'bn' ? 'মাসভিত্তিক সারসংক্ষেপ' : 'Monthly Breakdown',
      MARGIN_X,
      y
    );
    y += 28;

    const drawMonthlyHeader = () => {
      drawRoundedRect(page.ctx, MARGIN_X, y - 16, CONTENT_W, 38, 6, '#E2E8F0');
      page.ctx.fillStyle = '#334155';
      page.ctx.font = `700 17px ${FONT_SANS}`;
      page.ctx.fillText(params.lang === 'bn' ? 'মাস' : 'Month', MARGIN_X + 16, y + 3);
      page.ctx.textAlign = 'right';
      page.ctx.fillText(params.lang === 'bn' ? 'দিন / লাইন' : 'Days / Lines', MARGIN_X + 620, y + 3);
      page.ctx.fillText(params.lang === 'bn' ? 'মোট ইট' : 'Bricks', MARGIN_X + 840, y + 3);
      page.ctx.fillText(params.lang === 'bn' ? 'মোট টাকা' : 'Amount', PAGE_W - MARGIN_X - 16, y + 3);
      page.ctx.textAlign = 'left';
      y += 42;
    };

    drawMonthlyHeader();

    for (const m of params.monthlySummaries.slice(0, 12)) {
      ensureSpace(44, drawMonthlyHeader);
      page.ctx.fillStyle = '#0F172A';
      page.ctx.font = `600 18px ${FONT_SANS}`;
      page.ctx.fillText(fitText(page.ctx, m.label, 380), MARGIN_X + 16, y);

      page.ctx.fillStyle = '#475569';
      page.ctx.font = `500 18px ${FONT_MONO}`;
      page.ctx.textAlign = 'right';
      page.ctx.fillText(`${m.dayCount}d / ${m.entryCount}`, MARGIN_X + 620, y);

      page.ctx.fillStyle = '#0F172A';
      page.ctx.font = `600 19px ${FONT_MONO}`;
      page.ctx.fillText(formatCleanNumber(m.totalBricks), MARGIN_X + 840, y);

      page.ctx.fillStyle = '#047857';
      page.ctx.font = `700 19px ${FONT_MONO}`;
      page.ctx.fillText(
        `= ${formatCleanNumber(m.totalAmount)} ${params.lang === 'bn' ? 'টাকা' : 'Tk'}`,
        PAGE_W - MARGIN_X - 16,
        y
      );
      page.ctx.textAlign = 'left';

      drawHorizontalRule(page.ctx, y + 20, '#F1F5F9', 1);
      y += 40;
    }

    y += 18;
  }

  // Daily Entry Rows Section
  page.ctx.fillStyle = '#0F172A';
  page.ctx.font = `700 21px ${FONT_SANS}`;
  page.ctx.fillText(
    params.lang === 'bn'
      ? `বিস্তারিত দৈনিক তালিকা (${params.entries.length} লাইন)`
      : `Daily Entries (${params.entries.length} rows)`,
    MARGIN_X,
    y
  );
  y += 28;

  const drawEntriesHeader = () => {
    drawRoundedRect(page.ctx, MARGIN_X, y - 16, CONTENT_W, 40, 6, '#0F172A');
    page.ctx.fillStyle = '#FFFFFF';
    page.ctx.font = `700 17px ${FONT_SANS}`;
    page.ctx.fillText(params.lang === 'bn' ? 'তারিখ ও বার' : 'Date & Day', MARGIN_X + 16, y + 4);
    page.ctx.textAlign = 'right';
    page.ctx.fillText(params.lang === 'bn' ? 'পাতি × লাইন' : 'Pati × Line', MARGIN_X + 580, y + 4);
    page.ctx.fillText(params.lang === 'bn' ? 'মোট ইট' : 'Bricks', MARGIN_X + 770, y + 4);
    page.ctx.fillText(params.lang === 'bn' ? 'দর' : 'Rate', MARGIN_X + 900, y + 4);
    page.ctx.fillText(params.lang === 'bn' ? 'মোট টাকা' : 'Amount', PAGE_W - MARGIN_X - 16, y + 4);
    page.ctx.textAlign = 'left';
    y += 46;
  };

  drawEntriesHeader();

  params.entries.forEach((entry, idx) => {
    ensureSpace(46, drawEntriesHeader);
    if (idx % 2 === 1) {
      drawRoundedRect(page.ctx, MARGIN_X, y - 20, CONTENT_W, 40, 4, '#F8FAFC');
    }
    const dateShort = formatSheetDateParts(entry.sheetDate, params.lang).shortText;

    page.ctx.fillStyle = '#0F172A';
    page.ctx.font = `600 18px ${FONT_SANS}`;
    page.ctx.fillText(fitText(page.ctx, dateShort, 350), MARGIN_X + 16, y);

    page.ctx.fillStyle = '#334155';
    page.ctx.font = `500 18px ${FONT_MONO}`;
    page.ctx.textAlign = 'right';
    page.ctx.fillText(
      `${formatCleanNumber(entry.qty1)} × ${formatCleanNumber(entry.qty2)} =`,
      MARGIN_X + 580,
      y
    );

    page.ctx.fillStyle = '#0F172A';
    page.ctx.font = `600 19px ${FONT_MONO}`;
    page.ctx.fillText(formatCleanNumber(entry.totalBricks), MARGIN_X + 770, y);

    page.ctx.fillStyle = '#64748B';
    page.ctx.font = `500 17px ${FONT_MONO}`;
    page.ctx.fillText(formatCleanNumber(entry.ratePerThousand), MARGIN_X + 900, y);

    page.ctx.fillStyle = '#047857';
    page.ctx.font = `700 19px ${FONT_MONO}`;
    page.ctx.fillText(
      `= ${formatCleanNumber(entry.totalAmount)} ${params.lang === 'bn' ? 'টাকা' : 'Tk'}`,
      PAGE_W - MARGIN_X - 16,
      y
    );
    page.ctx.textAlign = 'left';

    drawHorizontalRule(page.ctx, y + 20, '#E2E8F0', 1);
    y += 42;
  });

  // Grand Total Row
  ensureSpace(70);
  drawHorizontalRule(page.ctx, y - 6, '#0F172A', 2.5);
  drawRoundedRect(page.ctx, MARGIN_X, y + 4, CONTENT_W, 54, 8, '#ECFDF5', '#A7F3D0');

  page.ctx.fillStyle = '#0F172A';
  page.ctx.font = `700 22px ${FONT_SANS}`;
  page.ctx.fillText(
    `${params.lang === 'bn' ? 'সর্বমোট' : 'GRAND TOTAL'} (${params.periodLabel})`,
    MARGIN_X + 18,
    y + 31
  );

  page.ctx.textAlign = 'right';
  page.ctx.font = `700 22px ${FONT_MONO}`;
  page.ctx.fillText(formatCleanNumber(totalBricks), MARGIN_X + 770, y + 31);

  page.ctx.fillStyle = '#047857';
  page.ctx.font = `700 24px ${FONT_MONO}`;
  page.ctx.fillText(
    `= ${formatCleanNumber(totalAmount)} ${params.lang === 'bn' ? 'টাকা' : 'Tk'}`,
    PAGE_W - MARGIN_X - 18,
    y + 31
  );
  page.ctx.textAlign = 'left';

  const safeSlug = sanitizeFileSlug(params.workerName);
  const modeSlug = params.mode === 'monthly' ? `monthly-${params.periodSlug}` : 'daily-all';
  return canvasesToPdfBlob(pages, generatedLabel, `${safeSlug}-${modeSlug}.pdf`);
}

export async function generateSheetPdfReport(params: {
  sheetTitle: string;
  sheetDate: string;
  rate: number;
  entries: CalculatedEntry[];
  lang: Language;
}): Promise<GeneratedPdfResult> {
  await waitForFonts();

  const brand = params.lang === 'bn' ? 'ইটভাটা লেজার' : 'Brick Kiln Ledger';
  const dateInfo = formatSheetDateParts(params.sheetDate, params.lang);
  const reportTitle = params.lang === 'bn' ? 'দৈনিক টালি শিট (PDF)' : 'Daily Tally Sheet (PDF)';
  const generatedLabel =
    params.lang === 'bn'
      ? `তারিখ: ${dateInfo.fullText} · দর: ${formatCleanNumber(params.rate)} টাকা`
      : `Date: ${dateInfo.fullText} · Rate: ${formatCleanNumber(params.rate)} Tk`;

  const pages: HTMLCanvasElement[] = [];
  let page = createPageCanvas();
  pages.push(page.canvas);

  let y = drawPageHeader(page.ctx, brand, reportTitle, `${params.sheetTitle} · ${dateInfo.fullText}`);

  const drawTableHeader = () => {
    drawRoundedRect(page.ctx, MARGIN_X, y - 16, CONTENT_W, 42, 6, '#0F172A');
    page.ctx.fillStyle = '#FFFFFF';
    page.ctx.font = `700 18px ${FONT_SANS}`;
    page.ctx.fillText('#', MARGIN_X + 14, y + 5);
    page.ctx.fillText(params.lang === 'bn' ? 'নাম / বিবরণ' : 'Name / Description', MARGIN_X + 64, y + 5);
    page.ctx.textAlign = 'right';
    page.ctx.fillText(params.lang === 'bn' ? 'পাতি × লাইন' : 'Pati × Line', MARGIN_X + 680, y + 5);
    page.ctx.fillText(params.lang === 'bn' ? 'মোট ইট' : 'Bricks', MARGIN_X + 870, y + 5);
    page.ctx.fillText(params.lang === 'bn' ? 'মোট টাকা' : 'Amount', PAGE_W - MARGIN_X - 18, y + 5);
    page.ctx.textAlign = 'left';
    y += 48;
  };

  drawTableHeader();

  const ensureSpace = (needed: number) => {
    if (y + needed <= PAGE_H - 96) return;
    page = createPageCanvas();
    pages.push(page.canvas);
    y = drawPageHeader(page.ctx, brand, reportTitle, `${params.sheetTitle} · ${dateInfo.fullText}`);
    drawTableHeader();
  };

  params.entries.forEach((entry, idx) => {
    ensureSpace(46);
    if (idx % 2 === 1) {
      drawRoundedRect(page.ctx, MARGIN_X, y - 20, CONTENT_W, 40, 4, '#F8FAFC');
    }

    page.ctx.fillStyle = '#64748B';
    page.ctx.font = `600 17px ${FONT_MONO}`;
    page.ctx.fillText(String(idx + 1), MARGIN_X + 14, y);

    page.ctx.fillStyle = '#0F172A';
    page.ctx.font = `600 19px ${FONT_SANS}`;
    page.ctx.fillText(fitText(page.ctx, entry.name, 420), MARGIN_X + 64, y);

    page.ctx.fillStyle = '#334155';
    page.ctx.font = `500 18px ${FONT_MONO}`;
    page.ctx.textAlign = 'right';
    page.ctx.fillText(
      `${formatCleanNumber(entry.qty1)} × ${formatCleanNumber(entry.qty2)} =`,
      MARGIN_X + 680,
      y
    );

    page.ctx.fillStyle = '#0F172A';
    page.ctx.font = `700 19px ${FONT_MONO}`;
    page.ctx.fillText(formatCleanNumber(entry.totalBricks), MARGIN_X + 870, y);

    page.ctx.fillStyle = '#047857';
    page.ctx.font = `700 19px ${FONT_MONO}`;
    page.ctx.fillText(
      `= ${formatCleanNumber(entry.totalAmount)} ${params.lang === 'bn' ? 'টাকা' : 'Tk'}`,
      PAGE_W - MARGIN_X - 18,
      y
    );
    page.ctx.textAlign = 'left';

    drawHorizontalRule(page.ctx, y + 20, '#E2E8F0', 1);
    y += 42;
  });

  const totalBricks = params.entries.reduce((s, e) => s + e.totalBricks, 0);
  const totalAmount = params.entries.reduce((s, e) => s + e.totalAmount, 0);

  ensureSpace(70);
  drawHorizontalRule(page.ctx, y - 6, '#0F172A', 2.5);
  drawRoundedRect(page.ctx, MARGIN_X, y + 4, CONTENT_W, 54, 8, '#ECFDF5', '#A7F3D0');

  page.ctx.fillStyle = '#0F172A';
  page.ctx.font = `700 22px ${FONT_SANS}`;
  page.ctx.fillText(
    `${params.lang === 'bn' ? 'সর্বমোট' : 'GRAND TOTAL'} (${params.entries.length})`,
    MARGIN_X + 18,
    y + 31
  );

  page.ctx.textAlign = 'right';
  page.ctx.font = `700 22px ${FONT_MONO}`;
  page.ctx.fillText(formatCleanNumber(totalBricks), MARGIN_X + 870, y + 31);

  page.ctx.fillStyle = '#047857';
  page.ctx.font = `700 24px ${FONT_MONO}`;
  page.ctx.fillText(
    `= ${formatCleanNumber(totalAmount)} ${params.lang === 'bn' ? 'টাকা' : 'Tk'}`,
    PAGE_W - MARGIN_X - 18,
    y + 31
  );
  page.ctx.textAlign = 'left';

  return canvasesToPdfBlob(
    pages,
    generatedLabel,
    `tally-sheet-${params.sheetDate || 'export'}.pdf`
  );
}

export async function generateAdminOverviewPdfReport(params: {
  title: string;
  subtitle: string;
  lang: Language;
  stats: { accounts: number; sheets: number; entries: number; bricks: number; amount: number };
  sheets: TallySheetDoc[];
  ownerLabelByUid: Map<string, string>;
}): Promise<GeneratedPdfResult> {
  await waitForFonts();

  const brand = params.lang === 'bn' ? 'ইটভাটা লেজার' : 'Brick Kiln Ledger';
  const generatedLabel =
    params.lang === 'bn'
      ? `অ্যাডমিন রিপোর্ট · ${new Date().toLocaleDateString('bn-BD')}`
      : `Admin Report · ${new Date().toISOString().slice(0, 10)}`;

  const pages: HTMLCanvasElement[] = [];
  let page = createPageCanvas();
  pages.push(page.canvas);

  let y = drawPageHeader(page.ctx, brand, params.title, params.subtitle);

  drawRoundedRect(page.ctx, MARGIN_X, y, CONTENT_W, 96, 12, '#F8FAFC', '#CBD5E1');
  const kpis = [
    { label: params.lang === 'bn' ? 'ইউজার' : 'Accounts', val: String(params.stats.accounts), color: '#0F172A' },
    { label: params.lang === 'bn' ? 'মোট শিট' : 'Sheets', val: String(params.stats.sheets), color: '#0F172A' },
    { label: params.lang === 'bn' ? 'মোট ইট' : 'Bricks', val: formatCleanNumber(params.stats.bricks), color: '#0F172A' },
    {
      label: params.lang === 'bn' ? 'মোট টাকা' : 'Total Tk',
      val: `${formatCleanNumber(params.stats.amount)} ${params.lang === 'bn' ? 'টাকা' : 'Tk'}`,
      color: '#047857',
    },
  ];
  const step = (CONTENT_W - 48) / 4;
  kpis.forEach((item, i) => {
    const kx = MARGIN_X + 24 + step * i;
    page.ctx.fillStyle = '#64748B';
    page.ctx.font = `500 16px ${FONT_SANS}`;
    page.ctx.fillText(item.label, kx, y + 30);
    page.ctx.fillStyle = item.color;
    page.ctx.font = `700 22px ${FONT_MONO}`;
    page.ctx.fillText(fitText(page.ctx, item.val, step - 12), kx, y + 62);
  });

  y += 124;

  const drawHeader = () => {
    drawRoundedRect(page.ctx, MARGIN_X, y - 16, CONTENT_W, 40, 6, '#0F172A');
    page.ctx.fillStyle = '#FFFFFF';
    page.ctx.font = `700 17px ${FONT_SANS}`;
    page.ctx.fillText(params.lang === 'bn' ? 'তারিখ' : 'Date', MARGIN_X + 14, y + 4);
    page.ctx.fillText(params.lang === 'bn' ? 'শিট / ইউজার' : 'Sheet / User', MARGIN_X + 165, y + 4);
    page.ctx.textAlign = 'right';
    page.ctx.fillText(params.lang === 'bn' ? 'লাইন' : 'Rows', MARGIN_X + 730, y + 4);
    page.ctx.fillText(params.lang === 'bn' ? 'মোট ইট' : 'Bricks', MARGIN_X + 890, y + 4);
    page.ctx.fillText(params.lang === 'bn' ? 'মোট টাকা' : 'Amount', PAGE_W - MARGIN_X - 14, y + 4);
    page.ctx.textAlign = 'left';
    y += 46;
  };

  drawHeader();

  params.sheets.forEach((sheet, idx) => {
    if (y + 52 > PAGE_H - 96) {
      page = createPageCanvas();
      pages.push(page.canvas);
      y = drawPageHeader(page.ctx, brand, params.title, params.subtitle);
      drawHeader();
    }

    if (idx % 2 === 1) {
      drawRoundedRect(page.ctx, MARGIN_X, y - 20, CONTENT_W, 44, 4, '#F8FAFC');
    }

    const owner = params.ownerLabelByUid.get(sheet.ownerId) || sheet.ownerId.slice(0, 12);
    page.ctx.fillStyle = '#0F172A';
    page.ctx.font = `600 17px ${FONT_MONO}`;
    page.ctx.fillText(sheet.sheetDate, MARGIN_X + 14, y);

    page.ctx.font = `600 18px ${FONT_SANS}`;
    page.ctx.fillText(
      fitText(page.ctx, `${sheet.title} (${owner})`, 480),
      MARGIN_X + 165,
      y
    );

    page.ctx.textAlign = 'right';
    page.ctx.fillStyle = '#475569';
    page.ctx.font = `500 18px ${FONT_MONO}`;
    page.ctx.fillText(String(sheet.entryCount), MARGIN_X + 730, y);

    page.ctx.fillStyle = '#0F172A';
    page.ctx.font = `600 18px ${FONT_MONO}`;
    page.ctx.fillText(formatCleanNumber(sheet.totalBricks), MARGIN_X + 890, y);

    page.ctx.fillStyle = '#047857';
    page.ctx.font = `700 18px ${FONT_MONO}`;
    page.ctx.fillText(
      `= ${formatCleanNumber(sheet.totalAmount)}`,
      PAGE_W - MARGIN_X - 14,
      y
    );
    page.ctx.textAlign = 'left';

    drawHorizontalRule(page.ctx, y + 22, '#E2E8F0', 1);
    y += 44;
  });

  return canvasesToPdfBlob(
    pages,
    generatedLabel,
    `admin-ledger-report-${new Date().toISOString().slice(0, 10)}.pdf`
  );
}
