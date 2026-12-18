import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  Download,
  Eye,
  FileText,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import type { TranslationStrings } from '../i18n/translations';
import type {
  AdminAccountDoc,
  Language,
  LedgerEntry,
  TallySheetDoc,
  UserAccountDoc,
  WorkerProfileDoc,
} from '../types/ledger';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  fetchAdminGlobalSnapshot,
  grantAdminAccess,
  revokeAdminAccess,
} from '../services/firestoreLedger';
import {
  buildAllSheetsCsvContent,
  calculateAmount,
  calculateBricks,
  formatCleanNumber,
  formatMonthKeyLabel,
  formatSheetDateParts,
  toCalculatedEntries,
} from '../utils/ledger';
import { generateAdminOverviewPdfReport } from '../utils/pdfReport';

interface AdminPanelViewProps {
  user: User | null;
  isAdmin: boolean;
  offlineMode: boolean;
  lang: Language;
  localSheets: TallySheetDoc[];
  localWorkers: WorkerProfileDoc[];
  localEntries: LedgerEntry[];
  onOpenLocalSheet: (sheetId: string) => void;
  t: TranslationStrings;
}

type AdminSectionTab = 'sheets' | 'users' | 'workers' | 'entries' | 'access';

export const AdminPanelView: React.FC<AdminPanelViewProps> = ({
  user,
  isAdmin,
  offlineMode,
  lang,
  localSheets,
  localWorkers,
  localEntries,
  onOpenLocalSheet,
  t,
}) => {
  const [section, setSection] = useState<AdminSectionTab>('sheets');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [globalUsers, setGlobalUsers] = useState<UserAccountDoc[]>([]);
  const [globalSheets, setGlobalSheets] = useState<TallySheetDoc[]>([]);
  const [globalWorkers, setGlobalWorkers] = useState<WorkerProfileDoc[]>([]);
  const [globalEntries, setGlobalEntries] = useState<LedgerEntry[]>([]);
  const [admins, setAdmins] = useState<AdminAccountDoc[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const [ownerFilter, setOwnerFilter] = useState<string>('all');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [inspectedSheet, setInspectedSheet] = useState<TallySheetDoc | null>(null);
  const [entryLimit, setEntryLimit] = useState(80);
  const [exportingPdf, setExportingPdf] = useState(false);

  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [adminActionMsg, setAdminActionMsg] = useState<string | null>(null);
  const [savingAdmin, setSavingAdmin] = useState(false);

  const loadGlobalData = useCallback(async () => {
    if (!user || !isAdmin) return;
    setLoading(true);
    setLoadError(null);
    try {
      const snap = await fetchAdminGlobalSnapshot();
      setGlobalUsers(snap.users);
      setGlobalSheets(snap.sheets);
      setGlobalWorkers(snap.workers);
      setGlobalEntries(snap.entries);
      setAdmins(snap.admins);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [user, isAdmin]);

  useEffect(() => {
    if (user && isAdmin) {
      void loadGlobalData();
    }
  }, [user, isAdmin, loadGlobalData]);

  const effectiveUsers = useMemo<UserAccountDoc[]>(() => {
    if (user && isAdmin) return globalUsers;
    if (user) {
      return [
        {
          uid: user.uid,
          email: user.email || '',
          displayName: user.displayName || user.email || 'User',
          photoURL: user.photoURL || undefined,
          defaultRate: 350,
          createdAtMs: Date.now(),
          updatedAtMs: Date.now(),
        },
      ];
    }
    return [
      {
        uid: 'offline_local',
        email: lang === 'bn' ? 'লোকাল ডিভাইস' : 'Local Device',
        displayName: t.offlineModeBadge,
        defaultRate: 350,
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      },
    ];
  }, [user, isAdmin, globalUsers, lang, t.offlineModeBadge]);

  const effectiveSheets = user && isAdmin ? globalSheets : localSheets;
  const effectiveWorkers = user && isAdmin ? globalWorkers : localWorkers;
  const effectiveEntries = user && isAdmin ? globalEntries : localEntries;

  const ownerLabelByUid = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of effectiveUsers) {
      map.set(u.uid, u.email || u.displayName || u.uid.slice(0, 10));
    }
    return map;
  }, [effectiveUsers]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const s of effectiveSheets) {
      if (s.sheetDate.length >= 7) set.add(s.sheetDate.slice(0, 7));
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [effectiveSheets]);

  const filteredSheets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return effectiveSheets.filter((s) => {
      if (ownerFilter !== 'all' && s.ownerId !== ownerFilter) return false;
      if (monthFilter !== 'all' && !s.sheetDate.startsWith(monthFilter)) return false;
      if (!q) return true;
      const ownerLabel = (ownerLabelByUid.get(s.ownerId) || '').toLowerCase();
      return (
        s.title.toLowerCase().includes(q) ||
        s.sheetDate.includes(q) ||
        ownerLabel.includes(q) ||
        s.ownerId.toLowerCase().includes(q)
      );
    });
  }, [effectiveSheets, ownerFilter, monthFilter, searchQuery, ownerLabelByUid]);

  const filteredWorkers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return effectiveWorkers.filter((w) => {
      if (ownerFilter !== 'all' && w.ownerId !== ownerFilter) return false;
      if (!q) return true;
      const ownerLabel = (ownerLabelByUid.get(w.ownerId) || '').toLowerCase();
      return (
        w.name.toLowerCase().includes(q) ||
        w.phone.toLowerCase().includes(q) ||
        w.address.toLowerCase().includes(q) ||
        ownerLabel.includes(q)
      );
    });
  }, [effectiveWorkers, ownerFilter, searchQuery, ownerLabelByUid]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return effectiveEntries.filter((e) => {
      if (ownerFilter !== 'all' && e.ownerId !== ownerFilter) return false;
      if (monthFilter !== 'all' && !e.sheetDate.startsWith(monthFilter)) return false;
      if (!q) return true;
      const ownerLabel = (ownerLabelByUid.get(e.ownerId) || '').toLowerCase();
      return (
        e.name.toLowerCase().includes(q) ||
        e.sheetDate.includes(q) ||
        ownerLabel.includes(q)
      );
    });
  }, [effectiveEntries, ownerFilter, monthFilter, searchQuery, ownerLabelByUid]);

  const kpiStats = useMemo(() => {
    let bricks = 0;
    let amount = 0;
    for (const s of filteredSheets) {
      bricks += s.totalBricks;
      amount += s.totalAmount;
    }
    return {
      accounts: effectiveUsers.length,
      sheets: filteredSheets.length,
      entries: filteredEntries.length,
      bricks: Math.round(bricks * 1000) / 1000,
      amount: Math.round(amount * 100) / 100,
    };
  }, [effectiveUsers.length, filteredSheets, filteredEntries.length]);

  const inspectedSheetEntries = useMemo(() => {
    if (!inspectedSheet) return [];
    const rows = effectiveEntries.filter((e) => e.sheetId === inspectedSheet.id);
    return toCalculatedEntries(rows, inspectedSheet.ratePerThousand);
  }, [inspectedSheet, effectiveEntries]);

  const handleExportCsv = () => {
    if (filteredSheets.length === 0) return;
    const csv = buildAllSheetsCsvContent(filteredSheets, lang);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `admin-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportPdf = async () => {
    if (filteredSheets.length === 0 || exportingPdf) return;
    setExportingPdf(true);
    try {
      const res = await generateAdminOverviewPdfReport({
        title: t.adminPanelTitle,
        subtitle:
          monthFilter === 'all'
            ? lang === 'bn'
              ? 'সকল সংরক্ষিত শিট ও হিসাব'
              : 'All Saved Sheets & Accounts'
            : formatMonthKeyLabel(monthFilter, lang),
        lang,
        stats: kpiStats,
        sheets: filteredSheets,
        ownerLabelByUid,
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

  const handleGrantAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isAdmin || !newAdminUid.trim()) return;
    setSavingAdmin(true);
    setAdminActionMsg(null);
    try {
      await grantAdminAccess({
        targetUid: newAdminUid.trim(),
        addedByUid: user.uid,
        email: newAdminEmail.trim() || undefined,
      });
      setNewAdminUid('');
      setNewAdminEmail('');
      setAdminActionMsg(lang === 'bn' ? 'নতুন অ্যাডমিন যোগ হয়েছে।' : 'Admin added.');
      await loadGlobalData();
    } catch (err) {
      setAdminActionMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingAdmin(false);
    }
  };

  const handleRevokeAdmin = async (uidToRemove: string) => {
    if (!user || !isAdmin) return;
    setAdminActionMsg(null);
    try {
      await revokeAdminAccess(uidToRemove);
      await loadGlobalData();
    } catch (err) {
      setAdminActionMsg(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="space-y-4">
      {/* Header & Exports */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 transition-colors">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {t.adminPanelTitle}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {user && isAdmin
                  ? lang === 'bn'
                    ? `অ্যাডমিন ভেরিফাইড: ${user.email}`
                    : `Admin verified: ${user.email}`
                  : offlineMode
                    ? lang === 'bn'
                      ? 'অফলাইন মোড (নিজস্ব ডিভাইসের সব ডেটা দেখাচ্ছে)'
                      : 'Offline mode (showing local device data)'
                    : lang === 'bn'
                      ? `নিজস্ব অ্যাকাউন্ট ডেটা (${user?.email || ''})`
                      : `Personal account overview (${user?.email || ''})`}
              </p>
            </div>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2">
            {user && isAdmin && (
              <button
                type="button"
                onClick={() => void loadGlobalData()}
                disabled={loading}
                className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{lang === 'bn' ? 'রিফ্রেশ' : 'Refresh'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredSheets.length === 0}
              className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.exportCsv}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleExportPdf()}
              disabled={filteredSheets.length === 0 || exportingPdf}
              className="h-9 px-3 rounded-lg bg-slate-900 dark:bg-emerald-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-emerald-500 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.exportPdf}</span>
            </button>
          </div>
        </div>

        {!isAdmin && (
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
            {lang === 'bn'
              ? `সকল ইউজারের গ্লোবাল ডাটাবেজ দেখতে ${BOOTSTRAPPED_ADMIN_EMAIL} গুগল অ্যাকাউন্ট দিয়ে লগইন করুন। বর্তমানে আপনার নিজস্ব সংরক্ষিত ডেটা দেখানো হচ্ছে।`
              : `Sign in with ${BOOTSTRAPPED_ADMIN_EMAIL} to inspect all users' cloud data. Showing your own saved data below.`}
          </div>
        )}

        {loadError && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300"
          >
            {loadError}
          </div>
        )}

        {/* 4 KPI Summary Metrics */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'bn' ? 'অ্যাকাউন্ট' : 'Accounts'}
            </div>
            <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {kpiStats.accounts}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'bn' ? 'মোট শিট' : 'Total Sheets'}
            </div>
            <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {kpiStats.sheets}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {t.totalBricksLabel}
            </div>
            <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {formatCleanNumber(kpiStats.bricks)}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {t.totalAmountLabel}
            </div>
            <div className="text-lg font-bold font-mono tabular-nums text-emerald-800 dark:text-emerald-400 mt-0.5">
              {formatCleanNumber(kpiStats.amount)} {t.currencyUnit}
            </div>
          </div>
        </div>
      </section>

      {/* Filter Bar & Sub-Navigation */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3 transition-colors">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                lang === 'bn'
                  ? 'নাম, শিট, ইমেইল বা তারিখ খুঁজুন...'
                  : 'Search name, sheet, email...'
              }
              className="w-full h-9 pl-8 pr-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-slate-900 dark:focus:border-emerald-500"
            />
          </div>

          <select
            value={ownerFilter}
            onChange={(e) => setOwnerFilter(e.target.value)}
            aria-label={lang === 'bn' ? 'ইউজার ফিল্টার' : 'Filter by user'}
            className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-slate-900 dark:focus:border-emerald-500 cursor-pointer"
          >
            <option value="all">
              {lang === 'bn' ? 'সকল অ্যাকাউন্ট' : 'All Accounts'} ({effectiveUsers.length})
            </option>
            {effectiveUsers.map((u) => (
              <option key={u.uid} value={u.uid}>
                {u.email || u.displayName}
              </option>
            ))}
          </select>

          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            aria-label={t.selectMonthLabel}
            className="h-9 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:border-slate-900 dark:focus:border-emerald-500 cursor-pointer"
          >
            <option value="all">{lang === 'bn' ? 'সকল মাস' : 'All Months'}</option>
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                {formatMonthKeyLabel(m, lang)}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {(
            [
              {
                id: 'sheets',
                label:
                  lang === 'bn'
                    ? `শিটসমূহ (${filteredSheets.length})`
                    : `Sheets (${filteredSheets.length})`,
              },
              {
                id: 'users',
                label:
                  lang === 'bn'
                    ? `ইউজার (${effectiveUsers.length})`
                    : `Users (${effectiveUsers.length})`,
              },
              {
                id: 'workers',
                label:
                  lang === 'bn'
                    ? `প্রোফাইল (${filteredWorkers.length})`
                    : `Profiles (${filteredWorkers.length})`,
              },
              {
                id: 'entries',
                label:
                  lang === 'bn'
                    ? `এন্ট্রি (${filteredEntries.length})`
                    : `Entries (${filteredEntries.length})`,
              },
              ...(user
                ? [
                    {
                      id: 'access' as const,
                      label: lang === 'bn' ? 'লগইন ও অ্যাডমিন' : 'Auth & Admins',
                    },
                  ]
                : []),
            ] as Array<{ id: AdminSectionTab; label: string }>
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`h-8 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                section === tab.id
                  ? 'bg-slate-900 dark:bg-emerald-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {/* Section Content */}
      {section === 'sheets' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden transition-colors">
          {filteredSheets.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              {t.noSheetsYet}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredSheets.map((s) => {
                const dateInfo = formatSheetDateParts(s.sheetDate, lang);
                const ownerLabel = ownerLabelByUid.get(s.ownerId) || s.ownerId.slice(0, 12);
                return (
                  <div
                    key={s.id}
                    className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {s.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2">
                        <span>{dateInfo.fullText}</span>
                        <span aria-hidden="true">·</span>
                        <span className="truncate max-w-[220px]">{ownerLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{t.entriesCount(s.entryCount)}</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                      <div className="text-right">
                        <div className="text-xs font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                          {formatCleanNumber(s.totalBricks)} {t.bricksUnit}
                        </div>
                        <div className="text-sm font-mono tabular-nums font-bold text-emerald-800 dark:text-emerald-400">
                          = {formatCleanNumber(s.totalAmount)} {t.currencyUnit}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setInspectedSheet(s)}
                          className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{lang === 'bn' ? 'দেখুন' : 'Inspect'}</span>
                        </button>
                        {(!user || s.ownerId === user.uid) && (
                          <button
                            type="button"
                            onClick={() => onOpenLocalSheet(s.id)}
                            className="h-8 px-2.5 rounded-lg bg-slate-900 dark:bg-emerald-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-emerald-500 cursor-pointer"
                          >
                            {lang === 'bn' ? 'খুলুন' : 'Open'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {section === 'users' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden transition-colors">
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {effectiveUsers.map((u) => {
              const userSheetsCount = effectiveSheets.filter((s) => s.ownerId === u.uid).length;
              const isUserAdmin =
                u.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL ||
                admins.some((a) => a.uid === u.uid);
              return (
                <div
                  key={u.uid}
                  className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {u.photoURL && (
                      <img
                        src={u.photoURL}
                        alt={u.displayName || 'User'}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {u.displayName || 'Google User'}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {u.email} {isUserAdmin ? '· Admin' : ''}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 dark:text-slate-500 truncate">
                        UID: {u.uid}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                      {t.sheetsCount(userSheetsCount)}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                      {t.rateMeta(formatCleanNumber(u.defaultRate))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {section === 'workers' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden transition-colors">
          {filteredWorkers.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              {t.noWorkersYet}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredWorkers.map((w) => (
                <div
                  key={w.id}
                  className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {w.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-3 mt-0.5">
                      {w.phone && <span className="font-mono">{w.phone}</span>}
                      {w.address && <span>{w.address}</span>}
                      {w.roleNote && <span>{w.roleNote}</span>}
                    </div>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 sm:text-right shrink-0">
                    <div>
                      {t.lastWorkedLabel}: {formatSheetDateParts(w.lastSheetDate, lang).shortText}
                    </div>
                    <div className="text-[11px] truncate max-w-[200px]">
                      {ownerLabelByUid.get(w.ownerId) || w.ownerId.slice(0, 12)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {section === 'entries' && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden transition-colors">
          {filteredEntries.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              {t.noMatchTitle}
            </div>
          ) : (
            <>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredEntries.slice(0, entryLimit).map((e) => {
                  const bricks = calculateBricks(e.qty1, e.qty2);
                  const amt = calculateAmount(bricks, e.ratePerThousand);
                  return (
                    <div
                      key={e.id}
                      className="px-4 sm:px-5 py-2.5 grid grid-cols-[minmax(90px,1.2fr)_auto_minmax(85px,auto)] items-center gap-3 text-xs sm:text-sm"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {e.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {e.sheetDate} · {ownerLabelByUid.get(e.ownerId) || e.ownerId.slice(0, 10)}
                        </div>
                      </div>

                      <div className="font-mono tabular-nums text-slate-600 dark:text-slate-400 text-right whitespace-nowrap">
                        {formatCleanNumber(e.qty1)} × {formatCleanNumber(e.qty2)} ={' '}
                        <strong className="text-slate-900 dark:text-slate-100">
                          {formatCleanNumber(bricks)}
                        </strong>
                      </div>

                      <div className="font-mono tabular-nums font-semibold text-emerald-800 dark:text-emerald-400 text-right whitespace-nowrap">
                        = {formatCleanNumber(amt)} {t.currencyShort}
                      </div>
                    </div>
                  );
                })}
              </div>

              {filteredEntries.length > entryLimit && (
                <div className="p-3 text-center border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setEntryLimit((prev) => prev + 100)}
                    className="h-9 px-4 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {lang === 'bn'
                      ? `আরও দেখুন (${filteredEntries.length - entryLimit})`
                      : `Show more (${filteredEntries.length - entryLimit})`}
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {section === 'access' && user && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 transition-colors">
          <div className="space-y-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {lang === 'bn' ? 'Google লগইন যাচাইকরণ (Auth Audit)' : 'Google Login Verification'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500 dark:text-slate-400">Email</div>
                <div className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5 break-all">
                  {user.email}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500 dark:text-slate-400">Email Verified & Provider</div>
                <div className="font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5 inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {user.emailVerified ? 'Verified' : 'Unverified'} ·{' '}
                    {user.providerData[0]?.providerId || 'google.com'}
                  </span>
                </div>
              </div>
              <div className="sm:col-span-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="text-slate-500 dark:text-slate-400">Firebase UID</div>
                <div className="font-mono text-slate-900 dark:text-slate-100 mt-0.5 break-all">
                  {user.uid}
                </div>
              </div>
            </div>
          </div>

          {isAdmin && (
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {lang === 'bn' ? 'অ্যাডমিন অ্যাক্সেস ম্যানেজার' : 'Co-Admin Access Manager'}
              </h3>

              <form onSubmit={(e) => void handleGrantAdmin(e)} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={newAdminUid}
                  onChange={(e) => setNewAdminUid(e.target.value)}
                  placeholder="Target Firebase UID"
                  className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
                <input
                  type="email"
                  value={newAdminEmail}
                  onChange={(e) => setNewAdminEmail(e.target.value)}
                  placeholder="Email (optional)"
                  className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  disabled={savingAdmin}
                  className="h-9 px-3 rounded-lg bg-slate-900 dark:bg-emerald-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-emerald-500 disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{lang === 'bn' ? 'অ্যাডমিন যোগ করুন' : 'Add Admin'}</span>
                </button>
              </form>

              {adminActionMsg && (
                <p className="text-xs text-emerald-700 dark:text-emerald-400">{adminActionMsg}</p>
              )}

              {admins.length > 0 && (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  {admins.map((a) => (
                    <div
                      key={a.uid}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-slate-900 dark:text-slate-100 truncate">
                          {a.uid}
                        </div>
                        {a.email && (
                          <div className="text-slate-500 dark:text-slate-400 truncate">
                            {a.email}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleRevokeAdmin(a.uid)}
                        className="p-1.5 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
                        aria-label="Remove admin"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Sheet Row Inspector Modal */}
      {inspectedSheet && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                  {inspectedSheet.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {formatSheetDateParts(inspectedSheet.sheetDate, lang).fullText} ·{' '}
                  {ownerLabelByUid.get(inspectedSheet.ownerId) || inspectedSheet.ownerId}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedSheet(null)}
                aria-label={t.cancel}
                className="w-8 h-8 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 inline-flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-3 divide-y divide-slate-100 dark:divide-slate-800">
              {inspectedSheetEntries.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  {t.emptyTitle}
                </div>
              ) : (
                inspectedSheetEntries.map((row) => (
                  <div
                    key={row.id}
                    className="py-2.5 grid grid-cols-[minmax(90px,1.4fr)_auto_minmax(84px,auto)] items-center gap-3 text-sm"
                  >
                    <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {row.name}
                    </div>
                    <div className="font-mono tabular-nums text-slate-600 dark:text-slate-400 text-right whitespace-nowrap">
                      {formatCleanNumber(row.qty1)} × {formatCleanNumber(row.qty2)} ={' '}
                      <strong className="text-slate-900 dark:text-slate-100">
                        {formatCleanNumber(row.totalBricks)}
                      </strong>
                    </div>
                    <div className="font-mono tabular-nums font-semibold text-emerald-800 dark:text-emerald-400 text-right whitespace-nowrap">
                      = {formatCleanNumber(row.totalAmount)} {t.currencyShort}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-between text-sm font-bold">
              <span>{t.grandTotal}</span>
              <span className="font-mono tabular-nums text-emerald-800 dark:text-emerald-400">
                {formatCleanNumber(inspectedSheet.totalBricks)} {t.bricksUnit} · ={' '}
                {formatCleanNumber(inspectedSheet.totalAmount)} {t.currencyUnit}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
