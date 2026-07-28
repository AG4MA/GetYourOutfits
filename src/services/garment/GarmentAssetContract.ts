import {
  WARDROBE_SLOTS,
  type Garment,
  type GarmentStatus,
  type WardrobeSlot,
} from '@/domain/types';
import { ApiError } from '@/services/http';

/** Contratto di delivery, indipendente dal modello GPU usato per produrlo. */
export const GARMENT_ASSET_CONTRACT_VERSION = 'gyo.garment-asset.v1' as const;
export const GARMENT_RIG_PROFILE = 'gyo-humanoid-v1' as const;
export const GARMENT_ASSET_PROFILE = 'mobile-high-v1' as const;

export const GARMENT_RIG_JOINTS = [
  'GYO_Hips', 'GYO_Spine', 'GYO_Chest', 'GYO_UpperChest', 'GYO_Neck', 'GYO_Head',
  'GYO_Shoulder_L', 'GYO_UpperArm_L', 'GYO_LowerArm_L', 'GYO_Hand_L',
  'GYO_Shoulder_R', 'GYO_UpperArm_R', 'GYO_LowerArm_R', 'GYO_Hand_R',
  'GYO_UpperLeg_L', 'GYO_LowerLeg_L', 'GYO_Foot_L',
  'GYO_UpperLeg_R', 'GYO_LowerLeg_R', 'GYO_Foot_R',
] as const;

/** Budget verificabili in CI/backend prima della pubblicazione sul CDN. */
export const GARMENT_LOD_LIMITS = {
  0: { minTriangles: 80_000, maxTriangles: 200_000, maxBytes: 20_000_000, texture: 4096 },
  1: { minTriangles: 30_000, maxTriangles: 80_000, maxBytes: 10_000_000, texture: 2048 },
  2: { minTriangles: 8_000, maxTriangles: 30_000, maxBytes: 4_000_000, texture: 1024 },
} as const;

/** Il provider può essere SageMaker/Runpod/self-hosted, ma la semantica resta questa. */
export const GARMENT_GPU_JOB_POLICY = {
  execution: 'asynchronous-queue',
  maxRuntimeSeconds: 3600,
  artifactValidation: 'Khronos glTF-Validator',
  publishOnlyAfterValidation: true,
  singleImageIsGenerative: true,
  multiViewPreferredForFidelity: true,
} as const;

export const GARMENT_JOB_STAGES = [
  'queued',
  'preprocessing',
  'reconstructing',
  'retopologizing',
  'rigging',
  'baking_textures',
  'optimizing',
  'validating',
  'review_ready',
  'ready',
  'failed',
  'cancelled',
] as const;

export type GarmentJobStage = (typeof GARMENT_JOB_STAGES)[number];
export type GarmentCaptureView = 'front' | 'back' | 'left' | 'right' | 'detail';
export type GarmentCaptureMode = 'single_image_ai' | 'multi_view' | 'video_orbit';
export type GarmentLodLevel = 0 | 1 | 2;

export interface GarmentAdditionalPhoto {
  uri: string;
  view: Exclude<GarmentCaptureView, 'front'>;
}

export interface GarmentJobError {
  code:
    | 'invalid_capture'
    | 'reconstruction_failed'
    | 'retopology_failed'
    | 'rigging_failed'
    | 'texture_bake_failed'
    | 'asset_validation_failed'
    | 'worker_timeout'
    | 'internal_error';
  message: string;
  retryable: boolean;
}

export interface GarmentProcessingJob {
  id: string;
  stage: GarmentJobStage;
  /** Valore normalizzato 0..1; può restare invariato mentre un kernel GPU lavora. */
  progress: number;
  attempt: number;
  retryAfterMs: number | null;
  createdAt: string;
  updatedAt: string;
  error: GarmentJobError | null;
}

export interface GarmentAssetLod {
  /** 0 = massima qualità, 2 = minima latenza/memoria. */
  level: GarmentLodLevel;
  uri: string;
  mimeType: 'model/gltf-binary';
  triangleCount: number;
  vertexCount: number;
  byteLength: number;
  /** Digest esadecimale SHA-256 del GLB, verificabile dopo il download. */
  sha256: string;
  textureMaxDimension: 1024 | 2048 | 4096;
}

export interface GarmentRigContract {
  mode: 'skinned' | 'rigid';
  profile: typeof GARMENT_RIG_PROFILE;
  skeletonRoot: 'GYO_Root';
  /** Nomi stabili; i node index nel GLB possono cambiare tra LOD. */
  joints: string[];
  maxVertexInfluences: 4;
  bindPoseSha256: string;
}

export interface GarmentAttachmentContract {
  slot: WardrobeSlot;
  mode: 'skinned' | 'rigid_node' | 'paired_nodes';
  anchorNodes: string[];
  /** Ordine di compositing/collisione, coerente con gli slot applicativi. */
  layer: 10 | 20 | 30 | 40 | 50;
  bodyOcclusionMaskUri: string | null;
}

export interface GarmentMaterialContract {
  workflow: 'metallic-roughness';
  alphaMode: 'OPAQUE' | 'MASK' | 'BLEND';
  doubleSided: boolean;
  maps: ('baseColor' | 'normal' | 'metallicRoughness' | 'occlusion')[];
  /** Baseline Expo Go: mappe PNG/JPEG incorporate nel GLB. */
  baselineTextureFormats: ('image/png' | 'image/jpeg')[];
  /** Variante facoltativa; non è mai richiesta dal GLB baseline. */
  optionalTextureVariant: 'KHR_texture_basisu' | null;
}

export interface GarmentAssetManifest {
  contractVersion: typeof GARMENT_ASSET_CONTRACT_VERSION;
  profile: typeof GARMENT_ASSET_PROFILE;
  format: 'glTF-2.0-GLB';
  generator: string;
  coordinateSystem: {
    upAxis: 'Y';
    forwardAxis: '-Z';
    unitMeters: 1;
  };
  lods: GarmentAssetLod[];
  defaultLod: GarmentLodLevel;
  rig: GarmentRigContract;
  attachment: GarmentAttachmentContract;
  materials: GarmentMaterialContract[];
  /** Derivati 2D per armadio/quick categories; il capo principale resta il GLB. */
  preview: {
    thumbnailUri: string;
    turntablePosterUri: string;
    transparentBackground: true;
  };
  /** Il baseline non può richiedere codec/estensioni extra in Expo Go. */
  requiredExtensions: [];
  optionalExtensions: ('KHR_texture_basisu' | 'EXT_meshopt_compression')[];
  validation: {
    validator: 'Khronos glTF-Validator';
    errors: 0;
    warnings: number;
  };
  quality: {
    captureMode: GarmentCaptureMode;
    geometryConfidence: number;
    textureCoverage: number;
  };
}

/**
 * Primo GLB reale prodotto dalla ricostruzione. È visualizzabile in review, ma
 * non è ancora un asset di armadio: niente rig/attachment/LOD/preview impliciti.
 */
export interface GarmentReconstructionArtifact {
  kind: 'reconstruction-review';
  uri: string;
  mimeType: 'model/gltf-binary';
  byteLength: number;
  sha256: string;
  textureUris: string[];
  nativeSafe: true;
  wearable: false;
}

/** Ritorno completo del service; resta assegnabile a Garment per la UI esistente. */
export type DigitalGarment = Garment & {
  job: GarmentProcessingJob;
  asset: GarmentAssetManifest | null;
  reconstructionArtifact: GarmentReconstructionArtifact | null;
};

export function parseGarmentEnvelope(value: unknown): DigitalGarment {
  if (!isRecord(value) || !('garment' in value)) {
    throw contractError('Risposta priva del campo garment', value);
  }
  return parseDigitalGarment(value.garment);
}

function parseDigitalGarment(value: unknown): DigitalGarment {
  if (!isRecord(value)) throw contractError('Garment non valido', value);

  const id = requiredString(value.id, 'id', value);
  const name = requiredString(value.name, 'name', value);
  const photoUri = requiredString(value.photoUri, 'photoUri', value);
  const createdAt = isoString(value.createdAt, 'createdAt', value);
  if (!WARDROBE_SLOTS.includes(value.slot as WardrobeSlot)) {
    throw contractError('Slot garment non valido', value);
  }
  if (!isStatus(value.status)) throw contractError('Status garment non valido', value);
  if (!Array.isArray(value.colors) || !value.colors.every(isNonEmptyString)) {
    throw contractError('Colors garment non valido', value);
  }
  if (
    value.tags != null &&
    (!Array.isArray(value.tags) || !value.tags.every(isNonEmptyString))
  ) {
    throw contractError('Tags garment non validi', value);
  }
  if (value.modelUri !== null && !isNonEmptyString(value.modelUri)) {
    throw contractError('Model URI garment non valido', value);
  }

  const job = parseJob(value.job, value);
  const asset = value.asset === null ? null : parseAsset(value.asset, value.slot as WardrobeSlot);
  if (value.reconstructionArtifact != null && value.reviewArtifact != null) {
    throw contractError('Artifact di review duplicato', value);
  }
  const rawReconstructionArtifact =
    value.reconstructionArtifact ?? value.reviewArtifact ?? null;
  const reconstructionArtifact = rawReconstructionArtifact === null
    ? null
    : parseReconstructionArtifact(rawReconstructionArtifact, photoUri);
  validateStateCoherence(
    value.status,
    value.modelUri,
    job,
    asset,
    reconstructionArtifact,
    value,
  );

  return {
    id,
    name,
    slot: value.slot as WardrobeSlot,
    status: value.status,
    photoUri,
    modelUri: value.modelUri,
    assetPreview: asset
      ? {
          thumbnailUri: asset.preview.thumbnailUri,
          turntablePosterUri: asset.preview.turntablePosterUri,
          transparentBackground: asset.preview.transparentBackground,
        }
      : null,
    colors: [...value.colors],
    ...(Array.isArray(value.tags) ? { tags: [...value.tags] as string[] } : {}),
    createdAt,
    job,
    asset,
    reconstructionArtifact,
  };
}

function parseReconstructionArtifact(
  value: unknown,
  photoUri: string,
): GarmentReconstructionArtifact {
  if (
    !isRecord(value) ||
    value.kind !== 'reconstruction-review' ||
    value.mimeType !== 'model/gltf-binary' ||
    value.nativeSafe !== true ||
    value.wearable !== false
  ) {
    throw contractError('Artifact di ricostruzione non valido o indossabile', value);
  }
  const uri = requiredString(value.uri, 'reconstructionArtifact.uri', value);
  const normalizedUri = uri.trim();
  const path = normalizedUri.split(/[?#]/, 1)[0];
  if (
    normalizedUri.startsWith('mock://') ||
    !path ||
    !/\.glb$/i.test(path) ||
    normalizedUri === photoUri.trim()
  ) {
    throw contractError('Artifact di ricostruzione privo di un GLB reale', value);
  }
  if (!Array.isArray(value.textureUris) || !value.textureUris.every(isNonEmptyString)) {
    throw contractError('Texture artifact non valide', value);
  }
  const textureUris = value.textureUris.map((textureUri) => textureUri.trim());
  if (
    textureUris.some(
      (textureUri) =>
        textureUri.startsWith('mock://') || textureUri === photoUri.trim(),
    )
  ) {
    throw contractError('Texture artifact non reali o coincidenti con la sorgente', value);
  }
  return {
    kind: 'reconstruction-review',
    uri: normalizedUri,
    mimeType: 'model/gltf-binary',
    byteLength: positiveInteger(
      value.byteLength,
      'reconstructionArtifact.byteLength',
      value,
    ),
    sha256: sha256(value.sha256, 'reconstructionArtifact.sha256', value),
    textureUris,
    nativeSafe: true,
    wearable: false,
  };
}

function parseJob(value: unknown, body: unknown): GarmentProcessingJob {
  if (!isRecord(value) || !GARMENT_JOB_STAGES.includes(value.stage as GarmentJobStage)) {
    throw contractError('Job o stage non valido', body);
  }
  const progress = finiteNumber(value.progress, 'job.progress', body);
  const attempt = integer(value.attempt, 'job.attempt', body);
  if (progress < 0 || progress > 1 || attempt < 1) {
    throw contractError('Progress o attempt fuori range', body);
  }
  if (value.retryAfterMs !== null && (!Number.isInteger(value.retryAfterMs) || (value.retryAfterMs as number) < 0)) {
    throw contractError('job.retryAfterMs non valido', body);
  }

  return {
    id: requiredString(value.id, 'job.id', body),
    stage: value.stage as GarmentJobStage,
    progress,
    attempt,
    retryAfterMs: value.retryAfterMs as number | null,
    createdAt: isoString(value.createdAt, 'job.createdAt', body),
    updatedAt: isoString(value.updatedAt, 'job.updatedAt', body),
    error: parseJobError(value.error, body),
  };
}

function parseJobError(value: unknown, body: unknown): GarmentJobError | null {
  if (value === null) return null;
  if (!isRecord(value) || typeof value.retryable !== 'boolean') {
    throw contractError('job.error non valido', body);
  }
  const allowedCodes: GarmentJobError['code'][] = [
    'invalid_capture', 'reconstruction_failed', 'retopology_failed',
    'rigging_failed', 'texture_bake_failed', 'asset_validation_failed',
    'worker_timeout', 'internal_error',
  ];
  if (!allowedCodes.includes(value.code as GarmentJobError['code'])) {
    throw contractError('job.error.code non valido', body);
  }
  return {
    code: value.code as GarmentJobError['code'],
    message: requiredString(value.message, 'job.error.message', body),
    retryable: value.retryable,
  };
}

function parseAsset(value: unknown, slot: WardrobeSlot): GarmentAssetManifest {
  if (!isRecord(value)) throw contractError('Asset manifest non valido', value);
  if (value.contractVersion !== GARMENT_ASSET_CONTRACT_VERSION || value.profile !== GARMENT_ASSET_PROFILE || value.format !== 'glTF-2.0-GLB') {
    throw contractError('Versione/formato asset non supportato', value);
  }
  if (!isRecord(value.coordinateSystem) || value.coordinateSystem.upAxis !== 'Y' || value.coordinateSystem.forwardAxis !== '-Z' || value.coordinateSystem.unitMeters !== 1) {
    throw contractError('Sistema di coordinate asset non compatibile', value);
  }
  if (!Array.isArray(value.lods) || value.lods.length !== 3) {
    throw contractError('Sono obbligatori i tre LOD 0/1/2', value);
  }
  const lods = value.lods.map((lod) => parseLod(lod, value));
  if (new Set(lods.map((lod) => lod.level)).size !== 3) {
    throw contractError('LOD duplicati o mancanti', value);
  }
  if (value.defaultLod !== 0 && value.defaultLod !== 1 && value.defaultLod !== 2) {
    throw contractError('defaultLod non valido', value);
  }

  const rig = parseRig(value.rig, value);
  const attachment = parseAttachment(value.attachment, slot, rig.mode, value);
  if (!Array.isArray(value.materials) || value.materials.length === 0) {
    throw contractError('Materiali asset mancanti', value);
  }
  const materials = value.materials.map((material) => parseMaterial(material, value));
  const preview = parsePreview(value.preview, value);
  if (!Array.isArray(value.requiredExtensions) || value.requiredExtensions.length !== 0) {
    throw contractError('Il GLB baseline non può richiedere estensioni', value);
  }
  const optionalExtensions = parseOptionalExtensions(value.optionalExtensions, value);
  const validation = parseValidation(value.validation, value);
  const quality = parseQuality(value.quality, value);

  return {
    contractVersion: GARMENT_ASSET_CONTRACT_VERSION,
    profile: GARMENT_ASSET_PROFILE,
    format: 'glTF-2.0-GLB',
    generator: requiredString(value.generator, 'asset.generator', value),
    coordinateSystem: { upAxis: 'Y', forwardAxis: '-Z', unitMeters: 1 },
    lods,
    defaultLod: value.defaultLod,
    rig,
    attachment,
    materials,
    preview,
    requiredExtensions: [],
    optionalExtensions,
    validation,
    quality,
  };
}

function parsePreview(value: unknown, body: unknown): GarmentAssetManifest['preview'] {
  if (!isRecord(value) || value.transparentBackground !== true) {
    throw contractError('Preview asset non valida', body);
  }
  return {
    thumbnailUri: requiredString(value.thumbnailUri, 'preview.thumbnailUri', body),
    turntablePosterUri: requiredString(value.turntablePosterUri, 'preview.turntablePosterUri', body),
    transparentBackground: true,
  };
}

function parseLod(value: unknown, body: unknown): GarmentAssetLod {
  if (!isRecord(value) || (value.level !== 0 && value.level !== 1 && value.level !== 2) || value.mimeType !== 'model/gltf-binary') {
    throw contractError('LOD non valido', body);
  }
  const textureSize = value.textureMaxDimension;
  if (textureSize !== 1024 && textureSize !== 2048 && textureSize !== 4096) {
    throw contractError('Dimensione texture LOD non valida', body);
  }
  const sha256 = requiredString(value.sha256, 'lod.sha256', body);
  if (!/^[a-f0-9]{64}$/i.test(sha256)) throw contractError('SHA-256 LOD non valido', body);
  const triangleCount = positiveInteger(value.triangleCount, 'lod.triangleCount', body);
  const byteLength = positiveInteger(value.byteLength, 'lod.byteLength', body);
  const limits = GARMENT_LOD_LIMITS[value.level];
  if (
    triangleCount < limits.minTriangles ||
    triangleCount > limits.maxTriangles ||
    byteLength > limits.maxBytes ||
    textureSize !== limits.texture
  ) {
    throw contractError(`LOD ${value.level} fuori dal profilo mobile-high-v1`, body);
  }
  return {
    level: value.level,
    uri: requiredString(value.uri, 'lod.uri', body),
    mimeType: 'model/gltf-binary',
    triangleCount,
    vertexCount: positiveInteger(value.vertexCount, 'lod.vertexCount', body),
    byteLength,
    sha256,
    textureMaxDimension: textureSize,
  };
}

function parseRig(value: unknown, body: unknown): GarmentRigContract {
  if (!isRecord(value) || (value.mode !== 'skinned' && value.mode !== 'rigid') || value.profile !== GARMENT_RIG_PROFILE || value.skeletonRoot !== 'GYO_Root' || value.maxVertexInfluences !== 4) {
    throw contractError('Rig non compatibile', body);
  }
  if (!Array.isArray(value.joints) || !value.joints.every(isNonEmptyString)) {
    throw contractError('Lista joint non valida', body);
  }
  const canonicalJoints = [...GARMENT_RIG_JOINTS];
  if (
    (value.mode === 'skinned' &&
      (value.joints.length !== canonicalJoints.length ||
        !value.joints.every((joint, index) => joint === canonicalJoints[index]))) ||
    (value.mode === 'rigid' && value.joints.length !== 0)
  ) {
    throw contractError('Joint hierarchy diversa dal profilo gyo-humanoid-v1', body);
  }
  return {
    mode: value.mode,
    profile: GARMENT_RIG_PROFILE,
    skeletonRoot: 'GYO_Root',
    joints: [...value.joints],
    maxVertexInfluences: 4,
    bindPoseSha256: sha256(value.bindPoseSha256, 'rig.bindPoseSha256', body),
  };
}

function parseAttachment(value: unknown, slot: WardrobeSlot, rigMode: GarmentRigContract['mode'], body: unknown): GarmentAttachmentContract {
  if (!isRecord(value) || value.slot !== slot || !Array.isArray(value.anchorNodes) || !value.anchorNodes.every(isNonEmptyString)) {
    throw contractError('Attachment non valido', body);
  }
  if (value.mode !== 'skinned' && value.mode !== 'rigid_node' && value.mode !== 'paired_nodes') {
    throw contractError('Attachment mode non valido', body);
  }
  if ((value.mode === 'skinned') !== (rigMode === 'skinned')) {
    throw contractError('Attachment e rig mode incoerenti', body);
  }
  const expectedLayer: Record<WardrobeSlot, GarmentAttachmentContract['layer']> = {
    bottom: 10, shoes: 20, top: 30, jacket: 40, hat: 50,
  };
  if (value.layer !== expectedLayer[slot]) throw contractError('Layer slot non valido', body);
  if (value.bodyOcclusionMaskUri !== null && !isNonEmptyString(value.bodyOcclusionMaskUri)) {
    throw contractError('Occlusion mask URI non valido', body);
  }
  return {
    slot,
    mode: value.mode,
    anchorNodes: [...value.anchorNodes],
    layer: expectedLayer[slot],
    bodyOcclusionMaskUri: value.bodyOcclusionMaskUri,
  };
}

function parseMaterial(value: unknown, body: unknown): GarmentMaterialContract {
  if (!isRecord(value) || value.workflow !== 'metallic-roughness' || (value.alphaMode !== 'OPAQUE' && value.alphaMode !== 'MASK' && value.alphaMode !== 'BLEND') || typeof value.doubleSided !== 'boolean') {
    throw contractError('Materiale PBR non valido', body);
  }
  const mapValues: GarmentMaterialContract['maps'][number][] = ['baseColor', 'normal', 'metallicRoughness', 'occlusion'];
  const textureValues: GarmentMaterialContract['baselineTextureFormats'][number][] = ['image/png', 'image/jpeg'];
  if (!Array.isArray(value.maps) || !value.maps.includes('baseColor') || !value.maps.every((map) => mapValues.includes(map))) {
    throw contractError('Mappe materiale non valide', body);
  }
  if (!Array.isArray(value.baselineTextureFormats) || value.baselineTextureFormats.length === 0 || !value.baselineTextureFormats.every((format) => textureValues.includes(format))) {
    throw contractError('Formati texture baseline non validi', body);
  }
  if (value.optionalTextureVariant !== null && value.optionalTextureVariant !== 'KHR_texture_basisu') {
    throw contractError('Variante texture non valida', body);
  }
  return {
    workflow: 'metallic-roughness',
    alphaMode: value.alphaMode,
    doubleSided: value.doubleSided,
    maps: [...value.maps],
    baselineTextureFormats: [...value.baselineTextureFormats],
    optionalTextureVariant: value.optionalTextureVariant,
  };
}

function parseOptionalExtensions(value: unknown, body: unknown): GarmentAssetManifest['optionalExtensions'] {
  const supported: GarmentAssetManifest['optionalExtensions'] = ['KHR_texture_basisu', 'EXT_meshopt_compression'];
  if (!Array.isArray(value) || !value.every((extension) => supported.includes(extension))) {
    throw contractError('Estensioni opzionali non valide', body);
  }
  return [...value];
}

function parseValidation(value: unknown, body: unknown): GarmentAssetManifest['validation'] {
  if (!isRecord(value) || value.validator !== 'Khronos glTF-Validator' || value.errors !== 0) {
    throw contractError('Asset non validato da Khronos glTF-Validator', body);
  }
  return {
    validator: 'Khronos glTF-Validator',
    errors: 0,
    warnings: integer(value.warnings, 'validation.warnings', body),
  };
}

function parseQuality(value: unknown, body: unknown): GarmentAssetManifest['quality'] {
  if (
    !isRecord(value) ||
    (
      value.captureMode !== 'single_image_ai' &&
      value.captureMode !== 'multi_view' &&
      value.captureMode !== 'video_orbit'
    )
  ) {
    throw contractError('Quality/capture mode non valido', body);
  }
  const geometryConfidence = finiteNumber(value.geometryConfidence, 'quality.geometryConfidence', body);
  const textureCoverage = finiteNumber(value.textureCoverage, 'quality.textureCoverage', body);
  if (geometryConfidence < 0 || geometryConfidence > 1 || textureCoverage < 0 || textureCoverage > 1) {
    throw contractError('Metriche quality fuori range', body);
  }
  return { captureMode: value.captureMode, geometryConfidence, textureCoverage };
}

function validateStateCoherence(
  status: GarmentStatus,
  modelUri: unknown,
  job: GarmentProcessingJob,
  asset: GarmentAssetManifest | null,
  reconstructionArtifact: GarmentReconstructionArtifact | null,
  body: unknown,
): void {
  if (status === 'ready') {
    if (
      job.stage !== 'ready' ||
      job.progress !== 1 ||
      job.retryAfterMs !== null ||
      job.error !== null ||
      !asset ||
      !isNonEmptyString(modelUri)
    ) {
      throw contractError('Garment ready privo di job/asset/modelUri coerenti', body);
    }
    const defaultUri = asset.lods.find((lod) => lod.level === asset.defaultLod)?.uri;
    if (modelUri !== defaultUri) throw contractError('modelUri non punta al default LOD', body);
  } else if (asset !== null || modelUri !== null) {
    throw contractError('Asset/modelUri presenti prima dello stato ready', body);
  }
  if (status !== 'processing' && reconstructionArtifact !== null) {
    throw contractError(
      'Artifact di ricostruzione ammesso soltanto durante processing',
      body,
    );
  }
  if (status === 'failed' && job.stage !== 'failed' && job.stage !== 'cancelled') {
    throw contractError('Garment failed con job non terminale', body);
  }
  if (job.stage === 'failed' && job.error === null) {
    throw contractError('Job failed privo di errore strutturato', body);
  }
  if (status === 'processing' && (job.stage === 'ready' || job.stage === 'failed' || job.stage === 'cancelled')) {
    throw contractError('Garment processing con job terminale', body);
  }
}

function requiredString(value: unknown, field: string, body: unknown): string {
  if (!isNonEmptyString(value)) throw contractError(`Campo ${field} non valido`, body);
  return value;
}

function isoString(value: unknown, field: string, body: unknown): string {
  const result = requiredString(value, field, body);
  if (Number.isNaN(Date.parse(result))) throw contractError(`Campo ${field} non ISO-8601`, body);
  return result;
}

function sha256(value: unknown, field: string, body: unknown): string {
  const result = requiredString(value, field, body);
  if (!/^[a-f0-9]{64}$/i.test(result)) throw contractError(`Campo ${field} non SHA-256`, body);
  return result;
}

function finiteNumber(value: unknown, field: string, body: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw contractError(`Campo ${field} non valido`, body);
  return value;
}

function integer(value: unknown, field: string, body: unknown): number {
  if (!Number.isInteger(value) || (value as number) < 0) throw contractError(`Campo ${field} non valido`, body);
  return value as number;
}

function positiveInteger(value: unknown, field: string, body: unknown): number {
  const result = integer(value, field, body);
  if (result === 0) throw contractError(`Campo ${field} deve essere positivo`, body);
  return result;
}

function isStatus(value: unknown): value is GarmentStatus {
  return value === 'processing' || value === 'ready' || value === 'failed';
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function contractError(message: string, body: unknown): ApiError {
  return new ApiError(`Contratto API 3D non valido: ${message}`, 502, body, 'contract');
}
