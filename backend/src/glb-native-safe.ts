import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';

import { BackendError } from './errors.js';

const GLB_MAGIC = 0x46546c67;
const GLB_JSON_CHUNK = 0x4e4f534a;
const GLB_BINARY_CHUNK = 0x004e4942;

interface GlbChunk {
  type: number;
  data: Buffer;
}

interface GlbDocument {
  asset?: { version?: string };
  buffers?: { byteLength: number }[];
  bufferViews?: Array<{
    buffer?: number;
    byteOffset?: number;
    byteLength: number;
    [key: string]: unknown;
  }>;
  images?: Array<{
    uri?: string;
    mimeType?: string;
    bufferView?: number;
    [key: string]: unknown;
  }>;
  meshes?: unknown[];
  materials?: unknown[];
  scenes?: unknown[];
  [key: string]: unknown;
}

export interface NativeSafeGlbResult {
  byteLength: number;
  sha256: string;
  textureFiles: Array<{
    relativeUri: string;
    byteLength: number;
    sha256: string;
    mimeType: 'image/jpeg' | 'image/png';
  }>;
}

/**
 * Esternalizza losslessly le texture PNG/JPEG di un GLB provider. Expo Go non
 * deve mai creare blob URL da images[].bufferView su React Native.
 */
export async function makeGlbNativeSafe(
  inputPath: string,
  outputPath: string,
): Promise<NativeSafeGlbResult> {
  const source = await readFile(inputPath);
  const parsed = parseGlb(source);
  assertRenderableDocument(parsed.document);
  const outputDirectory = dirname(outputPath);
  const textureDirectory = resolve(outputDirectory, 'textures');
  await mkdir(textureDirectory, { recursive: true });

  const textureFiles: NativeSafeGlbResult['textureFiles'] = [];
  for (const [index, image] of (parsed.document.images ?? []).entries()) {
    const extracted = await readImage(
      image,
      index,
      parsed.document,
      parsed.binaryChunk,
      dirname(inputPath),
    );
    const extension = extracted.mimeType === 'image/png' ? 'png' : 'jpg';
    const fileName = `texture-${String(index).padStart(3, '0')}.${extension}`;
    const destination = resolve(textureDirectory, fileName);
    await writeFile(destination, extracted.bytes, { flag: 'wx' });
    image.uri = `textures/${fileName}`;
    image.mimeType = extracted.mimeType;
    delete image.bufferView;
    textureFiles.push({
      relativeUri: `textures/${fileName}`,
      byteLength: extracted.bytes.byteLength,
      sha256: createHash('sha256').update(extracted.bytes).digest('hex'),
      mimeType: extracted.mimeType,
    });
  }

  compactBinaryBuffer(parsed.document, parsed.binaryChunk);
  const output = serializeGlb(parsed.chunks, parsed.jsonChunk, parsed.document);
  await writeFile(outputPath, output, { flag: 'wx' });
  return {
    byteLength: output.byteLength,
    sha256: createHash('sha256').update(output).digest('hex'),
    textureFiles,
  };
}

function parseGlb(bytes: Buffer): {
  chunks: GlbChunk[];
  document: GlbDocument;
  jsonChunk: GlbChunk;
  binaryChunk: GlbChunk;
} {
  if (bytes.byteLength < 20 || bytes.readUInt32LE(0) !== GLB_MAGIC) {
    throw invalidGlb('il file non è un GLB');
  }
  if (bytes.readUInt32LE(4) !== 2) throw invalidGlb('è supportato solo glTF 2.0');
  if (bytes.readUInt32LE(8) !== bytes.byteLength) {
    throw invalidGlb('lunghezza header incoerente');
  }

  const chunks: GlbChunk[] = [];
  let offset = 12;
  while (offset < bytes.byteLength) {
    if (offset + 8 > bytes.byteLength) throw invalidGlb('chunk header troncato');
    const length = bytes.readUInt32LE(offset);
    const type = bytes.readUInt32LE(offset + 4);
    const end = offset + 8 + length;
    if (end > bytes.byteLength) throw invalidGlb('chunk payload troncato');
    chunks.push({ type, data: Buffer.from(bytes.subarray(offset + 8, end)) });
    offset = end;
  }

  const jsonChunk = chunks.find((chunk) => chunk.type === GLB_JSON_CHUNK);
  const binaryChunk = chunks.find((chunk) => chunk.type === GLB_BINARY_CHUNK);
  if (!jsonChunk || !binaryChunk) throw invalidGlb('chunk JSON o BIN mancante');
  let document: GlbDocument;
  try {
    document = JSON.parse(jsonChunk.data.toString('utf8').replaceAll('\0', '').trim()) as GlbDocument;
  } catch {
    throw invalidGlb('JSON glTF non valido');
  }
  return { chunks, document, jsonChunk, binaryChunk };
}

function assertRenderableDocument(document: GlbDocument): void {
  if (document.asset?.version !== '2.0') throw invalidGlb('asset.version non è 2.0');
  if (!document.meshes?.length) throw invalidGlb('mesh assente');
  if (!document.materials?.length) throw invalidGlb('materiali assenti');
  if (!document.images?.length) throw invalidGlb('texture assente');
  if (!document.scenes?.length) throw invalidGlb('scena assente');
}

async function readImage(
  image: NonNullable<GlbDocument['images']>[number],
  index: number,
  document: GlbDocument,
  binaryChunk: GlbChunk,
  sourceDirectory: string,
): Promise<{ bytes: Buffer; mimeType: 'image/jpeg' | 'image/png' }> {
  if (typeof image.uri === 'string' && image.uri.startsWith('data:')) {
    const match = /^data:(image\/(?:jpeg|png));base64,([A-Za-z0-9+/]+=*)$/i.exec(image.uri);
    if (!match?.[1] || !match[2]) throw invalidGlb(`data URI texture ${index} non supportata`);
    return {
      bytes: Buffer.from(match[2], 'base64'),
      mimeType: normalizeMime(match[1], index),
    };
  }

  if (typeof image.uri === 'string') {
    if (/^[a-z][a-z0-9+.-]*:/i.test(image.uri) || image.uri.startsWith('//')) {
      throw invalidGlb(`URI esterna texture ${index} non ammessa nell’archivio provider`);
    }
    const decoded = decodeURIComponent(image.uri.replaceAll('\\', '/'));
    const sourcePath = safeChildPath(sourceDirectory, decoded);
    const extension = extname(sourcePath).toLowerCase();
    const mimeType = image.mimeType
      ? normalizeMime(image.mimeType, index)
      : extension === '.png'
        ? 'image/png'
        : extension === '.jpg' || extension === '.jpeg'
          ? 'image/jpeg'
          : null;
    if (!mimeType) throw invalidGlb(`formato texture ${index} non supportato`);
    return { bytes: await readFile(sourcePath), mimeType };
  }

  if (image.bufferView == null) throw invalidGlb(`texture ${index} priva di dati`);
  const view = document.bufferViews?.[image.bufferView];
  if (!view || (view.buffer ?? 0) !== 0) {
    throw invalidGlb(`bufferView texture ${index} non valido`);
  }
  const start = view.byteOffset ?? 0;
  const end = start + view.byteLength;
  if (!Number.isInteger(start) || start < 0 || end > binaryChunk.data.byteLength) {
    throw invalidGlb(`bufferView texture ${index} fuori range`);
  }
  return {
    bytes: Buffer.from(binaryChunk.data.subarray(start, end)),
    mimeType: normalizeMime(image.mimeType, index),
  };
}

function normalizeMime(value: string | undefined, index: number): 'image/jpeg' | 'image/png' {
  const normalized = value?.toLowerCase();
  if (normalized !== 'image/jpeg' && normalized !== 'image/png') {
    throw invalidGlb(`MIME texture ${index} non supportato: ${String(value)}`);
  }
  return normalized;
}

function compactBinaryBuffer(document: GlbDocument, binaryChunk: GlbChunk): void {
  const views = document.bufferViews ?? [];
  const references = collectBufferViewReferences(document);
  const retained = views
    .map((view, oldIndex) => ({ view, oldIndex }))
    .filter(({ oldIndex }) => references.has(oldIndex));
  const mapping = new Map(retained.map(({ oldIndex }, index) => [oldIndex, index]));
  remapBufferViewReferences(document, mapping);

  const parts: Buffer[] = [];
  let packedLength = 0;
  for (const { view } of retained) {
    if ((view.buffer ?? 0) !== 0) throw invalidGlb('buffer esterno non supportato');
    const start = view.byteOffset ?? 0;
    const end = start + view.byteLength;
    if (!Number.isInteger(start) || start < 0 || end > binaryChunk.data.byteLength) {
      throw invalidGlb('bufferView geometria fuori range');
    }
    const alignment = padding(packedLength, 0);
    if (alignment.byteLength) parts.push(alignment);
    packedLength += alignment.byteLength;
    view.byteOffset = packedLength;
    const bytes = Buffer.from(binaryChunk.data.subarray(start, end));
    parts.push(bytes);
    packedLength += bytes.byteLength;
  }
  document.bufferViews = retained.map(({ view }) => view);
  if (!document.buffers?.[0]) throw invalidGlb('buffer 0 mancante');
  document.buffers[0].byteLength = packedLength;
  binaryChunk.data = Buffer.concat([...parts, padding(packedLength, 0)]);
}

function collectBufferViewReferences(value: unknown, references = new Set<number>()): Set<number> {
  if (Array.isArray(value)) {
    for (const item of value) collectBufferViewReferences(item, references);
    return references;
  }
  if (!value || typeof value !== 'object') return references;
  for (const [key, child] of Object.entries(value)) {
    if (key === 'bufferView') {
      if (!Number.isInteger(child) || (child as number) < 0) {
        throw invalidGlb('riferimento bufferView non valido');
      }
      references.add(child as number);
    }
    collectBufferViewReferences(child, references);
  }
  return references;
}

function remapBufferViewReferences(value: unknown, mapping: Map<number, number>): void {
  if (Array.isArray(value)) {
    for (const item of value) remapBufferViewReferences(item, mapping);
    return;
  }
  if (!value || typeof value !== 'object') return;
  for (const [key, child] of Object.entries(value)) {
    if (key === 'bufferView') {
      const mapped = mapping.get(child as number);
      if (mapped == null) throw invalidGlb(`bufferView ${String(child)} ancora referenziato`);
      (value as Record<string, unknown>)[key] = mapped;
    } else {
      remapBufferViewReferences(child, mapping);
    }
  }
}

function serializeGlb(chunks: GlbChunk[], jsonChunk: GlbChunk, document: GlbDocument): Buffer {
  const json = Buffer.from(JSON.stringify(document), 'utf8');
  const paddedJson = Buffer.concat([json, padding(json.byteLength, 0x20)]);
  const payloads = chunks.map((chunk) => ({
    type: chunk.type,
    data: chunk === jsonChunk ? paddedJson : chunk.data,
  }));
  const totalLength = 12 + payloads.reduce((sum, chunk) => sum + 8 + chunk.data.byteLength, 0);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(GLB_MAGIC, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLength, 8);
  return Buffer.concat([
    header,
    ...payloads.flatMap((chunk) => {
      const chunkHeader = Buffer.alloc(8);
      chunkHeader.writeUInt32LE(chunk.data.byteLength, 0);
      chunkHeader.writeUInt32LE(chunk.type, 4);
      return [chunkHeader, chunk.data];
    }),
  ]);
}

function padding(length: number, fill: number): Buffer {
  return Buffer.alloc((4 - (length % 4)) % 4, fill);
}

function safeChildPath(root: string, relativePath: string): string {
  if (!relativePath || relativePath.includes('\0')) throw invalidGlb('percorso texture non valido');
  const target = resolve(root, relativePath);
  const prefix = `${resolve(root)}${sep}`;
  if (!target.startsWith(prefix)) throw invalidGlb('zip traversal nel percorso texture');
  return target;
}

function invalidGlb(message: string): BackendError {
  return new BackendError(`GLB provider rifiutato: ${message}`, 422, 'INVALID_PROVIDER_GLB');
}
