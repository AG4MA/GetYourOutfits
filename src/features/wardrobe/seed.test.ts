import { createStore } from 'zustand/vanilla';

import type { Garment } from '@/domain/types';
import { EMPTY_WORN } from '@/domain/types';
import { createAvatarSlice } from '@/store/slices/avatarSlice';
import { createOutfitSlice } from '@/store/slices/outfitSlice';
import { createWardrobeSlice } from '@/store/slices/wardrobeSlice';
import type { AppState } from '@/store/types';

import { buildSeedWardrobe, isDemoGarment } from './seed';

const PRESET_SLOTS = ['top', 'bottom', 'shoes'] as const;

const REAL_TOP: Garment = {
  id: 'real-top',
  name: 'Top reale',
  slot: 'top',
  status: 'ready',
  photoUri: 'file:///real-top.jpg',
  modelUri: 'https://cdn.example/real-top.glb',
  assetPreview: {
    thumbnailUri: 'https://cdn.example/real-top-thumb.png',
    turntablePosterUri: 'https://cdn.example/real-top-turntable.jpg',
    transparentBackground: true,
  },
  colors: ['#123456'],
  createdAt: '2026-07-27T10:00:00.000Z',
};

function appStore() {
  return createStore<AppState>()((...args) => ({
    ...createWardrobeSlice(...args),
    ...createAvatarSlice(...args),
    ...createOutfitSlice(...args),
  }));
}

describe('demo wardrobe seed', () => {
  it('populates two avatar presets for every slot supported by the base GLB', () => {
    const seed = buildSeedWardrobe();

    expect(seed).toHaveLength(PRESET_SLOTS.length * 2);
    expect(seed).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          name: expect.stringContaining('DEMO'),
          status: 'ready',
          modelUri: null,
          assetPreview: null,
          tags: expect.arrayContaining(['catalog-demo']),
        }),
      ]),
    );
    expect(seed.every((garment) => garment.photoUri.startsWith('demo://'))).toBe(true);
    expect(
      seed.every((garment) => PRESET_SLOTS.includes(garment.slot as (typeof PRESET_SLOTS)[number])),
    ).toBe(true);

    const store = appStore();
    store.getState().bootstrap(seed);
    for (const slot of PRESET_SLOTS) {
      const variants = seed.filter((garment) => garment.slot === slot);
      expect(variants).toHaveLength(2);
      store.getState().toggleWear(slot, variants[0]!.id);
      expect(store.getState().worn[slot]).toBe(variants[0]!.id);
      store.getState().toggleWear(slot, variants[1]!.id);
      expect(store.getState().worn[slot]).toBe(variants[1]!.id);
    }
  });

  it('backfills an already initialized empty install exactly once', () => {
    const store = appStore();
    store.setState({ initialized: true, garments: [] });

    store.getState().bootstrap(buildSeedWardrobe());
    const firstIds = store.getState().garments.map((garment) => garment.id);
    expect(firstIds.length).toBeGreaterThan(0);

    store.getState().bootstrap(buildSeedWardrobe());
    expect(store.getState().garments.map((garment) => garment.id)).toEqual(firstIds);
  });

  it('adds only missing demos while preserving real garments, worn and outfits', () => {
    const store = appStore();
    const savedWorn = { ...EMPTY_WORN, top: REAL_TOP.id };
    store.setState({
      initialized: true,
      garments: [REAL_TOP],
      worn: savedWorn,
      outfits: [
        {
          id: 'look-real',
          name: 'Look reale',
          worn: savedWorn,
          plan: null,
          createdAt: '2026-07-27T10:00:00.000Z',
        },
      ],
    });

    store.getState().bootstrap(buildSeedWardrobe());

    expect(store.getState().garments).toEqual(
      expect.arrayContaining([REAL_TOP, ...buildSeedWardrobe()]),
    );
    expect(store.getState().worn).toEqual(savedWorn);
    expect(store.getState().outfits[0]?.worn).toEqual(savedWorn);
  });

  it('replaces the obsolete unsupported demo catalog without touching a real look', () => {
    const store = appStore();
    const obsoleteHat: Garment = {
      id: 'demo-obsolete-hat',
      name: 'DEMO · Cappello obsoleto',
      slot: 'hat',
      status: 'ready',
      photoUri: 'demo://obsolete-hat',
      modelUri: null,
      assetPreview: null,
      colors: ['#778899'],
      tags: ['catalog-demo', 'non-digitalizzato'],
      createdAt: '2026-07-27T00:00:00.000Z',
    };
    const savedWorn = { ...EMPTY_WORN, top: REAL_TOP.id, hat: obsoleteHat.id };
    store.setState({
      initialized: true,
      wardrobeSeedVersion: 1,
      garments: [REAL_TOP, obsoleteHat],
      worn: savedWorn,
      outfits: [
        {
          id: 'look-before-preset-v2',
          name: 'Look prima migrazione',
          worn: savedWorn,
          plan: null,
          createdAt: '2026-07-27T10:00:00.000Z',
        },
      ],
    });

    store.getState().bootstrap(buildSeedWardrobe());

    expect(store.getState().garments.filter(isDemoGarment)).toEqual(buildSeedWardrobe());
    expect(store.getState().garments).toContainEqual(REAL_TOP);
    expect(store.getState().worn).toEqual({ ...EMPTY_WORN, top: REAL_TOP.id });
    expect(store.getState().outfits[0]?.worn).toEqual({ ...EMPTY_WORN, top: REAL_TOP.id });
  });
});
