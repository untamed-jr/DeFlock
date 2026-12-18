import { useColorScheme } from 'react-native';
import { useSettings, type ThemePreference } from '../state/settings';
import { themeFor, type ColorScheme, type Theme } from './tokens';

const themes: Record<ColorScheme, Theme> = { dark: themeFor('dark'), light: themeFor('light') };

export type { Theme, ColorScheme } from './tokens';

/** Resolves the user's theme preference against the system scheme. Dark-first when unknown. */
export function resolveScheme(
  preference: ThemePreference,
  system: string | null | undefined,
): ColorScheme {
  if (preference === 'light' || preference === 'dark') return preference;
  return system === 'light' ? 'light' : 'dark';
}

export function useTheme(): Theme {
  const preference = useSettings((s) => s.theme);
  const system = useColorScheme();
  return themes[resolveScheme(preference, system)];
}
