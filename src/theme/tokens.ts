/** Design tokens. Nessun colore "magico" nei componenti: solo questi. */

export const palette = {
  light: {
    bg: '#F3F2EE',
    surface: '#FCFBF8',
    surfaceAlt: '#EAE9E3',
    surfaceRaised: '#FFFFFF',
    text: '#181A18',
    textMuted: '#5D605B',
    textSubtle: '#666963',
    line: '#DDDDD6',
    accent: '#183F35',
    accentInk: '#FFFFFF',
    accentSoft: '#E1ECE7',
    success: '#287653',
    warning: '#A06D17',
    danger: '#A13C34',
    shadow: '#151A17',
    overlay: 'rgba(18, 21, 19, 0.48)',
  },
  dark: {
    bg: '#111412',
    surface: '#191D1A',
    surfaceAlt: '#232824',
    surfaceRaised: '#202521',
    text: '#F2F3EF',
    textMuted: '#A6AAA4',
    textSubtle: '#898F89',
    line: '#303631',
    accent: '#B9DDCF',
    accentInk: '#10251E',
    accentSoft: '#203C33',
    success: '#69C695',
    warning: '#E1AE55',
    danger: '#EF8178',
    shadow: '#000000',
    overlay: 'rgba(2, 4, 3, 0.72)',
  },
} as const;

export type ColorScheme = keyof typeof palette;
export type ThemeColors = (typeof palette)[ColorScheme];

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 18,
  xl: 24,
  xxl: 36,
} as const;

export const radius = {
  sm: 10,
  md: 15,
  lg: 22,
  xl: 28,
  pill: 999,
} as const;

export const typography = {
  display: { fontSize: 30, fontWeight: '700' as const, letterSpacing: -1.1, lineHeight: 35 },
  title: { fontSize: 20, fontWeight: '700' as const, letterSpacing: -0.35 },
  body: { fontSize: 15, fontWeight: '400' as const, lineHeight: 22 },
  label: {
    fontSize: 10,
    fontWeight: '800' as const,
    letterSpacing: 1.35,
    textTransform: 'uppercase' as const,
  },
  caption: { fontSize: 12, fontWeight: '500' as const, lineHeight: 17 },
} as const;
