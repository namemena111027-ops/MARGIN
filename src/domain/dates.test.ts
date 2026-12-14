import { describe, expect, it } from 'vitest';
import { addDays, addMonths, daysInMonth, diffDays, isValidISODate, lastMonths, monthOf, monthRange, parseFlexibleDate, toLocalISODate } from './dates';

describe('dates', () => {
  it('validates real calendar dates only', () => {
    expect(isValidISODate('2026-12-14')).toBe(true);
    expect(isValidISODate('2026-02-29')).toBe(false);
    expect(isValidISODate('2028-02-29')).toBe(true);
    expect(isValidISODate('2100-02-29')).toBe(false);
    expect(isValidISODate('2000-02-29')).toBe(true);
    expect(isValidISODate('2026-13-01')).toBe(false);
    expect(isValidISODate('2026-1-1')).toBe(false);
    expect(isValidISODate('')).toBe(false);
  });

  it('moves across year boundaries', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(addMonths('2026-03', -14)).toBe('2025-01');
    expect(lastMonths('2026-02', 3)).toEqual(['2025-12', '2026-01', '2026-02']);
  });

  it('month ranges include the last day', () => {
    expect(monthRange('2026-02')).toEqual({ start: '2026-02-01', end: '2026-02-28' });
    expect(monthRange('2028-02').end).toBe('2028-02-29');
    expect(daysInMonth('2026-12')).toBe(31);
  });

  it('assigns month from the local date string, independent of time zone', () => {
    expect(monthOf('2026-12-01')).toBe('2026-12');
    // The local calendar date of an instant: 2026-11-30T23:30 local is still November.
    expect(toLocalISODate(new Date(2026, 10, 30, 23, 30))).toBe('2026-11-30');
    expect(toLocalISODate(new Date(2026, 11, 1, 0, 5))).toBe('2026-12-01');
  });

  it('adds days across month and year boundaries', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(diffDays('2026-12-01', '2026-12-31')).toBe(30);
  });
});

describe('parseFlexibleDate', () => {
  it.each([
    ['2026-12-05', '2026-12-05'],
    ['2026/12/5', '2026-12-05'],
    ['2026.12.05', '2026-12-05'],
    ['20261205', '2026-12-05'],
    ['115/12/05', '2026-12-05'],
    ['民國115年12月5日', '2026-12-05'],
    ['2026年12月5日', '2026-12-05'],
    ['2026-12-05 13:45', '2026-12-05'],
  ])('%s → %s', (input, expected) => {
    expect(parseFlexibleDate(input)).toEqual({ ok: true, value: expected });
  });

  it.each(['', '12/05/2026', '2026-02-30', 'yesterday', '2026-13-01'])('rejects %s', (input) => {
    expect(parseFlexibleDate(input).ok).toBe(false);
  });
});
