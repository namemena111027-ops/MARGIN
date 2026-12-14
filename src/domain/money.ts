import type { CurrencyCode } from './types';

/**
 * Money helpers. All arithmetic in MARGIN happens on integers of minor units;
 * the functions below are the only place where amounts become text or text
 * becomes amounts.
 */

export interface CurrencyInfo {
  code: CurrencyCode;
  /** Number of decimal digits of the minor unit as used by MARGIN. */
  precision: number;
  symbol: string;
  label: string;
}

// TWD is treated as a whole-dollar currency (precision 0): cash prices in
// Taiwan are quoted in whole dollars and the spec asks for "$1,250" without decimals.
export const CURRENCIES: Record<CurrencyCode, CurrencyInfo> = {
  TWD: { code: 'TWD', precision: 0, symbol: '$', label: '新台幣 TWD' },
  USD: { code: 'USD', precision: 2, symbol: 'US$', label: '美元 USD' },
  JPY: { code: 'JPY', precision: 0, symbol: '¥', label: '日圓 JPY' },
  EUR: { code: 'EUR', precision: 2, symbol: '€', label: '歐元 EUR' },
  HKD: { code: 'HKD', precision: 2, symbol: 'HK$', label: '港幣 HKD' },
};

export const CURRENCY_CODES = Object.keys(CURRENCIES) as CurrencyCode[];

/** Largest amount accepted for a single record (in major units 999,999,999,999 for precision 0). */
export const MAX_AMOUNT_MINOR = 999_999_999_999;

export function currencyInfo(code: CurrencyCode): CurrencyInfo {
  return CURRENCIES[code] ?? CURRENCIES.TWD;
}

function groupDigits(intPart: string): string {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export interface FormatMoneyOptions {
  /** 'auto': "-" for negatives only. 'always': also "+" for positives. 'never': absolute value. */
  sign?: 'auto' | 'always' | 'never';
}

/** Formats minor units as "$1,250" / "-$200" / "+$800". */
export function formatMoney(amountMinor: number, currency: CurrencyCode, options: FormatMoneyOptions = {}): string {
  const { precision, symbol } = currencyInfo(currency);
  const sign = options.sign ?? 'auto';
  const rounded = Math.round(amountMinor);
  const abs = Math.abs(rounded);
  const factor = 10 ** precision;
  const intPart = Math.floor(abs / factor).toString();
  const frac = precision > 0 ? '.' + (abs % factor).toString().padStart(precision, '0') : '';
  const body = `${symbol}${groupDigits(intPart)}${frac}`;
  if (sign === 'never') return body;
  if (rounded < 0) return `-${body}`;
  if (sign === 'always' && rounded > 0) return `+${body}`;
  return body;
}

/** Formats a minor-unit amount as a plain number without symbol, e.g. "1250" or "12.5". Used in form fields and CSV. */
export function toPlainNumber(amountMinor: number, currency: CurrencyCode): string {
  const { precision } = currencyInfo(currency);
  if (precision === 0) return String(Math.round(amountMinor));
  const negative = amountMinor < 0;
  const abs = Math.abs(Math.round(amountMinor));
  const factor = 10 ** precision;
  const out = `${Math.floor(abs / factor)}.${(abs % factor).toString().padStart(precision, '0')}`;
  return negative ? `-${out}` : out;
}

/**
 * Compact axis label. Uses 萬 / 億 (zh-TW reading habit) once a value reaches 10,000 major units.
 * 0 → "0", 8,000 → "8,000", 12,000 → "1.2萬", 30,000 → "3萬".
 */
export function formatCompactMoney(amountMinor: number, currency: CurrencyCode): string {
  const { precision } = currencyInfo(currency);
  const major = amountMinor / 10 ** precision;
  const abs = Math.abs(major);
  const sign = major < 0 ? '-' : '';
  if (abs >= 100_000_000) return `${sign}${trimZeros((abs / 100_000_000).toFixed(1))}億`;
  if (abs >= 10_000) return `${sign}${trimZeros((abs / 10_000).toFixed(1))}萬`;
  return `${sign}${groupDigits(Math.round(abs).toString())}`;
}

function trimZeros(text: string): string {
  return text.replace(/\.0+$/, '');
}

const FULL_WIDTH_DIGITS = /[０-９．，－]/g;

function normalizeWidth(input: string): string {
  return input.replace(FULL_WIDTH_DIGITS, (ch) => {
    if (ch === '．') return '.';
    if (ch === '，') return ',';
    if (ch === '－') return '-';
    return String.fromCharCode(ch.charCodeAt(0) - 0xfee0);
  });
}

export type ParseAmountResult =
  | { ok: true; value: number }
  | { ok: false; error: string };

/**
 * Parses user / CSV text into minor units without floating point arithmetic.
 * Accepts "1250", "1,250", "$1,250", "NT$1,250", "TWD 1250", full-width digits,
 * and a leading minus sign. Rejects more decimals than the currency supports.
 */
export function parseAmount(input: string, currency: CurrencyCode, options: { allowNegative?: boolean } = {}): ParseAmountResult {
  const { precision } = currencyInfo(currency);
  let text = normalizeWidth(String(input ?? '')).trim();
  if (!text) return { ok: false, error: '請輸入金額' };

  let negative = false;
  // Accounting-style negatives: (1,250)
  if (/^\(.*\)$/.test(text)) {
    negative = true;
    text = text.slice(1, -1).trim();
  }
  if (text.startsWith('-')) {
    negative = !negative;
    text = text.slice(1).trim();
  } else if (text.startsWith('+')) {
    text = text.slice(1).trim();
  }
  // Strip currency markers.
  text = text.replace(/^(NT\$|NTD|TWD|US\$|USD|HK\$|HKD|JPY|EUR|\$|¥|€|元)\s*/i, '').replace(/\s*(元|TWD|NTD)$/i, '');
  if (text.startsWith('-')) {
    negative = !negative;
    text = text.slice(1).trim();
  }

  if (!/^\d{1,3}(,\d{3})*(\.\d+)?$|^\d+(\.\d+)?$/.test(text)) {
    return { ok: false, error: '金額格式不正確，請只輸入數字，例如 1250 或 1,250' };
  }
  const [intRaw, fracRaw = ''] = text.replace(/,/g, '').split('.');
  if (fracRaw.length > precision) {
    // Allow trailing zeros, e.g. "1250.00" for TWD.
    if (/^0*$/.test(fracRaw.slice(precision))) {
      // fine, drop zeros
    } else {
      return {
        ok: false,
        error: precision === 0 ? '此貨幣不使用小數，請輸入整數金額' : `小數最多 ${precision} 位`,
      };
    }
  }
  const frac = fracRaw.slice(0, precision).padEnd(precision, '0');
  const digits = (intRaw ?? '0').replace(/^0+(?=\d)/, '') + frac;
  if (digits.length > 15) return { ok: false, error: '金額過大' };
  const value = Number(digits);
  if (!Number.isSafeInteger(value)) return { ok: false, error: '金額過大' };
  if (value > MAX_AMOUNT_MINOR) return { ok: false, error: '金額過大' };
  if (negative && !options.allowNegative) {
    return { ok: false, error: '金額必須大於零' };
  }
  return { ok: true, value: negative ? -value : value };
}

/**
 * Converts amounts when the base currency's precision changes (e.g. TWD → USD),
 * keeping the nominal number the same ($1,250 stays 1,250.00). This is NOT an
 * exchange-rate conversion. Going to a lower precision rounds half away from zero.
 */
export function rescaleMinor(amountMinor: number, fromPrecision: number, toPrecision: number): number {
  if (fromPrecision === toPrecision) return amountMinor;
  if (toPrecision > fromPrecision) return amountMinor * 10 ** (toPrecision - fromPrecision);
  const factor = 10 ** (fromPrecision - toPrecision);
  const sign = amountMinor < 0 ? -1 : 1;
  return sign * Math.round(Math.abs(amountMinor) / factor);
}

/** Ratio formatted as a percentage, e.g. 0.6512 → "65%"; digits controls decimals. */
export function formatPercent(ratio: number, digits = 0): string {
  if (!Number.isFinite(ratio)) return '—';
  const value = ratio * 100;
  const fixed = value.toFixed(digits);
  // Avoid "-0%".
  return `${Object.is(Number(fixed), -0) || Number(fixed) === 0 ? (0).toFixed(digits) : fixed}%`;
}
