import { describe, expect, it } from '@jest/globals';

import type { Garment } from '@/domain/types';
import { EMPTY_WORN } from '@/domain/types';
import { MockGarmentService } from '@/services/garment/MockGarmentService';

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
  modelUri: 'https://cdn.example/top.glb',
  assetPreview: {
    thumbnailUri: 'https://cdn.example/top-thumb.png',
    turntablePosterUri: 'https://cdn.example/top-turntable.jpg',
    transparentBackground: true,
  },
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

  it('migra i vecchi capi processing/failed in bozze separate e non indossabili', () => {
    const processing: Garment = {
      ...top,
      id: 'legacy-processing',
      status: 'processing',
      modelUri: null,
      assetPreview: null,
      colors: [],
    };
    const failed: Garment = {
      ...top,
      id: 'legacy-failed',
      status: 'failed',
      modelUri: null,
      assetPreview: null,
      colors: [],
    };

    const migrated = normalizePersistedState({
      initialized: true,
      garments: [top, processing, failed],
      worn: { ...EMPTY_WORN, top: processing.id },
    });

    expect(migrated.garments).toEqual([top]);
    expect(migrated.garmentDrafts.map((draft) => draft.garment.id)).toEqual([
      'legacy-processing',
      'legacy-failed',
    ]);
    expect(migrated.garmentDrafts[0]?.garment.job.stage).toBe('queued');
    expect(migrated.garmentDrafts[1]?.garment.job.stage).toBe('failed');
    expect(migrated.worn).toEqual(EMPTY_WORN);
  });

  it('sposta un vecchio ready con proxy tra le bozze fallite', () => {
    const proxy: Garment = {
      ...top,
      id: 'legacy-proxy',
      modelUri: 'mock://legacy.glb',
      assetPreview: {
        thumbnailUri: 'mock://legacy-thumb.png',
        turntablePosterUri: 'mock://legacy-turntable.jpg',
        transparentBackground: true,
      },
    };

    const migrated = normalizePersistedState({
      initialized: true,
      garments: [top, proxy],
      worn: { ...EMPTY_WORN, top: proxy.id },
    });

    expect(migrated.garments).toEqual([top]);
    expect(migrated.garmentDrafts).toHaveLength(1);
    expect(migrated.garmentDrafts[0]?.garment).toMatchObject({
      id: proxy.id,
      status: 'failed',
      modelUri: null,
      assetPreview: null,
      job: {
        stage: 'failed',
        error: { code: 'asset_validation_failed' },
      },
    });
    expect(migrated.worn).toEqual(EMPTY_WORN);
  });

  it('rehydrata una bozza v4 valida con il target di sostituzione', async () => {
    const service = new MockGarmentService(0);
    const pending = await service.scan({ photoUri: 'file:///draft.jpg' });
    const ready = await service.poll(pending.id);

    const migrated = normalizePersistedState({
      initialized: true,
      garments: [top],
      garmentDrafts: [
        { garment: ready, replacementTargetId: top.id },
        { garment: { id: 'corrupt' }, replacementTargetId: top.id },
      ],
    });

    expect(migrated.garmentDrafts).toEqual([
      { garment: ready, replacementTargetId: top.id },
    ]);
  });

  it('persiste il GLB di ricostruzione reale soltanto nella bozza processing', async () => {
    const service = new MockGarmentService(60_000);
    const pending = await service.scan({ photoUri: 'file:///source.jpg' });
    const reconstructionArtifact = {
      kind: 'reconstruction-review' as const,
      uri: 'https://cdn.example/kiri/reconstruction.glb',
      mimeType: 'model/gltf-binary' as const,
      byteLength: 18_400_000,
      sha256: 'b'.repeat(64),
      textureUris: ['https://cdn.example/kiri/base-color.png'],
      nativeSafe: true as const,
      wearable: false as const,
    };
    const draft = { ...pending, reconstructionArtifact };

    const migrated = normalizePersistedState({
      initialized: true,
      garments: [top],
      garmentDrafts: [{ garment: draft, replacementTargetId: top.id }],
    });

    expect(migrated.garmentDrafts).toEqual([
      { garment: draft, replacementTargetId: top.id },
    ]);
    expect(migrated.garments).toEqual([top]);
  });
});
