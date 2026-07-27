import { createId } from '@/utils/id';

import {
  GARMENT_ASSET_CONTRACT_VERSION,
  GARMENT_ASSET_PROFILE,
  GARMENT_RIG_JOINTS,
  GARMENT_RIG_PROFILE,
  type DigitalGarment,
  type GarmentAssetManifest,
  type GarmentProcessingJob,
} from './GarmentAssetContract';
import type {
  GarmentRequestOptions,
  GarmentService,
  PendingGarment,
  ScanRequest,
} from './GarmentService';

/** Palette plausibile per simulare l'estrazione colori dalla foto. */
const FAKE_COLORS = [
  ['#2B3F8C', '#1C1D26'],
  ['#7A2F35', '#E8E4D8'],
  ['#5A6247', '#2E2A22'],
  ['#F1F0EA', '#B8BCC6'],
  ['#26262E', '#4A4A55'],
];

/**
 * Backend finto: nessuna rete, nessuna GPU. Simula un'elaborazione asincrona
 * (una foto diventa "pronta" dopo qualche secondo) per testare polling e
 * contratto. I suoi URI mock restano intenzionalmente non pubblicabili.
 */
export class MockGarmentService implements GarmentService {
  /** Job completi, non solo scadenze: il mock rispetta lo stesso contratto del server. */
  private jobs = new Map<
    string,
    {
      garment: PendingGarment;
      readyAt: number;
      colors: string[];
      captureMode: GarmentAssetManifest['quality']['captureMode'];
    }
  >();
  private readonly processingMs: number;

  constructor(processingMs = 2500) {
    this.processingMs = processingMs;
  }

  resume(garment: PendingGarment): void {
    if (this.jobs.has(garment.id)) return;
    this.jobs.set(garment.id, {
      garment: {
        ...garment,
        asset: null,
        reconstructionArtifact: null,
        job: garment.job ?? createJob(garment.id, garment.createdAt),
      },
      readyAt: Date.now() + this.processingMs,
      colors: paletteFor(garment.id),
      captureMode: 'single_image_ai',
    });
  }

  async scan(
    req: ScanRequest,
    options?: GarmentRequestOptions,
  ): Promise<PendingGarment> {
    throwIfAborted(options?.signal);
    const id = createId('g_');
    // Nessuna inferenza nel mock: nome/slot dichiarano esplicitamente il test.
    const demoSlot = req.slot ?? 'top';
    const garment: PendingGarment = {
      id,
      name: req.name?.trim() || 'Capo demo offline',
      slot: demoSlot,
      status: 'processing',
      photoUri: req.photoUri,
      modelUri: null,
      assetPreview: null,
      colors: [],
      tags: ['demo-offline'],
      createdAt: new Date().toISOString(),
      job: createJob(id),
      asset: null,
      reconstructionArtifact: null,
    };
    // Scelta deterministica: i test non cambiano a ogni poll.
    this.jobs.set(id, {
      garment,
      readyAt: Date.now() + this.processingMs,
      colors: paletteFor(id),
      captureMode: req.captureMode ?? (req.additionalPhotos?.length ? 'multi_view' : 'single_image_ai'),
    });
    return { ...garment };
  }

  async poll(
    garmentId: string,
    options?: GarmentRequestOptions,
  ): Promise<DigitalGarment> {
    throwIfAborted(options?.signal);
    const job = this.jobs.get(garmentId);
    if (!job) {
      throw new Error(`Mock garment job non trovato: ${garmentId}`);
    }

    const ready = Date.now() >= job.readyAt;
    const asset = ready
      ? createMockAsset(
          garmentId,
          job.garment.slot,
          job.captureMode,
        )
      : null;
    return {
      ...job.garment,
      status: ready ? 'ready' : 'processing',
      modelUri: asset?.lods.find((lod) => lod.level === asset.defaultLod)?.uri ?? null,
      assetPreview: asset
        ? {
            thumbnailUri: asset.preview.thumbnailUri,
            turntablePosterUri: asset.preview.turntablePosterUri,
            transparentBackground: asset.preview.transparentBackground,
          }
        : null,
      colors: ready ? [...job.colors] : [],
      job: ready
        ? {
            ...job.garment.job,
            stage: 'ready',
            progress: 1,
            retryAfterMs: null,
            updatedAt: new Date().toISOString(),
          }
        : { ...job.garment.job, stage: 'reconstructing', progress: 0.45, updatedAt: new Date().toISOString() },
      asset,
      reconstructionArtifact: null,
    };
  }
}

function createJob(id: string, createdAt = new Date().toISOString()): GarmentProcessingJob {
  return {
    id: `job_${id}`,
    stage: 'queued',
    progress: 0,
    attempt: 1,
    retryAfterMs: 1500,
    createdAt,
    updatedAt: createdAt,
    error: null,
  };
}

function createMockAsset(
  id: string,
  slot: PendingGarment['slot'],
  captureMode: GarmentAssetManifest['quality']['captureMode'],
): GarmentAssetManifest {
  const digest = hash(id).toString(16).padStart(8, '0').repeat(8);
  const skinned = slot === 'top' || slot === 'jacket' || slot === 'bottom';
  const layer = { bottom: 10, shoes: 20, top: 30, jacket: 40, hat: 50 } as const;
  return {
    contractVersion: GARMENT_ASSET_CONTRACT_VERSION,
    profile: GARMENT_ASSET_PROFILE,
    format: 'glTF-2.0-GLB',
    generator: 'GetYourOutfit deterministic mock (not a reconstructed mesh)',
    coordinateSystem: { upAxis: 'Y', forwardAxis: '-Z', unitMeters: 1 },
    lods: [
      { level: 0, uri: `mock://model/${id}-lod0.glb`, mimeType: 'model/gltf-binary', triangleCount: 120_000, vertexCount: 70_000, byteLength: 12_000_000, sha256: digest, textureMaxDimension: 4096 },
      { level: 1, uri: `mock://model/${id}-lod1.glb`, mimeType: 'model/gltf-binary', triangleCount: 55_000, vertexCount: 32_000, byteLength: 6_000_000, sha256: digest, textureMaxDimension: 2048 },
      { level: 2, uri: `mock://model/${id}-lod2.glb`, mimeType: 'model/gltf-binary', triangleCount: 18_000, vertexCount: 11_000, byteLength: 2_000_000, sha256: digest, textureMaxDimension: 1024 },
    ],
    defaultLod: 1,
    rig: {
      mode: skinned ? 'skinned' : 'rigid',
      profile: GARMENT_RIG_PROFILE,
      skeletonRoot: 'GYO_Root',
      joints: skinned ? [...GARMENT_RIG_JOINTS] : [],
      maxVertexInfluences: 4,
      bindPoseSha256: digest,
    },
    attachment: {
      slot,
      mode: skinned ? 'skinned' : slot === 'shoes' ? 'paired_nodes' : 'rigid_node',
      anchorNodes: skinned ? ['GYO_Root'] : slot === 'shoes' ? ['GYO_Foot_L', 'GYO_Foot_R'] : ['GYO_Head'],
      layer: layer[slot],
      bodyOcclusionMaskUri: `mock://mask/${id}.png`,
    },
    materials: [{
      workflow: 'metallic-roughness',
      alphaMode: 'OPAQUE',
      doubleSided: false,
      maps: ['baseColor', 'normal', 'metallicRoughness', 'occlusion'],
      baselineTextureFormats: ['image/png', 'image/jpeg'],
      optionalTextureVariant: null,
    }],
    preview: {
      thumbnailUri: `mock://preview/${id}-thumb.png`,
      turntablePosterUri: `mock://preview/${id}-turntable.jpg`,
      transparentBackground: true,
    },
    requiredExtensions: [],
    optionalExtensions: [],
    validation: { validator: 'Khronos glTF-Validator', errors: 0, warnings: 0 },
    quality: { captureMode, geometryConfidence: 0, textureCoverage: 0 },
  };
}

function hash(value: string): number {
  let result = 0;
  for (let index = 0; index < value.length; index += 1) {
    result = (result * 31 + value.charCodeAt(index)) >>> 0;
  }
  return result;
}

function paletteFor(id: string): string[] {
  return [...FAKE_COLORS[hash(id) % FAKE_COLORS.length]!];
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    const error = new Error('Operazione annullata');
    error.name = 'AbortError';
    throw error;
  }
}
