import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import type { AppearanceMode } from '../domain/types';
import { darkColors, lightColors, type ColorTokens } from './tokens';

type ThemeContextValue = {
  appearance: AppearanceMode;
  resolved: 'dark' | 'light';
  colors: ColorTokens;
};

const ThemeContext = createContext<ThemeContextValue>({
  appearance: 'dark',
  resolved: 'dark',
  colors: darkColors,
});

export function ThemeProvider({
  appearance,
  children,
}: {
  appearance: AppearanceMode;
  children: React.ReactNode;
}) {
  const system = useColorScheme();
  const value = useMemo<ThemeContextValue>(() => {
    const resolved =
      appearance === 'system' ? (system === 'light' ? 'light' : 'dark') : appearance;
    return {
      appearance,
      resolved,
      colors: resolved === 'light' ? lightColors : darkColors,
    };
  }, [appearance, system]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
