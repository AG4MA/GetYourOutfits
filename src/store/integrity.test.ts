import { describe, expect, it } from '@jest/globals';

import type { Garment } from '@/domain/types';
import { EMPTY_WORN } from '@/domain/types';

import {
  normalizePersistedState,
  normalizePlan,
  normalizeWorn,
  withoutGarment,
} from './integrity';

const top: Garment = {
  id: 'top-1',
  name: 'Maglia',
  slot: 'top',
  status: 'ready',
  photoUri: 'file://top.jpg',
  modelUri: null,
  colors: ['#ffffff'],
  tags: ['cotone', 'bianco'],
  createdAt: '2026-07-27T12:00:00.000Z',
};

const shoes: Garment = {
  ...top,
  id: 'shoes-1',
  name: 'Scarpe',
  slot: 'shoes',
};

describe('integrità dello store persistito', () => {
  it('accetta un capo soltanto nello slot a cui appartiene', () => {
    expect(
      normalizeWorn(
        { ...EMPTY_WORN, top: shoes.id, shoes: shoes.id, hat: 'missing' },
        [top, shoes],
      ),
    ).toEqual({ ...EMPTY_WORN, shoes: shoes.id });
  });

  it('rimuove un capo da ogni slot senza mutare lo snapshot originale', () => {
    const original = { ...EMPTY_WORN, top: top.id };
    expect(withoutGarment(original, top.id)).toEqual(EMPTY_WORN);
    expect(original.top).toBe(top.id);
  });

  it('normalizza la pianificazione ed elimina date impossibili', () => {
    expect(normalizePlan({ date: '2026-02-30', event: 'Cena' })).toBeNull();
    expect(normalizePlan({ date: '2026-07-30', event: '  Cena  ' })).toEqual({
      date: '2026-07-30',
      event: 'Cena',
    });
  });

  it('migra dati corrotti, deduplica i capi e ripulisce gli outfit', () => {
    const migrated = normalizePersistedState({
      initialized: true,
      garments: [top, top, { ...shoes, slot: 'invalid' }],
      worn: { ...EMPTY_WORN, top: top.id, shoes: shoes.id },
      outfits: [
        {
          id: 'outfit-1',
          name: 'Ufficio',
          worn: { ...EMPTY_WORN, top: top.id, shoes: shoes.id },
          plan: { date: 'not-a-date' },
          createdAt: '2026-07-27T12:00:00.000Z',
        },
      ],
    });

    expect(migrated.garments).toEqual([top]);
    expect(migrated.worn).toEqual({ ...EMPTY_WORN, top: top.id });
    expect(migrated.outfits[0]?.worn).toEqual({ ...EMPTY_WORN, top: top.id });
    expect(migrated.outfits[0]?.plan).toBeNull();
  });
});
