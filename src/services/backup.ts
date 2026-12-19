import { SCHEMA_VERSION } from '../data/defaults';
import type { AppData } from '../domain/types';
import { migrate } from './migrations';
import { validateAppData } from './schema';

export const BACKUP_FORMAT = 'margin-backup';
export const MAX_BACKUP_BYTES = 20 * 1024 * 1024;

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  schemaVersion: number;
  exportedAt: string;
  app: { name: 'MARGIN'; version: string };
  data: AppData;
}

export function createBackup(data: AppData, appVersion: string, now: Date = new Date()): string {
  const file: BackupFile = {
    format: BACKUP_FORMAT,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    app: { name: 'MARGIN', version: appVersion },
    data,
  };
  return JSON.stringify(file, null, 2);
}

export interface BackupSummary {
  exportedAt: string | null;
  schemaVersion: number;
  transactions: number;
  categories: number;
  accounts: number;
  budgets: number;
  goals: number;
  dateRange: { start: string; end: string } | null;
}

export type ParseBackupResult =
  | { ok: true; data: AppData; summary: BackupSummary; warnings: string[] }
  | { ok: false; error: string };

export function parseBackup(text: string): ParseBackupResult {
  if (text.length > MAX_BACKUP_BYTES) return { ok: false, error: '檔案過大（上限 20 MB），請確認選擇的是 MARGIN 備份檔。' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: '無法讀取檔案：這不是有效的 JSON。請選擇從 MARGIN「設定 → 下載備份」產生的 .json 檔。' };
  }
  if (typeof parsed !== 'object' || parsed === null || (parsed as Record<string, unknown>).format !== BACKUP_FORMAT) {
    return { ok: false, error: '這不是 MARGIN 備份檔（缺少 format: "margin-backup"）。' };
  }
  const file = parsed as Record<string, unknown>;
  const inner = file.data;
  if (typeof inner !== 'object' || inner === null) return { ok: false, error: '備份檔缺少 data 欄位。' };
  // The schema version on the envelope wins if the inner document lacks one.
  const doc = { schemaVersion: file.schemaVersion, ...(inner as Record<string, unknown>) };
  const m = migrate(doc);
  if (!m.ok) return { ok: false, error: m.error };
  const v = validateAppData(m.doc);
  if (!v.ok) return { ok: false, error: `備份內容有誤：${v.errors.slice(0, 5).join('；')}` };
  const purchases = new Map(v.data.transactions.filter((t) => t.type === 'expense').map((t) => [t.id, t]));
  const refunded = new Map<string, number>();
  for (const t of v.data.transactions) {
    if (!t.refundOf) continue;
    const source = purchases.get(t.refundOf);
    const amount = (refunded.get(t.refundOf) ?? 0) + t.amount;
    if (!source || t.categoryId !== source.categoryId || t.date < source.date || amount > source.amount) {
      return { ok: false, error: '退款關聯有誤，請檢查原始消費日期、分類與累計退款金額。現有帳本未變更。' };
    }
    refunded.set(t.refundOf, amount);
  }
  const dates = v.data.transactions.map((t) => t.date).sort();
  return {
    ok: true,
    data: v.data,
    warnings: v.warnings,
    summary: {
      exportedAt: typeof file.exportedAt === 'string' ? file.exportedAt : null,
      schemaVersion: m.fromVersion,
      transactions: v.data.transactions.length,
      categories: v.data.categories.length,
      accounts: v.data.accounts.length,
      budgets: v.data.budgets.length,
      goals: v.data.goals.length,
      dateRange: dates.length ? { start: dates[0]!, end: dates[dates.length - 1]! } : null,
    },
  };
}
