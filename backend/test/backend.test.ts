import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import test from 'node:test';

import { ArtifactProcessor } from '../src/artifact-processor.js';
import { buildApp } from '../src/app.js';
import type { BackendConfig } from '../src/config.js';
import type { ReconstructionProvider } from '../src/domain.js';
import { ProviderError } from '../src/errors.js';
import { makeGlbNativeSafe } from '../src/glb-native-safe.js';
import { KiriProvider } from '../src/kiri-provider.js';
import { JobRepository } from '../src/repository.js';

test('health dichiara che fake geometry è disabilitata', async (t) => {
  const directory = await mkdtemp(resolve(tmpdir(), 'gyo-backend-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const config: BackendConfig = {
    host: '127.0.0.1',
    port: 8787,
    publicBaseUrl: 'http://127.0.0.1:8787',
    dataDirectory: directory,
    kiriApiKey: null,
    kiriBaseUrl: 'https://api.kiriengine.app/api/v1/open',
    corsOrigins: [],
  };
  const provider: ReconstructionProvider = {
    name: 'kiri',
    configured: false,
    async submit() { throw new Error('non deve essere invocato'); },
    async getStatus() { throw new Error('non deve essere invocato'); },
    async downloadResult() { throw new Error('non deve essere invocato'); },
  };
  const repository = new JobRepository(resolve(directory, 'jobs.json'));
  await repository.initialize();
  const app = await buildApp({
    config,
    provider,
    repository,
    artifactProcessor: new ArtifactProcessor(directory, config.publicBaseUrl),
  });
  t.after(() => app.close());

  const health = await app.inject({ method: 'GET', url: '/health' });
  assert.equal(health.statusCode, 200);
  assert.deepEqual(health.json(), {
    ok: true,
    service: 'getyouroutfit-reconstruction',
    provider: 'kiri',
    providerConfigured: false,
    fakeGeometryEnabled: false,
  });

  const scan = await app.inject({
    method: 'POST',
    url: '/v1/garments/scan',
    headers: { 'idempotency-key': 'scan_test_123' },
  });
  assert.equal(scan.statusCode, 503);
  assert.equal(scan.json().error.code, 'GPU_PROVIDER_NOT_CONFIGURED');
});

test('GLB sanitizer esternalizza la texture e compatta il BIN', async (t) => {
  const directory = await mkdtemp(resolve(tmpdir(), 'gyo-glb-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const input = resolve(directory, 'provider.glb');
  const output = resolve(directory, 'public', 'model.glb');
  await import('node:fs/promises').then(({ mkdir }) => mkdir(resolve(directory, 'public'), { recursive: true }));
  const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  await writeFile(input, makeFixtureGlb(pngBytes));

  const result = await makeGlbNativeSafe(input, output);
  assert.equal(result.textureFiles.length, 1);
  assert.equal(result.textureFiles[0]?.mimeType, 'image/png');
  assert.deepEqual(
    await readFile(resolve(directory, 'public', 'textures', 'texture-000.png')),
    pngBytes,
  );

  const converted = await readFile(output);
  const jsonLength = converted.readUInt32LE(12);
  const document = JSON.parse(
    converted.toString('utf8', 20, 20 + jsonLength).replaceAll('\0', '').trim(),
  ) as {
    images: Array<{ uri: string; bufferView?: number }>;
    bufferViews: unknown[];
    buffers: Array<{ byteLength: number }>;
  };
  assert.equal(document.images[0]?.uri, 'textures/texture-000.png');
  assert.equal(document.images[0]?.bufferView, undefined);
  assert.equal(document.bufferViews.length, 1);
  assert.equal(document.buffers[0]?.byteLength, 4);
});

test('KIRI adapter invia il video col preset fidelity-first senza esporre la chiave', async (t) => {
  const directory = await mkdtemp(resolve(tmpdir(), 'gyo-kiri-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const videoPath = resolve(directory, 'orbit.mp4');
  await writeFile(videoPath, Buffer.from([1, 2, 3, 4]));
  let observedAuthorization = '';
  const provider = new KiriProvider(
    'test-only-key',
    'https://api.kiriengine.app/api/v1/open',
    (async (input: string | URL | Request, init?: RequestInit) => {
      assert.equal(String(input), 'https://api.kiriengine.app/api/v1/open/photo/video');
      observedAuthorization = new Headers(init?.headers).get('authorization') ?? '';
      const form = init?.body as FormData;
      assert.ok(form.get('videoFile') instanceof Blob);
      assert.equal(form.get('modelQuality'), '3');
      assert.equal(form.get('textureQuality'), '3');
      assert.equal(form.get('fileFormat'), 'GLB');
      assert.equal(form.get('isMask'), '1');
      assert.equal(form.get('textureSmoothing'), '0');
      return new Response(
        JSON.stringify({ code: 0, msg: 'success', ok: true, data: { serialize: 'kiri-job-1' } }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }) as typeof fetch,
  );

  const submitted = await provider.submit({
    video: {
      field: 'sourceVideo',
      fileName: 'orbit.mp4',
      mimeType: 'video/mp4',
      relativePath: 'orbit.mp4',
      byteLength: 4,
    },
    images: [],
    resolvePath: () => videoPath,
  });
  assert.deepEqual(submitted, { providerTaskId: 'kiri-job-1' });
  assert.equal(observedAuthorization, 'Bearer test-only-key');
});

test('KIRI adapter accetta entrambe le varianti supportate di success code', async () => {
  for (const code of [0, 200]) {
    const provider = new KiriProvider(
      'test-only-key',
      'https://api.kiriengine.app/api/v1/open',
      (async () => new Response(
        JSON.stringify({ code, msg: 'success', ok: true, data: { status: 2 } }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      )) as typeof fetch,
    );

    assert.equal(await provider.getStatus(`kiri-job-${code}`), 'succeeded');
  }
});

test('KIRI adapter rifiuta un provider code diverso da 0 e 200', async () => {
  const provider = new KiriProvider(
    'test-only-key',
    'https://api.kiriengine.app/api/v1/open',
    (async () => new Response(
      JSON.stringify({ code: 201, msg: 'provider rejected', ok: true, data: { status: 2 } }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    )) as typeof fetch,
  );

  await assert.rejects(
    () => provider.getStatus('kiri-job-error'),
    (error: unknown) => {
      assert.ok(error instanceof ProviderError);
      assert.equal(error.code, 'KIRI_REQUEST_FAILED');
      assert.deepEqual(error.details, { httpStatus: 200, providerCode: 201 });
      return true;
    },
  );
});

function makeFixtureGlb(texture: Buffer): Buffer {
  const geometry = Buffer.from([1, 2, 3, 4]);
  const binary = Buffer.concat([geometry, texture]);
  const document = {
    asset: { version: '2.0' },
    buffers: [{ byteLength: binary.byteLength }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: geometry.byteLength },
      { buffer: 0, byteOffset: geometry.byteLength, byteLength: texture.byteLength },
    ],
    accessors: [{ bufferView: 0, componentType: 5126, count: 1, type: 'VEC3' }],
    images: [{ bufferView: 1, mimeType: 'image/png' }],
    textures: [{ source: 0 }],
    materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, material: 0 }] }],
    nodes: [{ mesh: 0 }],
    scenes: [{ nodes: [0] }],
    scene: 0,
  };
  const json = Buffer.from(JSON.stringify(document), 'utf8');
  const jsonPadding = Buffer.alloc((4 - (json.byteLength % 4)) % 4, 0x20);
  const binPadding = Buffer.alloc((4 - (binary.byteLength % 4)) % 4);
  const jsonChunk = Buffer.concat([json, jsonPadding]);
  const binChunk = Buffer.concat([binary, binPadding]);
  const total = 12 + 8 + jsonChunk.byteLength + 8 + binChunk.byteLength;
  const header = Buffer.alloc(12);
  header.write('glTF', 0, 'ascii');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(total, 8);
  const jsonHeader = Buffer.alloc(8);
  jsonHeader.writeUInt32LE(jsonChunk.byteLength, 0);
  jsonHeader.writeUInt32LE(0x4e4f534a, 4);
  const binHeader = Buffer.alloc(8);
  binHeader.writeUInt32LE(binChunk.byteLength, 0);
  binHeader.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, jsonHeader, jsonChunk, binHeader, binChunk]);
}
