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

const bytes = readFileSync(avatarPath);
assert.ok(bytes.length >= 500_000, `Avatar GLB troppo piccolo: ${bytes.length} byte`);
assert.equal(bytes.toString('ascii', 0, 4), 'glTF', 'Magic header GLB non valido');
assert.equal(bytes.readUInt32LE(4), 2, 'È richiesto glTF/GLB 2.0');
assert.equal(bytes.readUInt32LE(8), bytes.length, 'Lunghezza GLB dichiarata non coerente');

const jsonChunkLength = bytes.readUInt32LE(12);
assert.equal(bytes.toString('ascii', 16, 20), 'JSON', 'Primo chunk GLB non JSON');
const jsonEnd = 20 + jsonChunkLength;
assert.ok(jsonEnd <= bytes.length, 'Chunk JSON oltre la fine del GLB');

const document = JSON.parse(bytes.toString('utf8', 20, jsonEnd).replaceAll('\0', '').trim());
assert.equal(document.asset?.version, '2.0', 'Versione glTF JSON non valida');
assert.ok(document.scenes?.length >= 1, 'Il GLB non contiene scene');
assert.ok(document.nodes?.length >= 20, 'Avatar privo di una gerarchia full-body sufficiente');
assert.ok(document.meshes?.length >= 5, 'Avatar privo di mesh full-body sufficienti');
assert.ok(document.skins?.length >= 1, 'Avatar non riggato: skin mancante');
assert.ok(document.materials?.length >= 5, 'Materiali PBR insufficienti');
assert.ok(document.textures?.length >= 1, 'Texture avatar mancanti');

const images = document.images ?? [];
assert.ok(images.length >= 1, 'Immagini PBR avatar mancanti');
for (const [index, image] of images.entries()) {
  assert.equal(
    image.bufferView,
    undefined,
    `Texture ${index} incorporata come bufferView: GLTFLoader genererebbe un blob URL non sicuro su React Native`,
  );
  assert.match(
    image.uri ?? '',
    /^data:image\/(?:jpeg|png);base64,[A-Za-z0-9+/]+=*$/,
    `Texture ${index} non è una data URI supportata su Expo native`,
  );
}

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

const packageJson = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
assert.match(packageJson.dependencies?.expo ?? '', /54\./, 'Il progetto non punta a Expo SDK 54');

const appJson = JSON.parse(readFileSync(resolve(root, 'app.json'), 'utf8')).expo;
assert.equal(appJson.runtimeVersion?.policy, 'sdkVersion', 'runtimeVersion non legata alla SDK');
assert.match(appJson.updates?.url ?? '', /^https:\/\/u\.expo\.dev\//, 'Endpoint EAS Update mancante');

const md5 = createHash('md5').update(bytes).digest('hex');
const sha256 = createHash('sha256').update(bytes).digest('hex');

if (assetMapPath) {
  const assetMap = JSON.parse(readFileSync(assetMapPath, 'utf8'));
  const packagedAvatar = Object.values(assetMap).find(
    (asset) => asset?.type === 'glb' && asset?.name === 'ready-player-me-default',
  );
  assert.ok(packagedAvatar, 'Il GLB premium non è presente nell’asset map Expo');
  assert.equal(packagedAvatar.hash, md5, 'Hash Metro del GLB non coerente con il file sorgente');
  assert.ok(
    packagedAvatar.files?.some((file) => file.replaceAll('\\', '/').endsWith(avatarRelativePath)),
    'L’asset map punta a un GLB diverso da quello premium previsto',
  );
}

console.log(
  [
    'Premium 3D smoke passed',
    `GLB: ${statSync(avatarPath).size} bytes`,
    `meshes: ${document.meshes.length}`,
    `nodes: ${document.nodes.length}`,
    `skin: ${document.skins.length}`,
    `native-safe textures: ${images.length}`,
    `sha256: ${sha256}`,
    assetMapPath ? 'Expo asset map: verified' : 'Expo asset map: not requested',
  ].join('\n'),
);
