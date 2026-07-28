import { describe, expect, it } from '@jest/globals';
import { createStore } from 'zustand/vanilla';

import type { Garment } from '@/domain/types';
import { EMPTY_WORN } from '@/domain/types';
import type { DigitalGarment } from '@/services/garment';
import { MockGarmentService } from '@/services/garment/MockGarmentService';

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
    modelUri: status === 'ready' ? `https://cdn.example/${id}.glb` : null,
    assetPreview: status === 'ready'
      ? {
          thumbnailUri: `https://cdn.example/${id}-thumb.png`,
          turntablePosterUri: `https://cdn.example/${id}-turntable.jpg`,
          transparentBackground: true,
        }
      : null,
    colors: [],
    createdAt: '2026-07-27T12:00:00.000Z',
  };
}

function publishableReady(garment: DigitalGarment): DigitalGarment {
  if (!garment.asset) throw new Error('La fixture ready deve avere un manifest');
  const lods = garment.asset.lods.map((lod) => ({
    ...lod,
    uri: `https://cdn.example/${garment.id}-lod${lod.level}.glb`,
  }));
  const modelUri = lods.find((lod) => lod.level === garment.asset?.defaultLod)?.uri;
  if (!modelUri) throw new Error('La fixture deve avere il default LOD');
  const preview = {
    thumbnailUri: `https://cdn.example/${garment.id}-thumb.png`,
    turntablePosterUri: `https://cdn.example/${garment.id}-turntable.jpg`,
    transparentBackground: true as const,
  };
  return {
    ...garment,
    modelUri,
    assetPreview: preview,
    asset: { ...garment.asset, lods, preview },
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

  it('mantiene una bozza invisibile e promuove il replacement solo dopo review', async () => {
    const store = appStore();
    store.getState().bootstrap([garment('top-1', 'top')]);
    store.getState().toggleWear('top', 'top-1');
    store.getState().saveCurrentOutfit({ name: 'Look con originale' });

    const service = new MockGarmentService(0);
    const pending = await service.scan({ photoUri: 'file:///replacement.jpg' });
    const ready = publishableReady(await service.poll(pending.id));
    store.getState().upsertGarmentDraft({
      garment: ready,
      replacementTargetId: 'top-1',
    });

    expect(store.getState().garments.map((item) => item.id)).toEqual(['top-1']);
    expect(store.getState().garmentDrafts).toHaveLength(1);
    store.getState().toggleWear('top', ready.id);
    expect(store.getState().worn.top).toBe('top-1');

    const published = store.getState().publishGarmentDraft(ready.id, {
      name: 'Top ricostruito',
      slot: 'top',
      tags: ['confermato'],
    });

    expect(published).toMatchObject({ id: ready.id, name: 'Top ricostruito' });
    expect(store.getState().garments.map((item) => item.id)).toEqual([ready.id]);
    expect(store.getState().garmentDrafts).toHaveLength(0);
    expect(store.getState().worn.top).toBe(ready.id);
    expect(store.getState().outfits[0]?.worn.top).toBe(ready.id);
  });

  it('non pubblica un risultato mock presentato come ready', async () => {
    const store = appStore();
    const service = new MockGarmentService(0);
    const pending = await service.scan({ photoUri: 'file:///mock.jpg' });
    const ready = await service.poll(pending.id);
    store.getState().upsertGarmentDraft({ garment: ready, replacementTargetId: null });

    expect(
      store.getState().publishGarmentDraft(ready.id, {
        name: 'Proxy vietato',
        slot: 'top',
        tags: [],
      }),
    ).toBeUndefined();
    expect(store.getState().garments).toEqual([]);
    expect(store.getState().garmentDrafts).toHaveLength(1);
  });

  it('mantiene il reconstruction artifact reale fuori da armadio e avatar', async () => {
    const store = appStore();
    const service = new MockGarmentService(60_000);
    const pending = await service.scan({ photoUri: 'file:///source.jpg' });
    const draft: DigitalGarment = {
      ...pending,
      reconstructionArtifact: {
        kind: 'reconstruction-review',
        uri: 'https://cdn.example/kiri/reconstruction.glb',
        mimeType: 'model/gltf-binary',
        byteLength: 18_400_000,
        sha256: 'b'.repeat(64),
        textureUris: ['https://cdn.example/kiri/base-color.png'],
        nativeSafe: true,
        wearable: false,
      },
    };
    store.getState().upsertGarmentDraft({ garment: draft, replacementTargetId: null });

    expect(
      store.getState().publishGarmentDraft(draft.id, {
        name: 'Ricostruzione non validata',
        slot: draft.slot,
        tags: [],
      }),
    ).toBeUndefined();
    store.getState().toggleWear(draft.slot, draft.id);
    expect(store.getState().garments).toEqual([]);
    expect(store.getState().worn).toEqual(EMPTY_WORN);
    expect(store.getState().garmentDrafts[0]?.garment.reconstructionArtifact).toEqual(
      draft.reconstructionArtifact,
    );
  });

  it('scartando una bozza lascia intatto il capo da sostituire', async () => {
    const store = appStore();
    store.getState().bootstrap([garment('top-1', 'top')]);
    const pending = await new MockGarmentService().scan({
      photoUri: 'file:///replacement.jpg',
    });
    store.getState().upsertGarmentDraft({
      garment: pending,
      replacementTargetId: 'top-1',
    });

    store.getState().removeGarmentDraft(pending.id);

    expect(store.getState().garments.map((item) => item.id)).toEqual(['top-1']);
    expect(store.getState().garmentDrafts).toEqual([]);
  });

  it('ripulisce un replacement target eliminato senza scartare la bozza', async () => {
    const store = appStore();
    store.getState().bootstrap([garment('top-1', 'top')]);
    const pending = await new MockGarmentService().scan({
      photoUri: 'file:///replacement.jpg',
    });
    store.getState().upsertGarmentDraft({
      garment: pending,
      replacementTargetId: 'top-1',
    });

    store.getState().removeGarment('top-1');

    expect(store.getState().garmentDrafts).toEqual([
      { garment: pending, replacementTargetId: null },
    ]);
  });
});
