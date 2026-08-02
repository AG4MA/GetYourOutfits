import { describe, expect, it } from '@jest/globals';

import { EMPTY_WORN, type Garment } from '@/domain/types';

import { formatPlan, hasAnyWorn, wornGarments } from '../helpers';

const garments: Garment[] = [
  {
    id: 'top-1',
    name: 'T-shirt',
    slot: 'top',
    status: 'ready',
    photoUri: '#fff',
    modelUri: null,
    colors: ['#fff'],
    createdAt: '2026-08-02T00:00:00.000Z',
  },
  {
    id: 'shoes-1',
    name: 'Sneakers',
    slot: 'shoes',
    status: 'ready',
    photoUri: '#fff',
    modelUri: null,
    colors: ['#fff'],
    createdAt: '2026-08-02T00:00:00.000Z',
  },
];

describe('outfit helpers', () => {
  it('ricostruisce i capi nell’ordine di vestizione e ignora quelli eliminati', () => {
    const worn = { ...EMPTY_WORN, top: 'top-1', shoes: 'shoes-1', jacket: 'missing' };
    const resolve = (id: string | null) => garments.find((garment) => garment.id === id);

    expect(wornGarments(worn, resolve).map((garment) => garment.id)).toEqual([
      'shoes-1',
      'top-1',
    ]);
  });

  it('riconosce un look vuoto o composto', () => {
    expect(hasAnyWorn(EMPTY_WORN)).toBe(false);
    expect(hasAnyWorn({ ...EMPTY_WORN, top: 'top-1' })).toBe(true);
  });

  it('formatta una pianificazione con evento', () => {
    const label = formatPlan({ date: '2026-08-02', event: 'Cena' });
    expect(label).toContain('Cena');
    expect(label).toContain('2');
  });

  it('ignora una pianificazione con data corrotta', () => {
    expect(formatPlan({ date: '2026-99-99' })).toBeNull();
  });
});
