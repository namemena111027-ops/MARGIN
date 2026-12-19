import type { AppData } from '../domain/types';
import { migrate } from './migrations';
import { validateAppData } from './schema';

/**
 * localStorage persistence. The whole dataset is one JSON document under
 * DATA_KEY. Writes are synchronous so callers know immediately whether the
 * data was really stored (the UI never reports "saved" on a failed write).
 */

export const DATA_KEY = 'margin.data';
export const SNAPSHOT_KEY = 'margin.snapshot';
export const CORRUPT_KEY_PREFIX = 'margin.corrupt.';

export type LoadResult =
  | { status: 'empty' }
  | { status: 'ok'; data: AppData; warnings: string[]; migratedFrom: number | null }
  | { status: 'corrupt'; error: string; preservedKey: string | null }
  | { status: 'unavailable' };

export type SaveResult = { ok: true } | { ok: false; reason: 'quota' | 'unavailable' | 'unknown'; message: string };

function getStorage(): Storage | null {
  try {
    const s = globalThis.localStorage;
    if (!s) return null;
    // A full origin can still be read. Check access without allocating a key.
    void s.length;
    return s;
  } catch {
    return null;
  }
}

export function isStorageAvailable(): boolean {
  return getStorage() !== null;
}

export function loadData(): LoadResult {
  const storage = getStorage();
  if (!storage) return { status: 'unavailable' };
  let raw: string | null;
  try {
    raw = storage.getItem(DATA_KEY);
  } catch {
    return { status: 'unavailable' };
  }
  if (raw === null) return { status: 'empty' };

  const preserve = (): string | null => {
    // Never silently discard what we could not read: keep a copy the user can download.
    const previous = listPreservedCorruptData().find((entry) => entry.raw === raw);
    if (previous) return previous.key;
    const key = `${CORRUPT_KEY_PREFIX}${Date.now()}`;
    try {
      storage.setItem(key, raw);
      return key;
    } catch {
      return null;
    }
  };

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { status: 'corrupt', error: '本機資料無法解析（JSON 格式錯誤）', preservedKey: preserve() };
  }
  const m = migrate(parsed);
  if (!m.ok) return { status: 'corrupt', error: m.error, preservedKey: preserve() };
  const v = validateAppData(m.doc);
  if (!v.ok) return { status: 'corrupt', error: v.errors.join('；'), preservedKey: preserve() };
  if (m.migrated) {
    // Keep the pre-migration document so an upgrade can be undone.
    try {
      storage.setItem(SNAPSHOT_KEY, JSON.stringify({ reason: 'migration', at: new Date().toISOString(), raw }));
    } catch {
      /* the migrated data is still usable in memory */
    }
  }
  return { status: 'ok', data: v.data, warnings: v.warnings, migratedFrom: m.migrated ? m.fromVersion : null };
}

function classify(error: unknown): SaveResult {
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED') {
    return { ok: false, reason: 'quota', message: '瀏覽器儲存空間已滿，變更沒有被儲存。請匯出備份並刪除不需要的資料。' };
  }
  return { ok: false, reason: 'unknown', message: '無法寫入本機儲存，變更沒有被儲存。' };
}

export function saveData(data: AppData): SaveResult {
  const storage = getStorage();
  if (!storage) return { ok: false, reason: 'unavailable', message: '此瀏覽器停用了本機儲存，資料只會保留到關閉分頁為止。' };
  try {
    storage.setItem(DATA_KEY, JSON.stringify(data));
    return { ok: true };
  } catch (error) {
    return classify(error);
  }
}

export interface Snapshot {
  reason: 'restore' | 'reset' | 'migration' | 'clear-demo';
  at: string;
  raw: string;
}

/** Stores the current dataset before a destructive operation so it can be undone once. */
export function saveSnapshot(data: AppData, reason: Snapshot['reason']): boolean {
  const storage = getStorage();
  if (!storage) return false;
  try {
    storage.setItem(SNAPSHOT_KEY, JSON.stringify({ reason, at: new Date().toISOString(), raw: JSON.stringify(data) } satisfies Snapshot));
    return true;
  } catch {
    return false;
  }
}

export function readSnapshot(): Snapshot | null {
  const storage = getStorage();
  const raw = storage?.getItem(SNAPSHOT_KEY);
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as Snapshot;
    return typeof s.raw === 'string' && typeof s.at === 'string' ? s : null;
  } catch {
    return null;
  }
}

export function clearSnapshot(): void {
  getStorage()?.removeItem(SNAPSHOT_KEY);
}

export function listPreservedCorruptData(): { key: string; raw: string }[] {
  const storage = getStorage();
  if (!storage) return [];
  const out: { key: string; raw: string }[] = [];
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (key?.startsWith(CORRUPT_KEY_PREFIX)) out.push({ key, raw: storage.getItem(key) ?? '' });
  }
  return out;
}

export function removeKey(key: string): void {
  getStorage()?.removeItem(key);
}

/** Approximate bytes used by MARGIN keys (UTF-16 → 2 bytes per char). */
export function storageUsage(): number {
  const storage = getStorage();
  if (!storage) return 0;
  let total = 0;
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i);
    if (key?.startsWith('margin.')) total += (key.length + (storage.getItem(key)?.length ?? 0)) * 2;
  }
  return total;
}
