import React, { useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Download,
  FileUp,
  HardDriveDownload,
  LogIn,
  LogOut,
  Moon,
  Printer,
  Sun,
  WifiOff,
} from 'lucide-react';
import { isEmbeddedWebView } from '../firebase';
import type { TranslationStrings } from '../i18n/translations';
import type {
  Language,
  LedgerEntry,
  TallySheetDoc,
  ThemeMode,
  WorkerProfileDoc,
} from '../types/ledger';
import type { OfflineWorkspaceData } from '../services/localOfflineLedger';
import { buildAllSheetsCsvContent } from '../utils/ledger';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  user: User | null;
  isAdmin?: boolean;
  offlineMode: boolean;
  lang: Language;
  theme: ThemeMode;
  sheets: TallySheetDoc[];
  workers: WorkerProfileDoc[];
  entries: LedgerEntry[];
  onLangChange: (lang: Language) => void;
  onThemeChange: (theme: ThemeMode) => void;
  onSignOut: () => void;
  onSwitchToGoogle: () => void;
  onRestoreBackup: (data: OfflineWorkspaceData) => Promise<void>;
  t: TranslationStrings;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  isAdmin = false,
  offlineMode,
  lang,
  theme,
  sheets,
  workers,
  entries,
  onLangChange,
  onThemeChange,
  onSignOut,
  onSwitchToGoogle,
  onRestoreBackup,
  t,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);

  const handleDownloadAll = () => {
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

  const handleExportJsonBackup = () => {
    if (sheets.length === 0 && workers.length === 0 && entries.length === 0) return;
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      sheets,
      workers,
      entries,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `brick-kiln-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleBackupFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<OfflineWorkspaceData>;
      const validSheets = Array.isArray(parsed.sheets) ? parsed.sheets : [];
      const validWorkers = Array.isArray(parsed.workers) ? parsed.workers : [];
      const validEntries = Array.isArray(parsed.entries) ? parsed.entries : [];
      if (validSheets.length === 0 && validWorkers.length === 0 && validEntries.length === 0) {
        setBackupNotice(
          lang === 'bn' ? 'ফাইলটিতে কোনো শিট বা হিসাব পাওয়া যায়নি।' : 'No ledger data found in file.'
        );
        return;
      }
      await onRestoreBackup({
        sheets: validSheets,
        workers: validWorkers,
        entries: validEntries,
      });
      setBackupNotice(
        lang === 'bn'
          ? `${validSheets.length}টি শিট সফলভাবে লোড হয়েছে।`
          : `Restored ${validSheets.length} sheets.`
      );
    } catch {
      setBackupNotice(
        lang === 'bn' ? 'সঠিক ব্যাকআপ JSON ফাইল বাছাই করুন।' : 'Invalid JSON backup file.'
      );
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 transition-colors">
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
          {t.settingsTitle}
        </h2>

        {/* Language Selection */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
          <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
            {t.languageLabel}
          </span>
          <div
            role="group"
            aria-label={t.languageLabel}
            className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-xl shrink-0"
          >
            <button
              type="button"
              onClick={() => onLangChange('bn')}
              aria-pressed={lang === 'bn'}
              className={`min-h-[40px] px-4 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                lang === 'bn'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              বাংলা
            </button>
            <button
              type="button"
              onClick={() => onLangChange('en')}
              aria-pressed={lang === 'en'}
              className={`min-h-[40px] px-4 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                lang === 'en'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              English
            </button>
          </div>
        </div>

        {/* Night / Light Mode Selection */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
          <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
            {t.themeLabel}
          </span>
          <div
            role="group"
            aria-label={t.themeLabel}
            className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-xl shrink-0"
          >
            <button
              type="button"
              onClick={() => onThemeChange('light')}
              aria-pressed={theme === 'light'}
              className={`min-h-[40px] px-3.5 text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                theme === 'light'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Sun className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.themeLight}</span>
            </button>
            <button
              type="button"
              onClick={() => onThemeChange('dark')}
              aria-pressed={theme === 'dark'}
              className={`min-h-[40px] px-3.5 text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 cursor-pointer ${
                theme === 'dark'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <Moon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.themeDark}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Print, Export, Backup & PWA Install Tools */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3 transition-colors">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {t.toolsLabel}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            <span>{t.printCurrentView}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadAll}
            disabled={sheets.length === 0}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>{t.downloadAllCsv}</span>
          </button>

          <button
            type="button"
            onClick={handleExportJsonBackup}
            disabled={sheets.length === 0 && workers.length === 0}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <HardDriveDownload className="w-4 h-4" aria-hidden="true" />
            <span>{lang === 'bn' ? 'ব্যাকআপ সেভ (JSON)' : 'Save Backup (JSON)'}</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <FileUp className="w-4 h-4" aria-hidden="true" />
            <span>{lang === 'bn' ? 'ব্যাকআপ লোড (JSON)' : 'Restore Backup'}</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleBackupFileSelected(e)}
            className="hidden"
          />
        </div>

        {backupNotice && (
          <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
            {backupNotice}
          </p>
        )}

        <PWAInstallButton lang={lang} fullWidth />
      </div>

      {/* Account / Offline Mode */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4 transition-colors">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {t.accountLabel}
        </h3>

        {user ? (
          <>
            <div className="flex items-center gap-3">
              {user.photoURL && (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'User'}
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                />
              )}
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {user.displayName || 'Google User'}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {user.email}
                </div>
                <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {isAdmin
                    ? lang === 'bn'
                      ? 'Google ভেরিফাইড · অ্যাডমিন অ্যাকাউন্ট'
                      : 'Google Verified · Admin Account'
                    : lang === 'bn'
                      ? 'Google ভেরিফাইড ক্লাউড সিঙ্ক'
                      : 'Google Verified Cloud Sync'}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onSignOut}
              className="w-full min-h-[44px] px-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/50 dark:bg-red-950/40 text-xs font-semibold text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/70 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>{t.signOut}</span>
            </button>
          </>
        ) : offlineMode ? (
          <div className="space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                <WifiOff className="w-4 h-4 text-slate-600 dark:text-slate-300" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {t.offlineModeBadge}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                  {t.offlineAccountNote}
                </p>
              </div>
            </div>

            {isEmbeddedWebView() ? (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                {lang === 'bn'
                  ? 'APK অ্যাপের ভেতরে Google OAuth ব্লক থাকে বলে অফলাইন স্টোরেজ সক্রিয় আছে। Google ক্লাউড সিঙ্ক করতে Chrome ব্রাউজার থেকে অ্যাপটি খুলুন।'
                  : 'Google OAuth is blocked inside APK WebViews, so offline device storage is active. Open the web app in Chrome to sync with Google.'}
              </div>
            ) : (
              <button
                type="button"
                onClick={onSwitchToGoogle}
                className="w-full min-h-[44px] px-4 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-emerald-500 inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogIn className="w-4 h-4" aria-hidden="true" />
                <span>{t.switchToGoogleSync}</span>
              </button>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
};
