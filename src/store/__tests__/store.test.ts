import { describe, expect, it } from '@jest/globals';
import { createStore } from 'zustand/vanilla';

import type { Garment } from '@/domain/types';

import { createAvatarSlice } from '../slices/avatarSlice';
import { createOutfitSlice } from '../slices/outfitSlice';
import { createWardrobeSlice } from '../slices/wardrobeSlice';
import type { AppState } from '../types';

const shirt: Garment = {
  id: 'shirt-1',
  name: 'Camicia',
  slot: 'top',
  status: 'ready',
  photoUri: '#fff',
  modelUri: null,
  colors: ['#fff'],
  createdAt: '2026-08-02T00:00:00.000Z',
};

function createTestStore() {
  return createStore<AppState>()((...args) => ({
    ...createWardrobeSlice(...args),
    ...createAvatarSlice(...args),
    ...createOutfitSlice(...args),
  }));
}

describe('app store', () => {
  it('inizializza i capi campione una sola volta', () => {
    const store = createTestStore();
    store.getState().bootstrap([shirt]);
    store.getState().bootstrap([]);

    expect(store.getState().garments).toEqual([shirt]);
  });

  it('toglie dall’avatar un capo eliminato', () => {
    const store = createTestStore();
    store.getState().addGarment(shirt);
    store.getState().toggleWear('top', shirt.id);
    store.getState().removeGarment(shirt.id);

    expect(store.getState().worn.top).toBeNull();
    expect(store.getState().garments).toHaveLength(0);
  });

  it('salva una copia indipendente del look corrente', () => {
    const store = createTestStore();
    store.getState().toggleWear('top', shirt.id);
    const outfit = store.getState().saveCurrentOutfit({ name: 'Ufficio' });
    store.getState().clearSlot('top');

    expect(outfit.worn.top).toBe(shirt.id);
    expect(store.getState().outfits[0]?.worn.top).toBe(shirt.id);
  });
});
