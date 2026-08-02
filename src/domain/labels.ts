import type { HairStyle, WardrobeSlot } from './types';

/** Etichette in italiano per la UI. Il codice resta in inglese, le label qui. */

export const SLOT_LABEL: Record<WardrobeSlot, string> = {
  hat: 'Cappello',
  jacket: 'Giacca',
  top: 'Maglia',
  bottom: 'Pantaloni',
  shoes: 'Scarpe',
};

export const HAIR_LABEL: Record<HairStyle, string> = {
  short: 'Corto',
  medium: 'Medio',
  long: 'Lungo',
  curly: 'Riccio',
  ponytail: 'Codino',
  buzz: 'Rasato',
};

export const HAIR_COLORS: readonly string[] = [
  '#17110D',
  '#3B2513',
  '#6E4A25',
  '#C99A4B',
  '#A93B21',
  '#8B8B92',
  '#4A5BD6',
];

export const HAIR_COLOR_LABELS: readonly string[] = [
  'Nero',
  'Castano scuro',
  'Castano',
  'Biondo',
  'Ramato',
  'Grigio',
  'Blu',
];

export const SKIN_TONES: readonly string[] = [
  '#F5D7BC',
  '#E8B98F',
  '#C98F63',
  '#9C6B44',
  '#5F4130',
];

export const SKIN_TONE_LABELS: readonly string[] = [
  'Incarnato molto chiaro',
  'Incarnato chiaro',
  'Incarnato medio',
  'Incarnato scuro',
  'Incarnato molto scuro',
];
