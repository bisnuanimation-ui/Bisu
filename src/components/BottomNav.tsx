import React from 'react';
import { CalendarDays, ClipboardList, Settings, ShieldCheck, Users } from 'lucide-react';
import type { TranslationStrings } from '../i18n/translations';
import type { WorkspaceTab } from '../types/ledger';

interface BottomNavProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  t: TranslationStrings;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  onSelectTab,
  t,
}) => {
  const items: Array<{
    id: WorkspaceTab;
    label: string;
    Icon: React.FC<{ className?: string; strokeWidth?: number }>;
  }> = [
    { id: 'chart', label: t.navDailyChart, Icon: ClipboardList },
    { id: 'sheets', label: t.navSheets, Icon: CalendarDays },
    { id: 'profiles', label: t.navProfiles, Icon: Users },
    { id: 'admin', label: t.navAdmin, Icon: ShieldCheck },
    { id: 'settings', label: t.navSettings, Icon: Settings },
  ];

  return (
    <nav
      aria-label="App Navigation"
      className="no-print fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 transition-colors"
    >
      <div className="max-w-3xl mx-auto grid grid-cols-5 items-center h-16 px-0.5">
        {items.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`min-h-[48px] px-0.5 flex flex-col items-center justify-center rounded-lg transition-colors cursor-pointer ${
                isActive
                  ? 'text-slate-950 dark:text-emerald-400 font-semibold'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 font-medium'
              }`}
            >
              <Icon
                className="w-[20px] h-[20px]"
                strokeWidth={isActive ? 2.3 : 1.75}
                aria-hidden="true"
              />
              <span className="text-[10px] sm:text-[11px] leading-tight mt-1 whitespace-nowrap">
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
