// ─────────────────────────────────────────────────────────────────────────────
// mobile/utils/theme.ts
// Central design tokens & Day/Night Mode palette for FasalDost (iOS & Android)
// ─────────────────────────────────────────────────────────────────────────────

import type { ThemeMode } from './store';

export interface ThemePalette {
  mode: ThemeMode;
  isDark: boolean;
  bg: string;
  surface: string;
  surfaceMuted: string;
  card: string;
  border: string;
  borderStrong: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  btnBg: string;
  btnText: string;
  iconColor: string;
  iconMuted: string;
  statusBarStyle: 'dark-content' | 'light-content';
}

export function getThemePalette(mode: ThemeMode): ThemePalette {
  const isDark = mode === 'dark';
  return {
    mode,
    isDark,
    bg: isDark ? '#000000' : '#ffffff',
    surface: isDark ? '#0d0d0d' : '#f8fafc',
    surfaceMuted: isDark ? '#171717' : '#f1f5f9',
    card: isDark ? '#000000' : '#ffffff',
    border: isDark ? '#262626' : '#e2e8f0',
    borderStrong: isDark ? '#404040' : '#cbd5e1',
    text: isDark ? '#ffffff' : '#0f172a',
    textSecondary: isDark ? '#d4d4d4' : '#334155',
    textMuted: isDark ? '#a3a3a3' : '#64748b',
    btnBg: isDark ? '#ffffff' : '#0f172a',
    btnText: isDark ? '#000000' : '#ffffff',
    iconColor: isDark ? '#ffffff' : '#0f172a',
    iconMuted: isDark ? '#a3a3a3' : '#64748b',
    statusBarStyle: isDark ? 'light-content' : 'dark-content',
  };
}

export const colors = {
  background: '#F8FAFC',
  cardBg: '#FFFFFF',
  surfaceSubtle: '#F1F5F9',
  primary: '#0F172A',
  primaryHover: '#1E293B',
  accent: '#2563EB',
  accentSubtle: 'rgba(37, 99, 235, 0.08)',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#94A3B8',
  surfaceLight: '#FFFFFF',
  surfaceMid: '#F8FAFC',
  border: '#E2E8F0',
  borderBright: '#CBD5E1',
  success: '#0F172A',
  warning: '#D97706',
  danger: '#DC2626',
  white: '#FFFFFF',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
};

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 9999,
};
