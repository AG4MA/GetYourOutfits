import { describe, expect, it } from '@jest/globals';
import { createStore } from 'zustand/vanilla';

import type { Garment } from '@/domain/types';
import { EMPTY_WORN } from '@/domain/types';

import { createAvatarSlice } from './avatarSlice';
import { createOutfitSlice } from './outfitSlice';
import { createWardrobeSlice } from './wardrobeSlice';
import type { AppState } from '../types';

function garment(
  id: string,
  slot: Garment['slot'],
  status: Garment['status'] = 'ready',
): Garment {
  return {
    id,
    name: id,
    slot,
    status,
    photoUri: `file://${id}.jpg`,
    modelUri: null,
    colors: [],
    createdAt: '2026-07-27T12:00:00.000Z',
  };
}

function appStore() {
  return createStore<AppState>()((...args) => ({
    ...createWardrobeSlice(...args),
    ...createAvatarSlice(...args),
    ...createOutfitSlice(...args),
  }));
}

describe('swap e salvataggio outfit', () => {
  it('sostituisce il capo nello stesso slot e lo toglie al secondo tap', () => {
    const store = appStore();
    store.getState().bootstrap([
      garment('top-1', 'top'),
      garment('top-2', 'top'),
    ]);

    store.getState().toggleWear('top', 'top-1');
    expect(store.getState().worn.top).toBe('top-1');
    store.getState().toggleWear('top', 'top-2');
    expect(store.getState().worn.top).toBe('top-2');
    store.getState().toggleWear('top', 'top-2');
    expect(store.getState().worn.top).toBeNull();
  });

  it('rifiuta capi nello slot errato, mancanti o non ancora pronti', () => {
    const store = appStore();
    store.getState().bootstrap([
      garment('top-1', 'top'),
      garment('pending', 'shoes', 'processing'),
    ]);

    store.getState().toggleWear('shoes', 'top-1');
    store.getState().toggleWear('shoes', 'pending');
    store.getState().toggleWear('top', 'missing');
    store.getState().setWorn({ ...EMPTY_WORN, shoes: 'pending' });
    expect(store.getState().worn).toEqual(EMPTY_WORN);
  });

  it('salva una copia indipendente e reindossa soltanto capi validi', () => {
    const store = appStore();
    store.getState().bootstrap([garment('top-1', 'top')]);
    store.getState().toggleWear('top', 'top-1');
    const saved = store.getState().saveCurrentOutfit({
      name: '  Ufficio  ',
      plan: { date: '2026-07-30', event: '  Riunione ' },
    });
    store.getState().resetWorn();

    expect(saved.name).toBe('Ufficio');
    expect(saved.worn.top).toBe('top-1');
    expect(saved.plan).toEqual({ date: '2026-07-30', event: 'Riunione' });
    expect(store.getState().worn).toEqual(EMPTY_WORN);

    store.getState().setWorn({ ...saved.worn, shoes: 'top-1' });
    expect(store.getState().worn).toEqual({ ...EMPTY_WORN, top: 'top-1' });
  });

  it('eliminando un capo ripulisce bozza e outfit senza cancellare il look', () => {
    const store = appStore();
    store.getState().bootstrap([
      garment('top-1', 'top'),
      garment('shoes-1', 'shoes'),
    ]);
    store.getState().toggleWear('top', 'top-1');
    store.getState().toggleWear('shoes', 'shoes-1');
    const saved = store.getState().saveCurrentOutfit({ name: 'Ufficio' });

    store.getState().removeGarment('top-1');

    expect(store.getState().worn).toEqual({
      ...EMPTY_WORN,
      shoes: 'shoes-1',
    });
    expect(store.getState().outfits).toHaveLength(1);
    expect(store.getState().outfits[0]).toEqual({
      ...saved,
      worn: { ...EMPTY_WORN, shoes: 'shoes-1' },
    });
  });

  it('una riclassificazione di slot ripulisce tutti i riferimenti incompatibili', () => {
    const store = appStore();
    store.getState().bootstrap([garment('item-1', 'top')]);
    store.getState().toggleWear('top', 'item-1');
    store.getState().saveCurrentOutfit({ name: 'Look' });

    store.getState().patchGarment('item-1', { slot: 'jacket', id: 'changed' });

    expect(store.getState().garments[0]?.id).toBe('item-1');
    expect(store.getState().worn).toEqual(EMPTY_WORN);
    expect(store.getState().outfits[0]?.worn).toEqual(EMPTY_WORN);
  });

  it('un capo che fallisce dopo lo scan viene tolto da bozza e outfit', () => {
    const store = appStore();
    store.getState().bootstrap([garment('item-1', 'top')]);
    store.getState().toggleWear('top', 'item-1');
    store.getState().saveCurrentOutfit({ name: 'Look' });

    store.getState().patchGarment('item-1', { status: 'failed' });

    expect(store.getState().worn).toEqual(EMPTY_WORN);
    expect(store.getState().outfits[0]?.worn).toEqual(EMPTY_WORN);
  });
});
