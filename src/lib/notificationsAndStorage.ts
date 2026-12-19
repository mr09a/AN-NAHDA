import { getAssetUrl } from './appVersion';
import type { LangMode } from '../types/madrasa';

export interface NotificationPrefs {
  enabled: boolean;
  noticesAndHolidays: boolean;
  storageAndBackup: boolean;
  feesAndDocs: boolean;
  appUpdates: boolean;
}

export interface StorageHealthSnapshot {
  supported: boolean;
  persisted: boolean;
  usageBytes: number;
  quotaBytes: number;
  usagePercent: number;
  usageLabel: string;
  quotaLabel: string;
  isLowStorageWarning: boolean;
}

const PREFS_KEY = 'annahda_notify_prefs_v1';
const NOTIFIED_TAGS_KEY = 'annahda_notified_tags_v1';

const DEFAULT_PREFS: NotificationPrefs = {
  enabled: true,
  noticesAndHolidays: true,
  storageAndBackup: true,
  feesAndDocs: true,
  appUpdates: true,
};

export function getNotificationPrefs(): NotificationPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<NotificationPrefs>;
    return {
      enabled: parsed.enabled ?? true,
      noticesAndHolidays: parsed.noticesAndHolidays ?? true,
      storageAndBackup: parsed.storageAndBackup ?? true,
      feesAndDocs: parsed.feesAndDocs ?? true,
      appUpdates: parsed.appUpdates ?? true,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function saveNotificationPrefs(next: NotificationPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function formatBytesCompact(bytes: number, lang: LangMode = 'bn'): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return lang === 'bn' ? '০ KB' : '0 KB';
  }
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  const formatted = idx === 0 ? String(Math.round(val)) : val.toFixed(val >= 100 ? 0 : 1);
  return `${formatted} ${units[idx]}`;
}

export async function getStorageHealthSnapshot(
  lang: LangMode = 'bn'
): Promise<StorageHealthSnapshot> {
  if (typeof navigator === 'undefined' || !navigator.storage) {
    return {
      supported: false,
      persisted: false,
      usageBytes: 0,
      quotaBytes: 0,
      usagePercent: 0,
      usageLabel: formatBytesCompact(0, lang),
      quotaLabel: formatBytesCompact(0, lang),
      isLowStorageWarning: false,
    };
  }

  let persisted = false;
  let usageBytes = 0;
  let quotaBytes = 0;

  try {
    if (typeof navigator.storage.persisted === 'function') {
      persisted = await navigator.storage.persisted();
    }
  } catch {
    persisted = false;
  }

  try {
    if (typeof navigator.storage.estimate === 'function') {
      const est = await navigator.storage.estimate();
      usageBytes = est.usage ?? 0;
      quotaBytes = est.quota ?? 0;
    }
  } catch {
    // ignore
  }

  const usagePercent =
    quotaBytes > 0 ? Math.min(100, Math.round((usageBytes / quotaBytes) * 1000) / 10) : 0;

  return {
    supported: true,
    persisted,
    usageBytes,
    quotaBytes,
    usagePercent,
    usageLabel: formatBytesCompact(usageBytes, lang),
    quotaLabel: formatBytesCompact(quotaBytes, lang),
    isLowStorageWarning: usagePercent >= 75,
  };
}

export async function requestPersistentStorage(
  lang: LangMode = 'bn'
): Promise<StorageHealthSnapshot> {
  try {
    if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
      await navigator.storage.persist();
    }
  } catch {
    // ignore
  }
  return getStorageHealthSnapshot(lang);
}

export function getBrowserNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestNotificationAccess(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    if (result === 'granted') {
      const current = getNotificationPrefs();
      saveNotificationPrefs({ ...current, enabled: true });
      await requestPersistentStorage();
    }
    return result;
  } catch {
    return Notification.permission;
  }
}

function wasTagNotifiedRecently(tag: string, cooldownMs: number): boolean {
  try {
    const raw = localStorage.getItem(NOTIFIED_TAGS_KEY);
    if (!raw) return false;
    const map = JSON.parse(raw) as Record<string, number>;
    const last = map[tag];
    if (!last) return false;
    return Date.now() - last < cooldownMs;
  } catch {
    return false;
  }
}

function markTagNotified(tag: string): void {
  try {
    const raw = localStorage.getItem(NOTIFIED_TAGS_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    map[tag] = Date.now();
    // Prune older than 30 days
    const cutoff = Date.now() - 30 * 86400_000;
    for (const key of Object.keys(map)) {
      if (map[key] < cutoff) delete map[key];
    }
    localStorage.setItem(NOTIFIED_TAGS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export async function sendDeviceNotification(
  title: string,
  body: string,
  options?: { tag?: string; cooldownMs?: number; force?: boolean }
): Promise<boolean> {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return false;
  }
  if (Notification.permission !== 'granted') return false;
  const prefs = getNotificationPrefs();
  if (!prefs.enabled && !options?.force) return false;

  const tag = options?.tag;
  const cooldownMs = options?.cooldownMs ?? 12 * 3600_000;
  if (tag && !options?.force && wasTagNotifiedRecently(tag, cooldownMs)) {
    return false;
  }

  const iconUrl = getAssetUrl('pwa-192x192.png');

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon: iconUrl,
          badge: iconUrl,
          tag,
        });
        if (tag) markTagNotified(tag);
        return true;
      }
    }
  } catch {
    // fallback to window Notification
  }

  try {
    new Notification(title, {
      body,
      icon: iconUrl,
      tag,
    });
    if (tag) markTagNotified(tag);
    return true;
  } catch {
    return false;
  }
}

/**
 * Device-local storage usage in megabytes, from navigator.storage.estimate().
 * This measures this device/browser's local (offline cache) storage only —
 * it is NOT Firestore server usage, which cannot be measured from the app.
 */
export function formatMegabytes(bytes: number): string {
  const mb = Math.max(0, Number(bytes) || 0) / (1024 * 1024);
  return `${mb >= 100 ? mb.toFixed(0) : mb.toFixed(2)} MB`;
}
