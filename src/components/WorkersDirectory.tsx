import React, { useMemo, useState } from 'react';
import { ChevronRight, Search, X } from 'lucide-react';
import type { TranslationStrings } from '../i18n/translations';
import type { Language, LedgerEntry, WorkerProfileDoc } from '../types/ledger';
import {
  formatCleanNumber,
  formatSheetDateParts,
  normalizeWorkerKey,
  toCalculatedEntries,
} from '../utils/ledger';

interface WorkersDirectoryProps {
  workers: WorkerProfileDoc[];
  allEntries: LedgerEntry[];
  lang: Language;
  onSelectWorker: (workerKey: string) => void;
  t: TranslationStrings;
}

interface CombinedWorkerItem {
  workerKey: string;
  name: string;
  phone: string;
  roleNote: string;
  dayCount: number;
  entryCount: number;
  totalBricks: number;
  totalAmount: number;
  lastSheetDate: string;
}

export const WorkersDirectory: React.FC<WorkersDirectoryProps> = ({
  workers,
  allEntries,
  lang,
  onSelectWorker,
  t,
}) => {
  const [search, setSearch] = useState('');

  const items: CombinedWorkerItem[] = useMemo(() => {
    const calcEntries = toCalculatedEntries(allEntries);
    const map = new Map<
      string,
      {
        name: string;
        dates: Set<string>;
        entryCount: number;
        totalBricks: number;
        totalAmount: number;
        lastSheetDate: string;
      }
    >();

    for (const e of calcEntries) {
      const key = e.workerKey || normalizeWorkerKey(e.name);
      const existing = map.get(key);
      if (existing) {
        existing.dates.add(e.sheetDate);
        existing.entryCount += 1;
        existing.totalBricks =
          Math.round((existing.totalBricks + e.totalBricks) * 1000) / 1000;
        existing.totalAmount =
          Math.round((existing.totalAmount + e.totalAmount) * 100) / 100;
        if (e.sheetDate > existing.lastSheetDate) {
          existing.lastSheetDate = e.sheetDate;
        }
      } else {
        map.set(key, {
          name: e.name,
          dates: new Set([e.sheetDate]),
          entryCount: 1,
          totalBricks: e.totalBricks,
          totalAmount: e.totalAmount,
          lastSheetDate: e.sheetDate,
        });
      }
    }

    const profileMap = new Map(workers.map((w) => [w.workerKey, w]));
    const keys = new Set<string>([...map.keys(), ...profileMap.keys()]);

    const combined: CombinedWorkerItem[] = [];
    for (const key of keys) {
      const agg = map.get(key);
      const prof = profileMap.get(key);
      combined.push({
        workerKey: key,
        name: prof?.name || agg?.name || key,
        phone: prof?.phone || '',
        roleNote: prof?.roleNote || '',
        dayCount: agg?.dates.size ?? 0,
        entryCount: agg?.entryCount ?? 0,
        totalBricks: agg?.totalBricks ?? 0,
        totalAmount: agg?.totalAmount ?? 0,
        lastSheetDate: agg?.lastSheetDate || prof?.lastSheetDate || '',
      });
    }

    combined.sort((a, b) => b.totalBricks - a.totalBricks || a.name.localeCompare(b.name));
    return combined;
  }, [workers, allEntries]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.phone.toLowerCase().includes(q) ||
        item.roleNote.toLowerCase().includes(q)
    );
  }, [items, search]);

  return (
    <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden transition-colors">
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {t.workersDirectoryTitle}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t.workersDirectoryHint} · {t.workersCount(items.length)}
          </p>
        </div>

        {items.length > 0 && (
          <div className="relative w-full sm:w-56">
            <Search
              className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.searchWorkerPlaceholder}
              aria-label={t.searchWorkerPlaceholder}
              className="w-full h-9 pl-8 pr-7 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-900 focus:outline-none focus:border-slate-400 dark:focus:border-emerald-500"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label={t.clearFilter}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      <div className="divide-y divide-slate-100 dark:divide-slate-800">
        {items.length === 0 ? (
          <div className="px-5 py-12 text-center text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {t.noWorkersYet}
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-5 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            {t.noMatchTitle}
          </div>
        ) : (
          filtered.map((item) => (
            <button
              key={item.workerKey}
              type="button"
              onClick={() => onSelectWorker(item.workerKey)}
              className="w-full px-5 py-3.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors grid grid-cols-[minmax(120px,1.6fr)_auto_minmax(80px,110px)_minmax(100px,140px)_20px] items-center gap-3 cursor-pointer"
            >
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {item.name}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {item.lastSheetDate
                    ? formatSheetDateParts(item.lastSheetDate, lang).shortText
                    : ''}
                  {item.phone ? ` · ${item.phone}` : ''}
                  {item.roleNote ? ` · ${item.roleNote}` : ''}
                </div>
              </div>

              <div className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap tabular-nums">
                {t.daysCount(item.dayCount)} · {t.entriesCount(item.entryCount)}
              </div>

              <div className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100 text-right whitespace-nowrap">
                {formatCleanNumber(item.totalBricks)}
              </div>

              <div className="font-mono tabular-nums text-sm font-semibold text-emerald-800 dark:text-emerald-400 text-right whitespace-nowrap">
                = {formatCleanNumber(item.totalAmount)} {t.currencyUnit}
              </div>

              <ChevronRight className="w-4 h-4 text-slate-400 dark:text-slate-500 justify-self-end" aria-hidden="true" />
            </button>
          ))
        )}
      </div>
    </section>
  );
};
