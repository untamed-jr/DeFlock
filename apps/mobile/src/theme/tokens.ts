import type { CameraType } from '@sightroute/core';

export type ColorScheme = 'light' | 'dark';

/** Brand palette from the v0.1 plan. Change these only together with the plan. */
export const palette = {
  accent: '#1F8A70',
  alert: '#E5484D',
  speed: '#F5A524',
  redLight: '#E5484D',
  alpr: '#7C5CFF',
  darkBackground: '#0B0F14',
  lightBackground: '#FFFFFF',
  white: '#FFFFFF',
} as const;

/** Marker / chip color for each camera type. Same in light and dark. */
export const cameraColors: Record<CameraType, string> = {
  alpr: palette.alpr,
  speed: palette.speed,
  red_light: palette.redLight,
};

export interface ThemeColors {
  /** Screen background. */
  background: string;
  /** Cards, rows, floating buttons. */
  surface: string;
  /** Pressed state and raised elements on top of `surface`. */
  surfaceRaised: string;
  border: string;
  text: string;
  textSecondary: string;
  /** The one accent, for fills (buttons, switches). */
  accent: string;
  /** Accent used as text or icon on `background` (tuned for WCAG AA contrast). */
  accentText: string;
  /** Text and icons on an `accent` fill. */
  onAccent: string;
  alert: string;
  /** Alert color used as text on `background`/`surface` (tuned for WCAG AA contrast). */
  alertText: string;
  /** Text and icons on an `alert` fill. */
  onAlert: string;
  /** Scrim behind sheets. */
  overlay: string;
  camera: Record<CameraType, string>;
}

const dark: ThemeColors = {
  background: palette.darkBackground,
  surface: '#151B23',
  surfaceRaised: '#1E2630',
  border: '#2A3440',
  text: '#F2F5F8',
  textSecondary: '#A7B1BC',
  accent: palette.accent,
  accentText: '#34B892',
  onAccent: palette.white,
  alert: palette.alert,
  alertText: '#FF7A7E',
  onAlert: palette.white,
  overlay: 'rgba(0, 0, 0, 0.6)',
  camera: cameraColors,
};

const light: ThemeColors = {
  background: palette.lightBackground,
  surface: '#F4F6F8',
  surfaceRaised: '#E8ECF0',
  border: '#DCE1E6',
  text: palette.darkBackground,
  textSecondary: '#4A5562',
  accent: palette.accent,
  accentText: '#17735D',
  onAccent: palette.white,
  alert: palette.alert,
  alertText: '#C4252B',
  onAlert: palette.white,
  overlay: 'rgba(11, 15, 20, 0.4)',
  camera: cameraColors,
};

export const colors: Record<ColorScheme, ThemeColors> = { dark, light };

/** 8 pt spacing scale. */
export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 16,
  md: 24,
  lg: 32,
  xl: 48,
} as const;

export const radius = {
  /** Default corner radius for cards, buttons and sheets. */
  md: 14,
  /** Fully rounded (pills, round icon buttons). */
  pill: 999,
} as const;

/** Minimum touch target in points (Apple HIG / WCAG 2.5.5). */
export const minTouchTarget = 44;

/**
 * Type ramp using the system font. Sizes are points and scale with the user's
 * text size setting; never put text in a fixed-height container.
 */
export const typography = {
  title: { fontSize: 28, lineHeight: 34, fontWeight: '700' },
  heading: { fontSize: 20, lineHeight: 26, fontWeight: '600' },
  body: { fontSize: 17, lineHeight: 24, fontWeight: '400' },
  bodyStrong: { fontSize: 17, lineHeight: 24, fontWeight: '600' },
  /**
   * Button labels. 19 pt bold counts as WCAG "large text", so white on the teal
   * accent (4.3:1) and on the alert red (3.9:1) meet AA.
   */
  label: { fontSize: 19, lineHeight: 24, fontWeight: '700' },
  caption: { fontSize: 14, lineHeight: 20, fontWeight: '400' },
  overline: { fontSize: 13, lineHeight: 18, fontWeight: '600', letterSpacing: 0.6 },
} as const;

export interface Theme {
  scheme: ColorScheme;
  colors: ThemeColors;
  spacing: typeof spacing;
  radius: typeof radius;
  minTouchTarget: number;
  typography: typeof typography;
}

export function themeFor(scheme: ColorScheme): Theme {
  return { scheme, colors: colors[scheme], spacing, radius, minTouchTarget, typography };
}
