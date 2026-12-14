import type { DateFormat, DateRange, ISODate, MonthKey } from './types';

/**
 * Calendar-date helpers that operate on "YYYY-MM-DD" strings.
 *
 * Transactions carry a *local* calendar date, so month assignment is pure
 * string work and never passes through UTC (`new Date('2026-12-01')` would be
 * parsed as UTC midnight and can land on Nov 30 in negative-offset zones).
 */

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_RE = /^(\d{4})-(\d{2})$/;

function pad2(n: number): string {
  return n.toString().padStart(2, '0');
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonthOf(year: number, month: number): number {
  const days = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return days[month - 1] ?? 30;
}

export function makeISODate(year: number, month: number, day: number): ISODate {
  return `${year.toString().padStart(4, '0')}-${pad2(month)}-${pad2(day)}`;
}

export function isValidISODate(value: unknown): value is ISODate {
  if (typeof value !== 'string') return false;
  const m = ISO_DATE_RE.exec(value);
  if (!m) return false;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1900 || year > 2200) return false;
  if (month < 1 || month > 12) return false;
  return day >= 1 && day <= daysInMonthOf(year, month);
}

export function isValidMonthKey(value: unknown): value is MonthKey {
  if (typeof value !== 'string') return false;
  const m = MONTH_RE.exec(value);
  if (!m) return false;
  const month = Number(m[2]);
  return month >= 1 && month <= 12;
}

/** The local calendar date of an instant (defaults to now). */
export function toLocalISODate(instant: Date = new Date()): ISODate {
  return makeISODate(instant.getFullYear(), instant.getMonth() + 1, instant.getDate());
}

export function monthOf(date: ISODate): MonthKey {
  return date.slice(0, 7);
}

export function parseMonth(month: MonthKey): { year: number; month: number } {
  const m = MONTH_RE.exec(month);
  if (!m) throw new Error(`Invalid month key: ${month}`);
  return { year: Number(m[1]), month: Number(m[2]) };
}

export function addMonths(month: MonthKey, delta: number): MonthKey {
  const { year, month: m } = parseMonth(month);
  const index = year * 12 + (m - 1) + delta;
  const y = Math.floor(index / 12);
  const mm = (index % 12) + 1;
  return `${y.toString().padStart(4, '0')}-${pad2(mm)}`;
}

export function daysInMonth(month: MonthKey): number {
  const { year, month: m } = parseMonth(month);
  return daysInMonthOf(year, m);
}

export function monthRange(month: MonthKey): DateRange {
  const { year, month: m } = parseMonth(month);
  return { start: makeISODate(year, m, 1), end: makeISODate(year, m, daysInMonthOf(year, m)) };
}

/** Inclusive list of month keys, oldest first, ending at `end`. */
export function lastMonths(end: MonthKey, count: number): MonthKey[] {
  const out: MonthKey[] = [];
  for (let i = count - 1; i >= 0; i -= 1) out.push(addMonths(end, -i));
  return out;
}

export function isInRange(date: ISODate, range: DateRange): boolean {
  return date >= range.start && date <= range.end;
}

export function compareMonths(a: MonthKey, b: MonthKey): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function dayOfMonth(date: ISODate): number {
  return Number(date.slice(8, 10));
}

/** Days between two ISO dates (b − a), computed in UTC on the calendar values. */
export function diffDays(a: ISODate, b: ISODate): number {
  const [ay, am, ad] = a.split('-').map(Number) as [number, number, number];
  const [by, bm, bd] = b.split('-').map(Number) as [number, number, number];
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000);
}

export function addDays(date: ISODate, delta: number): ISODate {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1, d + delta));
  return makeISODate(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六'];

export function weekdayLabel(date: ISODate): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return `週${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}`;
}

export function formatDate(date: ISODate, format: DateFormat = 'YYYY/MM/DD'): string {
  if (!isValidISODate(date)) return date;
  const [y, m, d] = date.split('-') as [string, string, string];
  switch (format) {
    case 'YYYY-MM-DD':
      return `${y}-${m}-${d}`;
    case 'MM/DD/YYYY':
      return `${m}/${d}/${y}`;
    default:
      return `${y}/${m}/${d}`;
  }
}

/** Short date for dense lists: "12/14". */
export function formatShortDate(date: ISODate, format: DateFormat = 'YYYY/MM/DD'): string {
  if (!isValidISODate(date)) return date;
  const [, m, d] = date.split('-') as [string, string, string];
  return format === 'YYYY-MM-DD' ? `${m}-${d}` : `${m}/${d}`;
}

export function formatMonthLabel(month: MonthKey): string {
  const { year, month: m } = parseMonth(month);
  return `${year} 年 ${m} 月`;
}

export function formatMonthShort(month: MonthKey): string {
  const { month: m } = parseMonth(month);
  return `${m}月`;
}

export type ParseDateResult = { ok: true; value: ISODate } | { ok: false; error: string };

/**
 * Lenient date parser for CSV import. Accepts:
 *  - 2026-12-05, 2026/12/5, 2026.12.05, 20261205
 *  - ROC (民國) years: 115/12/05, 民國115年12月5日
 *  - 2026年12月5日
 * Day-first / month-first formats are rejected as ambiguous.
 */
export function parseFlexibleDate(input: string): ParseDateResult {
  const text = String(input ?? '').trim().replace(/^民國\s*/, 'ROC');
  if (!text) return { ok: false, error: '缺少日期' };

  let year: number | undefined;
  let month: number | undefined;
  let day: number | undefined;
  let m: RegExpExecArray | null;

  if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T].*)?$/.exec(text))) {
    [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  } else if ((m = /^(\d{4})(\d{2})(\d{2})$/.exec(text))) {
    [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  } else if ((m = /^(?:ROC)?(\d{2,3})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(text))) {
    [year, month, day] = [Number(m[1]) + 1911, Number(m[2]), Number(m[3])];
  } else if ((m = /^(?:ROC)?(\d{2,4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日?$/.exec(text))) {
    const y = Number(m[1]);
    [year, month, day] = [m[1]!.length === 4 ? y : y + 1911, Number(m[2]), Number(m[3])];
  }

  if (year === undefined || month === undefined || day === undefined) {
    return { ok: false, error: `無法辨識日期「${text}」，請使用 YYYY-MM-DD 格式` };
  }
  const iso = makeISODate(year, month, day);
  if (!isValidISODate(iso)) return { ok: false, error: `日期不存在：${text}` };
  return { ok: true, value: iso };
}
