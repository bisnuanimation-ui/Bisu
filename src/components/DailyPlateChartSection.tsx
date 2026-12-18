import React, { useState } from 'react';
import { Check, ChevronRight, Save } from 'lucide-react';
import type { TranslationStrings } from '../i18n/translations';
import type { Language, PartySummary } from '../types/ledger';
import { formatCleanNumber, formatSheetDateParts } from '../utils/ledger';

interface DailyPlateChartSectionProps {
  summaries: PartySummary[];
  sheetDate: string;
  totalBricks: number;
  totalAmount: number;
  lang: Language;
  hasEntries: boolean;
  onSaveChartToDatabase: () => Promise<void>;
  onOpenWorkerProfile: (workerKey: string) => void;
  t: TranslationStrings;
}

export const DailyPlateChartSection: React.FC<DailyPlateChartSectionProps> = ({
  summaries,
  sheetDate,
  totalBricks,
  totalAmount,
  lang,
  hasEntries,
  onSaveChartToDatabase,
  onOpenWorkerProfile,
  t,
}) => {
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  if (!hasEntries) {
    return null;
  }

  const dateInfo = formatSheetDateParts(sheetDate, lang);

  const handleSave = async () => {
    setSaving(true);
    setSavedNotice(false);
    try {
      await onSaveChartToDatabase();
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      aria-label={t.dailyPlateChartTitle}
      className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden transition-colors"
    >
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
        <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
          {t.dailyPlateChartTitle}
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          {dateInfo.fullText} · {t.workersCount(summaries.length)} · {t.partySummaryHint}
        </p>
      </div>

      {/* Full Day Plate Table (All Names & Counting) */}
      <div className="px-4 sm:px-5 py-3">
        <div className="grid grid-cols-[minmax(90px,1.5fr)_56px_minmax(68px,100px)_minmax(90px,130px)_20px] items-center gap-2 pb-2 border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-400 dark:text-slate-500">
          <div>{t.colName}</div>
          <div className="text-right">{t.colCount}</div>
          <div className="text-right">{t.colBricks}</div>
          <div className="text-right">{t.colAmount}</div>
          <div aria-hidden="true" />
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {summaries.map((item) => (
            <button
              key={item.workerKey}
              type="button"
              onClick={() => onOpenWorkerProfile(item.workerKey)}
              className="w-full min-h-[48px] py-2 grid grid-cols-[minmax(90px,1.5fr)_56px_minmax(68px,100px)_minmax(90px,130px)_20px] items-center gap-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
            >
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                {item.name}
              </span>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 text-right">
                {item.entryCount}
              </span>
              <span className="text-sm font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 text-right">
                {formatCleanNumber(item.totalBricks)}
              </span>
              <span className="text-sm font-mono tabular-nums font-semibold text-emerald-800 dark:text-emerald-400 text-right">
                = {formatCleanNumber(item.totalAmount)} {t.currencyUnit}
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400 dark:text-slate-500 justify-self-end" aria-hidden="true" />
            </button>
          ))}
        </div>

        <div className="pt-3 mt-1 border-t-2 border-slate-900 dark:border-slate-600 grid grid-cols-[minmax(90px,1.5fr)_56px_minmax(68px,100px)_minmax(90px,130px)_20px] items-center gap-2">
          <span className="text-sm font-bold text-slate-900 dark:text-slate-100">{t.grandTotal}</span>
          <span className="text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400 text-right">
            {summaries.reduce((sum, s) => sum + s.entryCount, 0)}
          </span>
          <span className="text-sm font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 text-right">
            {formatCleanNumber(totalBricks)}
          </span>
          <span className="text-sm font-mono tabular-nums font-bold text-emerald-800 dark:text-emerald-400 text-right">
            = {formatCleanNumber(totalAmount)} {t.currencyUnit}
          </span>
          <span aria-hidden="true" />
        </div>
      </div>

      {/* Explicit Save Chart & Sync Profiles Button */}
      <div className="px-5 py-4 bg-slate-50/70 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="w-full min-h-[48px] px-5 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-sm font-semibold hover:bg-slate-800 dark:hover:bg-emerald-500 active:scale-[0.99] disabled:opacity-60 transition-all inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          {saving ? (
            <span>{t.savingChartButton}</span>
          ) : (
            <>
              <Save className="w-4 h-4" aria-hidden="true" />
              <span>{t.saveChartButton}</span>
            </>
          )}
        </button>

        {savedNotice && (
          <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <Check className="w-4 h-4" aria-hidden="true" />
            <span>{t.chartSavedNotice}</span>
          </div>
        )}
      </div>
    </section>
  );
};
