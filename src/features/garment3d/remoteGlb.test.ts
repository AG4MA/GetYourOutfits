import { describe, expect, it, jest } from '@jest/globals';

import {
  RemoteGlbError,
  fetchAndValidateRemoteGlb,
  parseGlb,
  remoteGlbCacheIdentity,
  selectRemoteGlbLod,
  sha256Hex,
  validateRemoteGlbBytes,
  validateRemoteGlbDescriptor,
  type RemoteGlbDescriptor,
  type RemoteGlbLodDescriptor,
} from './remoteGlb';

const JSON_CHUNK = 0x4e4f534a;
const BINARY_CHUNK = 0x004e4942;

function validDocument(): Record<string, unknown> {
  return {
    asset: { version: '2.0', generator: 'garment-runtime-test' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: 'VEC3' }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: 36 }],
    buffers: [{ byteLength: 36 }],
    materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }],
    textures: [{ source: 0 }],
    images: [{ uri: 'textures/coat.jpg', mimeType: 'image/jpeg' }],
  };
}

function glb(document: Record<string, unknown> = validDocument()): Uint8Array {
  const rawJson = new TextEncoder().encode(JSON.stringify(document));
  const jsonLength = align4(rawJson.byteLength);
  const binaryLength = 36;
  const totalLength = 12 + 8 + jsonLength + 8 + binaryLength;
  const bytes = new Uint8Array(totalLength);
  const view = new DataView(bytes.buffer);

  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, totalLength, true);
  view.setUint32(12, jsonLength, true);
  view.setUint32(16, JSON_CHUNK, true);
  bytes.fill(0x20, 20, 20 + jsonLength);
  bytes.set(rawJson, 20);

  const binaryHeader = 20 + jsonLength;
  view.setUint32(binaryHeader, binaryLength, true);
  view.setUint32(binaryHeader + 4, BINARY_CHUNK, true);
  for (let index = binaryHeader + 8; index < totalLength; index += 1) {
    bytes[index] = index & 0xff;
  }
  return bytes;
}

function descriptor(
  bytes: Uint8Array,
  patch: Partial<RemoteGlbDescriptor> = {},
): RemoteGlbDescriptor {
  return {
    uri: 'https://cdn.example/garments/coat/model.glb',
    mimeType: 'model/gltf-binary',
    byteLength: bytes.byteLength,
    sha256: sha256Hex(bytes),
    ...patch,
  };
}

function clonedDocument(): Record<string, unknown> {
  return JSON.parse(JSON.stringify(validDocument())) as Record<string, unknown>;
}

function expectCode(action: () => unknown, code: RemoteGlbError['code']): void {
  try {
    action();
    throw new Error(`Expected ${code}`);
  } catch (error) {
    expect(error).toBeInstanceOf(RemoteGlbError);
    expect((error as RemoteGlbError).code).toBe(code);
  }
}

const unsafeImages: [string, Record<string, unknown>, RemoteGlbError['code']][] = [
  ['embedded bufferView', { bufferView: 0, mimeType: 'image/jpeg' }, 'GLB_TEXTURE_EMBEDDED'],
  ['data URI', { uri: 'data:image/jpeg;base64,AA==' }, 'GLB_TEXTURE_URI_UNSAFE'],
  ['blob URI', { uri: 'blob:https://cdn.example/id' }, 'GLB_TEXTURE_URI_UNSAFE'],
  ['directory traversal', { uri: '%2e%2e/private/coat.jpg', mimeType: 'image/jpeg' }, 'GLB_TEXTURE_URI_UNSAFE'],
  ['insecure HTTP', { uri: 'http://cdn.example/coat.jpg', mimeType: 'image/jpeg' }, 'GLB_TEXTURE_URI_UNSAFE'],
];

const missingPayloads: [string, Record<string, unknown>, RemoteGlbError['code']][] = [
  ['scene', { scenes: [{ nodes: [] }] }, 'GLB_SCENE_INVALID'],
  ['mesh', { meshes: [] }, 'GLB_MESH_MISSING'],
  ['material', { materials: [] }, 'GLB_MATERIAL_MISSING'],
  ['texture', { images: [], textures: [] }, 'GLB_TEXTURE_MISSING'],
];

describe('remote garment GLB runtime', () => {
  it('computes SHA-256 without a native or Node dependency', () => {
    expect(sha256Hex(new TextEncoder().encode('abc'))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('validates a textured GLB and resolves safe relative texture URLs', () => {
    const bytes = glb();
    const result = validateRemoteGlbBytes(descriptor(bytes), bytes);

    expect(result.cacheIdentity).toBe(`garment-glb:sha256:${sha256Hex(bytes)}`);
    expect(result.document.asset).toMatchObject({ version: '2.0' });
    expect(result.textureUris).toEqual([
      'https://cdn.example/garments/coat/textures/coat.jpg',
    ]);
  });

  it('requires HTTPS, with an explicit localhost-only development escape hatch', () => {
    const bytes = glb();
    expectCode(
      () => validateRemoteGlbDescriptor(descriptor(bytes, { uri: 'http://cdn.example/model.glb' })),
      'REMOTE_URI_UNSAFE',
    );
    expectCode(
      () => validateRemoteGlbDescriptor(descriptor(bytes, { uri: 'http://localhost.evil/model.glb' }), { allowHttpLocalhost: true }),
      'REMOTE_URI_UNSAFE',
    );
    expect(
      validateRemoteGlbDescriptor(
        descriptor(bytes, { uri: 'http://127.0.0.1:8787/model.glb' }),
        { allowHttpLocalhost: true },
      ).uri,
    ).toBe('http://127.0.0.1:8787/model.glb');
  });

  it.each(unsafeImages)('rejects %s textures', (_label, image, code) => {
    const document = clonedDocument();
    document.images = [image];
    const bytes = glb(document);
    expectCode(() => validateRemoteGlbBytes(descriptor(bytes), bytes), code);
  });

  it('rejects required extensions unless the caller explicitly wires support', () => {
    const document = clonedDocument();
    document.extensionsUsed = ['EXT_meshopt_compression'];
    document.extensionsRequired = ['EXT_meshopt_compression'];
    const bytes = glb(document);

    expectCode(
      () => validateRemoteGlbBytes(descriptor(bytes), bytes),
      'GLB_REQUIRED_EXTENSION_UNSUPPORTED',
    );
    expect(
      validateRemoteGlbBytes(descriptor(bytes), bytes, {
        supportedRequiredExtensions: ['EXT_meshopt_compression'],
      }).document.extensionsRequired,
    ).toEqual(['EXT_meshopt_compression']);
  });

  it.each(missingPayloads)('rejects a GLB without a usable %s', (_label, patch, code) => {
    const document = { ...clonedDocument(), ...patch };
    const bytes = glb(document);
    expectCode(() => validateRemoteGlbBytes(descriptor(bytes), bytes), code);
  });

  it('rejects declared byte length and SHA mismatches before rendering', () => {
    const bytes = glb();
    expectCode(
      () => validateRemoteGlbBytes(descriptor(bytes, { byteLength: bytes.byteLength + 4 }), bytes),
      'REMOTE_BYTE_LENGTH_MISMATCH',
    );
    expectCode(
      () => validateRemoteGlbBytes(descriptor(bytes, { sha256: '0'.repeat(64) }), bytes),
      'REMOTE_SHA256_MISMATCH',
    );
  });

  it('rejects a malformed GLB header independently of its descriptor', () => {
    const bytes = glb();
    new DataView(bytes.buffer).setUint32(8, bytes.byteLength - 4, true);
    expectCode(() => parseGlb(bytes), 'GLB_HEADER_INVALID');
  });

  it('selects LOD by policy and derives cache identity only from normalized SHA', () => {
    const lods: RemoteGlbLodDescriptor[] = [0, 2].map((level) => ({
      level: level as 0 | 2,
      uri: `https://cdn.example/model-lod${level}.glb`,
      mimeType: 'model/gltf-binary',
      byteLength: 1000 + level,
      sha256: String(level + 1).repeat(64),
    }));

    expect(selectRemoteGlbLod(lods, 1).level).toBe(2);
    expect(remoteGlbCacheIdentity({ sha256: 'A'.repeat(64) })).toBe(
      `garment-glb:sha256:${'a'.repeat(64)}`,
    );
  });

  it('downloads with binary-only headers and validates the response before returning bytes', async () => {
    const bytes = glb();
    const fetcher = jest.fn(async () => ({
      ok: true,
      status: 200,
      url: 'https://cdn.example/garments/coat/model.glb',
      headers: { get: () => 'model/gltf-binary' },
      arrayBuffer: async () => Uint8Array.from(bytes).buffer,
    }));

    const result = await fetchAndValidateRemoteGlb(descriptor(bytes), { fetcher });

    expect(result.bytes).toHaveLength(bytes.byteLength);
    expect(fetcher).toHaveBeenCalledWith(
      'https://cdn.example/garments/coat/model.glb',
      expect.objectContaining({
        method: 'GET',
        credentials: 'omit',
        headers: { Accept: 'model/gltf-binary' },
      }),
    );
  });
});

function align4(value: number): number {
  return value + ((4 - (value % 4)) % 4);
}
