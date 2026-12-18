import React, { useState } from 'react';
import { Check, Copy, Download, FileText, Pencil, Search, Trash2, X } from 'lucide-react';
import type { CalculatedEntry, Language } from '../types/ledger';
import type { TranslationStrings } from '../i18n/translations';
import {
  buildCsvContent,
  calculateAmount,
  calculateBricks,
  formatCleanNumber,
  formatPlainTextLedger,
  formatSheetDateParts,
  getDefaultSheetTitle,
  getTodayIsoDate,
  normalizeNumericInput,
  parsePositiveNumber,
} from '../utils/ledger';
import { generateSheetPdfReport } from '../utils/pdfReport';

interface TallySheetProps {
  entries: CalculatedEntry[];
  allEntriesCount: number;
  allTotalBricks: number;
  allTotalAmount: number;
  rate: number;
  lang: Language;
  sheetTitle?: string;
  sheetDate?: string;
  loading?: boolean;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onUpdateEntry: (id: string, name: string, qty1: number, qty2: number) => void;
  onDeleteEntry: (id: string) => void;
  onClearAll: () => void;
  onLoadSample: () => void;
  onOpenWorkerProfile?: (workerKey: string) => void;
  t: TranslationStrings;
}

export const TallySheet: React.FC<TallySheetProps> = ({
  entries,
  allEntriesCount,
  allTotalBricks,
  allTotalAmount,
  rate,
  lang,
  sheetTitle,
  sheetDate,
  loading = false,
  searchQuery,
  onSearchChange,
  onUpdateEntry,
  onDeleteEntry,
  onClearAll,
  onLoadSample,
  onOpenWorkerProfile,
  t,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editQty1, setEditQty1] = useState('');
  const [editQty2, setEditQty2] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [copied, setCopied] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  const isFiltered = searchQuery.trim().length > 0;
  const activeDateShort = sheetDate
    ? formatSheetDateParts(sheetDate, lang).shortText
    : null;

  const visibleTotalBricks = entries.reduce((sum, e) => sum + e.totalBricks, 0);
  const visibleTotalAmount = entries.reduce((sum, e) => sum + e.totalAmount, 0);

  const startEdit = (entry: CalculatedEntry) => {
    setEditingId(entry.id);
    setEditName(entry.name);
    setEditQty1(formatCleanNumber(entry.qty1));
    setEditQty2(formatCleanNumber(entry.qty2));
    setEditError(null);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditError(null);
  };

  const commitEdit = (id: string) => {
    const trimmed = editName.trim();
    const q1 = parsePositiveNumber(editQty1);
    const q2 = parsePositiveNumber(editQty2);

    if (!trimmed) {
      setEditError(t.validationName);
      return;
    }
    if (!Number.isFinite(q1) || !Number.isFinite(q2) || q1 <= 0 || q2 <= 0) {
      setEditError(t.validationNumbers);
      return;
    }

    onUpdateEntry(id, trimmed, q1, q2);
    setEditingId(null);
    setEditError(null);
  };

  const handleEditKeyDown = (e: React.KeyboardEvent, id: string) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitEdit(id);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cancelEdit();
    }
  };

  const handleCopyText = async () => {
    if (entries.length === 0) return;
    const text = formatPlainTextLedger(entries, rate, lang, sheetTitle, sheetDate);
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleExportCsv = () => {
    if (entries.length === 0) return;
    const csv = buildCsvContent(entries, rate, sheetTitle, sheetDate);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const dateSlug = sheetDate || new Date().toISOString().slice(0, 10);
    link.download = `brick-kiln-ledger-${dateSlug}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = async () => {
    if (entries.length === 0 || exportingPdf) return;
    setExportingPdf(true);
    try {
      const effectiveDate = sheetDate || getTodayIsoDate();
      const effectiveTitle = sheetTitle || getDefaultSheetTitle(effectiveDate, lang);
      const res = await generateSheetPdfReport({
        sheetTitle: effectiveTitle,
        sheetDate: effectiveDate,
        rate,
        entries,
        lang,
      });
      const link = document.createElement('a');
      link.href = res.url;
      link.download = res.filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(res.url), 1500);
    } finally {
      setExportingPdf(false);
    }
  };

  const handleConfirmClear = () => {
    onClearAll();
    setConfirmClear(false);
    setEditingId(null);
  };

  // Consistent column grid shared across header, rows, and total rule so numbers align vertically
  const rowGridClass =
    'grid grid-cols-[minmax(68px,1.3fr)_auto_minmax(48px,76px)_minmax(68px,112px)_56px] sm:grid-cols-[minmax(120px,1.8fr)_minmax(110px,auto)_minmax(80px,116px)_minmax(112px,156px)_76px] items-center gap-x-1.5 sm:gap-x-4';

  const printRowGridClass =
    'print:grid-cols-[minmax(140px,2fr)_minmax(120px,auto)_minmax(90px,120px)_minmax(120px,160px)]';

  return (
    <section
      aria-label={t.sheetTitle}
      className="print-sheet bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden transition-colors"
    >
      {/* Sheet Header & Utility Toolbar */}
      <div className="px-4 sm:px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 min-w-0">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
            {t.sheetTitle}
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
            {activeDateShort && (
              <>
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {activeDateShort}
                </span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span>{t.entriesCount(entries.length)}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{t.rateMeta(formatCleanNumber(rate))}</span>
          </span>
        </div>

        <div className="no-print flex flex-wrap items-center gap-2">
          {allEntriesCount > 0 && (
            <div className="relative flex-1 sm:flex-initial min-w-[150px] sm:w-48">
              <Search
                className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder={t.searchPlaceholder}
                aria-label={t.searchPlaceholder}
                className="w-full h-9 pl-8 pr-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10 dark:focus:ring-emerald-500/25 focus:border-slate-400 dark:focus:border-emerald-500 transition-colors"
              />
              {isFiltered && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label={t.clearFilter}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          )}

          {entries.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleCopyText}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                ) : (
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{copied ? t.copied : t.copyText}</span>
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.exportCsv}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleExportPdf()}
                disabled={exportingPdf}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white disabled:opacity-50 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.exportPdf}</span>
              </button>
            </>
          )}

          {allEntriesCount > 0 && (
            confirmClear ? (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleConfirmClear}
                  className="h-9 px-3 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t.confirmClear}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {t.cancel}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-red-700 dark:hover:text-red-400 hover:border-red-200 dark:hover:border-red-900/60 hover:bg-red-50/50 dark:hover:bg-red-950/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.clearAll}
              </button>
            )
          )}
        </div>
      </div>

      {/* Tally Sheet Body */}
      <div className="px-4 sm:px-6 py-4">
        {loading && allEntriesCount === 0 ? (
          <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
            {t.loadingEntries}
          </div>
        ) : allEntriesCount === 0 ? (
          <div className="py-12 text-center">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {t.emptyTitle}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
              {t.emptyDesc}
            </p>
            <button
              type="button"
              onClick={onLoadSample}
              className="mt-4 h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            >
              {t.loadSample}
            </button>
          </div>
        ) : entries.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              {t.noMatchTitle}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t.noMatchDesc}</p>
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="mt-3 h-9 px-4 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              {t.clearFilter}
            </button>
          </div>
        ) : (
          <div>
            {/* Subtle Column Guide Header (no heavy boxes) */}
            <div
              className={`${rowGridClass} ${printRowGridClass} pb-2 mb-1.5 border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-400 dark:text-slate-500 select-none`}
            >
              <div className="truncate">{t.colName}</div>
              <div className="text-right whitespace-nowrap">{t.colCalc}</div>
              <div className="text-right whitespace-nowrap">{t.colBricks}</div>
              <div className="text-right whitespace-nowrap">{t.colAmount}</div>
              <div className="no-print" aria-hidden="true" />
            </div>

            {/* Clean Borderless Columnar Tally Rows */}
            <div className="py-1" role="list" aria-label={t.sheetTitle}>
              {entries.map((entry) => {
                const isEditing = editingId === entry.id;

                if (isEditing) {
                  const previewQ1 = parsePositiveNumber(editQty1);
                  const previewQ2 = parsePositiveNumber(editQty2);
                  const validPreview =
                    Number.isFinite(previewQ1) &&
                    Number.isFinite(previewQ2) &&
                    previewQ1 > 0 &&
                    previewQ2 > 0;
                  const liveBricks = validPreview ? calculateBricks(previewQ1, previewQ2) : 0;
                  const liveAmount = validPreview ? calculateAmount(liveBricks, rate) : 0;

                  return (
                    <div
                      key={entry.id}
                      role="listitem"
                      className="no-print py-2 px-2 -mx-2 rounded-lg bg-slate-50 dark:bg-slate-800/80"
                    >
                      <div className={`${rowGridClass}`}>
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => {
                            setEditName(e.target.value);
                            if (editError) setEditError(null);
                          }}
                          onKeyDown={(e) => handleEditKeyDown(e, entry.id)}
                          aria-label={t.nameLabel}
                          autoFocus
                          className="h-8 px-2 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 text-sm font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:border-slate-900 dark:focus:border-emerald-500 min-w-0"
                        />

                        <div className="flex items-center justify-end gap-1">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={editQty1}
                            onChange={(e) => {
                              setEditQty1(normalizeNumericInput(e.target.value));
                              if (editError) setEditError(null);
                            }}
                            onKeyDown={(e) => handleEditKeyDown(e, entry.id)}
                            aria-label={t.qty1Label}
                            className="w-12 sm:w-14 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 font-mono tabular-nums text-sm text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:border-slate-900 dark:focus:border-emerald-500"
                          />
                          <span className="font-mono text-slate-400 dark:text-slate-500 text-xs">
                            ×
                          </span>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={editQty2}
                            onChange={(e) => {
                              setEditQty2(normalizeNumericInput(e.target.value));
                              if (editError) setEditError(null);
                            }}
                            onKeyDown={(e) => handleEditKeyDown(e, entry.id)}
                            aria-label={t.qty2Label}
                            className="w-12 sm:w-14 h-8 px-1.5 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 font-mono tabular-nums text-sm text-right text-slate-900 dark:text-slate-100 focus:outline-none focus:border-slate-900 dark:focus:border-emerald-500"
                          />
                        </div>

                        <div className="font-mono tabular-nums text-sm sm:text-[15px] font-semibold text-slate-700 dark:text-slate-200 text-right">
                          {validPreview ? formatCleanNumber(liveBricks) : '—'}
                        </div>

                        <div className="font-mono tabular-nums text-sm sm:text-[15px] font-semibold text-emerald-800 dark:text-emerald-400 text-right">
                          {validPreview ? `= ${formatCleanNumber(liveAmount)}` : '—'}
                        </div>

                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => commitEdit(entry.id)}
                            aria-label={t.saveAction}
                            title={t.saveAction}
                            className="w-8 h-8 rounded bg-slate-900 dark:bg-emerald-600 text-white hover:bg-slate-800 dark:hover:bg-emerald-500 inline-flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={cancelEdit}
                            aria-label={t.cancelAction}
                            title={t.cancelAction}
                            className="w-8 h-8 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                      {editError && (
                        <p role="alert" className="text-xs text-red-700 dark:text-red-400 mt-1.5">
                          {editError}
                        </p>
                      )}
                    </div>
                  );
                }

                return (
                  <div
                    key={entry.id}
                    role="listitem"
                    className={`${rowGridClass} ${printRowGridClass} group min-h-[38px] py-1 px-2 -mx-2 rounded-lg hover:bg-slate-50/90 dark:hover:bg-slate-800/60 transition-colors`}
                  >
                    {/* Name (click to open individual worker file) */}
                    {onOpenWorkerProfile ? (
                      <button
                        type="button"
                        onClick={() => onOpenWorkerProfile(entry.workerKey)}
                        className="text-left text-sm sm:text-[15px] font-semibold text-slate-900 dark:text-slate-100 tracking-wide truncate hover:underline underline-offset-2 cursor-pointer"
                        title={entry.name}
                      >
                        {entry.name}
                      </button>
                    ) : (
                      <div
                        className="text-sm sm:text-[15px] font-semibold text-slate-900 dark:text-slate-100 tracking-wide truncate"
                        title={entry.name}
                      >
                        {entry.name}
                      </div>
                    )}

                    {/* Qty1 × Qty2 = */}
                    <div className="font-mono tabular-nums text-sm sm:text-[15px] text-slate-600 dark:text-slate-400 text-right whitespace-nowrap">
                      <span>{formatCleanNumber(entry.qty1)}</span>
                      <span className="mx-0.5 sm:mx-1 text-slate-400 dark:text-slate-500">×</span>
                      <span>{formatCleanNumber(entry.qty2)}</span>
                      <span className="ml-0.5 sm:ml-1 text-slate-400 dark:text-slate-500">=</span>
                    </div>

                    {/* Total Bricks */}
                    <div className="font-mono tabular-nums text-sm sm:text-[15px] font-semibold text-slate-900 dark:text-slate-100 text-right whitespace-nowrap">
                      {formatCleanNumber(entry.totalBricks)}
                    </div>

                    {/* = Total Amount */}
                    <div className="font-mono tabular-nums text-sm sm:text-[15px] font-semibold text-emerald-800 dark:text-emerald-400 text-right whitespace-nowrap">
                      <span className="text-slate-400 dark:text-slate-500 font-normal mr-1">=</span>
                      <span>{formatCleanNumber(entry.totalAmount)}</span>
                      <span className="hidden sm:inline font-sans text-xs font-normal text-slate-500 dark:text-slate-400 ml-1">
                        {t.currencyUnit}
                      </span>
                    </div>

                    {/* Subtle Edit / Delete Icons */}
                    <div className="no-print flex items-center justify-end gap-0.5 opacity-80 sm:opacity-45 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() => startEdit(entry)}
                        aria-label={`${t.editAction} ${entry.name}`}
                        title={t.editAction}
                        className="w-7 h-7 sm:w-8 sm:h-8 rounded text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/30 inline-flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteEntry(entry.id)}
                        aria-label={`${t.deleteAction} ${entry.name}`}
                        title={t.deleteAction}
                        className="w-7 h-7 sm:w-8 sm:h-8 rounded text-slate-400 dark:text-slate-500 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600/30 inline-flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Clean Ledger Divider Line & Grand Total */}
            <div className="mt-2.5 pt-3 pb-2 border-t-2 border-slate-900 dark:border-slate-600 border-b-4 border-double border-b-slate-300 dark:border-b-slate-700">
              <div className={`${rowGridClass} ${printRowGridClass}`}>
                <div className="col-span-2 flex flex-col">
                  <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                    {isFiltered ? t.filteredTotal : t.grandTotal}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {t.entriesCount(entries.length)}
                  </span>
                </div>

                <div className="text-right">
                  <div className="font-mono tabular-nums text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {formatCleanNumber(visibleTotalBricks)}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {t.totalBricksLabel}
                  </div>
                </div>

                <div className="text-right">
                  <div className="font-mono tabular-nums text-base sm:text-lg font-bold text-emerald-800 dark:text-emerald-400 whitespace-nowrap">
                    <span className="text-slate-400 dark:text-slate-500 font-normal mr-1">=</span>
                    <span>{formatCleanNumber(visibleTotalAmount)}</span>
                    <span className="font-sans text-xs font-semibold text-emerald-800/80 dark:text-emerald-400/80 ml-1">
                      {t.currencyUnit}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {t.totalAmountLabel}
                  </div>
                </div>

                <div className="no-print" aria-hidden="true" />
              </div>

              {isFiltered && (
                <div
                  className={`${rowGridClass} ${printRowGridClass} mt-2.5 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400`}
                >
                  <div className="col-span-2 font-medium">
                    {t.allEntriesTotal} ({t.entriesCount(allEntriesCount)})
                  </div>
                  <div className="font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-200 text-right">
                    {formatCleanNumber(allTotalBricks)}
                  </div>
                  <div className="font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-200 text-right">
                    = {formatCleanNumber(allTotalAmount)} {t.currencyUnit}
                  </div>
                  <div className="no-print" aria-hidden="true" />
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
