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
    byteStride?: number;
    extensions?: Record<string, unknown>;
    [key: string]: unknown;
  }>;
  accessors?: Array<{
    bufferView?: number;
    byteOffset?: number;
    componentType?: number;
    count?: number;
    type?: string;
    sparse?: unknown;
    [key: string]: unknown;
  }>;
  images?: Array<{
    uri?: string;
    mimeType?: string;
    bufferView?: number;
    [key: string]: unknown;
  }>;
  meshes?: Array<{
    primitives?: Array<{
      attributes?: Record<string, number>;
      indices?: number;
      material?: number;
      mode?: number;
      [key: string]: unknown;
    }>;
    [key: string]: unknown;
  }>;
  materials?: Array<{
    pbrMetallicRoughness?: {
      baseColorTexture?: { index?: number };
    };
    [key: string]: unknown;
  }>;
  textures?: Array<{ source?: number; [key: string]: unknown }>;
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
  const quality = assertReconstructionQuality(parsed.document, parsed.binaryChunk);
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
    if (quality.baseColorImages.has(index)) {
      assertTextureQuality(extracted.bytes, extracted.mimeType, index);
    }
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

/** Ricontrolla un artifact già materializzato senza pubblicare nuovi file. */
export async function validateReconstructionGlb(inputPath: string): Promise<void> {
  const source = await readFile(inputPath);
  const parsed = parseGlb(source);
  assertRenderableDocument(parsed.document);
  const quality = assertReconstructionQuality(parsed.document, parsed.binaryChunk);
  for (const imageIndex of quality.baseColorImages) {
    const image = parsed.document.images?.[imageIndex];
    if (!image) throw invalidGlb(`texture baseColor ${imageIndex} assente`);
    const extracted = await readImage(
      image,
      imageIndex,
      parsed.document,
      parsed.binaryChunk,
      dirname(inputPath),
    );
    assertTextureQuality(extracted.bytes, extracted.mimeType, imageIndex);
  }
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

interface ReconstructionQuality {
  baseColorImages: Set<number>;
}

const MIN_RECONSTRUCTION_VERTICES = 1_000;
const MIN_RECONSTRUCTION_TRIANGLES = 750;
const MIN_DOMINANT_COMPONENT_COVERAGE = 0.75;
const MAX_SIGNIFICANT_COMPONENTS = 8;
const MAX_DEGENERATE_TRIANGLE_RATIO = 0.05;
const MIN_TEXTURE_DIMENSION = 512;

/**
 * Un GLB sintatticamente valido può ancora essere un cubo, una nuvola di
 * frammenti della stanza o una mesh senza la texture del capo. Questo gate
 * misura il contenuto reale degli accessor prima di pubblicare la review.
 */
function assertReconstructionQuality(
  document: GlbDocument,
  binaryChunk: GlbChunk,
): ReconstructionQuality {
  const componentSizes: number[] = [];
  const baseColorImages = new Set<number>();
  let vertexCount = 0;
  let triangleCount = 0;
  let degenerateTriangles = 0;
  const boundsMin = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
  const boundsMax = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];

  for (const [meshIndex, mesh] of (document.meshes ?? []).entries()) {
    if (!mesh.primitives?.length) throw invalidGlb(`mesh ${meshIndex} priva di primitive`);
    for (const [primitiveIndex, primitive] of mesh.primitives.entries()) {
      if (primitive.mode !== undefined && primitive.mode !== 4) {
        throw invalidGlb(`mesh ${meshIndex}/${primitiveIndex} non usa triangoli`);
      }
      const positionIndex = primitive.attributes?.POSITION;
      const uvIndex = primitive.attributes?.TEXCOORD_0;
      if (!Number.isInteger(positionIndex) || !Number.isInteger(uvIndex)) {
        throw qualityFailure('mesh priva di POSITION o coordinate UV', {
          meshIndex,
          primitiveIndex,
        });
      }
      if (!Number.isInteger(primitive.indices)) {
        throw qualityFailure('mesh non indicizzata: impossibile verificarne la coerenza', {
          meshIndex,
          primitiveIndex,
        });
      }

      const positions = readPositions(document, binaryChunk, positionIndex!);
      const indices = readIndices(document, binaryChunk, primitive.indices!);
      if (indices.length % 3 !== 0) {
        throw invalidGlb(`indici mesh ${meshIndex}/${primitiveIndex} non divisibili per tre`);
      }
      const uvAccessor = document.accessors?.[uvIndex!];
      if (!uvAccessor || uvAccessor.type !== 'VEC2' || uvAccessor.count !== positions.length) {
        throw qualityFailure('coordinate UV mancanti o non allineate ai vertici', {
          meshIndex,
          primitiveIndex,
        });
      }

      const material = Number.isInteger(primitive.material)
        ? document.materials?.[primitive.material!]
        : undefined;
      const textureIndex = material?.pbrMetallicRoughness?.baseColorTexture?.index;
      const imageIndex = Number.isInteger(textureIndex)
        ? document.textures?.[textureIndex!]?.source
        : undefined;
      if (!Number.isInteger(imageIndex) || !document.images?.[imageIndex!]) {
        throw qualityFailure('ogni superficie del capo deve usare una texture baseColor reale', {
          meshIndex,
          primitiveIndex,
        });
      }
      baseColorImages.add(imageIndex!);

      const parent = Array.from({ length: positions.length }, (_, index) => index);
      const referenced = new Set<number>();
      const find = (value: number): number => {
        let root = value;
        while (parent[root] !== root) root = parent[root]!;
        while (parent[value] !== value) {
          const next = parent[value]!;
          parent[value] = root;
          value = next;
        }
        return root;
      };
      const union = (left: number, right: number) => {
        const leftRoot = find(left);
        const rightRoot = find(right);
        if (leftRoot !== rightRoot) parent[rightRoot] = leftRoot;
      };

      for (let offset = 0; offset < indices.length; offset += 3) {
        const a = indices[offset]!;
        const b = indices[offset + 1]!;
        const c = indices[offset + 2]!;
        if (a >= positions.length || b >= positions.length || c >= positions.length) {
          throw invalidGlb(`indice geometria fuori range nella mesh ${meshIndex}/${primitiveIndex}`);
        }
        referenced.add(a);
        referenced.add(b);
        referenced.add(c);
        union(a, b);
        union(b, c);

        const pa = positions[a]!;
        const pb = positions[b]!;
        const pc = positions[c]!;
        const ab = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]];
        const ac = [pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]];
        const cross = [
          ab[1]! * ac[2]! - ab[2]! * ac[1]!,
          ab[2]! * ac[0]! - ab[0]! * ac[2]!,
          ab[0]! * ac[1]! - ab[1]! * ac[0]!,
        ];
        if (Math.hypot(...cross) <= 1e-10) degenerateTriangles += 1;
      }

      const localComponents = new Map<number, number>();
      for (const index of referenced) {
        const root = find(index);
        localComponents.set(root, (localComponents.get(root) ?? 0) + 1);
        const point = positions[index]!;
        for (let axis = 0; axis < 3; axis += 1) {
          boundsMin[axis] = Math.min(boundsMin[axis]!, point[axis]!);
          boundsMax[axis] = Math.max(boundsMax[axis]!, point[axis]!);
        }
      }
      componentSizes.push(...localComponents.values());
      vertexCount += referenced.size;
      triangleCount += indices.length / 3;
    }
  }

  if (vertexCount < MIN_RECONSTRUCTION_VERTICES || triangleCount < MIN_RECONSTRUCTION_TRIANGLES) {
    throw qualityFailure('geometria troppo semplice: possibile placeholder o ricostruzione vuota', {
      vertexCount,
      triangleCount,
      minimumVertices: MIN_RECONSTRUCTION_VERTICES,
      minimumTriangles: MIN_RECONSTRUCTION_TRIANGLES,
    });
  }

  componentSizes.sort((left, right) => right - left);
  const dominantCoverage =
    ((componentSizes[0] ?? 0) + (componentSizes[1] ?? 0)) / Math.max(vertexCount, 1);
  const significantThreshold = Math.max(24, Math.ceil(vertexCount * 0.01));
  const significantComponents = componentSizes.filter(
    (size) => size >= significantThreshold,
  ).length;
  if (
    dominantCoverage < MIN_DOMINANT_COMPONENT_COVERAGE ||
    significantComponents > MAX_SIGNIFICANT_COMPONENTS
  ) {
    throw qualityFailure(
      'la mesh è frammentata: il motore ha probabilmente ricostruito anche stanza, mano o supporto',
      {
        vertexCount,
        triangleCount,
        componentCount: componentSizes.length,
        significantComponents,
        dominantCoverage: Number(dominantCoverage.toFixed(4)),
      },
    );
  }

  const degenerateRatio = degenerateTriangles / Math.max(triangleCount, 1);
  if (degenerateRatio > MAX_DEGENERATE_TRIANGLE_RATIO) {
    throw qualityFailure('troppi triangoli degeneri nella mesh', {
      triangleCount,
      degenerateTriangles,
      degenerateRatio: Number(degenerateRatio.toFixed(4)),
    });
  }

  const extents = boundsMax.map((maximum, axis) => maximum - boundsMin[axis]!);
  if (extents.some((extent) => !Number.isFinite(extent) || extent <= 1e-5)) {
    throw qualityFailure('la ricostruzione è piatta o ha dimensioni non valide', { extents });
  }

  return { baseColorImages };
}

function readPositions(
  document: GlbDocument,
  binaryChunk: GlbChunk,
  accessorIndex: number,
): Array<[number, number, number]> {
  const accessor = document.accessors?.[accessorIndex];
  if (
    !accessor ||
    accessor.type !== 'VEC3' ||
    accessor.componentType !== 5126 ||
    !Number.isInteger(accessor.count) ||
    accessor.count! < 1 ||
    accessor.sparse !== undefined
  ) {
    throw invalidGlb(`accessor POSITION ${accessorIndex} non supportato`);
  }
  const location = accessorLocation(document, binaryChunk, accessorIndex, 12);
  const result: Array<[number, number, number]> = [];
  for (let index = 0; index < accessor.count!; index += 1) {
    const offset = location.offset + index * location.stride;
    const point: [number, number, number] = [
      binaryChunk.data.readFloatLE(offset),
      binaryChunk.data.readFloatLE(offset + 4),
      binaryChunk.data.readFloatLE(offset + 8),
    ];
    if (!point.every(Number.isFinite)) throw invalidGlb('vertice non finito');
    result.push(point);
  }
  return result;
}

function readIndices(
  document: GlbDocument,
  binaryChunk: GlbChunk,
  accessorIndex: number,
): number[] {
  const accessor = document.accessors?.[accessorIndex];
  const byteLength = accessor?.componentType === 5121
    ? 1
    : accessor?.componentType === 5123
      ? 2
      : accessor?.componentType === 5125
        ? 4
        : 0;
  if (
    !accessor ||
    accessor.type !== 'SCALAR' ||
    byteLength === 0 ||
    !Number.isInteger(accessor.count) ||
    accessor.count! < 3 ||
    accessor.sparse !== undefined
  ) {
    throw invalidGlb(`accessor indici ${accessorIndex} non supportato`);
  }
  const location = accessorLocation(document, binaryChunk, accessorIndex, byteLength);
  const result: number[] = [];
  for (let index = 0; index < accessor.count!; index += 1) {
    const offset = location.offset + index * location.stride;
    result.push(
      byteLength === 1
        ? binaryChunk.data.readUInt8(offset)
        : byteLength === 2
          ? binaryChunk.data.readUInt16LE(offset)
          : binaryChunk.data.readUInt32LE(offset),
    );
  }
  return result;
}

function accessorLocation(
  document: GlbDocument,
  binaryChunk: GlbChunk,
  accessorIndex: number,
  elementBytes: number,
): { offset: number; stride: number } {
  const accessor = document.accessors?.[accessorIndex];
  const view = accessor?.bufferView == null ? undefined : document.bufferViews?.[accessor.bufferView];
  if (!accessor || !view || (view.buffer ?? 0) !== 0) {
    throw invalidGlb(`bufferView accessor ${accessorIndex} non valido`);
  }
  if (view.extensions?.EXT_meshopt_compression) {
    throw qualityFailure(
      'mesh compressa senza fallback CPU verificabile; serve decompressione backend prima della pubblicazione',
      { accessorIndex },
    );
  }
  const stride = view.byteStride ?? elementBytes;
  const offset = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  const end = offset + Math.max(0, accessor.count! - 1) * stride + elementBytes;
  if (
    !Number.isInteger(offset) ||
    !Number.isInteger(stride) ||
    stride < elementBytes ||
    offset < 0 ||
    end > binaryChunk.data.byteLength
  ) {
    throw invalidGlb(`accessor ${accessorIndex} fuori range`);
  }
  return { offset, stride };
}

function assertTextureQuality(
  bytes: Buffer,
  mimeType: 'image/jpeg' | 'image/png',
  imageIndex: number,
): void {
  const dimensions = imageDimensions(bytes, mimeType);
  if (
    dimensions.width < MIN_TEXTURE_DIMENSION ||
    dimensions.height < MIN_TEXTURE_DIMENSION
  ) {
    throw qualityFailure('texture baseColor troppo piccola o placeholder', {
      imageIndex,
      ...dimensions,
      minimumDimension: MIN_TEXTURE_DIMENSION,
    });
  }
}

function imageDimensions(
  bytes: Buffer,
  mimeType: 'image/jpeg' | 'image/png',
): { width: number; height: number } {
  if (mimeType === 'image/png') {
    if (
      bytes.byteLength < 24 ||
      !bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ||
      bytes.toString('ascii', 12, 16) !== 'IHDR'
    ) {
      throw invalidGlb('texture PNG troncata o non valida');
    }
    return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }

  if (bytes.byteLength < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    throw invalidGlb('texture JPEG troncata o non valida');
  }
  let offset = 2;
  while (offset + 4 <= bytes.byteLength) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = bytes[offset + 1]!;
    offset += 2;
    if (marker === 0xd8 || marker === 0xd9) continue;
    if (offset + 2 > bytes.byteLength) break;
    const segmentLength = bytes.readUInt16BE(offset);
    if (segmentLength < 2 || offset + segmentLength > bytes.byteLength) break;
    if (
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf)
    ) {
      if (segmentLength < 7) break;
      return {
        height: bytes.readUInt16BE(offset + 3),
        width: bytes.readUInt16BE(offset + 5),
      };
    }
    offset += segmentLength;
  }
  throw invalidGlb('dimensioni texture JPEG non leggibili');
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

function qualityFailure(message: string, details: unknown): BackendError {
  return new BackendError(
    `Ricostruzione 3D rifiutata dal quality gate: ${message}.`,
    422,
    'RECONSTRUCTION_QUALITY_FAILED',
    details,
  );
}
