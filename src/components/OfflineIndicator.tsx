import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import type { Language } from '../types/ledger';

interface OfflineIndicatorProps {
  lang: Language;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ lang }) => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="no-print bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/70 rounded-2xl px-4 py-2.5 flex items-center gap-2 text-xs font-medium text-amber-900 dark:text-amber-200"
    >
      <WifiOff className="w-4 h-4 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
      <span>
        {lang === 'bn'
          ? 'অফলাইন মোড চালু আছে — সব হিসাব ফোনে সেভ হচ্ছে, ইন্টারনেট পেলে অটো সিঙ্ক হবে।'
          : 'Offline mode active — entries are saved locally and sync automatically when online.'}
      </span>
    </div>
  );
};
