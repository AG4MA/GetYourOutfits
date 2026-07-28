import { Buffer } from 'node:buffer';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const GLB_MAGIC = 0x46546c67;
const GLB_JSON_CHUNK = 0x4e4f534a;
const GLB_BINARY_CHUNK = 0x004e4942;

function fail(message) {
  throw new Error(`GLB native-safety conversion failed: ${message}`);
}

function parseGlb(bytes) {
  if (bytes.byteLength < 20 || bytes.readUInt32LE(0) !== GLB_MAGIC) {
    fail('input is not a binary glTF file');
  }
  if (bytes.readUInt32LE(4) !== 2) fail('only glTF 2.0 is supported');
  if (bytes.readUInt32LE(8) !== bytes.byteLength) fail('header length is invalid');

  const chunks = [];
  let offset = 12;
  while (offset < bytes.byteLength) {
    if (offset + 8 > bytes.byteLength) fail('truncated chunk header');
    const length = bytes.readUInt32LE(offset);
    const type = bytes.readUInt32LE(offset + 4);
    const end = offset + 8 + length;
    if (end > bytes.byteLength) fail('truncated chunk payload');
    chunks.push({ type, data: bytes.subarray(offset + 8, end) });
    offset = end;
  }

  const jsonChunk = chunks.find((chunk) => chunk.type === GLB_JSON_CHUNK);
  const binaryChunk = chunks.find((chunk) => chunk.type === GLB_BINARY_CHUNK);
  if (!jsonChunk || !binaryChunk) fail('JSON and binary chunks are required');

  const document = JSON.parse(jsonChunk.data.toString('utf8').trim());
  return { chunks, document, jsonChunk, binaryChunk };
}

function paddedJson(document) {
  const json = Buffer.from(JSON.stringify(document), 'utf8');
  const padding = (4 - (json.byteLength % 4)) % 4;
  return padding === 0 ? json : Buffer.concat([json, Buffer.alloc(padding, 0x20)]);
}

function serializeGlb(chunks, jsonChunk, document) {
  const payloads = chunks.map((chunk) => ({
    type: chunk.type,
    data: chunk === jsonChunk ? paddedJson(document) : chunk.data,
  }));
  const totalLength = 12 + payloads.reduce((total, chunk) => total + 8 + chunk.data.byteLength, 0);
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

function imageBytes(image, imageIndex, document, binaryChunk, sourceDirectory) {
  if (typeof image.uri === 'string' && image.uri.startsWith('data:')) {
    const match = /^data:(image\/(?:jpeg|png));base64,([A-Za-z0-9+/]+=*)$/.exec(image.uri);
    if (!match) fail(`image ${imageIndex} has an unsupported data URI`);
    return { bytes: Buffer.from(match[2], 'base64'), mimeType: match[1] };
  }

  if (typeof image.uri === 'string') {
    const normalizedUri = image.uri.replaceAll('\\', '/');
    const match = /^ready-player-me-textures\/rpm-\d{2}\.(jpg|png)$/.exec(normalizedUri);
    if (!match) fail(`image ${imageIndex} has an unsupported external URI`);
    const mimeType = match[1] === 'png' ? 'image/png' : 'image/jpeg';
    return {
      bytes: readFileSync(path.resolve(sourceDirectory, ...normalizedUri.split('/'))),
      mimeType,
    };
  }

  if (image.bufferView === undefined) {
    fail(`image ${imageIndex} has no embedded data to externalize`);
  }

  const view = document.bufferViews?.[image.bufferView];
  if (!view) fail(`image ${imageIndex} references a missing bufferView`);
  if ((view.buffer ?? 0) !== 0) fail(`image ${imageIndex} is not stored in the GLB buffer`);
  if (image.mimeType !== 'image/jpeg' && image.mimeType !== 'image/png') {
    fail(`image ${imageIndex} has unsupported MIME type ${String(image.mimeType)}`);
  }

  const start = view.byteOffset ?? 0;
  const end = start + view.byteLength;
  if (start < 0 || end > binaryChunk.data.byteLength) {
    fail(`image ${imageIndex} points outside the binary chunk`);
  }

  return {
    bytes: binaryChunk.data.subarray(start, end),
    mimeType: image.mimeType,
  };
}

function externalizeImages(
  document,
  binaryChunk,
  sourceDirectory,
  textureDirectory,
  textureUriDirectory,
) {
  const images = document.images ?? [];
  mkdirSync(textureDirectory, { recursive: true });

  images.forEach((image, imageIndex) => {
    const { bytes, mimeType } = imageBytes(
      image,
      imageIndex,
      document,
      binaryChunk,
      sourceDirectory,
    );
    const extension = mimeType === 'image/png' ? 'png' : 'jpg';
    const fileName = `rpm-${String(imageIndex).padStart(2, '0')}.${extension}`;
    writeFileSync(path.join(textureDirectory, fileName), bytes);
    image.uri = `${textureUriDirectory}/${fileName}`;
    image.mimeType = mimeType;
    delete image.bufferView;
  });

  return images.length;
}

function collectBufferViewReferences(document) {
  const references = new Set();

  const visit = (value) => {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (value === null || typeof value !== 'object') return;

    Object.entries(value).forEach(([key, child]) => {
      if (key === 'bufferView') {
        if (!Number.isInteger(child) || child < 0) {
          fail(`invalid bufferView reference ${String(child)}`);
        }
        references.add(child);
      }
      visit(child);
    });
  };

  visit(document);
  return references;
}

function remapBufferViewReferences(document, indexMap) {
  const visit = (value) => {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (value === null || typeof value !== 'object') return;

    Object.entries(value).forEach(([key, child]) => {
      if (key === 'bufferView') {
        const mapped = indexMap.get(child);
        if (mapped === undefined) {
          fail(`bufferView ${String(child)} is still referenced but would be removed`);
        }
        value[key] = mapped;
        return;
      }
      visit(child);
    });
  };

  visit(document);
}

function padding(length) {
  return Buffer.alloc((4 - (length % 4)) % 4);
}

/**
 * Removes buffer views no longer referenced after image externalization and
 * rebuilds buffer 0 without holes. Every retained view is copied byte-for-byte;
 * only its index and aligned byte offset may change.
 */
function compactBinaryBuffer(document, binaryChunk) {
  const bufferViews = document.bufferViews ?? [];
  const references = collectBufferViewReferences(document);
  references.forEach((index) => {
    if (index >= bufferViews.length) fail(`bufferView reference ${index} is out of range`);
  });

  const retainedIndices = bufferViews
    .map((_, index) => index)
    .filter((index) => references.has(index));
  const indexMap = new Map(retainedIndices.map((oldIndex, newIndex) => [oldIndex, newIndex]));
  const retainedViews = retainedIndices.map((index) => bufferViews[index]);

  remapBufferViewReferences(document, indexMap);
  document.bufferViews = retainedViews;

  const parts = [];
  let packedLength = 0;
  for (const view of retainedViews) {
    if ((view.buffer ?? 0) !== 0) continue;
    if (!Number.isInteger(view.byteLength) || view.byteLength < 0) {
      fail(`invalid bufferView byteLength ${String(view.byteLength)}`);
    }

    const sourceStart = view.byteOffset ?? 0;
    const sourceEnd = sourceStart + view.byteLength;
    if (!Number.isInteger(sourceStart) || sourceStart < 0 || sourceEnd > binaryChunk.data.length) {
      fail(`bufferView [${sourceStart}, ${sourceEnd}) is outside the binary chunk`);
    }

    const alignment = padding(packedLength);
    if (alignment.length) {
      parts.push(alignment);
      packedLength += alignment.length;
    }

    const bytes = Buffer.from(binaryChunk.data.subarray(sourceStart, sourceEnd));
    view.byteOffset = packedLength;
    parts.push(bytes);
    packedLength += bytes.length;
  }

  const buffer = document.buffers?.[0];
  if (!buffer) fail('buffer 0 is missing');
  buffer.byteLength = packedLength;

  const chunkPadding = padding(packedLength);
  binaryChunk.data = Buffer.concat([...parts, chunkPadding]);

  return {
    removedViews: bufferViews.length - retainedViews.length,
    packedBytes: packedLength,
    retainedViews: retainedViews.length,
  };
}

const inputArgument = process.argv[2];
const outputArgument = process.argv[3] ?? inputArgument;
if (!inputArgument || !outputArgument) {
  fail('usage: node scripts/make-glb-native-safe.mjs <input.glb> [output.glb]');
}

const inputPath = path.resolve(inputArgument);
const outputPath = path.resolve(outputArgument);
const parsed = parseGlb(readFileSync(inputPath));
const textureUriDirectory = 'ready-player-me-textures';
const textureDirectory = path.join(path.dirname(outputPath), textureUriDirectory);
const converted = externalizeImages(
  parsed.document,
  parsed.binaryChunk,
  path.dirname(inputPath),
  textureDirectory,
  textureUriDirectory,
);
const compaction = compactBinaryBuffer(parsed.document, parsed.binaryChunk);
const output = serializeGlb(parsed.chunks, parsed.jsonChunk, parsed.document);
const temporaryPath = `${outputPath}.native-safe.tmp`;
writeFileSync(temporaryPath, output);
renameSync(temporaryPath, outputPath);

process.stdout.write(
  [
    `${path.basename(outputPath)}: ${converted} texture${converted === 1 ? '' : 's'} externalized losslessly for Metro`,
    `${compaction.removedViews} unreferenced bufferView${compaction.removedViews === 1 ? '' : 's'} removed`,
    `${compaction.retainedViews} bufferViews retained byte-for-byte (${compaction.packedBytes} BIN bytes)`,
  ].join('\n') + '\n',
);
