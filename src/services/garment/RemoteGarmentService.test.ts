import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { ApiError } from '@/services/http';

import {
  GARMENT_ASSET_CONTRACT_VERSION,
  GARMENT_ASSET_PROFILE,
  GARMENT_RIG_JOINTS,
  GARMENT_RIG_PROFILE,
  type GarmentAssetManifest,
} from './GarmentAssetContract';
import { RemoteGarmentService } from './RemoteGarmentService';

const job = {
  id: 'job_remote',
  stage: 'queued',
  progress: 0,
  attempt: 1,
  retryAfterMs: 1500,
  createdAt: '2026-07-27T10:00:00.000Z',
  updatedAt: '2026-07-27T10:00:00.000Z',
  error: null,
} as const;

const processingGarment = {
  id: 'g_remote',
  name: 'Giacca',
  slot: 'jacket',
  status: 'processing',
  photoUri: 'https://cdn.example/giacca.jpg',
  modelUri: null,
  colors: [],
  createdAt: '2026-07-27T10:00:00.000Z',
  job,
  asset: null,
};

function readyAsset(): GarmentAssetManifest {
  const sha256 = 'a'.repeat(64);
  return {
    contractVersion: GARMENT_ASSET_CONTRACT_VERSION,
    profile: GARMENT_ASSET_PROFILE,
    format: 'glTF-2.0-GLB',
    generator: 'test-gpu-worker',
    coordinateSystem: { upAxis: 'Y', forwardAxis: '-Z', unitMeters: 1 },
    lods: [
      { level: 0, uri: 'https://cdn.example/g-lod0.glb', mimeType: 'model/gltf-binary', triangleCount: 120000, vertexCount: 70000, byteLength: 12000000, sha256, textureMaxDimension: 4096 },
      { level: 1, uri: 'https://cdn.example/g-lod1.glb', mimeType: 'model/gltf-binary', triangleCount: 55000, vertexCount: 32000, byteLength: 6000000, sha256, textureMaxDimension: 2048 },
      { level: 2, uri: 'https://cdn.example/g-lod2.glb', mimeType: 'model/gltf-binary', triangleCount: 18000, vertexCount: 11000, byteLength: 2000000, sha256, textureMaxDimension: 1024 },
    ],
    defaultLod: 1,
    rig: { mode: 'skinned', profile: GARMENT_RIG_PROFILE, skeletonRoot: 'GYO_Root', joints: [...GARMENT_RIG_JOINTS], maxVertexInfluences: 4, bindPoseSha256: sha256 },
    attachment: { slot: 'jacket', mode: 'skinned', anchorNodes: ['GYO_Root'], layer: 40, bodyOcclusionMaskUri: 'https://cdn.example/mask.png' },
    materials: [{ workflow: 'metallic-roughness', alphaMode: 'OPAQUE', doubleSided: false, maps: ['baseColor', 'normal', 'metallicRoughness', 'occlusion'], baselineTextureFormats: ['image/png', 'image/jpeg'], optionalTextureVariant: null }],
    preview: { thumbnailUri: 'https://cdn.example/thumb.png', turntablePosterUri: 'https://cdn.example/poster.jpg', transparentBackground: true },
    requiredExtensions: [],
    optionalExtensions: [],
    validation: { validator: 'Khronos glTF-Validator', errors: 0, warnings: 0 },
    quality: { captureMode: 'multi_view', geometryConfidence: 0.92, textureCoverage: 0.96 },
  };
}

function response(payload: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: jest.fn<() => Promise<unknown>>().mockResolvedValue(payload),
  } as unknown as Response;
}

describe('RemoteGarmentService', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('esegue upload multipart con chiave idempotente', async () => {
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(response({ garment: processingGarment }, 202));

    const result = await new RemoteGarmentService().scan({
      clientRequestId: 'capture_fixed:2026-07-27T10:00:00.000Z',
      photoUri: 'file:///cache/giacca.jpg',
      name: 'Giacca',
      slot: 'jacket',
    });

    expect(result).toEqual({
      ...processingGarment,
      assetPreview: null,
      reconstructionArtifact: null,
    });
    const [, init] = fetchMock.mock.calls[0]!;
    expect(init?.method).toBe('POST');
    expect(init?.body).toBeInstanceOf(FormData);
    expect(init?.headers).toEqual(
      expect.objectContaining({
        'Idempotency-Key': 'capture_fixed:2026-07-27T10:00:00.000Z',
      }),
    );
    expect((init?.body as FormData).get('clientRequestId')).toBe(
      'capture_fixed:2026-07-27T10:00:00.000Z',
    );
  });

  it('invia il video originale e non impone metadati prima della classificazione', async () => {
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(response({ garment: processingGarment }, 202));

    await new RemoteGarmentService().scan({
      photoUri: 'file:///cache/poster.jpg',
      sourceVideoUri: 'file:///cache/orbit.mp4',
      sourceVideoMimeType: 'video/mp4',
      captureMode: 'video_orbit',
    });

    const [, init] = fetchMock.mock.calls[0]!;
    const body = init?.body as FormData;
    expect(body.has('photo')).toBe(true);
    expect(body.has('sourceVideo')).toBe(true);
    expect(body.has('name')).toBe(false);
    expect(body.has('slot')).toBe(false);
    expect(body.get('captureMode')).toBe('video_orbit');
  });

  it('valida poll, id e presenza del modello 3D', async () => {
    const asset = readyAsset();
    jest.spyOn(global, 'fetch').mockResolvedValue(
      response({
        garment: {
          ...processingGarment,
          status: 'ready',
          modelUri: 'https://cdn.example/g-lod1.glb',
          colors: ['#112233'],
          job: { ...job, stage: 'ready', progress: 1, retryAfterMs: null },
          asset,
        },
      }),
    );

    await expect(new RemoteGarmentService().poll('g_remote')).resolves.toMatchObject({
      status: 'ready',
      modelUri: 'https://cdn.example/g-lod1.glb',
      asset: expect.objectContaining({ defaultLod: 1 }),
    });
  });

  it('accetta e normalizza un GLB reale di ricostruzione durante processing', async () => {
    const reconstructionArtifact = {
      kind: 'reconstruction-review',
      uri: 'https://cdn.example/kiri/reconstruction.glb?token=signed',
      mimeType: 'model/gltf-binary',
      byteLength: 18_400_000,
      sha256: 'b'.repeat(64),
      textureUris: [
        'https://cdn.example/kiri/base-color.png',
        'https://cdn.example/kiri/normal.png',
      ],
      nativeSafe: true,
      wearable: false,
    } as const;
    jest.spyOn(global, 'fetch').mockResolvedValue(
      response({
        garment: {
          ...processingGarment,
          job: { ...job, stage: 'validating', progress: 0.72 },
          reconstructionArtifact,
        },
      }),
    );

    await expect(new RemoteGarmentService().poll('g_remote')).resolves.toMatchObject({
      status: 'processing',
      modelUri: null,
      asset: null,
      reconstructionArtifact,
    });
  });

  it('rifiuta un artifact di review indossabile o non native-safe', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      response({
        garment: {
          ...processingGarment,
          reconstructionArtifact: {
            kind: 'reconstruction-review',
            uri: 'https://cdn.example/kiri/reconstruction.glb',
            mimeType: 'model/gltf-binary',
            byteLength: 1024,
            sha256: 'b'.repeat(64),
            textureUris: [],
            nativeSafe: false,
            wearable: true,
          },
        },
      }),
    );

    await expect(new RemoteGarmentService().poll('g_remote')).rejects.toMatchObject({
      code: 'contract',
    });
  });

  it('rifiuta una risposta backend incompleta senza forzare processing', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      response({
        garment: {
          ...processingGarment,
          status: 'ready',
          job: { ...job, stage: 'ready', progress: 1, retryAfterMs: null },
        },
      }, 202),
    );

    await expect(
      new RemoteGarmentService().scan({
        photoUri: 'file:///cache/giacca.jpg',
        name: 'Giacca',
        slot: 'jacket',
      }),
    ).rejects.toMatchObject({ code: 'contract' });
    expect(new ApiError('contract', 502, undefined, 'contract').retryable).toBe(false);
  });

  it('rifiuta asset pubblicati nella categoria/attachment sbagliata', async () => {
    const asset = readyAsset();
    jest.spyOn(global, 'fetch').mockResolvedValue(
      response({
        garment: {
          ...processingGarment,
          status: 'ready',
          modelUri: 'https://cdn.example/g-lod1.glb',
          colors: ['#112233'],
          job: { ...job, stage: 'ready', progress: 1, retryAfterMs: null },
          asset: {
            ...asset,
            attachment: { ...asset.attachment, slot: 'top', layer: 30 },
          },
        },
      }),
    );

    await expect(new RemoteGarmentService().poll('g_remote')).rejects.toMatchObject({
      code: 'contract',
    });
  });
});
