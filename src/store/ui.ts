import { useSyncExternalStore } from 'react';
import { monthOf, toLocalISODate } from '../domain/dates';
import type { ISODate, MonthKey, TransactionType } from '../domain/types';

/**
 * Ephemeral UI state (not part of the financial data): selected month, toasts,
 * the global transaction form and layout preferences.
 */

export type ToastKind = 'success' | 'error' | 'info';

export interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
  /** Errors stay until dismissed. */
  persistent: boolean;
  action?: { label: string; onAction: () => void };
  duration: number;
}

export interface TransactionDefaults {
  type?: TransactionType;
  categoryId?: string;
  date?: ISODate;
  refundOf?: string;
  title?: string;
  amountText?: string;
  accountId?: string;
}

export type OpenTransactionForm =
  | { mode: 'create'; defaults?: TransactionDefaults; onCreated?: (id: string) => void }
  | { mode: 'edit'; id: string };

export type TransactionFormState = { open: false } | ({ open: true } & OpenTransactionForm);

interface UIState {
  today: ISODate;
  month: MonthKey;
  monthSelection: number;
  toasts: Toast[];
  txForm: TransactionFormState;
  sidebarCollapsed: boolean;
}

const UI_KEY = 'margin.ui';

function readCollapsed(): boolean {
  try {
    return JSON.parse(localStorage.getItem(UI_KEY) ?? '{}').sidebarCollapsed === true;
  } catch {
    return false;
  }
}

const initialToday = toLocalISODate();
let state: UIState = {
  today: initialToday,
  month: monthOf(initialToday),
  monthSelection: 0,
  toasts: [],
  txForm: { open: false },
  sidebarCollapsed: readCollapsed(),
};
const listeners = new Set<() => void>();
const set = (patch: Partial<UIState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useUI<T>(selector: (s: UIState) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state), () => selector(state));
}

export const ui = {
  get: () => state,
  // Choosing a month explicitly also exits "all dates" or a custom range,
  // even if the person selects the same month. Route restoration does not.
  selectMonth(month: MonthKey) {
    set({ month, monthSelection: state.monthSelection + 1 });
  },
  setMonth(month: MonthKey) {
    if (month !== state.month) set({ month });
  },
  /** Re-reads the clock (called on focus) so "today" is correct after midnight. */
  refreshToday() {
    const today = toLocalISODate();
    if (today !== state.today) set({ today });
  },
  setSidebarCollapsed(sidebarCollapsed: boolean) {
    set({ sidebarCollapsed });
    try {
      localStorage.setItem(UI_KEY, JSON.stringify({ sidebarCollapsed }));
    } catch {
      /* layout preference only */
    }
  },
  openTransactionForm(form: OpenTransactionForm) {
    set({ txForm: { open: true, ...form } });
  },
  closeTransactionForm() {
    set({ txForm: { open: false } });
  },
};

let toastSeq = 0;

function push(kind: ToastKind, message: string, options: { persistent?: boolean; action?: Toast['action']; duration?: number } = {}): number {
  toastSeq += 1;
  const toast: Toast = {
    id: toastSeq,
    kind,
    message,
    persistent: options.persistent ?? kind === 'error',
    action: options.action,
    duration: options.duration ?? (options.action ? 7000 : 4000),
  };
  // Keep at most 4 toasts on screen.
  set({ toasts: [...state.toasts, toast].slice(-4) });
  return toast.id;
}

export const toast = {
  success: (message: string, options?: { action?: Toast['action']; duration?: number }) => push('success', message, options),
  info: (message: string, options?: { action?: Toast['action']; duration?: number }) => push('info', message, options),
  error: (message: string, options?: { persistent?: boolean }) => push('error', message, { persistent: options?.persistent ?? true }),
  dismiss(id: number) {
    set({ toasts: state.toasts.filter((t) => t.id !== id) });
  },
};
