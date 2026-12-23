/**
 * Real offline pending-write queue tracker for Firestore persistent local cache.
 * Records only genuine user mutations initiated while offline or awaiting server
 * confirmation — never emits fake telemetry or simulated sync delays.
 */

export type PendingWriteStatus = 'queued' | 'syncing' | 'failed';

export interface PendingWriteItem {
  id: string;
  labelBn: string;
  labelEn: string;
  createdAtMs: number;
  status: PendingWriteStatus;
  errorMsg?: string;
}

type Listener = (items: PendingWriteItem[]) => void;

const STORAGE_KEY = 'annahda_pending_writes_v1';
const MAX_STORED_ITEMS = 40;

let memoryItems: PendingWriteItem[] | null = null;
const listeners = new Set<Listener>();

function loadItems(): PendingWriteItem[] {
  if (memoryItems !== null) return memoryItems;
  try {
    if (typeof localStorage === 'undefined') {
      memoryItems = [];
      return memoryItems;
    }
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      memoryItems = [];
      return memoryItems;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      memoryItems = [];
      return memoryItems;
    }
    memoryItems = parsed
      .filter(
        (x): x is PendingWriteItem =>
          Boolean(x) &&
          typeof x.id === 'string' &&
          typeof x.labelBn === 'string' &&
          typeof x.createdAtMs === 'number'
      )
      .slice(0, MAX_STORED_ITEMS);
  } catch {
    memoryItems = [];
  }
  return memoryItems;
}

function persistAndEmit(items: PendingWriteItem[]): void {
  memoryItems = items.slice(0, MAX_STORED_ITEMS);
  try {
    if (typeof localStorage !== 'undefined') {
      if (memoryItems.length === 0) {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(memoryItems));
      }
    }
  } catch {
    // ignore storage quota errors
  }
  const snapshot = memoryItems.slice();
  listeners.forEach((fn) => fn(snapshot));
}

export function getPendingWrites(): PendingWriteItem[] {
  return loadItems().slice();
}

export function subscribePendingWrites(listener: Listener): () => void {
  listeners.add(listener);
  listener(getPendingWrites());
  return () => {
    listeners.delete(listener);
  };
}

export function trackPendingWrite(labelBn: string, labelEn: string): string {
  const id = `pw_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const item: PendingWriteItem = {
    id,
    labelBn,
    labelEn,
    createdAtMs: Date.now(),
    status: typeof navigator !== 'undefined' && navigator.onLine === false ? 'queued' : 'syncing',
  };
  persistAndEmit([item, ...loadItems()]);
  return id;
}

export function completePendingWrite(id: string): void {
  const current = loadItems();
  const next = current.filter((item) => item.id !== id);
  if (next.length !== current.length) {
    persistAndEmit(next);
  }
}

export function failPendingWrite(id: string, errorMsg: string): void {
  const next = loadItems().map((item) =>
    item.id === id ? { ...item, status: 'failed' as const, errorMsg } : item
  );
  persistAndEmit(next);
}

export function markQueuedAsSyncing(): void {
  const current = loadItems();
  let changed = false;
  const next = current.map((item) => {
    if (item.status === 'queued') {
      changed = true;
      return { ...item, status: 'syncing' as const };
    }
    return item;
  });
  if (changed) persistAndEmit(next);
}

export function clearSettledQueuedWrites(): void {
  const current = loadItems();
  const next = current.filter((item) => item.status === 'failed');
  if (next.length !== current.length) {
    persistAndEmit(next);
  }
}

export function dismissFailedPendingWrite(id: string): void {
  const current = loadItems();
  const next = current.filter((item) => item.id !== id);
  if (next.length !== current.length) {
    persistAndEmit(next);
  }
}

/**
 * Helper to track any async Firestore mutation in the offline queue.
 * - While offline: Firestore resolves writes locally or keeps them queued in IndexedDB,
 *   so we mark the item `queued` until `waitForPendingWrites(db)` settles on reconnect.
 * - While online: removes immediately once the server promise resolves, or marks `failed`
 *   with a readable Bengali/English message if rejected.
 */
export async function withPendingWriteTracking<T>(
  labelBn: string,
  labelEn: string,
  action: () => Promise<T>
): Promise<T> {
  const wasOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
  const id = trackPendingWrite(labelBn, labelEn);
  try {
    const result = await action();
    if (wasOffline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      const next = loadItems().map((item) =>
        item.id === id ? { ...item, status: 'queued' as const } : item
      );
      persistAndEmit(next);
    } else {
      completePendingWrite(id);
    }
    return result;
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message.slice(0, 140)
        : 'সংরক্ষণ সম্পন্ন হয়নি। আবার চেষ্টা করুন।';
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const next = loadItems().map((item) =>
        item.id === id ? { ...item, status: 'queued' as const } : item
      );
      persistAndEmit(next);
    } else {
      failPendingWrite(id, msg);
    }
    throw err;
  }
}
