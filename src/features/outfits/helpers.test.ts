import { describe, expect, it } from '@jest/globals';

import { EMPTY_WORN, type Garment } from '@/domain/types';

import { formatPlan, hasAnyWorn, wornGarments } from './helpers';

const garments: Garment[] = [
  {
    id: 'bottom',
    name: 'Jeans',
    slot: 'bottom',
    status: 'ready',
    photoUri: '#000000',
    modelUri: null,
    colors: ['#000000'],
    createdAt: '2026-07-27T12:00:00.000Z',
  },
  {
    id: 'top',
    name: 'Maglia',
    slot: 'top',
    status: 'ready',
    photoUri: '#ffffff',
    modelUri: null,
    colors: ['#ffffff'],
    createdAt: '2026-07-27T12:00:00.000Z',
  },
];

describe('outfit helpers', () => {
  it('risolve i capi nell’ordine di vestizione e ignora quelli rimossi', () => {
    const worn = { ...EMPTY_WORN, top: 'top', bottom: 'bottom', hat: 'missing' };
    const result = wornGarments(worn, (id) => garments.find((item) => item.id === id));
    expect(result.map((item) => item.id)).toEqual(['bottom', 'top']);
  });

  it('ignora un capo salvato nello slot sbagliato', () => {
    const worn = { ...EMPTY_WORN, shoes: 'top' };
    expect(
      wornGarments(worn, (id) => garments.find((item) => item.id === id)),
    ).toEqual([]);
  });

  it('riconosce un look vuoto', () => {
    expect(hasAnyWorn(EMPTY_WORN)).toBe(false);
    expect(hasAnyWorn({ ...EMPTY_WORN, shoes: 'shoes' })).toBe(true);
  });

  it('non formatta pianificazioni corrotte', () => {
    expect(formatPlan({ date: '2026-02-30' })).toBeNull();
    expect(formatPlan(null)).toBeNull();
  });
});
