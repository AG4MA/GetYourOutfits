/** Design tokens. Nessun colore "magico" nei componenti: solo questi. */

export const palette = {
  light: {
    bg: '#F2F1EC',
    surface: '#FFFFFF',
    surfaceAlt: '#ECEBE4',
    text: '#1C1D26',
    textMuted: '#6A6B78',
    line: '#DEDDD5',
    accent: '#2742E3',
    accentInk: '#FFFFFF',
    accentSoft: '#E5E8FB',
    success: '#1E874B',
    warning: '#B8860B',
    danger: '#C0392B',
  },
  dark: {
    bg: '#131419',
    surface: '#1D1F27',
    surfaceAlt: '#262832',
    text: '#EEEEF3',
    textMuted: '#9A9CAC',
    line: '#2E3039',
    accent: '#7C8BFF',
    accentInk: '#101124',
    accentSoft: '#272C4E',
    success: '#4CC38A',
    warning: '#E0B341',
    danger: '#E06550',
  },
} as const;

export type ColorScheme = keyof typeof palette;
export type ThemeColors = (typeof palette)[ColorScheme];

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
} as const;

export const typography = {
  display: { fontSize: 20, fontWeight: '800' as const, letterSpacing: -0.4 },
  title: { fontSize: 17, fontWeight: '700' as const },
  body: { fontSize: 15, fontWeight: '400' as const },
  label: {
    fontSize: 11,
    fontWeight: '700' as const,
    letterSpacing: 0.9,
    textTransform: 'uppercase' as const,
  },
  caption: { fontSize: 12, fontWeight: '500' as const },
} as const;
