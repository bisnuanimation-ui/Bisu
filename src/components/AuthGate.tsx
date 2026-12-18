import React, { useState } from 'react';
import { Moon, Sun, WifiOff } from 'lucide-react';
import {
  formatGoogleAuthError,
  isEmbeddedWebView,
  signInWithGoogle,
} from '../firebase';
import type { TranslationStrings } from '../i18n/translations';
import type { Language, ThemeMode } from '../types/ledger';
import { BrandMark } from './BrandMark';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthGateProps {
  lang: Language;
  theme: ThemeMode;
  onLangChange: (lang: Language) => void;
  onThemeChange: (theme: ThemeMode) => void;
  onEnterOfflineMode: () => void;
  t: TranslationStrings;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  lang,
  theme,
  onLangChange,
  onThemeChange,
  onEnterOfflineMode,
  t,
}) => {
  const [signingIn, setSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const inWebView = isEmbeddedWebView();

  const handleGoogleLogin = async () => {
    setSigningIn(true);
    setErrorMsg(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMsg(formatGoogleAuthError(err, lang));
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6F8] dark:bg-slate-950 flex flex-col transition-colors">
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 shrink-0">
            <BrandMark size="sm" alt={t.brandTitle} />
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
              {t.brandTitle}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onThemeChange(theme === 'dark' ? 'light' : 'dark')}
              aria-label={t.themeLabel}
              className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center justify-center transition-colors cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            <div
              role="group"
              aria-label="Language"
              className="inline-flex items-center p-0.5 bg-slate-200/80 dark:bg-slate-800 rounded-md shrink-0"
            >
              <button
                type="button"
                onClick={() => onLangChange('bn')}
                aria-pressed={lang === 'bn'}
                className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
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
                className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                  lang === 'en'
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                English
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-7 sm:p-8 space-y-4">
          <div className="flex items-start gap-3.5">
            <BrandMark size="lg" alt={t.brandTitle} />
            <div className="min-w-0">
              <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 text-balance">
                {t.signInTitle}
              </h1>
            </div>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            {t.signInSubtitle}
          </p>

          {inWebView && (
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
              {lang === 'bn'
                ? 'APK / WebView অ্যাপের ভেতরে Google নিরাপত্তার কারণে OAuth লগইন ব্লক থাকে। এই অ্যাপে সম্পূর্ণ হিসাব করতে নিচের অফলাইন বাটনে চাপুন, অথবা Google Sync-এর জন্য Chrome ব্রাউজার থেকে অ্যাপটি চালান।'
                : 'Google blocks OAuth sign-in inside APK / embedded WebViews. Tap "Use Offline" below to use the full ledger on your phone, or open the web app in Chrome for Google Sync.'}
            </div>
          )}

          {!inWebView && (
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={signingIn}
              className="w-full h-11 px-5 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-sm font-semibold hover:bg-slate-800 dark:hover:bg-emerald-500 disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-3 cursor-pointer"
            >
              <svg
                className="w-4 h-4 shrink-0"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  fill="#EA4335"
                  d="M12 5.04c1.64 0 3.12.56 4.28 1.66l3.2-3.2C17.53 1.7 14.96.6 12 .6 7.31.6 3.26 3.29 1.32 7.21l3.73 2.9C5.93 7.12 8.71 5.04 12 5.04z"
                />
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58l3.71 2.88c2.17-2 3.71-4.95 3.71-8.7z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.05 14.89c-.24-.7-.38-1.45-.38-2.22s.14-1.52.38-2.22L1.32 7.55C.48 9.21 0 11.06 0 13s.48 3.79 1.32 5.45l3.73-2.9z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.71-2.88c-1.08.72-2.45 1.16-4.22 1.16-3.29 0-6.07-2.08-6.95-5.07l-3.73 2.9C3.26 21.11 7.31 24 12 24z"
                />
              </svg>
              <span>{signingIn ? t.signingIn : t.signInButton}</span>
            </button>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300 leading-relaxed break-words"
            >
              <strong>{t.authErrorPrefix}</strong> {errorMsg}
            </div>
          )}

          {/* Offline Mode Entry for APK / No-Internet usage */}
          <div className={inWebView ? 'space-y-2' : 'pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2'}>
            <button
              type="button"
              onClick={onEnterOfflineMode}
              className={`w-full min-h-[44px] px-4 rounded-xl text-xs font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer ${
                inWebView
                  ? 'bg-slate-900 dark:bg-emerald-600 text-white hover:bg-slate-800 dark:hover:bg-emerald-500'
                  : 'border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
            >
              <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t.useOfflineModeButton}</span>
            </button>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center">
              {t.offlineModeSubtitle}
            </p>
          </div>

          <PWAInstallButton lang={lang} fullWidth />
        </div>
      </main>
    </div>
  );
};
