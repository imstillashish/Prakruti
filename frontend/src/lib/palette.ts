/**
 * Color System v5 Single Source of Truth for JS/Canvas/SVG Consumers
 *
 * Recharts SVG props (stroke, fill), Leaflet divIcon HTML, and Three.js uniforms
 * cannot resolve CSS variables dynamically. This module provides the exact JS
 * bindings matching frontend/src/app/globals.css tokens.
 */

export type ModelName = 'ECMWF' | 'ICON' | 'GFS' | 'GEM' | 'JMA' | 'UKMO';

export const ACCENT = {
  base: '#0d74ce',
  hover: '#0b63b0',
  pressed: '#0a5594',
  soft: '#eaf3fb',
} as const;

export const INK = {
  primary: '#14171a',
  secondary: '#535b63',
  muted: '#737d85',
  subtle: '#8b949c',
  onPrimary: '#ffffff',
} as const;

export const SURFACE = {
  background: '#f5f7f8',
  card: '#ffffff',
  muted: '#f0f3f5',
  secondary: '#edf0f2',
  hover: '#e9edf0',
} as const;

export const BORDER = {
  hairline: '#edf0f2',
  strong: '#d8dde1',
} as const;

export const DATA = {
  rain: '#0e7490',
  rainDark: '#155e75',
  rainLight: '#67e8f9',
  wind: '#475569',
  tempCool: '#fbbf24',
  tempMid: '#f97316',
  tempHot: '#dc2626',
  ok: '#16a34a',
  okText: '#15803d',
  watch: '#ab6400',
  hazard: '#b42318',
} as const;

export const SERIES: Record<ModelName, string> = {
  ECMWF: '#14171a',
  ICON: '#4f46e5',
  GFS: '#c2410c',
  GEM: '#be185d',
  JMA: '#7e22ce',
  UKMO: '#0f766e',
};

export const SERIES_ORDER: readonly ModelName[] = ['ECMWF', 'ICON', 'GFS', 'GEM', 'JMA', 'UKMO'] as const;

/**
 * Interactive fill bases. The opaque fill a label is measured against; every
 * one clears 4.5:1 with white.
 */
export const COLORWAY_DEEP = {
  ocean: '#0d74ce',
  emerald: '#047857',
  amber: '#b45309',
  neutral: '#262b30',
  destructive: '#b42318',
  rain: '#0e7490',
} as const;

export const METHOD_COLOR = {
  blend: ACCENT.base,
  ai: INK.primary,
  baseline: DATA.wind,
  neutral: INK.subtle,
} as const;

export const CHART_STYLE = {
  gridStroke: BORDER.hairline,
  axisTick: { fontSize: 11, fill: INK.secondary, fontFamily: 'JetBrains Mono' },
  cursorStroke: BORDER.strong,
  tooltip: {
    background: SURFACE.card,
    border: `1px solid ${BORDER.strong}`,
    borderRadius: 8,
    fontSize: 12,
    fontFamily: 'JetBrains Mono',
  },
} as const;

export function seriesColor(model: string): string {
  const m = model.toUpperCase();
  if (m in SERIES) return SERIES[m as ModelName];
  return SERIES.ECMWF;
}
