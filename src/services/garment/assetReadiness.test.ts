import { describe, expect, it } from '@jest/globals';

import type { DigitalGarment } from './GarmentAssetContract';
import { MockGarmentService } from './MockGarmentService';
import {
  hasRealGarmentPresentation,
  inspectGarmentAsset,
  isRealGarmentAssetUri,
  isRealGarmentModelUri,
} from './assetReadiness';

function makePublishable(garment: DigitalGarment): DigitalGarment {
  if (!garment.asset) throw new Error('Manifest mancante nella fixture');
  const lods = garment.asset.lods.map((lod) => ({
    ...lod,
    uri: `https://cdn.example/${garment.id}-lod${lod.level}.glb`,
  }));
  const modelUri = lods.find((lod) => lod.level === garment.asset?.defaultLod)?.uri;
  if (!modelUri) throw new Error('Default LOD mancante nella fixture');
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

describe('garment asset readiness', () => {
  it('rifiuta URI vuoti, spaziati e mock', () => {
    expect(isRealGarmentAssetUri('')).toBe(false);
    expect(isRealGarmentAssetUri('   ')).toBe(false);
    expect(isRealGarmentAssetUri('  mock://proxy.glb')).toBe(false);
    expect(isRealGarmentAssetUri('https://cdn.example/capo.glb')).toBe(true);
    expect(isRealGarmentModelUri('https://cdn.example/source.jpg')).toBe(false);
    expect(isRealGarmentModelUri('https://cdn.example/capo.GLB?token=ok')).toBe(true);
  });

  it('rifiuta il risultato ready del backend mock', async () => {
    const service = new MockGarmentService(0);
    const pending = await service.scan({ photoUri: 'file:///source.jpg' });
    const ready = await service.poll(pending.id);

    expect(inspectGarmentAsset(ready)).toMatchObject({
      ready: false,
      code: 'GARMENT-GLB-MISSING',
    });
    expect(hasRealGarmentPresentation(ready)).toBe(false);
  });

  it('non considera pubblicabile un GLB reale di reconstruction review', async () => {
    const service = new MockGarmentService(60_000);
    const pending = await service.scan({ photoUri: 'file:///source.jpg' });
    const withReconstruction: DigitalGarment = {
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

    expect(inspectGarmentAsset(withReconstruction)).toMatchObject({
      ready: false,
      code: 'GARMENT-RECONSTRUCTION-ONLY',
    });
    expect(hasRealGarmentPresentation(withReconstruction)).toBe(false);
  });

  it('richiede che anche il default LOD e le preview siano reali', async () => {
    const service = new MockGarmentService(0);
    const pending = await service.scan({ photoUri: 'file:///source.jpg' });
    const mockReady = await service.poll(pending.id);
    if (!mockReady.asset) throw new Error('Manifest mancante nella fixture');
    const realModelOnly: DigitalGarment = {
      ...mockReady,
      modelUri: 'https://cdn.example/capo.glb',
    };

    expect(inspectGarmentAsset(realModelOnly)).toMatchObject({
      ready: false,
      code: 'GARMENT-GLB-MISSING',
    });

    const publishable = makePublishable(mockReady);
    expect(inspectGarmentAsset(publishable)).toEqual({
      ready: true,
      preview: publishable.assetPreview,
    });
    expect(hasRealGarmentPresentation(publishable)).toBe(true);

    const photoAsPreview: DigitalGarment = {
      ...publishable,
      asset: {
        ...publishable.asset!,
        preview: {
          ...publishable.asset!.preview,
          thumbnailUri: publishable.photoUri,
        },
      },
      assetPreview: {
        ...publishable.assetPreview!,
        thumbnailUri: publishable.photoUri,
      },
    };
    expect(inspectGarmentAsset(photoAsPreview)).toMatchObject({
      ready: false,
      code: 'GARMENT-PREVIEW-MISSING',
    });
    expect(hasRealGarmentPresentation(photoAsPreview)).toBe(false);
  });
});
