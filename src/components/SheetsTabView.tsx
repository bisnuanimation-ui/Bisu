import React, { useState } from 'react';
import { ChevronRight, Download, Plus, Trash2 } from 'lucide-react';
import type { TranslationStrings } from '../i18n/translations';
import type { Language, TallySheetDoc } from '../types/ledger';
import {
  buildAllSheetsCsvContent,
  formatCleanNumber,
  formatSheetDateParts,
} from '../utils/ledger';

interface SheetsTabViewProps {
  sheets: TallySheetDoc[];
  activeSheetId: string | null;
  loading: boolean;
  lang: Language;
  onSelectSheet: (sheetId: string) => void;
  onNewSheet: () => void;
  onDeleteSheet: (sheetId: string) => void;
  t: TranslationStrings;
}

export const SheetsTabView: React.FC<SheetsTabViewProps> = ({
  sheets,
  activeSheetId,
  loading,
  lang,
  onSelectSheet,
  onNewSheet,
  onDeleteSheet,
  t,
}) => {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleDownloadAllCsv = () => {
    if (sheets.length === 0) return;
    const csv = buildAllSheetsCsvContent(sheets, lang);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `brick-kiln-all-sheets-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <section
      aria-label={t.savedSheetsTitle}
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden transition-colors"
    >
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
            {t.savedSheetsTitle}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {t.sheetsCount(sheets.length)}
          </p>
        </div>

        <button
          type="button"
          onClick={onNewSheet}
          className="min-h-[44px] px-4 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-emerald-500 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>{t.newSheetButton}</span>
        </button>
      </div>

      {sheets.length > 0 && (
        <div className="px-5 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 flex items-center justify-end">
          <button
            type="button"
            onClick={handleDownloadAllCsv}
            className="min-h-[36px] text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.downloadAllCsv}</span>
          </button>
        </div>
      )}

      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {loading ? (
          <div className="px-5 py-10 text-xs text-slate-500 dark:text-slate-400 text-center">
            {t.loadingSheets}
          </div>
        ) : sheets.length === 0 ? (
          <div className="px-5 py-10 text-xs text-slate-500 dark:text-slate-400 text-center leading-relaxed">
            {t.noSheetsYet}
          </div>
        ) : (
          sheets.map((sheet) => {
            const isActive = sheet.id === activeSheetId;
            const dateInfo = formatSheetDateParts(sheet.sheetDate, lang);
            const isConfirming = confirmDeleteId === sheet.id;

            return (
              <div
                key={sheet.id}
                className={`px-5 py-3.5 transition-colors ${
                  isActive
                    ? 'bg-slate-900/[0.04] dark:bg-emerald-950/30'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onSelectSheet(sheet.id)}
                    className="flex-1 min-w-0 min-h-[44px] text-left cursor-pointer"
                  >
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {dateInfo.fullText}
                    </div>
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate mt-0.5">
                      {sheet.title}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                      <span>{t.entriesCount(sheet.entryCount)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {formatCleanNumber(sheet.totalBricks)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-semibold text-emerald-800 dark:text-emerald-400">
                        = {formatCleanNumber(sheet.totalAmount)} {t.currencyUnit}
                      </span>
                    </div>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    {isConfirming ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteSheet(sheet.id);
                            setConfirmDeleteId(null);
                          }}
                          className="min-h-[36px] px-2.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 cursor-pointer"
                        >
                          {t.confirmDeleteSheet}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {t.cancel}
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(sheet.id)}
                          aria-label={`${t.deleteSheetAction} ${sheet.title}`}
                          className="w-11 h-11 rounded-xl text-slate-400 dark:text-slate-500 hover:text-red-700 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 inline-flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectSheet(sheet.id)}
                          aria-label={sheet.title}
                          className="w-9 h-11 text-slate-400 dark:text-slate-500 inline-flex items-center justify-center cursor-pointer"
                        >
                          <ChevronRight className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};
