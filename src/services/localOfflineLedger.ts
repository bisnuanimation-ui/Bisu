import type {
  LedgerEntry,
  TallySheetDoc,
  WorkerProfileDoc,
} from '../types/ledger';
import {
  calculateAmount,
  calculateBricks,
  createFirestoreId,
  DEFAULT_RATE,
  getDefaultSheetTitle,
  makeDeterministicWorkerId,
  normalizeWorkerKey,
} from '../utils/ledger';

const OFFLINE_MODE_KEY = 'brick_kiln_offline_mode_v1';
const OFFLINE_DATA_KEY = 'brick_kiln_offline_workspace_v1';
const OFFLINE_RATE_KEY = 'brick_kiln_offline_default_rate_v1';
export const OFFLINE_OWNER_ID = 'offline_local_user';

export interface OfflineWorkspaceData {
  sheets: TallySheetDoc[];
  workers: WorkerProfileDoc[];
  entries: LedgerEntry[];
}

export function loadOfflineModeFlag(): boolean {
  try {
    return localStorage.getItem(OFFLINE_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setOfflineModeFlag(enabled: boolean): void {
  try {
    if (enabled) {
      localStorage.setItem(OFFLINE_MODE_KEY, '1');
    } else {
      localStorage.removeItem(OFFLINE_MODE_KEY);
    }
  } catch {
    // ignore
  }
}

export function loadOfflineDefaultRate(): number {
  try {
    const raw = localStorage.getItem(OFFLINE_RATE_KEY);
    const num = raw ? Number(raw) : NaN;
    return Number.isFinite(num) && num >= 0 ? num : DEFAULT_RATE;
  } catch {
    return DEFAULT_RATE;
  }
}

export function saveOfflineDefaultRate(rate: number): void {
  try {
    localStorage.setItem(OFFLINE_RATE_KEY, String(rate));
  } catch {
    // ignore
  }
}

export function loadOfflineWorkspace(): OfflineWorkspaceData {
  try {
    const raw = localStorage.getItem(OFFLINE_DATA_KEY);
    if (!raw) return { sheets: [], workers: [], entries: [] };
    const parsed = JSON.parse(raw) as Partial<OfflineWorkspaceData>;
    return {
      sheets: Array.isArray(parsed.sheets) ? parsed.sheets : [],
      workers: Array.isArray(parsed.workers) ? parsed.workers : [],
      entries: Array.isArray(parsed.entries) ? parsed.entries : [],
    };
  } catch {
    return { sheets: [], workers: [], entries: [] };
  }
}

export function saveOfflineWorkspace(data: OfflineWorkspaceData): void {
  try {
    const sortedSheets = [...data.sheets].sort((a, b) => {
      const dateCmp = b.sheetDate.localeCompare(a.sheetDate);
      if (dateCmp !== 0) return dateCmp;
      return b.updatedAtMs - a.updatedAtMs;
    });
    const sortedWorkers = [...data.workers].sort((a, b) =>
      a.name.localeCompare(b.name)
    );
    const sortedEntries = [...data.entries].sort((a, b) => {
      const ordDiff = a.orderIndex - b.orderIndex;
      if (ordDiff !== 0) return ordDiff;
      return a.createdAt - b.createdAt;
    });
    localStorage.setItem(
      OFFLINE_DATA_KEY,
      JSON.stringify({
        sheets: sortedSheets,
        workers: sortedWorkers,
        entries: sortedEntries,
      })
    );
  } catch {
    // ignore quota errors
  }
}

export function clearOfflineWorkspace(): void {
  try {
    localStorage.removeItem(OFFLINE_DATA_KEY);
  } catch {
    // ignore
  }
}

function recalcSheetTotals(
  sheet: TallySheetDoc,
  entries: LedgerEntry[],
  ratePerThousand: number
): TallySheetDoc {
  const matching = entries.filter((e) => e.sheetId === sheet.id);
  const totalBricks =
    Math.round(
      matching.reduce((sum, e) => sum + calculateBricks(e.qty1, e.qty2), 0) * 1000
    ) / 1000;
  const totalAmount = calculateAmount(totalBricks, ratePerThousand);
  return {
    ...sheet,
    ratePerThousand,
    entryCount: matching.length,
    totalBricks,
    totalAmount,
    updatedAtMs: Date.now(),
  };
}

export function offlineCreateSheet(
  current: OfflineWorkspaceData,
  params: { title: string; sheetDate: string; ratePerThousand: number }
): { next: OfflineWorkspaceData; sheetId: string } {
  const sheetId = createFirestoreId('sheet');
  const now = Date.now();
  const sheet: TallySheetDoc = {
    id: sheetId,
    ownerId: OFFLINE_OWNER_ID,
    title: params.title.trim() || getDefaultSheetTitle(params.sheetDate, 'bn'),
    sheetDate: params.sheetDate,
    ratePerThousand: params.ratePerThousand,
    entryCount: 0,
    totalBricks: 0,
    totalAmount: 0,
    createdAtMs: now,
    updatedAtMs: now,
  };
  const next: OfflineWorkspaceData = {
    ...current,
    sheets: [sheet, ...current.sheets],
  };
  saveOfflineWorkspace(next);
  return { next, sheetId };
}

export function offlineUpdateSheetMeta(
  current: OfflineWorkspaceData,
  sheetId: string,
  params: { title: string; sheetDate: string; ratePerThousand: number }
): OfflineWorkspaceData {
  const entries = current.entries.map((e) =>
    e.sheetId === sheetId
      ? {
          ...e,
          sheetDate: params.sheetDate,
          ratePerThousand: params.ratePerThousand,
        }
      : e
  );
  const sheets = current.sheets.map((s) =>
    s.id === sheetId
      ? recalcSheetTotals(
          {
            ...s,
            title: params.title.trim() || getDefaultSheetTitle(params.sheetDate, 'bn'),
            sheetDate: params.sheetDate,
          },
          entries,
          params.ratePerThousand
        )
      : s
  );
  const next = { ...current, sheets, entries };
  saveOfflineWorkspace(next);
  return next;
}

export function offlineAddEntry(
  current: OfflineWorkspaceData,
  params: {
    sheetId: string;
    sheetDate: string;
    name: string;
    qty1: number;
    qty2: number;
    ratePerThousand: number;
  }
): OfflineWorkspaceData {
  const cleanName = params.name.trim() || 'Entry';
  const workerKey = normalizeWorkerKey(cleanName);
  const sheetRows = current.entries.filter((e) => e.sheetId === params.sheetId);
  const nextOrder =
    sheetRows.reduce((max, e) => Math.max(max, e.orderIndex ?? 0), 0) + 1;
  const now = Date.now();

  const newEntry: LedgerEntry = {
    id: createFirestoreId('entry'),
    sheetId: params.sheetId,
    ownerId: OFFLINE_OWNER_ID,
    workerKey,
    name: cleanName,
    sheetDate: params.sheetDate,
    ratePerThousand: params.ratePerThousand,
    qty1: params.qty1,
    qty2: params.qty2,
    orderIndex: nextOrder,
    createdAt: now,
  };

  const entries = [...current.entries, newEntry];
  const existingWorker = current.workers.find((w) => w.workerKey === workerKey);
  let workers = current.workers;
  if (!existingWorker) {
    workers = [
      ...workers,
      {
        id: makeDeterministicWorkerId(OFFLINE_OWNER_ID, workerKey),
        ownerId: OFFLINE_OWNER_ID,
        workerKey,
        name: cleanName,
        phone: '',
        address: '',
        roleNote: '',
        lastSheetDate: params.sheetDate,
        createdAtMs: now,
        updatedAtMs: now,
      },
    ];
  } else if (params.sheetDate > existingWorker.lastSheetDate) {
    workers = workers.map((w) =>
      w.workerKey === workerKey
        ? { ...w, lastSheetDate: params.sheetDate, updatedAtMs: now }
        : w
    );
  }

  const sheets = current.sheets.map((s) =>
    s.id === params.sheetId
      ? recalcSheetTotals(s, entries, params.ratePerThousand)
      : s
  );

  const next = { sheets, workers, entries };
  saveOfflineWorkspace(next);
  return next;
}

export function offlineUpdateEntry(
  current: OfflineWorkspaceData,
  params: {
    sheetId: string;
    sheetDate: string;
    entryId: string;
    name: string;
    qty1: number;
    qty2: number;
    ratePerThousand: number;
  }
): OfflineWorkspaceData {
  const cleanName = params.name.trim() || 'Entry';
  const workerKey = normalizeWorkerKey(cleanName);
  const now = Date.now();

  const entries = current.entries.map((e) =>
    e.id === params.entryId
      ? {
          ...e,
          workerKey,
          name: cleanName,
          qty1: params.qty1,
          qty2: params.qty2,
        }
      : e
  );

  const existingWorker = current.workers.find((w) => w.workerKey === workerKey);
  const workers = existingWorker
    ? current.workers
    : [
        ...current.workers,
        {
          id: makeDeterministicWorkerId(OFFLINE_OWNER_ID, workerKey),
          ownerId: OFFLINE_OWNER_ID,
          workerKey,
          name: cleanName,
          phone: '',
          address: '',
          roleNote: '',
          lastSheetDate: params.sheetDate,
          createdAtMs: now,
          updatedAtMs: now,
        },
      ];

  const sheets = current.sheets.map((s) =>
    s.id === params.sheetId
      ? recalcSheetTotals(s, entries, params.ratePerThousand)
      : s
  );

  const next = { sheets, workers, entries };
  saveOfflineWorkspace(next);
  return next;
}

export function offlineDeleteEntry(
  current: OfflineWorkspaceData,
  params: { sheetId: string; entryId: string; ratePerThousand: number }
): OfflineWorkspaceData {
  const entries = current.entries.filter((e) => e.id !== params.entryId);
  const sheets = current.sheets.map((s) =>
    s.id === params.sheetId
      ? recalcSheetTotals(s, entries, params.ratePerThousand)
      : s
  );
  const next = { ...current, sheets, entries };
  saveOfflineWorkspace(next);
  return next;
}

export function offlineClearSheetEntries(
  current: OfflineWorkspaceData,
  sheetId: string
): OfflineWorkspaceData {
  const entries = current.entries.filter((e) => e.sheetId !== sheetId);
  const sheets = current.sheets.map((s) =>
    s.id === sheetId
      ? { ...s, entryCount: 0, totalBricks: 0, totalAmount: 0, updatedAtMs: Date.now() }
      : s
  );
  const next = { ...current, sheets, entries };
  saveOfflineWorkspace(next);
  return next;
}

export function offlineDeleteSheet(
  current: OfflineWorkspaceData,
  sheetId: string
): OfflineWorkspaceData {
  const next: OfflineWorkspaceData = {
    ...current,
    sheets: current.sheets.filter((s) => s.id !== sheetId),
    entries: current.entries.filter((e) => e.sheetId !== sheetId),
  };
  saveOfflineWorkspace(next);
  return next;
}

export function offlineSaveWorkerBiodata(
  current: OfflineWorkspaceData,
  params: {
    workerKey: string;
    name: string;
    phone: string;
    address: string;
    roleNote: string;
    lastSheetDate: string;
  }
): OfflineWorkspaceData {
  const now = Date.now();
  const exists = current.workers.some((w) => w.workerKey === params.workerKey);
  const workers = exists
    ? current.workers.map((w) =>
        w.workerKey === params.workerKey
          ? {
              ...w,
              name: params.name.trim() || w.name,
              phone: params.phone.trim(),
              address: params.address.trim(),
              roleNote: params.roleNote.trim(),
              lastSheetDate: params.lastSheetDate,
              updatedAtMs: now,
            }
          : w
      )
    : [
        ...current.workers,
        {
          id: makeDeterministicWorkerId(OFFLINE_OWNER_ID, params.workerKey),
          ownerId: OFFLINE_OWNER_ID,
          workerKey: params.workerKey,
          name: params.name.trim() || 'Worker',
          phone: params.phone.trim(),
          address: params.address.trim(),
          roleNote: params.roleNote.trim(),
          lastSheetDate: params.lastSheetDate,
          createdAtMs: now,
          updatedAtMs: now,
        },
      ];
  const next = { ...current, workers };
  saveOfflineWorkspace(next);
  return next;
}

export function offlineSyncDailyChart(
  current: OfflineWorkspaceData,
  params: {
    sheetId: string;
    title: string;
    sheetDate: string;
    ratePerThousand: number;
  }
): OfflineWorkspaceData {
  const now = Date.now();
  const sheetEntries = current.entries.filter((e) => e.sheetId === params.sheetId);
  const workerMap = new Map(current.workers.map((w) => [w.workerKey, w]));
  const nextWorkers = [...current.workers];

  for (const e of sheetEntries) {
    const key = e.workerKey || normalizeWorkerKey(e.name);
    const existing = workerMap.get(key);
    if (!existing) {
      const created: WorkerProfileDoc = {
        id: makeDeterministicWorkerId(OFFLINE_OWNER_ID, key),
        ownerId: OFFLINE_OWNER_ID,
        workerKey: key,
        name: e.name,
        phone: '',
        address: '',
        roleNote: '',
        lastSheetDate: params.sheetDate,
        createdAtMs: now,
        updatedAtMs: now,
      };
      workerMap.set(key, created);
      nextWorkers.push(created);
    } else if (params.sheetDate > existing.lastSheetDate) {
      existing.lastSheetDate = params.sheetDate;
      existing.updatedAtMs = now;
    }
  }

  const sheets = current.sheets.map((s) =>
    s.id === params.sheetId
      ? recalcSheetTotals(
          {
            ...s,
            title: params.title.trim() || getDefaultSheetTitle(params.sheetDate, 'bn'),
            sheetDate: params.sheetDate,
          },
          current.entries,
          params.ratePerThousand
        )
      : s
  );

  const next = { ...current, sheets, workers: nextWorkers };
  saveOfflineWorkspace(next);
  return next;
}
