import { useSyncExternalStore } from 'react';

const CHART_VARS = [
  'chart-income',
  'chart-expense',
  'chart-net',
  'chart-grid',
  'chart-axis',
  'chart-cursor',
  'text-primary',
  'text-secondary',
  'text-tertiary',
  'surface',
  'surface-elevated',
  'border',
  'accent',
  'warning-fill',
  'expense',
  'cat-0',
  'cat-1',
  'cat-2',
  'cat-3',
  'cat-4',
  'cat-5',
  'cat-6',
  'cat-7',
  'cat-8',
  'cat-other',
] as const;

export type ThemeColors = Record<(typeof CHART_VARS)[number], string>;

let cache: { key: string; colors: ThemeColors } | null = null;

function read(): ThemeColors {
  const key = document.documentElement.dataset.theme ?? 'light';
  if (cache && cache.key === key) return cache.colors;
  const style = getComputedStyle(document.documentElement);
  const colors = Object.fromEntries(CHART_VARS.map((v) => [v, style.getPropertyValue(`--${v}`).trim() || '#888'])) as ThemeColors;
  cache = { key, colors };
  return colors;
}

function subscribe(cb: () => void) {
  const obs = new MutationObserver(() => {
    cache = null;
    cb();
  });
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => obs.disconnect();
}

/** Resolved CSS custom properties for SVG charts, refreshed when the theme changes. */
export function useThemeColors(): ThemeColors {
  return useSyncExternalStore(subscribe, read, read);
}

export function categoryColor(colors: ThemeColors, slot: number): string {
  if (slot >= 0 && slot <= 8) return colors[`cat-${slot}` as keyof ThemeColors];
  return colors['cat-other'];
}

/** CSS variable reference for HTML elements (swatches, dots). */
export function categoryColorVar(slot: number): string {
  return slot >= 0 && slot <= 8 ? `var(--cat-${slot})` : 'var(--cat-other)';
}
