import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { Language } from '../types/ledger';

interface PWAInstallButtonProps {
  lang: Language;
  fullWidth?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  lang,
  fullWidth = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`${
          fullWidth ? 'w-full' : ''
        } min-h-[44px] px-4 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 transition-colors inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer`}
      >
        <Download className="w-4 h-4" aria-hidden="true" />
        <span>
          {lang === 'bn' ? 'অ্যাপ ইনস্টল করুন (অফলাইন)' : 'Install App (Offline)'}
        </span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`${
            fullWidth ? 'w-full' : ''
          } min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer`}
        >
          <Smartphone className="w-4 h-4" aria-hidden="true" />
          <span>{lang === 'bn' ? 'আইফোনে ইনস্টল' : 'Install on iOS'}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {lang === 'bn' ? 'আইফোন / আইপ্যাডে ইনস্টল' : 'Install on iPhone / iPad'}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close"
                  className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {lang === 'bn' ? (
                  <>
                    ১. সাফারির নিচের <strong>Share</strong> বাটনে ট্যাপ করুন।
                    <br />
                    ২. <strong>Add to Home Screen</strong> নির্বাচন করুন।
                    <br />
                    ৩. এরপর ইন্টারনেট ছাড়াই অ্যাপটি ব্যবহার করতে পারবেন।
                  </>
                ) : (
                  <>
                    1. Tap the <strong>Share</strong> icon in Safari.
                    <br />
                    2. Tap <strong>Add to Home Screen</strong>.
                    <br />
                    3. Launch anytime offline.
                  </>
                )}
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full min-h-[42px] rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
              >
                OK
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
