import { SCHEMA_VERSION } from '../data/defaults';

/**
 * Schema migrations. Each entry upgrades a raw document from version N to N+1.
 * Version 1 is the first released schema, so the registry is currently empty;
 * the pipeline itself is exercised by unit tests with a test-only registry.
 *
 * Rules for adding a migration:
 *  1. Bump SCHEMA_VERSION in data/defaults.ts.
 *  2. Add `MIGRATIONS[oldVersion] = (doc) => newDoc` — pure, no mutation of the input.
 *  3. The caller keeps a snapshot of the original document before saving the result.
 */
export type Migration = (doc: Record<string, unknown>) => Record<string, unknown>;

export const MIGRATIONS: Record<number, Migration> = {};

export type MigrateResult =
  | { ok: true; doc: Record<string, unknown>; fromVersion: number; migrated: boolean }
  | { ok: false; error: string };

export function migrate(
  input: unknown,
  registry: Record<number, Migration> = MIGRATIONS,
  target: number = SCHEMA_VERSION,
): MigrateResult {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, error: '資料格式不正確' };
  }
  const doc = input as Record<string, unknown>;
  const version = doc.schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    return { ok: false, error: '缺少或無法辨識的資料版本' };
  }
  if (version > target) {
    return { ok: false, error: `這份資料來自較新版本的 MARGIN（資料版本 ${version}），目前版本只支援到 ${target}。` };
  }
  let current = doc;
  for (let v = version; v < target; v += 1) {
    const step = registry[v];
    if (!step) return { ok: false, error: `缺少資料版本 ${v} → ${v + 1} 的轉換程序` };
    current = { ...step(structuredClone(current)), schemaVersion: v + 1 };
  }
  return { ok: true, doc: current, fromVersion: version, migrated: version !== target };
}
