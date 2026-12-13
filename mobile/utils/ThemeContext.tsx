// ─────────────────────────────────────────────────────────────────────────────
// mobile/utils/ThemeContext.tsx
// Reactive Day/Night Mode Context for FasalDost Mobile (iOS & Android)
// ─────────────────────────────────────────────────────────────────────────────

import React, { createContext, useContext } from 'react';
import type { ThemeMode } from './store';
import { getThemePalette, ThemePalette } from './theme';

export interface ThemeContextValue {
  themeMode: ThemeMode;
  setThemeModeState: (mode: ThemeMode) => void;
  palette: ThemePalette;
}

export const ThemeContext = createContext<ThemeContextValue>({
  themeMode: 'light',
  setThemeModeState: () => {},
  palette: getThemePalette('light'),
});

export const useAppTheme = (): ThemeContextValue => useContext(ThemeContext);
