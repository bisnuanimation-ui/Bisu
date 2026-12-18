import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Copy, Download, FileText, Pencil, Printer, User } from 'lucide-react';
import type { TranslationStrings } from '../i18n/translations';
import type {
  CalculatedEntry,
  Language,
  LedgerEntry,
  WorkerPeriodFilter,
  WorkerProfileDoc,
} from '../types/ledger';
import {
  buildWorkerCsvContent,
  buildWorkerMonthlySummaries,
  formatCleanNumber,
  formatMonthKeyLabel,
  formatSheetDateParts,
  formatWorkerPlainTextFile,
  getTodayIsoDate,
  getWeekBoundsIso,
  toCalculatedEntries,
} from '../utils/ledger';
import {
  generateWorkerPdfReport,
  type GeneratedPdfResult,
} from '../utils/pdfReport';

interface WorkerProfileViewProps {
  workerKey: string;
  workerProfile?: WorkerProfileDoc;
  workerEntries: LedgerEntry[];
  lang: Language;
  onBackToDirectory: () => void;
  onOpenSheet: (sheetId: string) => void;
  onSaveBiodata: (payload: {
    workerKey: string;
    name: string;
    phone: string;
    address: string;
    roleNote: string;
    lastSheetDate: string;
  }) => Promise<void>;
  t: TranslationStrings;
}

export const WorkerProfileView: React.FC<WorkerProfileViewProps> = ({
  workerKey,
  workerProfile,
  workerEntries,
  lang,
  onBackToDirectory,
  onOpenSheet,
  onSaveBiodata,
  t,
}) => {
  const calculatedAll: CalculatedEntry[] = useMemo(() => {
    const calc = toCalculatedEntries(workerEntries);
    return [...calc].sort((a, b) => {
      const dateCmp = b.sheetDate.localeCompare(a.sheetDate);
      if (dateCmp !== 0) return dateCmp;
      return b.orderIndex - a.orderIndex;
    });
  }, [workerEntries]);

  const fallbackName =
    workerProfile?.name || calculatedAll[0]?.name || workerKey.toUpperCase();
  const latestDate =
    calculatedAll[0]?.sheetDate || workerProfile?.lastSheetDate || getTodayIsoDate();

  const [period, setPeriod] = useState<WorkerPeriodFilter>('all');
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    latestDate.slice(0, 7)
  );

  // Biodata editing state
  const [editingBio, setEditingBio] = useState(false);
  const [bioName, setBioName] = useState(fallbackName);
  const [bioPhone, setBioPhone] = useState(workerProfile?.phone || '');
  const [bioAddress, setBioAddress] = useState(workerProfile?.address || '');
  const [bioNote, setBioNote] = useState(workerProfile?.roleNote || '');
  const [savingBio, setSavingBio] = useState(false);
  const [bioSavedNotice, setBioSavedNotice] = useState(false);
  const [copied, setCopied] = useState(false);
  const [monthlyPdf, setMonthlyPdf] = useState<GeneratedPdfResult | null>(null);
  const [dailyPdf, setDailyPdf] = useState<GeneratedPdfResult | null>(null);
  const [generatingPdfMode, setGeneratingPdfMode] = useState<'monthly' | 'daily' | null>(null);
  const monthlyUrlRef = useRef<string | null>(null);
  const dailyUrlRef = useRef<string | null>(null);

  useEffect(() => {
    setBioName(workerProfile?.name || calculatedAll[0]?.name || workerKey);
    setBioPhone(workerProfile?.phone || '');
    setBioAddress(workerProfile?.address || '');
    setBioNote(workerProfile?.roleNote || '');
    setEditingBio(false);
  }, [workerKey, workerProfile?.id]);

  const monthlySummaries = useMemo(
    () => buildWorkerMonthlySummaries(calculatedAll, lang),
    [calculatedAll, lang]
  );

  useEffect(() => {
    if (
      monthlySummaries.length > 0 &&
      !monthlySummaries.some((m) => m.monthKey === selectedMonth)
    ) {
      setSelectedMonth(monthlySummaries[0].monthKey);
    }
  }, [monthlySummaries, selectedMonth]);

  const activeMonthKey =
    monthlySummaries.some((m) => m.monthKey === selectedMonth)
      ? selectedMonth
      : monthlySummaries[0]?.monthKey || latestDate.slice(0, 7);

  const monthlyEntriesForPdf = useMemo(
    () => calculatedAll.filter((e) => e.sheetDate.startsWith(activeMonthKey)),
    [calculatedAll, activeMonthKey]
  );

  useEffect(() => {
    return () => {
      if (monthlyUrlRef.current) URL.revokeObjectURL(monthlyUrlRef.current);
      if (dailyUrlRef.current) URL.revokeObjectURL(dailyUrlRef.current);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (calculatedAll.length === 0) {
      if (monthlyUrlRef.current) {
        URL.revokeObjectURL(monthlyUrlRef.current);
        monthlyUrlRef.current = null;
      }
      if (dailyUrlRef.current) {
        URL.revokeObjectURL(dailyUrlRef.current);
        dailyUrlRef.current = null;
      }
      setMonthlyPdf(null);
      setDailyPdf(null);
      return;
    }

    const prepareLinks = async () => {
      try {
        const displayName = bioName || fallbackName;
        const monthSource =
          monthlyEntriesForPdf.length > 0 ? monthlyEntriesForPdf : calculatedAll;
        const monthRes = await generateWorkerPdfReport({
          mode: 'monthly',
          workerName: displayName,
          phone: bioPhone,
          address: bioAddress,
          roleNote: bioNote,
          periodLabel: formatMonthKeyLabel(activeMonthKey, lang),
          periodSlug: activeMonthKey,
          entries: monthSource,
          monthlySummaries,
          lang,
        });
        if (cancelled) {
          URL.revokeObjectURL(monthRes.url);
          return;
        }
        if (monthlyUrlRef.current) URL.revokeObjectURL(monthlyUrlRef.current);
        monthlyUrlRef.current = monthRes.url;
        setMonthlyPdf(monthRes);

        const dailyRes = await generateWorkerPdfReport({
          mode: 'daily',
          workerName: displayName,
          phone: bioPhone,
          address: bioAddress,
          roleNote: bioNote,
          periodLabel: t.periodAll,
          periodSlug: 'all-days',
          entries: calculatedAll,
          lang,
        });
        if (cancelled) {
          URL.revokeObjectURL(dailyRes.url);
          return;
        }
        if (dailyUrlRef.current) URL.revokeObjectURL(dailyUrlRef.current);
        dailyUrlRef.current = dailyRes.url;
        setDailyPdf(dailyRes);
      } catch {
        // Ignore background preparation failure; explicit tap can retry
      }
    };

    const timer = window.setTimeout(() => {
      void prepareLinks();
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    workerKey,
    bioName,
    fallbackName,
    bioPhone,
    bioAddress,
    bioNote,
    activeMonthKey,
    calculatedAll,
    monthlyEntriesForPdf,
    monthlySummaries,
    lang,
    t.periodAll,
  ]);

  const filteredEntries = useMemo(() => {
    if (period === 'all') return calculatedAll;
    if (period === 'week') {
      const { start, end } = getWeekBoundsIso(getTodayIsoDate());
      return calculatedAll.filter((e) => e.sheetDate >= start && e.sheetDate <= end);
    }
    return calculatedAll.filter((e) => e.sheetDate.startsWith(selectedMonth));
  }, [calculatedAll, period, selectedMonth]);

  const lifetimeBricks = useMemo(
    () => calculatedAll.reduce((sum, e) => sum + e.totalBricks, 0),
    [calculatedAll]
  );
  const lifetimeAmount = useMemo(
    () => calculatedAll.reduce((sum, e) => sum + e.totalAmount, 0),
    [calculatedAll]
  );
  const lifetimeDays = useMemo(
    () => new Set(calculatedAll.map((e) => e.sheetDate)).size,
    [calculatedAll]
  );

  const visibleBricks = useMemo(
    () => filteredEntries.reduce((sum, e) => sum + e.totalBricks, 0),
    [filteredEntries]
  );
  const visibleAmount = useMemo(
    () => filteredEntries.reduce((sum, e) => sum + e.totalAmount, 0),
    [filteredEntries]
  );

  const periodLabel = useMemo(() => {
    if (period === 'all') return t.periodAll;
    if (period === 'week') return t.periodWeek;
    return formatMonthKeyLabel(selectedMonth, lang);
  }, [period, selectedMonth, lang, t]);

  const handleSaveBioSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bioName.trim()) return;
    setSavingBio(true);
    try {
      await onSaveBiodata({
        workerKey,
        name: bioName.trim(),
        phone: bioPhone.trim(),
        address: bioAddress.trim(),
        roleNote: bioNote.trim(),
        lastSheetDate: latestDate,
      });
      setEditingBio(false);
      setBioSavedNotice(true);
      setTimeout(() => setBioSavedNotice(false), 2000);
    } finally {
      setSavingBio(false);
    }
  };

  const handleCopyFile = async () => {
    if (filteredEntries.length === 0) return;
    const text = formatWorkerPlainTextFile(
      bioName || fallbackName,
      periodLabel,
      filteredEntries,
      lang
    );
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

  const handleDownloadCsv = () => {
    if (filteredEntries.length === 0) return;
    const csv = buildWorkerCsvContent(
      bioName || fallbackName,
      periodLabel,
      filteredEntries,
      bioPhone,
      bioAddress,
      bioNote
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeFileName = (bioName || fallbackName).replace(/[^a-zA-Z0-9\u0980-\u09FF_-]+/g, '_');
    const periodSlug = period === 'month' ? selectedMonth : period;
    link.href = url;
    link.download = `${safeFileName}-${periodSlug}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const triggerPdfDownload = (res: GeneratedPdfResult) => {
    const link = document.createElement('a');
    link.href = res.url;
    link.download = res.filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadPdf = async (mode: 'monthly' | 'daily') => {
    if (calculatedAll.length === 0) return;
    if (mode === 'monthly' && monthlyPdf) {
      triggerPdfDownload(monthlyPdf);
      return;
    }
    if (mode === 'daily' && dailyPdf) {
      triggerPdfDownload(dailyPdf);
      return;
    }
    setGeneratingPdfMode(mode);
    try {
      const displayName = bioName || fallbackName;
      const res = await generateWorkerPdfReport({
        mode,
        workerName: displayName,
        phone: bioPhone,
        address: bioAddress,
        roleNote: bioNote,
        periodLabel:
          mode === 'monthly' ? formatMonthKeyLabel(activeMonthKey, lang) : t.periodAll,
        periodSlug: mode === 'monthly' ? activeMonthKey : 'all-days',
        entries:
          mode === 'monthly' && monthlyEntriesForPdf.length > 0
            ? monthlyEntriesForPdf
            : calculatedAll,
        monthlySummaries: mode === 'monthly' ? monthlySummaries : undefined,
        lang,
      });
      if (mode === 'monthly') {
        if (monthlyUrlRef.current) URL.revokeObjectURL(monthlyUrlRef.current);
        monthlyUrlRef.current = res.url;
        setMonthlyPdf(res);
      } else {
        if (dailyUrlRef.current) URL.revokeObjectURL(dailyUrlRef.current);
        dailyUrlRef.current = res.url;
        setDailyPdf(res);
      }
      triggerPdfDownload(res);
    } finally {
      setGeneratingPdfMode(null);
    }
  };

  const rowGridClass =
    'grid grid-cols-[minmax(110px,1.4fr)_minmax(76px,auto)_minmax(58px,88px)_minmax(86px,130px)] sm:grid-cols-[minmax(170px,1.8fr)_minmax(110px,auto)_minmax(84px,116px)_minmax(116px,156px)] items-center gap-x-2 sm:gap-x-4';

  return (
    <div className="space-y-5">
      {/* Top Navigation & Individual File Actions */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToDirectory}
          className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{t.backToAllProfiles}</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyFile}
            disabled={filteredEntries.length === 0}
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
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
            onClick={handleDownloadCsv}
            disabled={filteredEntries.length === 0}
            className="h-9 px-3 rounded-lg bg-slate-900 dark:bg-emerald-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-emerald-500 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.exportCsv}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.print}</span>
          </button>
        </div>
      </div>

      {/* Dedicated Worker Biodata Card */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 transition-colors">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0 text-slate-700 dark:text-slate-200">
              <User className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                {bioName || fallbackName}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span>{t.biodataTitle}</span>
                {latestDate && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {t.lastWorkedLabel}: {formatSheetDateParts(latestDate, lang).fullText}
                    </span>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="no-print flex items-center gap-2 shrink-0">
            {bioSavedNotice && (
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {t.savedNotice}
              </span>
            )}
            {!editingBio && (
              <button
                type="button"
                onClick={() => setEditingBio(true)}
                className="h-8 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.editBiodata}</span>
              </button>
            )}
          </div>
        </div>

        {editingBio ? (
          <form
            onSubmit={handleSaveBioSubmit}
            className="no-print mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t.nameLabel}
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={bioName}
                  onChange={(e) => setBioName(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:border-slate-900 dark:focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t.phoneLabel}
                </label>
                <input
                  type="text"
                  maxLength={30}
                  value={bioPhone}
                  onChange={(e) => setBioPhone(e.target.value)}
                  placeholder={t.phonePlaceholder}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-slate-900 dark:focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t.addressLabel}
                </label>
                <input
                  type="text"
                  maxLength={200}
                  value={bioAddress}
                  onChange={(e) => setBioAddress(e.target.value)}
                  placeholder={t.addressPlaceholder}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-slate-900 dark:focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t.roleNoteLabel}
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={bioNote}
                  onChange={(e) => setBioNote(e.target.value)}
                  placeholder={t.roleNotePlaceholder}
                  className="w-full h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-slate-900 dark:focus:border-emerald-500"
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={savingBio}
                className="h-9 px-4 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
              >
                {t.saveBiodata}
              </button>
              <button
                type="button"
                onClick={() => setEditingBio(false)}
                className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {t.cancel}
              </button>
            </div>
          </form>
        ) : (
          (bioPhone || bioAddress || bioNote) && (
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600 dark:text-slate-400">
              {bioPhone && (
                <span>
                  {t.phoneLabel}:{' '}
                  <strong className="font-mono text-slate-900 dark:text-slate-100">
                    {bioPhone}
                  </strong>
                </span>
              )}
              {bioAddress && (
                <span>
                  {t.addressLabel}:{' '}
                  <strong className="text-slate-900 dark:text-slate-100">{bioAddress}</strong>
                </span>
              )}
              {bioNote && (
                <span>
                  {t.roleNoteLabel}:{' '}
                  <strong className="text-slate-900 dark:text-slate-100">{bioNote}</strong>
                </span>
              )}
            </div>
          )
        )}

        {/* Lifetime Summary Stats Strip (unboxed, clean divider) */}
        <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {t.lifetimeStatsLabel}
            </div>
            <div className="text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
              {t.daysCount(lifetimeDays)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{t.colCalc}</div>
            <div className="text-base font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
              {t.entriesCount(calculatedAll.length)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {t.totalBricksLabel}
            </div>
            <div className="text-base font-bold font-mono text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
              {formatCleanNumber(lifetimeBricks)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {t.totalAmountLabel}
            </div>
            <div className="text-base font-bold font-mono text-emerald-800 dark:text-emerald-400 tabular-nums mt-0.5">
              = {formatCleanNumber(lifetimeAmount)} {t.currencyUnit}
            </div>
          </div>
        </div>

        {/* Monthly & Full Daily PDF Download Links inside Profile */}
        {calculatedAll.length > 0 && (
          <div className="no-print mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {t.downloadPdfReadyLabel}
              </span>
              {monthlySummaries.length > 0 && (
                <select
                  value={activeMonthKey}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  aria-label={t.selectMonthLabel}
                  className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:border-slate-900 dark:focus:border-emerald-500 cursor-pointer"
                >
                  {monthlySummaries.map((m) => (
                    <option key={m.monthKey} value={m.monthKey}>
                      {m.label}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {monthlyPdf ? (
                <a
                  href={monthlyPdf.url}
                  download={monthlyPdf.filename}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/35 text-xs font-semibold text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100/80 dark:hover:bg-emerald-950/60 flex items-center justify-between gap-2 transition-colors"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                    <span className="truncate">
                      {t.downloadMonthlyPdf} ({formatMonthKeyLabel(activeMonthKey, lang)})
                    </span>
                  </span>
                  <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleDownloadPdf('monthly')}
                  disabled={generatingPdfMode === 'monthly'}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{t.downloadMonthlyPdf}</span>
                </button>
              )}

              {dailyPdf ? (
                <a
                  href={dailyPdf.url}
                  download={dailyPdf.filename}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-between gap-2 transition-colors"
                >
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 shrink-0 text-slate-700 dark:text-slate-300" aria-hidden="true" />
                    <span className="truncate">
                      {t.downloadDailyPdf} ({t.daysCount(lifetimeDays)})
                    </span>
                  </span>
                  <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleDownloadPdf('daily')}
                  disabled={generatingPdfMode === 'daily'}
                  className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{t.downloadDailyPdf}</span>
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Monthly Breakdown Strip (Each month's bricks & Taka for this worker) */}
      {monthlySummaries.length > 0 && (
        <section className="no-print bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden transition-colors">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.monthlySummaryTitle}
            </h3>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 px-5">
            {monthlySummaries.map((m) => {
              const isSelectedMonth = period === 'month' && selectedMonth === m.monthKey;
              return (
                <button
                  key={m.monthKey}
                  type="button"
                  onClick={() => {
                    setPeriod('month');
                    setSelectedMonth(m.monthKey);
                  }}
                  className={`w-full py-2.5 -mx-2 px-2 rounded-lg text-left grid grid-cols-[minmax(120px,1.5fr)_auto_minmax(76px,110px)_minmax(100px,140px)] items-center gap-3 transition-colors cursor-pointer ${
                    isSelectedMonth
                      ? 'bg-slate-900/5 dark:bg-emerald-950/35 text-slate-900 dark:text-white'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {m.label}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {t.daysCount(m.dayCount)} · {t.entriesCount(m.entryCount)}
                  </span>
                  <span className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100 text-right whitespace-nowrap">
                    {formatCleanNumber(m.totalBricks)}
                  </span>
                  <span className="font-mono tabular-nums text-sm font-semibold text-emerald-800 dark:text-emerald-400 text-right whitespace-nowrap">
                    = {formatCleanNumber(m.totalAmount)} {t.currencyUnit}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Individual Worker File Table (Weekly / Monthly / All Time) */}
      <section className="print-sheet bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden transition-colors">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.workerFileTitle(bioName || fallbackName)}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {periodLabel} · {t.entriesCount(filteredEntries.length)}
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Period"
              className="inline-flex items-center p-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg"
            >
              <button
                type="button"
                onClick={() => setPeriod('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  period === 'all'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {t.periodAll}
              </button>
              <button
                type="button"
                onClick={() => setPeriod('week')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  period === 'week'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {t.periodWeek}
              </button>
              <button
                type="button"
                onClick={() => setPeriod('month')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  period === 'month'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {t.periodMonth}
              </button>
            </div>

            {period === 'month' && monthlySummaries.length > 0 && (
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                aria-label={t.selectMonthLabel}
                className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:border-slate-900 dark:focus:border-emerald-500 cursor-pointer"
              >
                {monthlySummaries.map((m) => (
                  <option key={m.monthKey} value={m.monthKey}>
                    {m.label}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div className="px-4 sm:px-6 py-4">
          {filteredEntries.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              {t.noMatchTitle}
            </div>
          ) : (
            <div>
              <div
                className={`${rowGridClass} pb-2 mb-1.5 border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-400 dark:text-slate-500 select-none`}
              >
                <div>{t.colDate}</div>
                <div className="text-right whitespace-nowrap">{t.colCalc}</div>
                <div className="text-right whitespace-nowrap">{t.colBricks}</div>
                <div className="text-right whitespace-nowrap">{t.colAmount}</div>
              </div>

              <div className="py-1">
                {filteredEntries.map((entry) => {
                  const dateShort = formatSheetDateParts(entry.sheetDate, lang).shortText;
                  return (
                    <div
                      key={entry.id}
                      className={`${rowGridClass} min-h-[38px] py-1 px-2 -mx-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors`}
                    >
                      <button
                        type="button"
                        onClick={() => onOpenSheet(entry.sheetId)}
                        title={t.openFullSheet}
                        className="text-left text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200 hover:text-slate-950 dark:hover:text-white hover:underline truncate cursor-pointer"
                      >
                        {dateShort}
                      </button>

                      <div className="font-mono tabular-nums text-sm text-slate-600 dark:text-slate-400 text-right whitespace-nowrap">
                        <span>{formatCleanNumber(entry.qty1)}</span>
                        <span className="mx-0.5 sm:mx-1 text-slate-400 dark:text-slate-500">×</span>
                        <span>{formatCleanNumber(entry.qty2)}</span>
                        <span className="ml-0.5 sm:ml-1 text-slate-400 dark:text-slate-500">=</span>
                      </div>

                      <div className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100 text-right whitespace-nowrap">
                        {formatCleanNumber(entry.totalBricks)}
                      </div>

                      <div className="font-mono tabular-nums text-sm font-semibold text-emerald-800 dark:text-emerald-400 text-right whitespace-nowrap">
                        <span className="text-slate-400 dark:text-slate-500 font-normal mr-1">=</span>
                        <span>{formatCleanNumber(entry.totalAmount)}</span>
                        <span className="hidden sm:inline font-sans text-xs font-normal text-slate-500 dark:text-slate-400 ml-1">
                          {t.currencyUnit}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-2.5 pt-3 pb-2 border-t-2 border-slate-900 dark:border-slate-600 border-b-4 border-double border-b-slate-300 dark:border-b-slate-700">
                <div className={rowGridClass}>
                  <div className="col-span-2 flex flex-col">
                    <span className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                      {t.grandTotal} ({periodLabel})
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {t.entriesCount(filteredEntries.length)}
                    </span>
                  </div>

                  <div className="text-right">
                    <div className="font-mono tabular-nums text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {formatCleanNumber(visibleBricks)}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {t.totalBricksLabel}
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="font-mono tabular-nums text-base sm:text-lg font-bold text-emerald-800 dark:text-emerald-400 whitespace-nowrap">
                      <span className="text-slate-400 dark:text-slate-500 font-normal mr-1">=</span>
                      <span>{formatCleanNumber(visibleAmount)}</span>
                      <span className="font-sans text-xs font-semibold text-emerald-800/80 dark:text-emerald-400/80 ml-1">
                        {t.currencyUnit}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {t.totalAmountLabel}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
