import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

type GlbImage = {
  bufferView?: number;
  mimeType?: string;
  uri?: string;
};

type GlbBufferView = {
  buffer?: number;
  byteLength: number;
  byteOffset?: number;
  [key: string]: unknown;
};

type GlbDocument = {
  buffers?: { byteLength: number }[];
  bufferViews?: GlbBufferView[];
  images?: GlbImage[];
};

const GLB_MAGIC = 0x46546c67;
const GLB_JSON_CHUNK = 0x4e4f534a;
const GLB_BINARY_CHUNK = 0x004e4942;
const EXPECTED_TEXTURE_SET_SHA256 =
  '3dae4ed79ff9fae57b5fbcf414351c654e5c0f660c6addbe86ab0a1f07da262f';
const EXPECTED_RENDER_PAYLOAD_SHA256 =
  '25481029ea431ace7fa2d578b7c49221794cfb3f8607272ceae1171d0304b024';

function readGlbDocument(filePath: string): { binary: Buffer; document: GlbDocument } {
  const bytes = readFileSync(filePath);

  expect(bytes.readUInt32LE(0)).toBe(GLB_MAGIC);
  expect(bytes.readUInt32LE(4)).toBe(2);
  expect(bytes.readUInt32LE(8)).toBe(bytes.byteLength);

  const jsonLength = bytes.readUInt32LE(12);
  expect(bytes.readUInt32LE(16)).toBe(GLB_JSON_CHUNK);

  const document: GlbDocument = JSON.parse(
    bytes.subarray(20, 20 + jsonLength).toString('utf8').trim(),
  );
  const binaryHeader = 20 + jsonLength;
  const binaryLength = bytes.readUInt32LE(binaryHeader);
  expect(bytes.readUInt32LE(binaryHeader + 4)).toBe(GLB_BINARY_CHUNK);
  const binary = bytes.subarray(binaryHeader + 8, binaryHeader + 8 + binaryLength);
  expect(binary).toHaveLength(binaryLength);
  expect(binaryLength % 4).toBe(0);

  return { binary, document };
}

function collectBufferViewReferences(value: unknown, references = new Set<number>()): Set<number> {
  if (Array.isArray(value)) {
    value.forEach((child) => collectBufferViewReferences(child, references));
    return references;
  }
  if (value === null || typeof value !== 'object') return references;

  Object.entries(value).forEach(([key, child]) => {
    if (key === 'bufferView') {
      if (typeof child !== 'number' || !Number.isInteger(child) || child < 0) {
        throw new Error(`Invalid bufferView reference: ${String(child)}`);
      }
      references.add(child);
    }
    collectBufferViewReferences(child, references);
  });
  return references;
}

function align4(value: number): number {
  return value + ((4 - (value % 4)) % 4);
}

describe('Ready Player Me avatar GLB on Expo native', () => {
  it('externalizes textures and compacts the render payload losslessly', () => {
    const avatarPath = path.resolve(
      process.cwd(),
      'assets/models/ready-player-me-default.glb',
    );
    const { binary, document } = readGlbDocument(avatarPath);
    const images = document.images ?? [];
    const bufferViews = document.bufferViews ?? [];

    expect(images).toHaveLength(17);
    const textureSetHash = createHash('sha256');
    images.forEach((image, index) => {
      expect(image.bufferView).toBeUndefined();
      expect(image.uri).toMatch(
        new RegExp(`^ready-player-me-textures/rpm-${String(index).padStart(2, '0')}\\.(?:jpg|png)$`),
      );

      const texturePath = path.resolve(
        process.cwd(),
        'assets/models',
        image.uri ?? 'missing-texture',
      );
      const texture = readFileSync(texturePath);
      const fileName = image.uri?.slice(image.uri.lastIndexOf('/') + 1) ?? '';
      textureSetHash.update(fileName);
      textureSetHash.update('\0');
      textureSetHash.update(texture);
    });
    expect(textureSetHash.digest('hex')).toBe(EXPECTED_TEXTURE_SET_SHA256);

    expect(bufferViews).toHaveLength(28);
    expect([...collectBufferViewReferences(document)].sort((left, right) => left - right)).toEqual(
      bufferViews.map((_, index) => index),
    );

    let packedLength = 0;
    const renderPayloadDescriptors = bufferViews.map((view) => {
      expect(view.buffer ?? 0).toBe(0);
      const offset = view.byteOffset ?? 0;
      expect(offset).toBe(align4(packedLength));
      const end = offset + view.byteLength;
      expect(end).toBeLessThanOrEqual(binary.byteLength);
      packedLength = end;

      const metadata = Object.fromEntries(
        Object.entries(view)
          .filter(([key]) => key !== 'byteOffset')
          .sort(([left], [right]) => left.localeCompare(right)),
      );
      return {
        ...metadata,
        sha256: createHash('sha256').update(binary.subarray(offset, end)).digest('hex'),
      };
    });

    expect(document.buffers?.[0]?.byteLength).toBe(packedLength);
    expect(packedLength).toBe(1_143_144);
    expect(binary.byteLength - packedLength).toBeLessThanOrEqual(3);
    expect(
      createHash('sha256').update(JSON.stringify(renderPayloadDescriptors)).digest('hex'),
    ).toBe(EXPECTED_RENDER_PAYLOAD_SHA256);
  });
});
