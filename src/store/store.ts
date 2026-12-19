import { useSyncExternalStore } from 'react';
import { emptyAppData } from '../data/defaults';
import { newId, nowTimestamp } from '../domain/ids';
import type { ActivityAction, AppData } from '../domain/types';
import { DATA_KEY, loadData, saveData } from '../services/storage';

/**
 * The single source of truth for all persisted data.
 *
 * Every change goes through `commit`, which writes to localStorage first and
 * only publishes the new state if the write succeeded. If it fails, the
 * in-memory state stays as it was and the caller gets the error, so the UI
 * never shows data that is not actually stored.
 */

export type BootStatus =
  | { kind: 'new' }
  | { kind: 'loaded'; warnings: string[]; migratedFrom: number | null }
  | { kind: 'corrupt'; error: string; preservedKey: string | null }
  | { kind: 'unavailable' };

export type PersistenceMode = 'local' | 'memory';

interface Internal {
  data: AppData;
  mode: PersistenceMode;
  boot: BootStatus;
  lastSaveError: string | null;
}

const ACTIVITY_LIMIT = 200;

function boot(): Internal {
  const r = loadData();
  switch (r.status) {
    case 'ok':
      return { data: r.data, mode: 'local', boot: { kind: 'loaded', warnings: r.warnings, migratedFrom: r.migratedFrom }, lastSaveError: null };
    case 'empty':
      return { data: emptyAppData(), mode: 'local', boot: { kind: 'new' }, lastSaveError: null };
    case 'corrupt':
      return { data: emptyAppData(), mode: r.preservedKey ? 'local' : 'memory', boot: { kind: 'corrupt', error: r.error, preservedKey: r.preservedKey }, lastSaveError: null };
    case 'unavailable':
      return { data: emptyAppData(), mode: 'memory', boot: { kind: 'unavailable' }, lastSaveError: null };
  }
}

let internal: Internal = boot();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const store = {
  getData: (): AppData => internal.data,
  getMode: (): PersistenceMode => internal.mode,
  getBoot: (): BootStatus => internal.boot,
  getLastSaveError: (): string | null => internal.lastSaveError,
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  /** Test helper and cross-tab sync: replace state without writing. */
  replace(data: AppData, bootStatus?: BootStatus) {
    internal = { ...internal, data, boot: bootStatus ?? internal.boot, lastSaveError: null };
    emit();
  },
  /** Re-run the boot sequence (used by tests). */
  reboot() {
    internal = boot();
    emit();
  },
};

export type CommitResult = { ok: true } | { ok: false; error: string };

export interface ActivityInput {
  action: ActivityAction;
  summary: string;
}

/**
 * Applies `mutate` to the current data, persists, then publishes.
 * `mutate` must return a new object (never mutate its argument).
 */
export function commit(mutate: (data: AppData) => AppData, activity?: ActivityInput): CommitResult {
  const prev = internal.data;
  let next = mutate(prev);
  if (next === prev) return { ok: true };
  if (activity) {
    next = {
      ...next,
      activity: [{ id: newId('act'), at: nowTimestamp(), ...activity }, ...next.activity].slice(0, ACTIVITY_LIMIT),
    };
  }
  if (internal.mode === 'local') {
    const saved = saveData(next);
    if (!saved.ok) {
      internal = { ...internal, lastSaveError: saved.message };
      emit();
      return { ok: false, error: saved.message };
    }
  }
  internal = { ...internal, data: next, lastSaveError: null };
  emit();
  return { ok: true };
}

/** Subscribe to a slice of the data. The selector must return a value from the state (no new objects). */
export function useAppData<T>(selector: (data: AppData) => T): T {
  return useSyncExternalStore(store.subscribe, () => selector(internal.data), () => selector(internal.data));
}

export function usePersistence(): { mode: PersistenceMode; boot: BootStatus; lastSaveError: string | null } {
  const mode = useSyncExternalStore(store.subscribe, () => internal.mode);
  const bootStatus = useSyncExternalStore(store.subscribe, () => internal.boot);
  const lastSaveError = useSyncExternalStore(store.subscribe, () => internal.lastSaveError);
  return { mode, boot: bootStatus, lastSaveError };
}

/**
 * Keeps several open tabs consistent: when another tab saves, reload from storage
 * instead of later overwriting its changes with a stale copy.
 */
export function startCrossTabSync(onExternalChange: () => void): () => void {
  const handler = (e: StorageEvent) => {
    if (e.key !== DATA_KEY || e.storageArea !== localStorage) return;
    const r = loadData();
    if (r.status === 'ok') {
      internal = { ...internal, data: r.data };
      emit();
      onExternalChange();
    }
  };
  window.addEventListener('storage', handler);
  return () => window.removeEventListener('storage', handler);
}
