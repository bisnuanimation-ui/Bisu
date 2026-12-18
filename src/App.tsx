import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Moon, Sun } from 'lucide-react';
import { auth, flushFirestoreNetwork, signOutUser } from './firebase';
import { TRANSLATIONS } from './i18n/translations';
import type {
  CalculatedEntry,
  Language,
  LedgerEntry,
  TallySheetDoc,
  ThemeMode,
  WorkerProfileDoc,
  WorkspaceTab,
} from './types/ledger';
import {
  buildPartySummaries,
  calculateAmount,
  calculateBricks,
  clearLegacyLocalEntries,
  createSampleSeedRows,
  DEFAULT_RATE,
  formatSheetDateParts,
  getDefaultSheetTitle,
  getTodayIsoDate,
  loadInitialLanguage,
  loadInitialTheme,
  loadLegacyLocalEntries,
  normalizeWorkerKey,
  STORAGE_KEYS,
} from './utils/ledger';
import {
  addLedgerEntryWithTotals,
  checkIsUserAdmin,
  clearSheetEntries,
  createTallySheet,
  deleteLedgerEntryWithTotals,
  deleteTallySheetAndEntries,
  ensureUserProfile,
  saveWorkerBiodata,
  seedEntriesIntoSheet,
  subscribeUserEntries,
  subscribeUserSheets,
  subscribeUserWorkers,
  syncDailyChartToDatabase,
  syncOfflineWorkspaceToFirestore,
  updateLedgerEntryWithTotals,
  updateTallySheetMeta,
} from './services/firestoreLedger';
import {
  clearOfflineWorkspace,
  loadOfflineDefaultRate,
  loadOfflineModeFlag,
  loadOfflineWorkspace,
  offlineAddEntry,
  offlineClearSheetEntries,
  offlineCreateSheet,
  offlineDeleteEntry,
  offlineDeleteSheet,
  offlineSaveWorkerBiodata,
  offlineSyncDailyChart,
  offlineUpdateEntry,
  offlineUpdateSheetMeta,
  saveOfflineDefaultRate,
  saveOfflineWorkspace,
  setOfflineModeFlag,
  type OfflineWorkspaceData,
} from './services/localOfflineLedger';
import { AuthGate } from './components/AuthGate';
import { BottomNav } from './components/BottomNav';
import { BrandMark } from './components/BrandMark';
import { OfflineIndicator } from './components/OfflineIndicator';
import { SheetDateHeader } from './components/SheetDateHeader';
import { RateSettingBar } from './components/RateSettingBar';
import { EntryForm } from './components/EntryForm';
import { TallySheet } from './components/TallySheet';
import { DailyPlateChartSection } from './components/DailyPlateChartSection';
import { SheetsTabView } from './components/SheetsTabView';
import { WorkersDirectory } from './components/WorkersDirectory';
import { WorkerProfileView } from './components/WorkerProfileView';
import { AdminPanelView } from './components/AdminPanelView';
import { SettingsView } from './components/SettingsView';

export function App() {
  const [lang, setLang] = useState<Language>(() => loadInitialLanguage());
  const [theme, setTheme] = useState<ThemeMode>(() => loadInitialTheme());
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [offlineMode, setOfflineMode] = useState<boolean>(() => loadOfflineModeFlag());
  const [syncError, setSyncError] = useState<string | null>(null);

  const [workspaceTab, setWorkspaceTab] = useState<WorkspaceTab>('chart');
  const [selectedWorkerKey, setSelectedWorkerKey] = useState<string | null>(null);

  const [sheets, setSheets] = useState<TallySheetDoc[]>([]);
  const [sheetsLoading, setSheetsLoading] = useState(false);
  const [activeSheetId, setActiveSheetId] = useState<string | null>(null);

  const [workers, setWorkers] = useState<WorkerProfileDoc[]>([]);
  const [allEntries, setAllEntries] = useState<LedgerEntry[]>([]);
  const [entriesLoading, setEntriesLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayIsoDate());
  const [defaultUserRate, setDefaultUserRate] = useState<number>(DEFAULT_RATE);
  const [draftTitle, setDraftTitle] = useState<string>(() =>
    getDefaultSheetTitle(getTodayIsoDate(), loadInitialLanguage())
  );
  const [draftRate, setDraftRate] = useState<number>(DEFAULT_RATE);

  const [legacyLocalEntries, setLegacyLocalEntries] = useState<
    Array<{ name: string; qty1: number; qty2: number }>
  >(() => loadLegacyLocalEntries());

  const [autoSyncedCount, setAutoSyncedCount] = useState<number>(0);
  const metaSaveTimerRef = useRef<number | null>(null);
  const selectedDateRef = useRef<string>(selectedDate);
  selectedDateRef.current = selectedDate;
  const activeSheetIdRef = useRef<string | null>(activeSheetId);
  activeSheetIdRef.current = activeSheetId;
  const allEntriesRef = useRef<LedgerEntry[]>(allEntries);
  allEntriesRef.current = allEntries;
  const pendingSheetCreateRef = useRef<Map<string, Promise<string | null>>>(new Map());
  const syncingOfflineRef = useRef<boolean>(false);
  const t = TRANSLATIONS[lang];

  const isUsingOffline = !user && offlineMode;

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(STORAGE_KEYS.LANGUAGE, lang);
    } catch {
      // Ignore storage quota errors
    }
  }, [lang]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#020617' : '#0f172a');
    }
    try {
      localStorage.setItem(STORAGE_KEYS.THEME, theme);
    } catch {
      // Ignore storage quota errors
    }
  }, [theme]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setSyncError(null);
      if (nextUser) {
        setOfflineMode(false);
        setOfflineModeFlag(false);
        void checkIsUserAdmin(nextUser).then((flag) => {
          setIsAdmin(flag);
        });
      } else {
        setIsAdmin(false);
        if (!loadOfflineModeFlag()) {
          setSheets([]);
          setWorkers([]);
          setAllEntries([]);
          setActiveSheetId(null);
          setSelectedWorkerKey(null);
          setWorkspaceTab('chart');
          setSelectedDate(getTodayIsoDate());
          setSheetsLoading(false);
          setEntriesLoading(false);
        }
      }
    });
    return unsubscribe;
  }, []);

  // Load Offline Local Workspace when offlineMode is active and user is not signed in
  useEffect(() => {
    if (!authReady || user || !offlineMode) return;
    const data = loadOfflineWorkspace();
    const savedRate = loadOfflineDefaultRate();
    setDefaultUserRate(savedRate);
    setSheets(data.sheets);
    setWorkers(data.workers);
    setAllEntries(data.entries);
    setSheetsLoading(false);
    setEntriesLoading(false);

    const targetDate = selectedDateRef.current;
    const matching = data.sheets.find((s) => s.sheetDate === targetDate);
    setActiveSheetId(matching?.id ?? null);
    setDraftRate(matching ? matching.ratePerThousand : savedRate);
  }, [authReady, user, offlineMode]);

  // Subscribe to Firebase Firestore when signed in
  useEffect(() => {
    if (!authReady || !user) return;
    const uid = user.uid;
    let cancelled = false;

    setSheetsLoading(true);
    setEntriesLoading(true);

    ensureUserProfile(user)
      .then((defaultRate) => {
        if (!cancelled) {
          setDefaultUserRate(defaultRate);
          setDraftRate((prev) => (activeSheetIdRef.current ? prev : defaultRate));
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setSyncError(err instanceof Error ? err.message : String(err));
        }
      });

    const unsubSheets = subscribeUserSheets(
      uid,
      (nextSheets) => {
        setSheets(nextSheets);
        setSheetsLoading(false);
        const targetDate = selectedDateRef.current;
        setActiveSheetId((prev) => {
          if (prev) {
            const prevMatch = nextSheets.find((s) => s.id === prev);
            if (prevMatch && prevMatch.sheetDate === targetDate) {
              return prev;
            }
          }
          const dateMatch = nextSheets.find((s) => s.sheetDate === targetDate);
          return dateMatch?.id ?? null;
        });
      },
      (err) => {
        setSheetsLoading(false);
        setSyncError(err.message);
      }
    );

    const unsubWorkers = subscribeUserWorkers(
      uid,
      (nextWorkers) => {
        setWorkers(nextWorkers);
      },
      (err) => {
        setSyncError(err.message);
      }
    );

    const unsubEntries = subscribeUserEntries(
      uid,
      (nextEntries) => {
        setAllEntries(nextEntries);
        setEntriesLoading(false);
      },
      (err) => {
        setEntriesLoading(false);
        setSyncError(err.message);
      }
    );

    return () => {
      cancelled = true;
      unsubSheets();
      unsubWorkers();
      unsubEntries();
    };
  }, [authReady, user]);

  // Auto-sync any pending offline data + Firestore queue whenever online & signed in
  useEffect(() => {
    if (!authReady || !user) return;
    const uid = user.uid;
    let cancelled = false;

    const runAutoSync = async () => {
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;

      await flushFirestoreNetwork();
      if (cancelled || syncingOfflineRef.current) return;

      const offlineData = loadOfflineWorkspace();
      if (
        offlineData.sheets.length === 0 &&
        offlineData.workers.length === 0 &&
        offlineData.entries.length === 0
      ) {
        return;
      }

      syncingOfflineRef.current = true;
      try {
        const syncedSheets = await syncOfflineWorkspaceToFirestore({
          uid,
          sheets: offlineData.sheets,
          workers: offlineData.workers,
          entries: offlineData.entries,
        });
        clearOfflineWorkspace();
        if (!cancelled && syncedSheets > 0) {
          setAutoSyncedCount((prev) => prev + syncedSheets);
        }
      } catch (err) {
        if (!cancelled) {
          setSyncError(err instanceof Error ? err.message : String(err));
        }
      } finally {
        syncingOfflineRef.current = false;
      }
    };

    void runAutoSync();
    window.addEventListener('online', runAutoSync);
    return () => {
      cancelled = true;
      window.removeEventListener('online', runAutoSync);
    };
  }, [authReady, user]);

  const applyOfflineData = (next: OfflineWorkspaceData) => {
    setSheets(next.sheets);
    setWorkers(next.workers);
    setAllEntries(next.entries);
  };

  const getCurrentOfflineSnapshot = (): OfflineWorkspaceData => ({
    sheets,
    workers,
    entries: allEntries,
  });

  const activeSheet = useMemo(
    () => sheets.find((s) => s.id === activeSheetId) ?? null,
    [sheets, activeSheetId]
  );

  useEffect(() => {
    if (activeSheet && activeSheet.sheetDate === selectedDate) {
      setDraftTitle(activeSheet.title);
      setDraftRate(activeSheet.ratePerThousand);
    } else {
      setDraftTitle(getDefaultSheetTitle(selectedDate, lang));
      setDraftRate(defaultUserRate);
    }
  }, [activeSheet?.id, selectedDate, defaultUserRate, lang]);

  useEffect(() => {
    return () => {
      if (metaSaveTimerRef.current !== null) {
        window.clearTimeout(metaSaveTimerRef.current);
      }
    };
  }, []);

  const sheetEntries = useMemo(() => {
    if (!activeSheetId) return [];
    return allEntries.filter(
      (e) => e.sheetId === activeSheetId && e.sheetDate === selectedDate
    );
  }, [allEntries, activeSheetId, selectedDate]);

  const currentRate = draftRate;
  const currentSheetDate = selectedDate;
  const currentSheetTitle = draftTitle;

  const calculatedEntries: CalculatedEntry[] = useMemo(() => {
    return sheetEntries.map((entry) => {
      const totalBricks = calculateBricks(entry.qty1, entry.qty2);
      const totalAmount = calculateAmount(totalBricks, currentRate);
      return {
        ...entry,
        totalBricks,
        totalAmount,
      };
    });
  }, [sheetEntries, currentRate]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return calculatedEntries;
    return calculatedEntries.filter((entry) =>
      entry.name.toLowerCase().includes(q)
    );
  }, [calculatedEntries, searchQuery]);

  const existingNames = useMemo(() => {
    const unique = new Map<string, string>();
    for (const w of workers) {
      if (w.name.trim() && !unique.has(w.workerKey)) {
        unique.set(w.workerKey, w.name.trim());
      }
    }
    for (const e of allEntries) {
      const trimmed = e.name.trim();
      const key = normalizeWorkerKey(trimmed);
      if (trimmed && !unique.has(key)) {
        unique.set(key, trimmed);
      }
    }
    return Array.from(unique.values());
  }, [workers, allEntries]);

  const partySummaries = useMemo(
    () => buildPartySummaries(calculatedEntries),
    [calculatedEntries]
  );

  const allTotalBricks = useMemo(
    () => calculatedEntries.reduce((sum, e) => sum + e.totalBricks, 0),
    [calculatedEntries]
  );

  const allTotalAmount = useMemo(
    () => calculatedEntries.reduce((sum, e) => sum + e.totalAmount, 0),
    [calculatedEntries]
  );

  const selectedWorkerProfile = useMemo(() => {
    if (!selectedWorkerKey) return undefined;
    return workers.find((w) => w.workerKey === selectedWorkerKey);
  }, [workers, selectedWorkerKey]);

  const selectedWorkerEntries = useMemo(() => {
    if (!selectedWorkerKey) return [];
    return allEntries.filter(
      (e) => (e.workerKey || normalizeWorkerKey(e.name)) === selectedWorkerKey
    );
  }, [allEntries, selectedWorkerKey]);

  const scheduleSheetMetaSync = (
    sheetId: string,
    nextTitle: string,
    nextDate: string,
    nextRate: number,
    entryIds: string[],
    bricksSum: number
  ) => {
    if (isUsingOffline) {
      const next = offlineUpdateSheetMeta(getCurrentOfflineSnapshot(), sheetId, {
        title: nextTitle,
        sheetDate: nextDate,
        ratePerThousand: nextRate,
      });
      applyOfflineData(next);
      return;
    }

    if (metaSaveTimerRef.current !== null) {
      window.clearTimeout(metaSaveTimerRef.current);
    }
    metaSaveTimerRef.current = window.setTimeout(() => {
      updateTallySheetMeta(sheetId, {
        title: nextTitle,
        sheetDate: nextDate,
        ratePerThousand: nextRate,
        totalBricks: bricksSum,
        sheetEntryIds: entryIds,
      }).catch((err) => {
        setSyncError(err instanceof Error ? err.message : String(err));
      });
    }, 600);
  };

  const handleTitleChange = (nextTitle: string) => {
    setDraftTitle(nextTitle);
    if (activeSheetId) {
      scheduleSheetMetaSync(
        activeSheetId,
        nextTitle,
        currentSheetDate,
        currentRate,
        sheetEntries.map((e) => e.id),
        allTotalBricks
      );
    }
  };

  const handleDateChange = (nextDate: string) => {
    if (!nextDate) return;
    if (metaSaveTimerRef.current !== null) {
      window.clearTimeout(metaSaveTimerRef.current);
      metaSaveTimerRef.current = null;
    }
    setSelectedDate(nextDate);
    setSearchQuery('');
    const matchingSheet = sheets.find((s) => s.sheetDate === nextDate) ?? null;
    setActiveSheetId(matchingSheet?.id ?? null);
    if (matchingSheet) {
      setDraftTitle(matchingSheet.title);
      setDraftRate(matchingSheet.ratePerThousand);
    } else {
      setDraftTitle(getDefaultSheetTitle(nextDate, lang));
      setDraftRate(defaultUserRate);
    }
  };

  const handleRateChange = (nextRate: number) => {
    setDraftRate(nextRate);
    if (isUsingOffline) {
      setDefaultUserRate(nextRate);
      saveOfflineDefaultRate(nextRate);
    }
    if (activeSheetId) {
      scheduleSheetMetaSync(
        activeSheetId,
        currentSheetTitle,
        currentSheetDate,
        nextRate,
        sheetEntries.map((e) => e.id),
        allTotalBricks
      );
    }
  };

  const ensureActiveSheetId = async (): Promise<string | null> => {
    if (!user && !offlineMode) return null;
    const currentId = activeSheetIdRef.current;
    if (currentId) {
      const currentMatch = sheets.find((s) => s.id === currentId);
      if (!currentMatch || currentMatch.sheetDate === selectedDate) {
        return currentId;
      }
    }

    const targetDate = selectedDate || getTodayIsoDate();
    const existingForDate = sheets.find((s) => s.sheetDate === targetDate);
    if (existingForDate) {
      setActiveSheetId(existingForDate.id);
      activeSheetIdRef.current = existingForDate.id;
      return existingForDate.id;
    }

    const title = currentSheetTitle.trim() || getDefaultSheetTitle(targetDate, lang);

    if (isUsingOffline) {
      const { next, sheetId } = offlineCreateSheet(getCurrentOfflineSnapshot(), {
        title,
        sheetDate: targetDate,
        ratePerThousand: currentRate,
      });
      applyOfflineData(next);
      setActiveSheetId(sheetId);
      activeSheetIdRef.current = sheetId;
      return sheetId;
    }

    if (!user) return null;

    const inflight = pendingSheetCreateRef.current.get(targetDate);
    if (inflight) {
      return inflight;
    }

    const createPromise = (async (): Promise<string | null> => {
      try {
        const createdId = await createTallySheet(user.uid, {
          title,
          sheetDate: targetDate,
          ratePerThousand: currentRate,
        });
        setActiveSheetId(createdId);
        activeSheetIdRef.current = createdId;
        return createdId;
      } finally {
        pendingSheetCreateRef.current.delete(targetDate);
      }
    })();

    pendingSheetCreateRef.current.set(targetDate, createPromise);
    return createPromise;
  };

  const handleCreateNewSheet = async () => {
    if (!user && !offlineMode) return;
    setSyncError(null);
    const targetDate = getTodayIsoDate();
    const title = getDefaultSheetTitle(targetDate, lang);
    try {
      if (isUsingOffline) {
        const { next, sheetId } = offlineCreateSheet(getCurrentOfflineSnapshot(), {
          title,
          sheetDate: targetDate,
          ratePerThousand: currentRate,
        });
        applyOfflineData(next);
        setSelectedDate(targetDate);
        setActiveSheetId(sheetId);
        setSearchQuery('');
        setWorkspaceTab('chart');
        return;
      }

      if (!user) return;
      const newId = await createTallySheet(user.uid, {
        title,
        sheetDate: targetDate,
        ratePerThousand: currentRate,
      });
      setSelectedDate(targetDate);
      setActiveSheetId(newId);
      setSearchQuery('');
      setWorkspaceTab('chart');
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteSheet = async (sheetId: string) => {
    if (!user && !offlineMode) return;
    setSyncError(null);
    try {
      if (isUsingOffline) {
        const next = offlineDeleteSheet(getCurrentOfflineSnapshot(), sheetId);
        applyOfflineData(next);
        if (activeSheetId === sheetId) {
          const remainingForDate = next.sheets.find(
            (s) => s.id !== sheetId && s.sheetDate === selectedDate
          );
          setActiveSheetId(remainingForDate?.id ?? null);
        }
        return;
      }

      if (!user) return;
      await deleteTallySheetAndEntries(user.uid, sheetId);
      if (activeSheetId === sheetId) {
        const remainingForDate = sheets.find(
          (s) => s.id !== sheetId && s.sheetDate === selectedDate
        );
        setActiveSheetId(remainingForDate?.id ?? null);
      }
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleAddEntry = async (name: string, qty1: number, qty2: number) => {
    if (!user && !offlineMode) return;
    setSyncError(null);
    try {
      if (isUsingOffline) {
        let baseData = getCurrentOfflineSnapshot();
        let targetSheetId = activeSheetId;
        const currentMatch = targetSheetId
          ? baseData.sheets.find((s) => s.id === targetSheetId)
          : undefined;
        if (!targetSheetId || (currentMatch && currentMatch.sheetDate !== selectedDate)) {
          const existingForDate = baseData.sheets.find((s) => s.sheetDate === selectedDate);
          if (existingForDate) {
            targetSheetId = existingForDate.id;
          } else {
            const targetDate = selectedDate || getTodayIsoDate();
            const title =
              currentSheetTitle.trim() || getDefaultSheetTitle(targetDate, lang);
            const created = offlineCreateSheet(baseData, {
              title,
              sheetDate: targetDate,
              ratePerThousand: currentRate,
            });
            baseData = created.next;
            targetSheetId = created.sheetId;
          }
          setActiveSheetId(targetSheetId);
        }
        const next = offlineAddEntry(baseData, {
          sheetId: targetSheetId,
          sheetDate: currentSheetDate,
          name,
          qty1,
          qty2,
          ratePerThousand: currentRate,
        });
        applyOfflineData(next);
        return;
      }

      if (!user) return;
      const targetSheetId = await ensureActiveSheetId();
      if (!targetSheetId) return;
      const targetEntries = allEntriesRef.current.filter(
        (e) => e.sheetId === targetSheetId && e.sheetDate === currentSheetDate
      );
      await addLedgerEntryWithTotals({
        uid: user.uid,
        sheetId: targetSheetId,
        sheetDate: currentSheetDate,
        name,
        qty1,
        qty2,
        sheetEntries: targetEntries,
        existingWorkers: workers,
        ratePerThousand: currentRate,
      });
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleUpdateEntry = async (
    entryId: string,
    name: string,
    qty1: number,
    qty2: number
  ) => {
    if ((!user && !offlineMode) || !activeSheetId) return;
    setSyncError(null);
    try {
      if (isUsingOffline) {
        const next = offlineUpdateEntry(getCurrentOfflineSnapshot(), {
          sheetId: activeSheetId,
          sheetDate: currentSheetDate,
          entryId,
          name,
          qty1,
          qty2,
          ratePerThousand: currentRate,
        });
        applyOfflineData(next);
        return;
      }

      if (!user) return;
      await updateLedgerEntryWithTotals({
        uid: user.uid,
        sheetId: activeSheetId,
        sheetDate: currentSheetDate,
        entryId,
        name,
        qty1,
        qty2,
        sheetEntries,
        existingWorkers: workers,
        ratePerThousand: currentRate,
      });
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteEntry = async (entryId: string) => {
    if ((!user && !offlineMode) || !activeSheetId) return;
    setSyncError(null);
    try {
      if (isUsingOffline) {
        const next = offlineDeleteEntry(getCurrentOfflineSnapshot(), {
          sheetId: activeSheetId,
          entryId,
          ratePerThousand: currentRate,
        });
        applyOfflineData(next);
        return;
      }

      await deleteLedgerEntryWithTotals({
        sheetId: activeSheetId,
        entryId,
        sheetEntries,
        ratePerThousand: currentRate,
      });
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleClearAll = async () => {
    if ((!user && !offlineMode) || !activeSheetId || sheetEntries.length === 0) return;
    setSyncError(null);
    try {
      if (isUsingOffline) {
        const next = offlineClearSheetEntries(getCurrentOfflineSnapshot(), activeSheetId);
        applyOfflineData(next);
        setSearchQuery('');
        return;
      }

      await clearSheetEntries(
        activeSheetId,
        sheetEntries.map((e) => e.id)
      );
      setSearchQuery('');
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleLoadSample = async () => {
    if (!user && !offlineMode) return;
    setSyncError(null);
    try {
      const samples = createSampleSeedRows();
      if (isUsingOffline) {
        let baseData = getCurrentOfflineSnapshot();
        let targetSheetId = activeSheetId;
        if (!targetSheetId) {
          const existingForDate = baseData.sheets.find((s) => s.sheetDate === selectedDate);
          if (existingForDate) {
            targetSheetId = existingForDate.id;
          } else {
            const targetDate = selectedDate || getTodayIsoDate();
            const created = offlineCreateSheet(baseData, {
              title: currentSheetTitle.trim() || getDefaultSheetTitle(targetDate, lang),
              sheetDate: targetDate,
              ratePerThousand: currentRate,
            });
            baseData = created.next;
            targetSheetId = created.sheetId;
          }
          setActiveSheetId(targetSheetId);
        }
        for (const row of samples) {
          baseData = offlineAddEntry(baseData, {
            sheetId: targetSheetId,
            sheetDate: currentSheetDate,
            name: row.name,
            qty1: row.qty1,
            qty2: row.qty2,
            ratePerThousand: currentRate,
          });
        }
        applyOfflineData(baseData);
        setSearchQuery('');
        return;
      }

      if (!user) return;
      const targetSheetId = await ensureActiveSheetId();
      if (!targetSheetId) return;
      const targetEntries = allEntriesRef.current.filter(
        (e) => e.sheetId === targetSheetId && e.sheetDate === currentSheetDate
      );
      await seedEntriesIntoSheet({
        uid: user.uid,
        sheetId: targetSheetId,
        sheetDate: currentSheetDate,
        entries: samples,
        existingSheetEntries: targetEntries,
        existingWorkers: workers,
        ratePerThousand: currentRate,
      });
      setSearchQuery('');
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleSaveChartToDatabase = async () => {
    if (!user && !offlineMode) return;
    setSyncError(null);
    try {
      if (isUsingOffline) {
        if (!activeSheetId) return;
        const next = offlineSyncDailyChart(getCurrentOfflineSnapshot(), {
          sheetId: activeSheetId,
          title: currentSheetTitle,
          sheetDate: currentSheetDate,
          ratePerThousand: currentRate,
        });
        applyOfflineData(next);
        return;
      }

      if (!user) return;
      const targetSheetId = await ensureActiveSheetId();
      if (!targetSheetId) return;
      await syncDailyChartToDatabase({
        uid: user.uid,
        sheetId: targetSheetId,
        title: currentSheetTitle,
        sheetDate: currentSheetDate,
        ratePerThousand: currentRate,
        sheetEntries,
        existingWorkers: workers,
      });
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleImportLegacyLocal = async () => {
    if ((!user && !offlineMode) || legacyLocalEntries.length === 0) return;
    setSyncError(null);
    try {
      const today = getTodayIsoDate();
      if (isUsingOffline) {
        let baseData = getCurrentOfflineSnapshot();
        const created = offlineCreateSheet(baseData, {
          title: getDefaultSheetTitle(today, lang),
          sheetDate: today,
          ratePerThousand: currentRate,
        });
        baseData = created.next;
        for (const row of legacyLocalEntries.slice(0, 200)) {
          baseData = offlineAddEntry(baseData, {
            sheetId: created.sheetId,
            sheetDate: today,
            name: row.name,
            qty1: row.qty1,
            qty2: row.qty2,
            ratePerThousand: currentRate,
          });
        }
        saveOfflineWorkspace(baseData);
        applyOfflineData(baseData);
        clearLegacyLocalEntries();
        setLegacyLocalEntries([]);
        setSelectedDate(today);
        setActiveSheetId(created.sheetId);
        return;
      }

      if (!user) return;
      const newSheetId = await createTallySheet(user.uid, {
        title: getDefaultSheetTitle(today, lang),
        sheetDate: today,
        ratePerThousand: currentRate,
      });
      await seedEntriesIntoSheet({
        uid: user.uid,
        sheetId: newSheetId,
        sheetDate: today,
        entries: legacyLocalEntries.slice(0, 200),
        existingSheetEntries: [],
        existingWorkers: workers,
        ratePerThousand: currentRate,
      });
      clearLegacyLocalEntries();
      setLegacyLocalEntries([]);
      setSelectedDate(today);
      setActiveSheetId(newSheetId);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDismissLegacyLocal = () => {
    clearLegacyLocalEntries();
    setLegacyLocalEntries([]);
  };

  const handleOpenWorkerProfile = (workerKey: string) => {
    setSelectedWorkerKey(workerKey);
    setWorkspaceTab('profiles');
  };

  const handleSaveBiodata = async (payload: {
    workerKey: string;
    name: string;
    phone: string;
    address: string;
    roleNote: string;
    lastSheetDate: string;
  }) => {
    if (isUsingOffline) {
      const next = offlineSaveWorkerBiodata(getCurrentOfflineSnapshot(), payload);
      applyOfflineData(next);
      return;
    }

    if (!user) return;
    const existingWorker = workers.find((w) => w.workerKey === payload.workerKey);
    await saveWorkerBiodata({
      uid: user.uid,
      workerKey: payload.workerKey,
      existingWorker,
      name: payload.name,
      phone: payload.phone,
      address: payload.address,
      roleNote: payload.roleNote,
      lastSheetDate: payload.lastSheetDate,
    });
  };

  const handleEnterOfflineMode = () => {
    setOfflineModeFlag(true);
    setOfflineMode(true);
  };

  const handleSwitchToGoogle = () => {
    if (metaSaveTimerRef.current !== null) {
      window.clearTimeout(metaSaveTimerRef.current);
      metaSaveTimerRef.current = null;
    }
    setSyncError(null);
    setOfflineModeFlag(false);
    setOfflineMode(false);
  };

  const handleSignOut = () => {
    if (metaSaveTimerRef.current !== null) {
      window.clearTimeout(metaSaveTimerRef.current);
      metaSaveTimerRef.current = null;
    }
    setIsAdmin(false);
    setWorkspaceTab('chart');
    signOutUser().catch((err) => {
      setSyncError(err instanceof Error ? err.message : String(err));
    });
  };

  const handleRestoreBackup = async (backup: OfflineWorkspaceData) => {
    setSyncError(null);
    if (isUsingOffline) {
      const current = loadOfflineWorkspace();
      const sheetIds = new Set(current.sheets.map((s) => s.id));
      const mergedSheets = [
        ...current.sheets,
        ...backup.sheets.filter((s) => !sheetIds.has(s.id)),
      ];
      const entryIds = new Set(current.entries.map((e) => e.id));
      const mergedEntries = [
        ...current.entries,
        ...backup.entries.filter((e) => !entryIds.has(e.id)),
      ];
      const workerMap = new Map(current.workers.map((w) => [w.workerKey, w]));
      for (const w of backup.workers) {
        if (!workerMap.has(w.workerKey)) {
          workerMap.set(w.workerKey, w);
        }
      }
      const next: OfflineWorkspaceData = {
        sheets: mergedSheets,
        workers: Array.from(workerMap.values()),
        entries: mergedEntries,
      };
      saveOfflineWorkspace(next);
      applyOfflineData(next);
      return;
    }

    if (!user) return;
    try {
      const synced = await syncOfflineWorkspaceToFirestore({
        uid: user.uid,
        sheets: backup.sheets,
        workers: backup.workers,
        entries: backup.entries,
      });
      if (synced > 0) {
        setAutoSyncedCount((prev) => prev + synced);
      }
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : String(err));
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F4F6F8] dark:bg-slate-950 flex items-center justify-center text-sm text-slate-600 dark:text-slate-400">
        {t.loadingSheets}
      </div>
    );
  }

  if (!user && !offlineMode) {
    return (
      <AuthGate
        lang={lang}
        theme={theme}
        onLangChange={setLang}
        onThemeChange={setTheme}
        onEnterOfflineMode={handleEnterOfflineMode}
        t={t}
      />
    );
  }

  const activeDateShort = formatSheetDateParts(currentSheetDate, lang).shortText;

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6F8] dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-20 transition-colors">
      {/* Compact Mobile App Top Bar */}
      <header className="no-print sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-12 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0 shrink-0">
            <BrandMark size="sm" alt={t.brandTitle} />
            <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
              {t.brandTitle}
            </span>
          </div>

          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
              {activeDateShort}
            </span>

            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label={t.themeLabel}
              title={theme === 'dark' ? t.themeLight : t.themeDark}
              className="w-9 h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Mobile-First Workspace */}
      <main className="flex-1 w-full max-w-4xl mx-auto px-3.5 sm:px-6 py-4 sm:py-6 space-y-4">
        <OfflineIndicator lang={lang} />

        {/* Optional LocalStorage Import Banner */}
        {legacyLocalEntries.length > 0 && (
          <div className="no-print bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-2xl px-4 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
              {t.importLocalBanner(legacyLocalEntries.length)}
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleImportLegacyLocal}
                className="min-h-[40px] px-3.5 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-xs font-semibold hover:bg-slate-800 dark:hover:bg-emerald-500 transition-colors whitespace-nowrap cursor-pointer"
              >
                {t.importLocalButton}
              </button>
              <button
                type="button"
                onClick={handleDismissLegacyLocal}
                className="min-h-[40px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
              >
                {t.dismissImport}
              </button>
            </div>
          </div>
        )}

        {/* Auto Cloud Sync Confirmation */}
        {autoSyncedCount > 0 && (
          <div
            role="status"
            className="no-print bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900/70 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-xs text-emerald-900 dark:text-emerald-200"
          >
            <span>
              {lang === 'bn'
                ? `অফলাইনে সংরক্ষিত ${autoSyncedCount}টি শিট স্বয়ংক্রিয়ভাবে ফায়ারবেস ক্লাউডে সিঙ্ক হয়েছে।`
                : `${autoSyncedCount} offline ${autoSyncedCount === 1 ? 'sheet' : 'sheets'} automatically synced to Firebase Cloud.`}
            </span>
            <button
              type="button"
              onClick={() => setAutoSyncedCount(0)}
              className="px-2.5 py-1 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 text-emerald-800 dark:text-emerald-200 font-medium shrink-0 cursor-pointer"
            >
              OK
            </button>
          </div>
        )}

        {/* Sync Error Alert */}
        {syncError && (
          <div
            role="alert"
            className="no-print bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900/70 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-xs text-red-800 dark:text-red-300"
          >
            <span className="break-words">
              <strong>{t.syncErrorTitle}:</strong> {syncError}
            </span>
            <button
              type="button"
              onClick={() => setSyncError(null)}
              className="px-3 py-1.5 rounded-lg border border-red-300 dark:border-red-800 bg-white dark:bg-slate-900 text-red-700 dark:text-red-300 font-medium shrink-0 cursor-pointer"
            >
              {t.cancel}
            </button>
          </div>
        )}

        {workspaceTab === 'chart' && (
          <div className="space-y-4">
            <SheetDateHeader
              title={currentSheetTitle}
              sheetDate={currentSheetDate}
              lang={lang}
              onTitleChange={handleTitleChange}
              onDateChange={handleDateChange}
              t={t}
            />

            <EntryForm
              rate={currentRate}
              existingNames={existingNames}
              onAddEntry={handleAddEntry}
              t={t}
            />

            <RateSettingBar
              rate={currentRate}
              onRateChange={handleRateChange}
              t={t}
            />

            <TallySheet
              entries={filteredEntries}
              allEntriesCount={sheetEntries.length}
              allTotalBricks={allTotalBricks}
              allTotalAmount={allTotalAmount}
              rate={currentRate}
              lang={lang}
              sheetTitle={currentSheetTitle}
              sheetDate={currentSheetDate}
              loading={entriesLoading}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onUpdateEntry={handleUpdateEntry}
              onDeleteEntry={handleDeleteEntry}
              onClearAll={handleClearAll}
              onLoadSample={handleLoadSample}
              onOpenWorkerProfile={handleOpenWorkerProfile}
              t={t}
            />

            <DailyPlateChartSection
              summaries={partySummaries}
              sheetDate={currentSheetDate}
              totalBricks={allTotalBricks}
              totalAmount={allTotalAmount}
              lang={lang}
              hasEntries={sheetEntries.length > 0}
              onSaveChartToDatabase={handleSaveChartToDatabase}
              onOpenWorkerProfile={handleOpenWorkerProfile}
              t={t}
            />
          </div>
        )}

        {workspaceTab === 'sheets' && (
          <SheetsTabView
            sheets={sheets}
            activeSheetId={activeSheetId}
            loading={sheetsLoading}
            lang={lang}
            onSelectSheet={(id) => {
              const target = sheets.find((s) => s.id === id);
              if (target) {
                setSelectedDate(target.sheetDate);
              }
              setActiveSheetId(id);
              setSearchQuery('');
              setWorkspaceTab('chart');
            }}
            onNewSheet={handleCreateNewSheet}
            onDeleteSheet={handleDeleteSheet}
            t={t}
          />
        )}

        {workspaceTab === 'profiles' && (
          selectedWorkerKey ? (
            <WorkerProfileView
              workerKey={selectedWorkerKey}
              workerProfile={selectedWorkerProfile}
              workerEntries={selectedWorkerEntries}
              lang={lang}
              onBackToDirectory={() => setSelectedWorkerKey(null)}
              onOpenSheet={(sheetId) => {
                const target = sheets.find((s) => s.id === sheetId);
                if (target) {
                  setSelectedDate(target.sheetDate);
                }
                setActiveSheetId(sheetId);
                setWorkspaceTab('chart');
              }}
              onSaveBiodata={handleSaveBiodata}
              t={t}
            />
          ) : (
            <WorkersDirectory
              workers={workers}
              allEntries={allEntries}
              lang={lang}
              onSelectWorker={(key) => setSelectedWorkerKey(key)}
              t={t}
            />
          )
        )}

        {workspaceTab === 'admin' && (
          <AdminPanelView
            user={user}
            isAdmin={isAdmin}
            offlineMode={isUsingOffline}
            lang={lang}
            localSheets={sheets}
            localWorkers={workers}
            localEntries={allEntries}
            onOpenLocalSheet={(sheetId) => {
              const target = sheets.find((s) => s.id === sheetId);
              if (target) {
                setSelectedDate(target.sheetDate);
              }
              setActiveSheetId(sheetId);
              setSearchQuery('');
              setWorkspaceTab('chart');
            }}
            t={t}
          />
        )}

        {workspaceTab === 'settings' && (
          <SettingsView
            user={user}
            isAdmin={isAdmin}
            offlineMode={isUsingOffline}
            lang={lang}
            theme={theme}
            sheets={sheets}
            workers={workers}
            entries={allEntries}
            onLangChange={setLang}
            onThemeChange={setTheme}
            onSignOut={handleSignOut}
            onSwitchToGoogle={handleSwitchToGoogle}
            onRestoreBackup={handleRestoreBackup}
            t={t}
          />
        )}
      </main>

      {/* Fixed Mobile Bottom Navigation Bar */}
      <BottomNav
        activeTab={workspaceTab}
        onSelectTab={(tab) => {
          setWorkspaceTab(tab);
          if (tab !== 'profiles') {
            setSelectedWorkerKey(null);
          }
        }}
        t={t}
      />
    </div>
  );
}

export default App;
