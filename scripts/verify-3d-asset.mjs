#!/usr/bin/env node

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const avatarRelativePath = 'assets/models/ready-player-me-default.glb';
const avatarPath = resolve(root, avatarRelativePath);
const avatarSourcePath = resolve(root, 'src/features/avatar/Avatar3D.tsx');
const assetMapPath = process.argv[2] ? resolve(root, process.argv[2]) : null;
const EXPECTED_TEXTURE_SET_SHA256 =
  '3dae4ed79ff9fae57b5fbcf414351c654e5c0f660c6addbe86ab0a1f07da262f';
const EXPECTED_RENDER_PAYLOAD_SHA256 =
  '25481029ea431ace7fa2d578b7c49221794cfb3f8607272ceae1171d0304b024';

function collectBufferViewReferences(value, references = new Set()) {
  if (Array.isArray(value)) {
    value.forEach((child) => collectBufferViewReferences(child, references));
    return references;
  }
  if (value === null || typeof value !== 'object') return references;

  Object.entries(value).forEach(([key, child]) => {
    if (key === 'bufferView') {
      assert.ok(Number.isInteger(child) && child >= 0, `Riferimento bufferView non valido: ${child}`);
      references.add(child);
    }
    collectBufferViewReferences(child, references);
  });
  return references;
}

function align4(value) {
  return value + ((4 - (value % 4)) % 4);
}

const bytes = readFileSync(avatarPath);
assert.ok(bytes.length >= 500_000, `Avatar GLB troppo piccolo: ${bytes.length} byte`);
assert.equal(bytes.toString('ascii', 0, 4), 'glTF', 'Magic header GLB non valido');
assert.equal(bytes.readUInt32LE(4), 2, 'È richiesto glTF/GLB 2.0');
assert.equal(bytes.readUInt32LE(8), bytes.length, 'Lunghezza GLB dichiarata non coerente');

const jsonChunkLength = bytes.readUInt32LE(12);
assert.equal(bytes.toString('ascii', 16, 20), 'JSON', 'Primo chunk GLB non JSON');
const jsonEnd = 20 + jsonChunkLength;
assert.ok(jsonEnd <= bytes.length, 'Chunk JSON oltre la fine del GLB');

assert.ok(jsonEnd + 8 <= bytes.length, 'Chunk BIN GLB mancante');
const binaryLength = bytes.readUInt32LE(jsonEnd);
assert.equal(bytes.readUInt32LE(jsonEnd + 4), 0x004e4942, 'Secondo chunk GLB non BIN');
const binaryStart = jsonEnd + 8;
assert.ok(binaryStart + binaryLength <= bytes.length, 'Chunk BIN oltre la fine del GLB');
assert.equal(binaryLength % 4, 0, 'Chunk BIN non allineato a 4 byte');
const binary = bytes.subarray(binaryStart, binaryStart + binaryLength);

const document = JSON.parse(bytes.toString('utf8', 20, jsonEnd).replaceAll('\0', '').trim());
assert.equal(document.asset?.version, '2.0', 'Versione glTF JSON non valida');
assert.ok(document.scenes?.length >= 1, 'Il GLB non contiene scene');
assert.ok(document.nodes?.length >= 20, 'Avatar privo di una gerarchia full-body sufficiente');
assert.ok(document.meshes?.length >= 5, 'Avatar privo di mesh full-body sufficienti');
assert.ok(document.skins?.length >= 1, 'Avatar non riggato: skin mancante');
assert.ok(document.materials?.length >= 5, 'Materiali PBR insufficienti');
assert.ok(document.textures?.length >= 1, 'Texture avatar mancanti');

const bufferViews = document.bufferViews ?? [];
const referencedBufferViews = collectBufferViewReferences(document);
assert.equal(bufferViews.length, 28, 'Numero di bufferView renderizzabili inatteso');
assert.deepEqual(
  [...referencedBufferViews].sort((left, right) => left - right),
  bufferViews.map((_, index) => index),
  'Il GLB contiene bufferView non referenziati o riferimenti mancanti',
);

let packedLength = 0;
const renderPayloadDescriptors = bufferViews.map((view, index) => {
  assert.equal(view.buffer ?? 0, 0, `bufferView ${index} non usa il BIN principale`);
  const offset = view.byteOffset ?? 0;
  assert.equal(offset, align4(packedLength), `bufferView ${index} non è compattato/allineato`);
  assert.ok(
    Number.isInteger(view.byteLength) && view.byteLength >= 0,
    `byteLength non valido per bufferView ${index}`,
  );
  const end = offset + view.byteLength;
  assert.ok(end <= binaryLength, `bufferView ${index} oltre il chunk BIN`);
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

assert.equal(document.buffers?.[0]?.byteLength, packedLength, 'byteLength del buffer GLB non compatto');
assert.ok(binaryLength - packedLength <= 3, 'Padding finale BIN superiore a 3 byte');
assert.equal(
  createHash('sha256').update(JSON.stringify(renderPayloadDescriptors)).digest('hex'),
  EXPECTED_RENDER_PAYLOAD_SHA256,
  'Geometria, rig o payload renderizzabile differiscono dalla sorgente pre-compattazione',
);

const images = document.images ?? [];
assert.ok(images.length >= 1, 'Immagini PBR avatar mancanti');
const textureAssets = [];
const textureSetHash = createHash('sha256');
for (const [index, image] of images.entries()) {
  assert.equal(
    image.bufferView,
    undefined,
    `Texture ${index} incorporata come bufferView: GLTFLoader genererebbe un blob URL non sicuro su React Native`,
  );
  assert.match(
    image.uri ?? '',
    new RegExp(
      `^ready-player-me-textures/rpm-${String(index).padStart(2, '0')}\\.(?:jpg|png)$`,
    ),
    `Texture ${index} non usa il percorso Metro nativo previsto`,
  );

  const extension = image.uri.endsWith('.png') ? 'png' : 'jpg';
  const expectedMime = extension === 'png' ? 'image/png' : 'image/jpeg';
  assert.equal(image.mimeType, expectedMime, `MIME type errato per texture ${index}`);

  const textureRelativePath = `assets/models/${image.uri}`;
  const texturePath = resolve(root, textureRelativePath);
  const textureBytes = readFileSync(texturePath);
  assert.ok(textureBytes.length > 0, `Texture ${index} vuota`);
  const fileName = image.uri.slice(image.uri.lastIndexOf('/') + 1);
  textureSetHash.update(fileName);
  textureSetHash.update('\0');
  textureSetHash.update(textureBytes);

  textureAssets.push({
    name: `rpm-${String(index).padStart(2, '0')}`,
    type: extension,
    relativePath: textureRelativePath,
    md5: createHash('md5').update(textureBytes).digest('hex'),
  });
}
assert.equal(
  textureSetHash.digest('hex'),
  EXPECTED_TEXTURE_SET_SHA256,
  'Le texture lossless differiscono dalla sorgente Ready Player Me verificata',
);

const nodeNames = new Set(document.nodes.map((node) => node.name).filter(Boolean));
for (const requiredNode of ['Wolf3D_Head', 'Wolf3D_Body', 'Wolf3D_Hair']) {
  assert.ok(nodeNames.has(requiredNode), `Nodo avatar richiesto mancante: ${requiredNode}`);
}

const require = createRequire(import.meta.url);
const metroConfig = require(resolve(root, 'metro.config.js'));
assert.ok(
  metroConfig.resolver?.assetExts?.includes('glb'),
  'Metro non include .glb tra gli assetExts',
);

const assetTypes = readFileSync(resolve(root, 'assets.d.ts'), 'utf8');
assert.match(assetTypes, /declare module ['"]\*\.glb['"]/, 'Dichiarazione TypeScript *.glb mancante');

const avatarSource = readFileSync(avatarSourcePath, 'utf8');
assert.match(
  avatarSource,
  /ready-player-me-default\.glb/,
  'Avatar3D non collega più il GLB premium locale',
);
assert.doesNotMatch(
  avatarSource,
  /ProceduralBody/,
  'È ricomparso il fallback avatar procedurale low-quality',
);
for (const texture of textureAssets) {
  assert.match(
    avatarSource,
    new RegExp(`ready-player-me-textures/${texture.name}\\.${texture.type}`),
    `Avatar3D non dichiara staticamente ${texture.name}.${texture.type} a Metro`,
  );
}

const packageJson = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
assert.match(packageJson.dependencies?.expo ?? '', /54\./, 'Il progetto non punta a Expo SDK 54');

const appJson = JSON.parse(readFileSync(resolve(root, 'app.json'), 'utf8')).expo;
assert.equal(appJson.runtimeVersion?.policy, 'sdkVersion', 'runtimeVersion non legata alla SDK');
assert.match(appJson.updates?.url ?? '', /^https:\/\/u\.expo\.dev\//, 'Endpoint EAS Update mancante');

const md5 = createHash('md5').update(bytes).digest('hex');
const sha256 = createHash('sha256').update(bytes).digest('hex');

if (assetMapPath) {
  const assetMap = JSON.parse(readFileSync(assetMapPath, 'utf8'));
  const packagedAssets = Object.values(assetMap);
  const packagedAvatar = packagedAssets.find(
    (asset) => asset?.type === 'glb' && asset?.name === 'ready-player-me-default',
  );
  assert.ok(packagedAvatar, 'Il GLB premium non è presente nell’asset map Expo');
  assert.equal(packagedAvatar.hash, md5, 'Hash Metro del GLB non coerente con il file sorgente');
  assert.ok(
    packagedAvatar.files?.some((file) => file.replaceAll('\\', '/').endsWith(avatarRelativePath)),
    'L’asset map punta a un GLB diverso da quello premium previsto',
  );

  for (const texture of textureAssets) {
    const packagedTexture = packagedAssets.find(
      (asset) => asset?.type === texture.type && asset?.name === texture.name,
    );
    assert.ok(packagedTexture, `${texture.name}.${texture.type} non è presente nell’asset map Expo`);
    assert.equal(
      packagedTexture.hash,
      texture.md5,
      `Hash Metro non coerente per ${texture.name}.${texture.type}`,
    );
    assert.ok(
      packagedTexture.files?.some((file) =>
        file.replaceAll('\\', '/').endsWith(texture.relativePath),
      ),
      `L’asset map punta a una texture diversa per ${texture.name}.${texture.type}`,
    );
  }
}

console.log(
  [
    'Premium 3D smoke passed',
    `GLB: ${statSync(avatarPath).size} bytes`,
    `meshes: ${document.meshes.length}`,
    `nodes: ${document.nodes.length}`,
    `skin: ${document.skins.length}`,
    `compacted bufferViews: ${bufferViews.length} (${packedLength} bytes)`,
    `lossless Metro textures: ${images.length}`,
    `sha256: ${sha256}`,
    assetMapPath ? 'Expo asset map: verified' : 'Expo asset map: not requested',
  ].join('\n'),
);
