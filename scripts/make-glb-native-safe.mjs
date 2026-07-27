import { Buffer } from 'node:buffer';
import { readFileSync, renameSync, writeFileSync } from 'node:fs';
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

function convertEmbeddedImages(document, binaryChunk) {
  const images = document.images ?? [];
  const bufferViews = document.bufferViews ?? [];
  let converted = 0;

  images.forEach((image, imageIndex) => {
    if (image.bufferView === undefined) return;
    const view = bufferViews[image.bufferView];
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

    const encoded = binaryChunk.data.subarray(start, end).toString('base64');
    image.uri = `data:${image.mimeType};base64,${encoded}`;
    delete image.bufferView;
    converted += 1;
  });

  return converted;
}

const inputArgument = process.argv[2];
const outputArgument = process.argv[3] ?? inputArgument;
if (!inputArgument || !outputArgument) {
  fail('usage: node scripts/make-glb-native-safe.mjs <input.glb> [output.glb]');
}

const inputPath = path.resolve(inputArgument);
const outputPath = path.resolve(outputArgument);
const parsed = parseGlb(readFileSync(inputPath));
const converted = convertEmbeddedImages(parsed.document, parsed.binaryChunk);
const output = serializeGlb(parsed.chunks, parsed.jsonChunk, parsed.document);
const temporaryPath = `${outputPath}.native-safe.tmp`;
writeFileSync(temporaryPath, output);
renameSync(temporaryPath, outputPath);

process.stdout.write(
  `${path.basename(outputPath)}: ${converted} embedded image${converted === 1 ? '' : 's'} converted losslessly\n`,
);
