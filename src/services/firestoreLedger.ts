import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AdminAccountDoc,
  LedgerEntry,
  TallySheetDoc,
  UserAccountDoc,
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

function clampString(value: string, maxLen: number, fallback: string): string {
  const trimmed = value.trim();
  if (!trimmed) return fallback.slice(0, maxLen);
  return trimmed.slice(0, maxLen);
}

function clampOptionalString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function timestampToMs(val: unknown): number {
  if (val instanceof Timestamp) {
    return val.toMillis();
  }
  if (typeof val === 'number' && Number.isFinite(val)) {
    return val;
  }
  return Date.now();
}

function getCachedUserRate(uid: string): number {
  try {
    const raw = localStorage.getItem(`brick_kiln_user_rate_${uid}`);
    const num = raw ? Number(raw) : NaN;
    return Number.isFinite(num) && num >= 0 ? num : DEFAULT_RATE;
  } catch {
    return DEFAULT_RATE;
  }
}

function setCachedUserRate(uid: string, rate: number): void {
  try {
    localStorage.setItem(`brick_kiln_user_rate_${uid}`, String(rate));
  } catch {
    // ignore
  }
}

async function awaitOfflineSafe(
  promise: Promise<void>,
  opType: OperationType,
  path: string
): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    promise.catch((err) => {
      try {
        handleFirestoreError(err, opType, path);
      } catch {
        // Logged to console by handleFirestoreError
      }
    });
    await Promise.race([
      promise,
      new Promise<void>((resolve) => setTimeout(resolve, 200)),
    ]);
    return;
  }
  await promise;
}

export async function ensureUserProfile(user: User): Promise<number> {
  const path = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const cachedRate = getCachedUserRate(user.uid);

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return cachedRate;
  }

  try {
    const snap = await getDoc(userRef);
    const displayName = clampString(user.displayName || user.email || 'User', 120, 'User');
    const email = clampString(user.email || 'user@example.com', 254, 'user@example.com');
    const validPhoto =
      user.photoURL && user.photoURL.length <= 500 ? user.photoURL : undefined;

    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid: user.uid,
        email,
        displayName,
        defaultRate: cachedRate,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (validPhoto) {
        payload.photoURL = validPhoto;
      }
      await awaitOfflineSafe(setDoc(userRef, payload), OperationType.WRITE, path);
      return cachedRate;
    }

    const data = snap.data();
    const updatePayload: Record<string, unknown> = {
      email,
      displayName,
      updatedAt: serverTimestamp(),
    };
    if (validPhoto) {
      updatePayload.photoURL = validPhoto;
    }
    await awaitOfflineSafe(updateDoc(userRef, updatePayload), OperationType.WRITE, path);

    const rate =
      typeof data.defaultRate === 'number' && Number.isFinite(data.defaultRate)
        ? data.defaultRate
        : cachedRate;
    setCachedUserRate(user.uid, rate);
    return rate;
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    if (msg.includes('offline') || msg.includes('unavailable')) {
      return cachedRate;
    }
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeUserSheets(
  uid: string,
  onData: (sheets: TallySheetDoc[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = 'sheets';
  const q = query(
    collection(db, path),
    where('ownerId', '==', uid),
    limit(150)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: TallySheetDoc[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          ownerId: String(d.ownerId ?? uid),
          title: String(d.title ?? ''),
          sheetDate: String(d.sheetDate ?? ''),
          ratePerThousand: Number(d.ratePerThousand ?? DEFAULT_RATE),
          entryCount: Number(d.entryCount ?? 0),
          totalBricks: Number(d.totalBricks ?? 0),
          totalAmount: Number(d.totalAmount ?? 0),
          createdAtMs: timestampToMs(d.createdAt),
          updatedAtMs: timestampToMs(d.updatedAt),
        };
      });

      list.sort((a, b) => {
        const dateCmp = b.sheetDate.localeCompare(a.sheetDate);
        if (dateCmp !== 0) return dateCmp;
        return b.updatedAtMs - a.updatedAtMs;
      });

      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeUserWorkers(
  uid: string,
  onData: (workers: WorkerProfileDoc[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = 'workers';
  const q = query(
    collection(db, path),
    where('ownerId', '==', uid),
    limit(300)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: WorkerProfileDoc[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          ownerId: String(d.ownerId ?? uid),
          workerKey: String(d.workerKey ?? ''),
          name: String(d.name ?? ''),
          phone: typeof d.phone === 'string' ? d.phone : '',
          address: typeof d.address === 'string' ? d.address : '',
          roleNote: typeof d.roleNote === 'string' ? d.roleNote : '',
          lastSheetDate: String(d.lastSheetDate ?? ''),
          createdAtMs: timestampToMs(d.createdAt),
          updatedAtMs: timestampToMs(d.updatedAt),
        };
      });

      list.sort((a, b) => a.name.localeCompare(b.name));
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeUserEntries(
  uid: string,
  onData: (entries: LedgerEntry[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = 'entries';
  const q = query(
    collection(db, path),
    where('ownerId', '==', uid),
    limit(2000)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: LedgerEntry[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        const rawName = String(d.name ?? '');
        return {
          id: docSnap.id,
          sheetId: String(d.sheetId ?? ''),
          ownerId: String(d.ownerId ?? uid),
          workerKey: String(d.workerKey ?? normalizeWorkerKey(rawName)),
          name: rawName,
          sheetDate: String(d.sheetDate ?? ''),
          ratePerThousand: Number(d.ratePerThousand ?? DEFAULT_RATE),
          qty1: Number(d.qty1 ?? 0),
          qty2: Number(d.qty2 ?? 0),
          orderIndex: Number(d.orderIndex ?? 0),
          createdAt: timestampToMs(d.createdAt),
        };
      });

      items.sort((a, b) => {
        const ordDiff = a.orderIndex - b.orderIndex;
        if (ordDiff !== 0) return ordDiff;
        return a.createdAt - b.createdAt;
      });

      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createTallySheet(
  uid: string,
  params: {
    title: string;
    sheetDate: string;
    ratePerThousand: number;
  }
): Promise<string> {
  const sheetId = createFirestoreId('sheet');
  const path = `sheets/${sheetId}`;
  const cleanRate = clampNumber(params.ratePerThousand, 0, 1000000);
  const cleanTitle = clampString(params.title, 120, getDefaultSheetTitle(params.sheetDate, 'bn'));

  try {
    await awaitOfflineSafe(
      setDoc(doc(db, 'sheets', sheetId), {
        id: sheetId,
        ownerId: uid,
        title: cleanTitle,
        sheetDate: params.sheetDate,
        ratePerThousand: cleanRate,
        entryCount: 0,
        totalBricks: 0,
        totalAmount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
      OperationType.CREATE,
      path
    );
    return sheetId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTallySheetMeta(
  sheetId: string,
  params: {
    title: string;
    sheetDate: string;
    ratePerThousand: number;
    totalBricks: number;
    sheetEntryIds: string[];
  }
): Promise<void> {
  const path = `sheets/${sheetId}`;
  const cleanRate = clampNumber(params.ratePerThousand, 0, 1000000);
  const cleanTitle = clampString(params.title, 120, getDefaultSheetTitle(params.sheetDate, 'bn'));
  const cleanBricks = clampNumber(params.totalBricks, 0, 1000000000);
  const cleanAmount = clampNumber(calculateAmount(cleanBricks, cleanRate), 0, 1000000000);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'sheets', sheetId), {
      title: cleanTitle,
      sheetDate: params.sheetDate,
      ratePerThousand: cleanRate,
      totalAmount: cleanAmount,
      updatedAt: serverTimestamp(),
    });

    // Keep entries belonging to this sheet synced with sheetDate & ratePerThousand
    for (const entryId of params.sheetEntryIds.slice(0, 400)) {
      batch.update(doc(db, 'entries', entryId), {
        sheetDate: params.sheetDate,
        ratePerThousand: cleanRate,
        updatedAt: serverTimestamp(),
      });
    }

    await awaitOfflineSafe(batch.commit(), OperationType.UPDATE, path);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addLedgerEntryWithTotals(params: {
  uid: string;
  sheetId: string;
  sheetDate: string;
  name: string;
  qty1: number;
  qty2: number;
  sheetEntries: LedgerEntry[];
  existingWorkers: WorkerProfileDoc[];
  ratePerThousand: number;
}): Promise<void> {
  const entryId = createFirestoreId('entry');
  const path = `entries/${entryId}`;
  const cleanName = clampString(params.name, 120, 'Entry');
  const workerKey = clampString(normalizeWorkerKey(cleanName), 120, 'entry');
  const cleanQty1 = clampNumber(params.qty1, 0.001, 1000000);
  const cleanQty2 = clampNumber(params.qty2, 0.001, 1000000);
  const cleanRate = clampNumber(params.ratePerThousand, 0, 1000000);

  const nextOrderIndex =
    params.sheetEntries.reduce((max, e) => Math.max(max, e.orderIndex ?? 0), 0) + 1;

  const newBricks = calculateBricks(cleanQty1, cleanQty2);
  const prevBricks = params.sheetEntries.reduce(
    (sum, e) => sum + calculateBricks(e.qty1, e.qty2),
    0
  );
  const nextTotalBricks = clampNumber(
    Math.round((prevBricks + newBricks) * 1000) / 1000,
    0,
    1000000000
  );
  const nextTotalAmount = clampNumber(
    calculateAmount(nextTotalBricks, cleanRate),
    0,
    1000000000
  );

  const existingWorker = params.existingWorkers.find((w) => w.workerKey === workerKey);
  const workerId = existingWorker?.id || makeDeterministicWorkerId(params.uid, workerKey);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'entries', entryId), {
      id: entryId,
      sheetId: params.sheetId,
      ownerId: params.uid,
      workerKey,
      name: cleanName,
      sheetDate: params.sheetDate,
      ratePerThousand: cleanRate,
      qty1: cleanQty1,
      qty2: cleanQty2,
      orderIndex: nextOrderIndex,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'sheets', params.sheetId), {
      entryCount: params.sheetEntries.length + 1,
      totalBricks: nextTotalBricks,
      totalAmount: nextTotalAmount,
      updatedAt: serverTimestamp(),
    });

    if (!existingWorker) {
      batch.set(doc(db, 'workers', workerId), {
        id: workerId,
        ownerId: params.uid,
        workerKey,
        name: cleanName,
        phone: '',
        address: '',
        roleNote: '',
        lastSheetDate: params.sheetDate,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (params.sheetDate > existingWorker.lastSheetDate) {
      batch.update(doc(db, 'workers', workerId), {
        lastSheetDate: params.sheetDate,
        updatedAt: serverTimestamp(),
      });
    }

    await awaitOfflineSafe(batch.commit(), OperationType.WRITE, path);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateLedgerEntryWithTotals(params: {
  uid: string;
  sheetId: string;
  sheetDate: string;
  entryId: string;
  name: string;
  qty1: number;
  qty2: number;
  sheetEntries: LedgerEntry[];
  existingWorkers: WorkerProfileDoc[];
  ratePerThousand: number;
}): Promise<void> {
  const path = `entries/${params.entryId}`;
  const cleanName = clampString(params.name, 120, 'Entry');
  const workerKey = clampString(normalizeWorkerKey(cleanName), 120, 'entry');
  const cleanQty1 = clampNumber(params.qty1, 0.001, 1000000);
  const cleanQty2 = clampNumber(params.qty2, 0.001, 1000000);
  const cleanRate = clampNumber(params.ratePerThousand, 0, 1000000);

  const nextTotalBricks = clampNumber(
    Math.round(
      params.sheetEntries.reduce((sum, e) => {
        if (e.id === params.entryId) {
          return sum + calculateBricks(cleanQty1, cleanQty2);
        }
        return sum + calculateBricks(e.qty1, e.qty2);
      }, 0) * 1000
    ) / 1000,
    0,
    1000000000
  );
  const nextTotalAmount = clampNumber(
    calculateAmount(nextTotalBricks, cleanRate),
    0,
    1000000000
  );

  const existingWorker = params.existingWorkers.find((w) => w.workerKey === workerKey);
  const workerId = existingWorker?.id || makeDeterministicWorkerId(params.uid, workerKey);

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'entries', params.entryId), {
      workerKey,
      name: cleanName,
      qty1: cleanQty1,
      qty2: cleanQty2,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'sheets', params.sheetId), {
      entryCount: params.sheetEntries.length,
      totalBricks: nextTotalBricks,
      totalAmount: nextTotalAmount,
      updatedAt: serverTimestamp(),
    });
    if (!existingWorker) {
      batch.set(doc(db, 'workers', workerId), {
        id: workerId,
        ownerId: params.uid,
        workerKey,
        name: cleanName,
        phone: '',
        address: '',
        roleNote: '',
        lastSheetDate: params.sheetDate,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await awaitOfflineSafe(batch.commit(), OperationType.UPDATE, path);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteLedgerEntryWithTotals(params: {
  sheetId: string;
  entryId: string;
  sheetEntries: LedgerEntry[];
  ratePerThousand: number;
}): Promise<void> {
  const path = `entries/${params.entryId}`;
  const cleanRate = clampNumber(params.ratePerThousand, 0, 1000000);
  const remaining = params.sheetEntries.filter((e) => e.id !== params.entryId);

  const nextTotalBricks = clampNumber(
    Math.round(
      remaining.reduce((sum, e) => sum + calculateBricks(e.qty1, e.qty2), 0) * 1000
    ) / 1000,
    0,
    1000000000
  );
  const nextTotalAmount = clampNumber(
    calculateAmount(nextTotalBricks, cleanRate),
    0,
    1000000000
  );

  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'entries', params.entryId));
    batch.update(doc(db, 'sheets', params.sheetId), {
      entryCount: remaining.length,
      totalBricks: nextTotalBricks,
      totalAmount: nextTotalAmount,
      updatedAt: serverTimestamp(),
    });
    await awaitOfflineSafe(batch.commit(), OperationType.DELETE, path);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearSheetEntries(
  sheetId: string,
  entryIds: string[]
): Promise<void> {
  const path = 'entries';
  try {
    const chunkSize = 400;
    for (let i = 0; i < entryIds.length; i += chunkSize) {
      const chunk = entryIds.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const entryId of chunk) {
        batch.delete(doc(db, 'entries', entryId));
      }
      if (i + chunkSize >= entryIds.length) {
        batch.update(doc(db, 'sheets', sheetId), {
          entryCount: 0,
          totalBricks: 0,
          totalAmount: 0,
          updatedAt: serverTimestamp(),
        });
      }
      await awaitOfflineSafe(batch.commit(), OperationType.DELETE, path);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedEntriesIntoSheet(params: {
  uid: string;
  sheetId: string;
  sheetDate: string;
  entries: Array<{ name: string; qty1: number; qty2: number }>;
  existingSheetEntries: LedgerEntry[];
  existingWorkers: WorkerProfileDoc[];
  ratePerThousand: number;
}): Promise<void> {
  const path = 'entries';
  const cleanRate = clampNumber(params.ratePerThousand, 0, 1000000);
  let nextOrder =
    params.existingSheetEntries.reduce((max, e) => Math.max(max, e.orderIndex ?? 0), 0) + 1;

  const existingBricks = params.existingSheetEntries.reduce(
    (sum, e) => sum + calculateBricks(e.qty1, e.qty2),
    0
  );
  let addedBricks = 0;
  const createdWorkers = new Set<string>(params.existingWorkers.map((w) => w.workerKey));

  try {
    const batch = writeBatch(db);
    for (const item of params.entries) {
      const entryId = createFirestoreId('entry');
      const cleanName = clampString(item.name, 120, 'Entry');
      const workerKey = clampString(normalizeWorkerKey(cleanName), 120, 'entry');
      const cleanQty1 = clampNumber(item.qty1, 0.001, 1000000);
      const cleanQty2 = clampNumber(item.qty2, 0.001, 1000000);
      addedBricks += calculateBricks(cleanQty1, cleanQty2);

      batch.set(doc(db, 'entries', entryId), {
        id: entryId,
        sheetId: params.sheetId,
        ownerId: params.uid,
        workerKey,
        name: cleanName,
        sheetDate: params.sheetDate,
        ratePerThousand: cleanRate,
        qty1: cleanQty1,
        qty2: cleanQty2,
        orderIndex: nextOrder++,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (!createdWorkers.has(workerKey)) {
        createdWorkers.add(workerKey);
        const workerId = makeDeterministicWorkerId(params.uid, workerKey);
        batch.set(doc(db, 'workers', workerId), {
          id: workerId,
          ownerId: params.uid,
          workerKey,
          name: cleanName,
          phone: '',
          address: '',
          roleNote: '',
          lastSheetDate: params.sheetDate,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    const totalBricks = clampNumber(
      Math.round((existingBricks + addedBricks) * 1000) / 1000,
      0,
      1000000000
    );
    const totalAmount = clampNumber(
      calculateAmount(totalBricks, cleanRate),
      0,
      1000000000
    );

    batch.update(doc(db, 'sheets', params.sheetId), {
      entryCount: params.existingSheetEntries.length + params.entries.length,
      totalBricks,
      totalAmount,
      updatedAt: serverTimestamp(),
    });
    await awaitOfflineSafe(batch.commit(), OperationType.WRITE, path);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveWorkerBiodata(params: {
  uid: string;
  workerKey: string;
  existingWorker?: WorkerProfileDoc;
  name: string;
  phone: string;
  address: string;
  roleNote: string;
  lastSheetDate: string;
}): Promise<void> {
  const cleanName = clampString(params.name, 120, 'Worker');
  const cleanPhone = clampOptionalString(params.phone, 30);
  const cleanAddress = clampOptionalString(params.address, 200);
  const cleanRoleNote = clampOptionalString(params.roleNote, 160);
  const workerId =
    params.existingWorker?.id || makeDeterministicWorkerId(params.uid, params.workerKey);
  const path = `workers/${workerId}`;

  try {
    if (!params.existingWorker) {
      await awaitOfflineSafe(
        setDoc(doc(db, 'workers', workerId), {
          id: workerId,
          ownerId: params.uid,
          workerKey: params.workerKey,
          name: cleanName,
          phone: cleanPhone,
          address: cleanAddress,
          roleNote: cleanRoleNote,
          lastSheetDate: params.lastSheetDate,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
        OperationType.WRITE,
        path
      );
    } else {
      await awaitOfflineSafe(
        updateDoc(doc(db, 'workers', workerId), {
          name: cleanName,
          phone: cleanPhone,
          address: cleanAddress,
          roleNote: cleanRoleNote,
          lastSheetDate: params.lastSheetDate,
          updatedAt: serverTimestamp(),
        }),
        OperationType.WRITE,
        path
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteTallySheetAndEntries(
  uid: string,
  sheetId: string
): Promise<void> {
  const path = `sheets/${sheetId}`;
  try {
    const entriesQuery = query(
      collection(db, 'entries'),
      where('ownerId', '==', uid),
      where('sheetId', '==', sheetId),
      limit(500)
    );
    const snap = await getDocs(entriesQuery);
    const ids = snap.docs.map((d) => d.id);

    const chunkSize = 400;
    if (ids.length === 0) {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'sheets', sheetId));
      await awaitOfflineSafe(batch.commit(), OperationType.DELETE, path);
      return;
    }

    for (let i = 0; i < ids.length; i += chunkSize) {
      const chunk = ids.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.delete(doc(db, 'entries', id));
      }
      if (i + chunkSize >= ids.length) {
        batch.delete(doc(db, 'sheets', sheetId));
      }
      await awaitOfflineSafe(batch.commit(), OperationType.DELETE, path);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncDailyChartToDatabase(params: {
  uid: string;
  sheetId: string;
  title: string;
  sheetDate: string;
  ratePerThousand: number;
  sheetEntries: LedgerEntry[];
  existingWorkers: WorkerProfileDoc[];
}): Promise<void> {
  const path = `sheets/${params.sheetId}`;
  const cleanRate = clampNumber(params.ratePerThousand, 0, 1000000);
  const cleanTitle = clampString(
    params.title,
    120,
    getDefaultSheetTitle(params.sheetDate, 'bn')
  );
  const totalBricks = clampNumber(
    Math.round(
      params.sheetEntries.reduce((sum, e) => sum + calculateBricks(e.qty1, e.qty2), 0) *
        1000
    ) / 1000,
    0,
    1000000000
  );
  const totalAmount = clampNumber(
    calculateAmount(totalBricks, cleanRate),
    0,
    1000000000
  );

  const workerMap = new Map(params.existingWorkers.map((w) => [w.workerKey, w]));
  const distinctWorkersInSheet = new Map<string, string>();
  for (const e of params.sheetEntries) {
    const key = e.workerKey || normalizeWorkerKey(e.name);
    if (!distinctWorkersInSheet.has(key)) {
      distinctWorkersInSheet.set(key, e.name);
    }
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'sheets', params.sheetId), {
      title: cleanTitle,
      sheetDate: params.sheetDate,
      ratePerThousand: cleanRate,
      entryCount: params.sheetEntries.length,
      totalBricks,
      totalAmount,
      updatedAt: serverTimestamp(),
    });

    for (const entry of params.sheetEntries.slice(0, 350)) {
      batch.update(doc(db, 'entries', entry.id), {
        sheetDate: params.sheetDate,
        ratePerThousand: cleanRate,
        updatedAt: serverTimestamp(),
      });
    }

    for (const [workerKey, displayName] of distinctWorkersInSheet.entries()) {
      const existingWorker = workerMap.get(workerKey);
      const workerId =
        existingWorker?.id || makeDeterministicWorkerId(params.uid, workerKey);
      if (!existingWorker) {
        batch.set(doc(db, 'workers', workerId), {
          id: workerId,
          ownerId: params.uid,
          workerKey,
          name: clampString(displayName, 120, 'Worker'),
          phone: '',
          address: '',
          roleNote: '',
          lastSheetDate: params.sheetDate,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (params.sheetDate > existingWorker.lastSheetDate) {
        batch.update(doc(db, 'workers', workerId), {
          lastSheetDate: params.sheetDate,
          updatedAt: serverTimestamp(),
        });
      }
    }

    await awaitOfflineSafe(batch.commit(), OperationType.WRITE, path);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncOfflineWorkspaceToFirestore(params: {
  uid: string;
  sheets: TallySheetDoc[];
  workers: WorkerProfileDoc[];
  entries: LedgerEntry[];
}): Promise<number> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return 0;
  }

  const validDate = (val: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(val) ? val : new Date().toISOString().slice(0, 10);

  if (
    params.sheets.length === 0 &&
    params.workers.length === 0 &&
    params.entries.length === 0
  ) {
    return 0;
  }

  let syncedCount = 0;

  try {
    // 1. Sync worker profiles (create missing or update non-empty biodata safely)
    const workerByKey = new Map<string, WorkerProfileDoc>();
    for (const w of params.workers) {
      const key = clampString(w.workerKey || normalizeWorkerKey(w.name), 120, 'worker');
      workerByKey.set(key, w);
    }

    for (const entry of params.entries) {
      const cleanName = clampString(entry.name, 120, 'Worker');
      const key = clampString(entry.workerKey || normalizeWorkerKey(cleanName), 120, 'worker');
      if (!workerByKey.has(key)) {
        workerByKey.set(key, {
          id: makeDeterministicWorkerId(params.uid, key),
          ownerId: params.uid,
          workerKey: key,
          name: cleanName,
          phone: '',
          address: '',
          roleNote: '',
          lastSheetDate: validDate(entry.sheetDate),
          createdAtMs: Date.now(),
          updatedAtMs: Date.now(),
        });
      }
    }

    const workerEntries = Array.from(workerByKey.entries());
    for (let i = 0; i < workerEntries.length; i += 200) {
      const chunk = workerEntries.slice(i, i + 200);
      const batch = writeBatch(db);
      let hasWrites = false;

      for (const [workerKey, w] of chunk) {
        const workerId = makeDeterministicWorkerId(params.uid, workerKey);
        const workerRef = doc(db, 'workers', workerId);
        const snap = await getDoc(workerRef);
        const cleanName = clampString(w.name, 120, 'Worker');
        const cleanPhone = clampOptionalString(w.phone || '', 30);
        const cleanAddress = clampOptionalString(w.address || '', 200);
        const cleanRoleNote = clampOptionalString(w.roleNote || '', 160);
        const sheetDate = validDate(w.lastSheetDate);

        if (!snap.exists()) {
          batch.set(workerRef, {
            id: workerId,
            ownerId: params.uid,
            workerKey,
            name: cleanName,
            phone: cleanPhone,
            address: cleanAddress,
            roleNote: cleanRoleNote,
            lastSheetDate: sheetDate,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          hasWrites = true;
        } else {
          const existing = snap.data();
          const prevDate = String(existing.lastSheetDate || '');
          batch.update(workerRef, {
            name: cleanName || String(existing.name || 'Worker'),
            phone: cleanPhone || String(existing.phone || ''),
            address: cleanAddress || String(existing.address || ''),
            roleNote: cleanRoleNote || String(existing.roleNote || ''),
            lastSheetDate: sheetDate > prevDate ? sheetDate : prevDate || sheetDate,
            updatedAt: serverTimestamp(),
          });
          hasWrites = true;
        }
      }

      if (hasWrites) {
        await batch.commit();
      }
    }

    // 2. Sync each offline sheet (commit sheet FIRST so isSheetOwner exists() passes for entries)
    for (const offlineSheet of params.sheets) {
      const sheetId = createFirestoreId('sheet');
      const sheetDate = validDate(offlineSheet.sheetDate);
      const cleanRate = clampNumber(offlineSheet.ratePerThousand, 0, 1000000);
      const cleanTitle = clampString(
        offlineSheet.title,
        120,
        getDefaultSheetTitle(sheetDate, 'bn')
      );

      const sheetEntries = params.entries.filter((e) => e.sheetId === offlineSheet.id);
      const totalBricks = clampNumber(
        Math.round(
          sheetEntries.reduce(
            (sum, e) =>
              sum +
              calculateBricks(
                clampNumber(e.qty1, 0.001, 1000000),
                clampNumber(e.qty2, 0.001, 1000000)
              ),
            0
          ) * 1000
        ) / 1000,
        0,
        1000000000
      );
      const totalAmount = clampNumber(
        calculateAmount(totalBricks, cleanRate),
        0,
        1000000000
      );

      await setDoc(doc(db, 'sheets', sheetId), {
        id: sheetId,
        ownerId: params.uid,
        title: cleanTitle,
        sheetDate,
        ratePerThousand: cleanRate,
        entryCount: sheetEntries.length,
        totalBricks,
        totalAmount,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      for (let i = 0; i < sheetEntries.length; i += 350) {
        const chunk = sheetEntries.slice(i, i + 350);
        const batch = writeBatch(db);
        chunk.forEach((e, idx) => {
          const entryId = createFirestoreId('entry');
          const cleanName = clampString(e.name, 120, 'Entry');
          const workerKey = clampString(
            e.workerKey || normalizeWorkerKey(cleanName),
            120,
            'entry'
          );
          batch.set(doc(db, 'entries', entryId), {
            id: entryId,
            sheetId,
            ownerId: params.uid,
            workerKey,
            name: cleanName,
            sheetDate,
            ratePerThousand: cleanRate,
            qty1: clampNumber(e.qty1, 0.001, 1000000),
            qty2: clampNumber(e.qty2, 0.001, 1000000),
            orderIndex: i + idx + 1,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });
        await batch.commit();
      }

      syncedCount += 1;
    }

    return syncedCount;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'sheets');
  }
}

export const BOOTSTRAPPED_ADMIN_EMAIL = 'animationbisnu34@gmail.com';

export async function checkIsUserAdmin(user: User | null): Promise<boolean> {
  if (!user) return false;
  const emailLower = (user.email || '').trim().toLowerCase();
  if (emailLower === BOOTSTRAPPED_ADMIN_EMAIL) {
    return true;
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export interface AdminGlobalSnapshot {
  users: UserAccountDoc[];
  sheets: TallySheetDoc[];
  workers: WorkerProfileDoc[];
  entries: LedgerEntry[];
  admins: AdminAccountDoc[];
}

export async function fetchAdminGlobalSnapshot(): Promise<AdminGlobalSnapshot> {
  let currentPath = 'users';
  try {
    const [usersSnap, sheetsSnap, workersSnap, entriesSnap, adminsSnap] =
      await Promise.all([
        getDocs(query(collection(db, 'users'), limit(300))),
        getDocs(query(collection(db, 'sheets'), limit(500))),
        getDocs(query(collection(db, 'workers'), limit(600))),
        getDocs(query(collection(db, 'entries'), limit(2000))),
        getDocs(query(collection(db, 'admins'), limit(100))),
      ]);

    const users: UserAccountDoc[] = usersSnap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        uid: String(d.uid ?? docSnap.id),
        email: String(d.email ?? ''),
        displayName: String(d.displayName ?? ''),
        photoURL: typeof d.photoURL === 'string' ? d.photoURL : undefined,
        defaultRate: Number(d.defaultRate ?? DEFAULT_RATE),
        createdAtMs: timestampToMs(d.createdAt),
        updatedAtMs: timestampToMs(d.updatedAt),
      };
    });
    users.sort((a, b) => b.updatedAtMs - a.updatedAtMs);

    currentPath = 'sheets';
    const sheets: TallySheetDoc[] = sheetsSnap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: String(d.ownerId ?? ''),
        title: String(d.title ?? ''),
        sheetDate: String(d.sheetDate ?? ''),
        ratePerThousand: Number(d.ratePerThousand ?? DEFAULT_RATE),
        entryCount: Number(d.entryCount ?? 0),
        totalBricks: Number(d.totalBricks ?? 0),
        totalAmount: Number(d.totalAmount ?? 0),
        createdAtMs: timestampToMs(d.createdAt),
        updatedAtMs: timestampToMs(d.updatedAt),
      };
    });
    sheets.sort((a, b) => {
      const dateCmp = b.sheetDate.localeCompare(a.sheetDate);
      if (dateCmp !== 0) return dateCmp;
      return b.updatedAtMs - a.updatedAtMs;
    });

    currentPath = 'workers';
    const workers: WorkerProfileDoc[] = workersSnap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        ownerId: String(d.ownerId ?? ''),
        workerKey: String(d.workerKey ?? ''),
        name: String(d.name ?? ''),
        phone: typeof d.phone === 'string' ? d.phone : '',
        address: typeof d.address === 'string' ? d.address : '',
        roleNote: typeof d.roleNote === 'string' ? d.roleNote : '',
        lastSheetDate: String(d.lastSheetDate ?? ''),
        createdAtMs: timestampToMs(d.createdAt),
        updatedAtMs: timestampToMs(d.updatedAt),
      };
    });
    workers.sort((a, b) => a.name.localeCompare(b.name));

    currentPath = 'entries';
    const entries: LedgerEntry[] = entriesSnap.docs.map((docSnap) => {
      const d = docSnap.data();
      const rawName = String(d.name ?? '');
      return {
        id: docSnap.id,
        sheetId: String(d.sheetId ?? ''),
        ownerId: String(d.ownerId ?? ''),
        workerKey: String(d.workerKey ?? normalizeWorkerKey(rawName)),
        name: rawName,
        sheetDate: String(d.sheetDate ?? ''),
        ratePerThousand: Number(d.ratePerThousand ?? DEFAULT_RATE),
        qty1: Number(d.qty1 ?? 0),
        qty2: Number(d.qty2 ?? 0),
        orderIndex: Number(d.orderIndex ?? 0),
        createdAt: timestampToMs(d.createdAt),
      };
    });
    entries.sort((a, b) => {
      const dateCmp = b.sheetDate.localeCompare(a.sheetDate);
      if (dateCmp !== 0) return dateCmp;
      return a.orderIndex - b.orderIndex;
    });

    currentPath = 'admins';
    const admins: AdminAccountDoc[] = adminsSnap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        uid: String(d.uid ?? docSnap.id),
        email: typeof d.email === 'string' ? d.email : undefined,
        addedBy: String(d.addedBy ?? ''),
        createdAtMs: timestampToMs(d.createdAt),
      };
    });

    return { users, sheets, workers, entries, admins };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, currentPath);
  }
}

export async function grantAdminAccess(params: {
  targetUid: string;
  addedByUid: string;
  email?: string;
}): Promise<void> {
  const cleanUid = params.targetUid.trim();
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanUid)) {
    throw new Error('Invalid UID format.');
  }
  const cleanEmail = params.email?.trim().slice(0, 254);
  const path = `admins/${cleanUid}`;
  try {
    const payload: Record<string, unknown> = {
      uid: cleanUid,
      addedBy: params.addedByUid,
      createdAt: serverTimestamp(),
    };
    if (cleanEmail && cleanEmail.length >= 3) {
      payload.email = cleanEmail;
    }
    await setDoc(doc(db, 'admins', cleanUid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function revokeAdminAccess(targetUid: string): Promise<void> {
  const cleanUid = targetUid.trim();
  const path = `admins/${cleanUid}`;
  try {
    await deleteDoc(doc(db, 'admins', cleanUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
