import { describe, expect, it } from 'vitest';
import { formatCompactMoney, formatMoney, formatPercent, parseAmount, rescaleMinor, toPlainNumber } from './money';

describe('formatMoney', () => {
  it('formats TWD without decimals', () => {
    expect(formatMoney(1_250, 'TWD')).toBe('$1,250');
    expect(formatMoney(125_000, 'TWD')).toBe('$125,000');
    expect(formatMoney(0, 'TWD')).toBe('$0');
  });
  it('formats negatives and signs', () => {
    expect(formatMoney(-200, 'TWD')).toBe('-$200');
    expect(formatMoney(800, 'TWD', { sign: 'always' })).toBe('+$800');
    expect(formatMoney(-800, 'TWD', { sign: 'never' })).toBe('$800');
  });
  it('formats 2-decimal currencies from minor units', () => {
    expect(formatMoney(123_456, 'USD')).toBe('US$1,234.56');
    expect(formatMoney(5, 'USD')).toBe('US$0.05');
  });
});

describe('parseAmount', () => {
  it.each([
    ['1250', 1250],
    ['1,250', 1250],
    ['$1,250', 1250],
    ['NT$1,250', 1250],
    ['1250元', 1250],
    ['１２５０', 1250],
    ['1250.00', 1250],
    [' 99 ', 99],
  ])('TWD %s → %i', (input, expected) => {
    expect(parseAmount(input, 'TWD')).toEqual({ ok: true, value: expected });
  });

  it('rejects decimals for TWD and bad text', () => {
    expect(parseAmount('12.5', 'TWD').ok).toBe(false);
    expect(parseAmount('abc', 'TWD').ok).toBe(false);
    expect(parseAmount('', 'TWD').ok).toBe(false);
    expect(parseAmount('1,25', 'TWD').ok).toBe(false);
    expect(parseAmount('1e5', 'TWD').ok).toBe(false);
  });

  it('rejects negatives unless allowed', () => {
    expect(parseAmount('-500', 'TWD').ok).toBe(false);
    expect(parseAmount('-500', 'TWD', { allowNegative: true })).toEqual({ ok: true, value: -500 });
    expect(parseAmount('(500)', 'TWD', { allowNegative: true })).toEqual({ ok: true, value: -500 });
    expect(parseAmount('-$500', 'TWD', { allowNegative: true })).toEqual({ ok: true, value: -500 });
  });

  it('parses cents without floating point error', () => {
    expect(parseAmount('0.1', 'USD')).toEqual({ ok: true, value: 10 });
    expect(parseAmount('1234.56', 'USD')).toEqual({ ok: true, value: 123_456 });
    expect(parseAmount('19.999', 'USD').ok).toBe(false);
  });

  it('rejects absurdly large values', () => {
    expect(parseAmount('9999999999999999', 'TWD').ok).toBe(false);
  });
});

describe('helpers', () => {
  it('rescales between precisions without changing the nominal number', () => {
    expect(rescaleMinor(1_250, 0, 2)).toBe(125_000);
    expect(rescaleMinor(125_050, 2, 0)).toBe(1_251);
    expect(rescaleMinor(-125_050, 2, 0)).toBe(-1_251);
  });
  it('toPlainNumber round-trips with parseAmount', () => {
    expect(toPlainNumber(123_456, 'USD')).toBe('1234.56');
    expect(parseAmount(toPlainNumber(123_456, 'USD'), 'USD')).toEqual({ ok: true, value: 123_456 });
    expect(toPlainNumber(1_250, 'TWD')).toBe('1250');
  });
  it('compact axis labels use 萬', () => {
    expect(formatCompactMoney(8_000, 'TWD')).toBe('8,000');
    expect(formatCompactMoney(12_000, 'TWD')).toBe('1.2萬');
    expect(formatCompactMoney(30_000, 'TWD')).toBe('3萬');
    expect(formatCompactMoney(-20_000, 'TWD')).toBe('-2萬');
  });
  it('formatPercent never prints NaN or -0', () => {
    expect(formatPercent(NaN)).toBe('—');
    expect(formatPercent(Infinity)).toBe('—');
    expect(formatPercent(-0.0001)).toBe('0%');
    expect(formatPercent(0.095, 1)).toBe('9.5%');
  });
});
