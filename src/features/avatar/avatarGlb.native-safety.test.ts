import { readFileSync } from 'node:fs';
import path from 'node:path';

type GlbImage = {
  bufferView?: number;
  mimeType?: string;
  uri?: string;
};

type GlbDocument = {
  images?: GlbImage[];
};

const GLB_MAGIC = 0x46546c67;
const GLB_JSON_CHUNK = 0x4e4f534a;

function readGlbDocument(filePath: string): GlbDocument {
  const bytes = readFileSync(filePath);

  expect(bytes.readUInt32LE(0)).toBe(GLB_MAGIC);
  expect(bytes.readUInt32LE(4)).toBe(2);
  expect(bytes.readUInt32LE(8)).toBe(bytes.byteLength);

  const jsonLength = bytes.readUInt32LE(12);
  expect(bytes.readUInt32LE(16)).toBe(GLB_JSON_CHUNK);

  return JSON.parse(bytes.subarray(20, 20 + jsonLength).toString('utf8').trim());
}

describe('Ready Player Me avatar GLB on Expo native', () => {
  it('keeps every embedded texture while avoiding React Native blob URLs', () => {
    const avatarPath = path.resolve(
      process.cwd(),
      'assets/models/ready-player-me-default.glb',
    );
    const document = readGlbDocument(avatarPath);
    const images = document.images ?? [];

    expect(images).toHaveLength(17);
    images.forEach((image) => {
      expect(image.bufferView).toBeUndefined();
      expect(image.uri).toMatch(/^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/]+=*$/);
    });
  });
});
