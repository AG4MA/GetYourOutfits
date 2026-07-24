import type { HairStyle, WardrobeSlot } from '@/domain/types';

/** Sagome dei capi sull'omino, in coordinate viewBox 0 0 240 400. */
export const SILHOUETTE: Record<WardrobeSlot, string> = {
  top:
    'M78,118 Q120,106 162,118 L172,126 Q178,140 174,162 L154,158 L156,214 ' +
    'Q120,222 84,214 L86,158 L66,162 Q62,140 68,126 Z',
  jacket:
    'M78,114 Q98,105 114,110 L112,228 L84,228 L86,168 L76,206 L60,202 ' +
    'Q54,150 66,122 Z M162,114 Q142,105 126,110 L128,228 L156,228 L154,168 ' +
    'L164,206 L180,202 Q186,150 174,122 Z',
  bottom:
    'M86,208 Q120,216 154,208 L150,352 L124,352 L120,258 L116,352 L90,352 Z',
  shoes:
    'M90,350 L88,362 Q78,366 78,372 Q78,377 86,377 L114,377 L114,350 Z ' +
    'M150,350 L152,362 Q162,366 162,372 Q162,377 154,377 L126,377 L126,350 Z',
  hat:
    'M88,52 Q88,24 120,24 Q152,24 152,52 Q152,58 146,55 Q120,47 94,55 ' +
    'Q88,58 88,52 Z M84,52 Q120,64 156,52 L160,58 Q120,72 80,58 Z',
};

/** Bounding box di ogni sagoma, per posizionare la foto del capo. */
export const SILHOUETTE_BOX: Record<
  WardrobeSlot,
  { x: number; y: number; w: number; h: number }
> = {
  top: { x: 60, y: 102, w: 120, h: 126 },
  jacket: { x: 52, y: 100, w: 136, h: 134 },
  bottom: { x: 84, y: 204, w: 72, h: 152 },
  shoes: { x: 74, y: 346, w: 92, h: 34 },
  hat: { x: 78, y: 20, w: 84, h: 56 },
};

/** Path dei capelli (fronte e retro) per ogni stile. */
export function hairPaths(style: HairStyle): { front: string; back: string } {
  switch (style) {
    case 'buzz':
      return {
        front: 'M87,56 Q88,30 120,29 Q152,30 153,56 Q142,38 120,38 Q98,38 87,56 Z',
        back: '',
      };
    case 'medium':
      return {
        front:
          'M84,78 Q82,26 120,26 Q158,26 156,78 Q156,88 148,88 Q152,58 144,48 ' +
          'Q134,41 120,41 Q106,41 96,48 Q88,58 92,88 Q84,88 84,78 Z',
        back: '',
      };
    case 'long':
      return {
        front:
          'M84,78 Q82,26 120,26 Q158,26 156,78 Q156,88 148,88 Q152,58 144,48 ' +
          'Q134,41 120,41 Q106,41 96,48 Q88,58 92,88 Q84,88 84,78 Z',
        back:
          'M84,50 Q120,18 156,50 L162,150 Q162,172 144,176 L96,176 ' +
          'Q78,172 78,150 Z',
      };
    case 'curly':
    case 'ponytail':
    case 'short':
    default:
      return {
        front: 'M85,64 Q86,28 120,27 Q154,28 155,64 Q146,42 120,42 Q94,42 85,64 Z',
        back: '',
      };
  }
}

/** Cerchi per i capelli ricci / pallina del codino (disegnati a parte). */
export function hairDecorations(
  style: HairStyle,
): { cx: number; cy: number; r: number }[] {
  if (style === 'curly') {
    return [
      [92, 52],
      [102, 38],
      [120, 31],
      [138, 38],
      [148, 52],
      [108, 42],
      [132, 42],
    ].map(([cx, cy]) => ({ cx: cx!, cy: cy!, r: 13 }));
  }
  if (style === 'ponytail') {
    return [{ cx: 152, cy: 30, r: 10 }];
  }
  return [];
}
