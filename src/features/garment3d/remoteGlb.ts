/**
 * Runtime contract for real, remote garment GLBs.
 *
 * This module deliberately has no React, Three.js, Expo or store dependency:
 * consumers can validate an artifact before passing its bytes to GLTFLoader.
 */

export const DEFAULT_MAX_REMOTE_GLB_BYTES = 20_000_000;

const GLB_MAGIC = 0x46546c67;
const GLB_VERSION = 2;
const GLB_JSON_CHUNK = 0x4e4f534a;
const GLB_BINARY_CHUNK = 0x004e4942;

const SAFE_IMAGE_MIME_TYPES = new Set(['image/jpeg', 'image/png']);
const LOCAL_HTTP_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

export type GarmentGlbLodLevel = 0 | 1 | 2;

export interface RemoteGlbDescriptor {
  uri: string;
  mimeType: 'model/gltf-binary';
  byteLength: number;
  sha256: string;
}

export interface RemoteGlbLodDescriptor extends RemoteGlbDescriptor {
  level: GarmentGlbLodLevel;
}

export interface RemoteGlbSecurityOptions {
  /** Disabled by default. Intended only for an explicitly configured local dev backend. */
  allowHttpLocalhost?: boolean;
  maxByteLength?: number;
  /** Expo baseline supports core glTF only unless the consumer wires a decoder explicitly. */
  supportedRequiredExtensions?: readonly string[];
}

export interface ParsedGlb {
  document: GlbDocument;
  byteLength: number;
  jsonChunkByteLength: number;
  binaryChunkByteLength: number;
}

export interface ValidatedRemoteGlb<TDescriptor extends RemoteGlbDescriptor = RemoteGlbDescriptor>
  extends ParsedGlb {
  descriptor: TDescriptor;
  cacheIdentity: string;
  bytes: Uint8Array;
  /** Absolute URLs resolved against the original HTTPS GLB URL. */
  textureUris: readonly string[];
}

export interface RemoteGlbFetchResponse {
  ok: boolean;
  status: number;
  url?: string;
  headers?: { get(name: string): string | null };
  arrayBuffer(): Promise<ArrayBuffer>;
}

export type RemoteGlbFetcher = (
  uri: string,
  init: RequestInit,
) => Promise<RemoteGlbFetchResponse>;

export interface FetchRemoteGlbOptions extends RemoteGlbSecurityOptions {
  fetcher?: RemoteGlbFetcher;
  signal?: AbortSignal;
}

export type RemoteGlbErrorCode =
  | 'DESCRIPTOR_INVALID'
  | 'REMOTE_URI_UNSAFE'
  | 'REMOTE_FETCH_FAILED'
  | 'REMOTE_HTTP_FAILED'
  | 'REMOTE_CONTENT_TYPE_INVALID'
  | 'REMOTE_BYTE_LENGTH_MISMATCH'
  | 'REMOTE_SHA256_MISMATCH'
  | 'GLB_HEADER_INVALID'
  | 'GLB_CHUNK_INVALID'
  | 'GLB_JSON_INVALID'
  | 'GLB_BUFFER_INVALID'
  | 'GLB_REQUIRED_EXTENSION_UNSUPPORTED'
  | 'GLB_SCENE_INVALID'
  | 'GLB_MESH_MISSING'
  | 'GLB_MATERIAL_MISSING'
  | 'GLB_TEXTURE_MISSING'
  | 'GLB_TEXTURE_EMBEDDED'
  | 'GLB_TEXTURE_URI_UNSAFE'
  | 'GLB_LOD_INVALID';

export class RemoteGlbError extends Error {
  constructor(
    readonly code: RemoteGlbErrorCode,
    message: string,
    readonly rootCause?: unknown,
  ) {
    super(message);
    this.name = 'RemoteGlbError';
  }
}

type GlbDocument = Record<string, unknown> & {
  asset?: unknown;
  scene?: unknown;
  scenes?: unknown;
  nodes?: unknown;
  meshes?: unknown;
  materials?: unknown;
  textures?: unknown;
  images?: unknown;
  buffers?: unknown;
  extensionsUsed?: unknown;
  extensionsRequired?: unknown;
};

export function validateRemoteGlbDescriptor<TDescriptor extends RemoteGlbDescriptor>(
  descriptor: TDescriptor,
  options: RemoteGlbSecurityOptions = {},
): TDescriptor {
  if (!isRecord(descriptor)) {
    fail('DESCRIPTOR_INVALID', 'Remote GLB descriptor must be an object.');
  }
  if (descriptor.mimeType !== 'model/gltf-binary') {
    fail('DESCRIPTOR_INVALID', 'Remote garment artifact must declare model/gltf-binary.');
  }

  const uri = normalizedNonEmptyString(descriptor.uri);
  validateRemoteUrl(uri, options, 'REMOTE_URI_UNSAFE');

  const maxByteLength = options.maxByteLength ?? DEFAULT_MAX_REMOTE_GLB_BYTES;
  if (!Number.isSafeInteger(maxByteLength) || maxByteLength <= 0) {
    fail('DESCRIPTOR_INVALID', 'Maximum GLB byte length must be a positive safe integer.');
  }
  if (
    !Number.isSafeInteger(descriptor.byteLength) ||
    descriptor.byteLength <= 0 ||
    descriptor.byteLength > maxByteLength
  ) {
    fail('DESCRIPTOR_INVALID', 'Remote GLB byte length is outside the mobile safety budget.');
  }

  const sha256 = normalizedNonEmptyString(descriptor.sha256).toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(sha256)) {
    fail('DESCRIPTOR_INVALID', 'Remote GLB descriptor must contain a SHA-256 hex digest.');
  }

  return {
    ...descriptor,
    uri,
    sha256,
  };
}

/** Stable identity that does not change when a signed delivery URL rotates. */
export function remoteGlbCacheIdentity(
  descriptor: Pick<RemoteGlbDescriptor, 'sha256'>,
): string {
  const sha256 = normalizedNonEmptyString(descriptor.sha256).toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(sha256)) {
    fail('DESCRIPTOR_INVALID', 'Cannot build a cache identity without a valid SHA-256 digest.');
  }
  return `garment-glb:sha256:${sha256}`;
}

/**
 * Selects an exact LOD when present. If it is absent, it prefers the next
 * lighter asset before falling back to a heavier one.
 */
export function selectRemoteGlbLod<TDescriptor extends RemoteGlbLodDescriptor>(
  lods: readonly TDescriptor[],
  preferredLevel: GarmentGlbLodLevel,
  options: RemoteGlbSecurityOptions = {},
): TDescriptor {
  if (preferredLevel !== 0 && preferredLevel !== 1 && preferredLevel !== 2) {
    fail('GLB_LOD_INVALID', 'Preferred garment LOD must be 0, 1 or 2.');
  }
  if (lods.length === 0) {
    fail('GLB_LOD_INVALID', 'At least one garment LOD is required.');
  }

  const byLevel = new Map<GarmentGlbLodLevel, TDescriptor>();
  lods.forEach((candidate) => {
    if (candidate.level !== 0 && candidate.level !== 1 && candidate.level !== 2) {
      fail('GLB_LOD_INVALID', 'Garment LOD level must be 0, 1 or 2.');
    }
    if (byLevel.has(candidate.level)) {
      fail('GLB_LOD_INVALID', `Garment LOD ${candidate.level} is duplicated.`);
    }
    byLevel.set(candidate.level, validateRemoteGlbDescriptor(candidate, options));
  });

  const fallbackOrder: Record<GarmentGlbLodLevel, readonly GarmentGlbLodLevel[]> = {
    0: [0, 1, 2],
    1: [1, 2, 0],
    2: [2, 1, 0],
  };
  for (const level of fallbackOrder[preferredLevel]) {
    const selected = byLevel.get(level);
    if (selected) return selected;
  }
  fail('GLB_LOD_INVALID', 'No valid garment LOD could be selected.');
}

export function parseGlb(input: ArrayBuffer | Uint8Array): ParsedGlb {
  const bytes = asUint8Array(input);
  if (bytes.byteLength < 20) {
    fail('GLB_HEADER_INVALID', 'GLB is shorter than its mandatory header and JSON chunk.');
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(0, true) !== GLB_MAGIC || view.getUint32(4, true) !== GLB_VERSION) {
    fail('GLB_HEADER_INVALID', 'Artifact is not a glTF 2.0 binary file.');
  }
  if (view.getUint32(8, true) !== bytes.byteLength) {
    fail('GLB_HEADER_INVALID', 'GLB declared length does not match the downloaded bytes.');
  }

  let offset = 12;
  let jsonChunk: Uint8Array | null = null;
  let binaryChunkByteLength = -1;
  let chunkIndex = 0;

  while (offset < bytes.byteLength) {
    if (offset + 8 > bytes.byteLength) {
      fail('GLB_CHUNK_INVALID', 'GLB contains a truncated chunk header.');
    }
    const chunkLength = view.getUint32(offset, true);
    const chunkType = view.getUint32(offset + 4, true);
    const payloadStart = offset + 8;
    const payloadEnd = payloadStart + chunkLength;
    if (chunkLength % 4 !== 0 || payloadEnd > bytes.byteLength) {
      fail('GLB_CHUNK_INVALID', 'GLB chunk is unaligned or truncated.');
    }

    if (chunkIndex === 0 && chunkType !== GLB_JSON_CHUNK) {
      fail('GLB_CHUNK_INVALID', 'The first GLB chunk must contain JSON.');
    }
    if (chunkType === GLB_JSON_CHUNK) {
      if (jsonChunk) fail('GLB_CHUNK_INVALID', 'GLB contains more than one JSON chunk.');
      jsonChunk = bytes.subarray(payloadStart, payloadEnd);
    } else if (chunkType === GLB_BINARY_CHUNK) {
      if (binaryChunkByteLength >= 0) {
        fail('GLB_CHUNK_INVALID', 'GLB contains more than one binary chunk.');
      }
      binaryChunkByteLength = chunkLength;
    } else {
      fail('GLB_CHUNK_INVALID', 'GLB contains an unsupported custom chunk.');
    }

    offset = payloadEnd;
    chunkIndex += 1;
  }

  if (offset !== bytes.byteLength || !jsonChunk) {
    fail('GLB_CHUNK_INVALID', 'GLB chunk table does not consume the complete artifact.');
  }
  if (binaryChunkByteLength < 0) {
    fail('GLB_BUFFER_INVALID', 'A garment GLB must contain one binary geometry chunk.');
  }

  let document: unknown;
  try {
    const json = new TextDecoder('utf-8', { fatal: true })
      .decode(jsonChunk)
      .replace(/[\u0000\u0020]+$/g, '');
    document = JSON.parse(json);
  } catch (error) {
    throw new RemoteGlbError('GLB_JSON_INVALID', 'GLB JSON chunk is not valid UTF-8 JSON.', error);
  }
  if (!isRecord(document)) {
    fail('GLB_JSON_INVALID', 'GLB JSON root must be an object.');
  }

  validateBinaryBuffer(document, binaryChunkByteLength);
  return {
    document,
    byteLength: bytes.byteLength,
    jsonChunkByteLength: jsonChunk.byteLength,
    binaryChunkByteLength,
  };
}

export function validateGlbDocument(
  document: GlbDocument,
  modelUri: string,
  options: RemoteGlbSecurityOptions = {},
): readonly string[] {
  const asset = requiredRecord(document.asset, 'GLB asset metadata is missing.');
  if (asset.version !== '2.0') {
    fail('GLB_JSON_INVALID', 'Only glTF asset version 2.0 is supported.');
  }

  validateRequiredExtensions(document, options);
  validateReachableScene(document);
  return validateTexturesAndMaterials(document, modelUri, options);
}

export function validateRemoteGlbBytes<TDescriptor extends RemoteGlbDescriptor>(
  descriptor: TDescriptor,
  input: ArrayBuffer | Uint8Array,
  options: RemoteGlbSecurityOptions = {},
): ValidatedRemoteGlb<TDescriptor> {
  const normalizedDescriptor = validateRemoteGlbDescriptor(descriptor, options);
  const bytes = asUint8Array(input);
  if (bytes.byteLength !== normalizedDescriptor.byteLength) {
    fail(
      'REMOTE_BYTE_LENGTH_MISMATCH',
      'Downloaded GLB byte length differs from its validated descriptor.',
    );
  }
  if (sha256Hex(bytes) !== normalizedDescriptor.sha256) {
    fail('REMOTE_SHA256_MISMATCH', 'Downloaded GLB digest differs from its validated descriptor.');
  }

  const parsed = parseGlb(bytes);
  const textureUris = validateGlbDocument(parsed.document, normalizedDescriptor.uri, options);
  return {
    ...parsed,
    descriptor: normalizedDescriptor,
    cacheIdentity: remoteGlbCacheIdentity(normalizedDescriptor),
    bytes,
    textureUris,
  };
}

export async function fetchAndValidateRemoteGlb<TDescriptor extends RemoteGlbDescriptor>(
  descriptor: TDescriptor,
  options: FetchRemoteGlbOptions = {},
): Promise<ValidatedRemoteGlb<TDescriptor>> {
  const normalizedDescriptor = validateRemoteGlbDescriptor(descriptor, options);
  const fetcher = options.fetcher ?? defaultFetcher;
  let response: RemoteGlbFetchResponse;
  try {
    response = await fetcher(normalizedDescriptor.uri, {
      method: 'GET',
      headers: { Accept: 'model/gltf-binary' },
      credentials: 'omit',
      signal: options.signal,
    });
  } catch (error) {
    throw new RemoteGlbError('REMOTE_FETCH_FAILED', 'Remote GLB download failed.', error);
  }
  if (!response.ok) {
    fail('REMOTE_HTTP_FAILED', `Remote GLB server returned HTTP ${response.status}.`);
  }
  if (response.url) validateRemoteUrl(response.url, options, 'REMOTE_URI_UNSAFE');

  const contentType = response.headers?.get('content-type')
    ?.split(';', 1)[0]
    ?.trim()
    .toLowerCase();
  if (
    contentType &&
    contentType !== 'model/gltf-binary' &&
    contentType !== 'application/octet-stream'
  ) {
    fail('REMOTE_CONTENT_TYPE_INVALID', 'Remote server did not return a binary glTF MIME type.');
  }

  let payload: ArrayBuffer;
  try {
    payload = await response.arrayBuffer();
  } catch (error) {
    throw new RemoteGlbError('REMOTE_FETCH_FAILED', 'Remote GLB response body is unreadable.', error);
  }
  return validateRemoteGlbBytes(normalizedDescriptor, payload, options);
}

/** Dependency-free SHA-256 implementation suitable for Expo/Hermes byte arrays. */
export function sha256Hex(bytes: Uint8Array): string {
  const state = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const schedule = new Uint32Array(64);
  const paddedLength = Math.ceil((bytes.byteLength + 9) / 64) * 64;
  const lengthHigh = Math.floor(bytes.byteLength / 0x20000000) >>> 0;
  const lengthLow = (bytes.byteLength << 3) >>> 0;

  for (let blockOffset = 0; blockOffset < paddedLength; blockOffset += 64) {
    for (let word = 0; word < 16; word += 1) {
      let value = 0;
      for (let octet = 0; octet < 4; octet += 1) {
        const index = blockOffset + word * 4 + octet;
        let byte = 0;
        if (index < bytes.byteLength) byte = bytes[index] ?? 0;
        else if (index === bytes.byteLength) byte = 0x80;
        else if (index >= paddedLength - 8) {
          const lengthIndex = index - (paddedLength - 8);
          byte = lengthIndex < 4
            ? (lengthHigh >>> ((3 - lengthIndex) * 8)) & 0xff
            : (lengthLow >>> ((7 - lengthIndex) * 8)) & 0xff;
        }
        value = ((value << 8) | byte) >>> 0;
      }
      schedule[word] = value;
    }
    for (let word = 16; word < 64; word += 1) {
      const left = schedule[word - 15] ?? 0;
      const right = schedule[word - 2] ?? 0;
      const sigma0 = rotateRight(left, 7) ^ rotateRight(left, 18) ^ (left >>> 3);
      const sigma1 = rotateRight(right, 17) ^ rotateRight(right, 19) ^ (right >>> 10);
      schedule[word] = (
        (schedule[word - 16] ?? 0) + sigma0 + (schedule[word - 7] ?? 0) + sigma1
      ) >>> 0;
    }

    let a = state[0] ?? 0;
    let b = state[1] ?? 0;
    let c = state[2] ?? 0;
    let d = state[3] ?? 0;
    let e = state[4] ?? 0;
    let f = state[5] ?? 0;
    let g = state[6] ?? 0;
    let h = state[7] ?? 0;

    for (let round = 0; round < 64; round += 1) {
      const sum1 = rotateRight(e, 6) ^ rotateRight(e, 11) ^ rotateRight(e, 25);
      const choose = (e & f) ^ (~e & g);
      const temp1 = (h + sum1 + choose + (SHA256_ROUND_CONSTANTS[round] ?? 0) + (schedule[round] ?? 0)) >>> 0;
      const sum0 = rotateRight(a, 2) ^ rotateRight(a, 13) ^ rotateRight(a, 22);
      const majority = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (sum0 + majority) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    state[0] = ((state[0] ?? 0) + a) >>> 0;
    state[1] = ((state[1] ?? 0) + b) >>> 0;
    state[2] = ((state[2] ?? 0) + c) >>> 0;
    state[3] = ((state[3] ?? 0) + d) >>> 0;
    state[4] = ((state[4] ?? 0) + e) >>> 0;
    state[5] = ((state[5] ?? 0) + f) >>> 0;
    state[6] = ((state[6] ?? 0) + g) >>> 0;
    state[7] = ((state[7] ?? 0) + h) >>> 0;
  }

  return [...state].map((value) => value.toString(16).padStart(8, '0')).join('');
}

function validateBinaryBuffer(document: GlbDocument, binaryChunkByteLength: number): void {
  const buffers = requiredArray(document.buffers, 'GLB buffer table is missing.');
  if (buffers.length !== 1 || !isRecord(buffers[0])) {
    fail('GLB_BUFFER_INVALID', 'Safe garment GLBs must contain exactly one internal buffer.');
  }
  const buffer = buffers[0];
  if ('uri' in buffer) {
    fail('GLB_BUFFER_INVALID', 'External geometry buffers are not allowed in a garment GLB.');
  }
  if (!Number.isSafeInteger(buffer.byteLength) || (buffer.byteLength as number) <= 0) {
    fail('GLB_BUFFER_INVALID', 'GLB binary buffer length is invalid.');
  }
  const padding = binaryChunkByteLength - (buffer.byteLength as number);
  if (padding < 0 || padding > 3) {
    fail('GLB_BUFFER_INVALID', 'GLB binary chunk does not match its declared internal buffer.');
  }
}

function validateRequiredExtensions(
  document: GlbDocument,
  options: RemoteGlbSecurityOptions,
): void {
  const required = document.extensionsRequired === undefined
    ? []
    : requiredStringArray(document.extensionsRequired, 'GLB required extensions are invalid.');
  const used = document.extensionsUsed === undefined
    ? []
    : requiredStringArray(document.extensionsUsed, 'GLB used extensions are invalid.');
  const supported = new Set(options.supportedRequiredExtensions ?? []);

  for (const extension of required) {
    if (!used.includes(extension) || !supported.has(extension)) {
      fail(
        'GLB_REQUIRED_EXTENSION_UNSUPPORTED',
        `Required GLB extension is not available in the Expo baseline: ${extension}.`,
      );
    }
  }
}

function validateReachableScene(document: GlbDocument): void {
  const scenes = requiredArray(document.scenes, 'GLB scene table is missing.');
  const nodes = requiredArray(document.nodes, 'GLB node table is missing.');
  const meshes = requiredArray(document.meshes, 'GLB mesh table is missing.');
  if (scenes.length === 0 || nodes.length === 0) {
    fail('GLB_SCENE_INVALID', 'GLB must contain a non-empty scene and node hierarchy.');
  }
  if (meshes.length === 0) fail('GLB_MESH_MISSING', 'GLB does not contain a garment mesh.');

  const sceneIndex = document.scene === undefined ? 0 : document.scene;
  if (!isIndex(sceneIndex, scenes.length) || !isRecord(scenes[sceneIndex])) {
    fail('GLB_SCENE_INVALID', 'GLB default scene index is invalid.');
  }
  const roots = requiredIndexArray(
    scenes[sceneIndex].nodes,
    nodes.length,
    'GLB default scene has no valid root nodes.',
  );
  if (roots.length === 0) fail('GLB_SCENE_INVALID', 'GLB default scene is empty.');

  const visited = new Set<number>();
  const pending = [...roots];
  const reachableMeshes = new Set<number>();
  while (pending.length > 0) {
    const nodeIndex = pending.pop();
    if (nodeIndex === undefined || visited.has(nodeIndex)) continue;
    visited.add(nodeIndex);
    const node = nodes[nodeIndex];
    if (!isRecord(node)) fail('GLB_SCENE_INVALID', 'GLB scene references an invalid node.');
    if (node.mesh !== undefined) {
      if (!isIndex(node.mesh, meshes.length)) {
        fail('GLB_SCENE_INVALID', 'GLB node references an invalid mesh.');
      }
      reachableMeshes.add(node.mesh);
    }
    if (node.children !== undefined) {
      pending.push(...requiredIndexArray(
        node.children,
        nodes.length,
        'GLB node contains invalid children.',
      ));
    }
  }
  if (reachableMeshes.size === 0) {
    fail('GLB_MESH_MISSING', 'The default GLB scene does not reach a garment mesh.');
  }

  const materials = requiredArray(document.materials, 'GLB material table is missing.');
  if (materials.length === 0) {
    fail('GLB_MATERIAL_MISSING', 'GLB does not contain a PBR material.');
  }
  for (const meshIndex of reachableMeshes) {
    const mesh = meshes[meshIndex];
    if (!isRecord(mesh) || !Array.isArray(mesh.primitives) || mesh.primitives.length === 0) {
      fail('GLB_MESH_MISSING', 'Reachable GLB mesh has no primitives.');
    }
    for (const primitive of mesh.primitives) {
      if (!isRecord(primitive) || !isRecord(primitive.attributes) || !isIndex(primitive.attributes.POSITION)) {
        fail('GLB_MESH_MISSING', 'Garment mesh primitive has no POSITION attribute.');
      }
      if (primitive.mode !== undefined && primitive.mode !== 4) {
        fail('GLB_MESH_MISSING', 'Garment mesh must use triangle primitives.');
      }
      if (!isIndex(primitive.material, materials.length)) {
        fail('GLB_MATERIAL_MISSING', 'Every garment mesh primitive must reference a material.');
      }
      if (!isRecord(materials[primitive.material])) {
        fail('GLB_MATERIAL_MISSING', 'Garment mesh references an invalid material.');
      }
    }
  }
}

function validateTexturesAndMaterials(
  document: GlbDocument,
  modelUri: string,
  options: RemoteGlbSecurityOptions,
): readonly string[] {
  const images = requiredArray(document.images, 'GLB image table is missing.');
  const textures = requiredArray(document.textures, 'GLB texture table is missing.');
  const materials = requiredArray(document.materials, 'GLB material table is missing.');
  if (images.length === 0 || textures.length === 0) {
    fail('GLB_TEXTURE_MISSING', 'Real garment GLB must contain an external baked texture.');
  }

  const resolvedImageUris = images.map((image, index) => {
    if (!isRecord(image)) fail('GLB_TEXTURE_URI_UNSAFE', `GLB image ${index} is invalid.`);
    if ('bufferView' in image) {
      fail(
        'GLB_TEXTURE_EMBEDDED',
        'Embedded bufferView textures are not safe on the Expo native baseline.',
      );
    }
    if (typeof image.uri !== 'string') {
      fail('GLB_TEXTURE_URI_UNSAFE', `GLB image ${index} has no external URI.`);
    }
    const resolved = resolveSafeTextureUri(image.uri, modelUri, options);
    validateImageMimeAndExtension(image.mimeType, resolved);
    return resolved;
  });

  textures.forEach((texture, index) => {
    if (!isRecord(texture) || !isIndex(texture.source, images.length)) {
      fail('GLB_TEXTURE_MISSING', `GLB texture ${index} does not reference a valid image.`);
    }
  });

  let materialTextureCount = 0;
  materials.forEach((material, materialIndex) => {
    if (!isRecord(material)) {
      fail('GLB_MATERIAL_MISSING', `GLB material ${materialIndex} is invalid.`);
    }
    const textureIndices = collectCoreMaterialTextureIndices(material);
    materialTextureCount += textureIndices.length;
    textureIndices.forEach((textureIndex) => {
      if (!isIndex(textureIndex, textures.length)) {
        fail('GLB_TEXTURE_MISSING', 'GLB material references an invalid texture.');
      }
    });
  });
  if (materialTextureCount === 0) {
    fail('GLB_TEXTURE_MISSING', 'Garment materials do not use the baked texture payload.');
  }

  return resolvedImageUris;
}

function collectCoreMaterialTextureIndices(material: Record<string, unknown>): number[] {
  const indices: number[] = [];
  const pbr = isRecord(material.pbrMetallicRoughness) ? material.pbrMetallicRoughness : null;
  const candidates = [
    pbr?.baseColorTexture,
    pbr?.metallicRoughnessTexture,
    material.normalTexture,
    material.occlusionTexture,
    material.emissiveTexture,
  ];
  candidates.forEach((candidate) => {
    if (isRecord(candidate) && candidate.index !== undefined) {
      if (!isIndex(candidate.index)) {
        fail('GLB_TEXTURE_MISSING', 'GLB material texture index is invalid.');
      }
      indices.push(candidate.index);
    }
  });
  return indices;
}

function resolveSafeTextureUri(
  value: string,
  modelUri: string,
  options: RemoteGlbSecurityOptions,
): string {
  const uri = normalizedNonEmptyString(value);
  if (/^(?:data|blob):/i.test(uri) || uri.startsWith('//')) {
    fail('GLB_TEXTURE_URI_UNSAFE', 'GLB texture must use HTTPS or a safe relative URI.');
  }
  if (uri.includes('#') || /[\\\u0000-\u001f\u007f]/.test(uri)) {
    fail('GLB_TEXTURE_URI_UNSAFE', 'GLB texture URI contains unsafe characters.');
  }

  const rawPath = uri.split(/[?#]/, 1)[0] ?? '';
  let decodedPath = rawPath;
  try {
    for (let pass = 0; pass < 3; pass += 1) {
      const next = decodeURIComponent(decodedPath);
      if (next === decodedPath) break;
      decodedPath = next;
    }
  } catch (error) {
    throw new RemoteGlbError(
      'GLB_TEXTURE_URI_UNSAFE',
      'GLB texture URI contains invalid escaping.',
      error,
    );
  }
  if (decodedPath.includes('\\') || decodedPath.split('/').some((part) => part === '..')) {
    fail('GLB_TEXTURE_URI_UNSAFE', 'GLB texture URI may not traverse directories.');
  }

  let resolved: URL;
  try {
    resolved = new URL(uri, modelUri);
  } catch (error) {
    throw new RemoteGlbError('GLB_TEXTURE_URI_UNSAFE', 'GLB texture URI is malformed.', error);
  }
  validateRemoteUrl(resolved.href, options, 'GLB_TEXTURE_URI_UNSAFE');
  return resolved.href;
}

function validateImageMimeAndExtension(mimeType: unknown, resolvedUri: string): void {
  if (mimeType !== undefined && (typeof mimeType !== 'string' || !SAFE_IMAGE_MIME_TYPES.has(mimeType))) {
    fail('GLB_TEXTURE_URI_UNSAFE', 'Expo garment textures must be image/jpeg or image/png.');
  }
  const pathname = new URL(resolvedUri).pathname.toLowerCase();
  const extension = pathname.match(/\.([a-z0-9]+)$/)?.[1];
  if (mimeType === undefined && extension !== 'jpg' && extension !== 'jpeg' && extension !== 'png') {
    fail('GLB_TEXTURE_URI_UNSAFE', 'Extensionless garment textures must declare a safe MIME type.');
  }
  if (
    (extension === 'png' && mimeType === 'image/jpeg') ||
    ((extension === 'jpg' || extension === 'jpeg') && mimeType === 'image/png')
  ) {
    fail('GLB_TEXTURE_URI_UNSAFE', 'GLB texture MIME type and file extension disagree.');
  }
}

function validateRemoteUrl(
  value: string,
  options: RemoteGlbSecurityOptions,
  code: 'REMOTE_URI_UNSAFE' | 'GLB_TEXTURE_URI_UNSAFE',
): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch (error) {
    throw new RemoteGlbError(code, 'Remote artifact URI is malformed.', error);
  }
  if (url.username || url.password || url.hash) {
    fail(code, 'Remote artifact URI may not contain credentials or a fragment.');
  }
  if (url.protocol === 'https:') return url;
  const hostname = url.hostname.toLowerCase();
  if (
    url.protocol === 'http:' &&
    options.allowHttpLocalhost === true &&
    LOCAL_HTTP_HOSTS.has(hostname)
  ) {
    return url;
  }
  fail(code, 'Remote artifact URI must use HTTPS.');
}

function requiredArray(value: unknown, message: string): unknown[] {
  if (!Array.isArray(value)) fail('GLB_JSON_INVALID', message);
  return value;
}

function requiredRecord(value: unknown, message: string): Record<string, unknown> {
  if (!isRecord(value)) fail('GLB_JSON_INVALID', message);
  return value;
}

function requiredStringArray(value: unknown, message: string): string[] {
  if (!Array.isArray(value) || !value.every((item) => typeof item === 'string' && item.length > 0)) {
    fail('GLB_JSON_INVALID', message);
  }
  return [...value];
}

function requiredIndexArray(value: unknown, upperBound: number, message: string): number[] {
  if (!Array.isArray(value) || !value.every((item) => isIndex(item, upperBound))) {
    fail('GLB_SCENE_INVALID', message);
  }
  return [...value];
}

function normalizedNonEmptyString(value: unknown): string {
  if (typeof value !== 'string' || value.trim().length === 0 || value !== value.trim()) {
    fail('DESCRIPTOR_INVALID', 'Expected a non-empty canonical string.');
  }
  return value;
}

function isIndex(value: unknown, upperBound = Number.MAX_SAFE_INTEGER): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0 && (value as number) < upperBound;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asUint8Array(input: ArrayBuffer | Uint8Array): Uint8Array {
  return input instanceof Uint8Array ? input : new Uint8Array(input);
}

function rotateRight(value: number, amount: number): number {
  return (value >>> amount) | (value << (32 - amount));
}

function fail(code: RemoteGlbErrorCode, message: string): never {
  throw new RemoteGlbError(code, message);
}

async function defaultFetcher(uri: string, init: RequestInit): Promise<RemoteGlbFetchResponse> {
  if (typeof globalThis.fetch !== 'function') {
    fail('REMOTE_FETCH_FAILED', 'No fetch implementation is available for the remote GLB loader.');
  }
  return globalThis.fetch(uri, init);
}

const SHA256_ROUND_CONSTANTS = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);
