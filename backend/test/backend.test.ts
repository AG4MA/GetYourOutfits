import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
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
import { TripoProvider } from '../src/tripo-provider.js';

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
    kiriScanMode: 'featureless',
    tripoApiKey: null,
    tripoBaseUrl: 'https://api.tripo3d.ai/v2/openapi',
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
    providers: {
      video: provider,
      dualView: {
        ...provider,
        name: 'tripo',
      },
    },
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
    providers: {
      video: { name: 'kiri', configured: false },
      dualView: { name: 'tripo', configured: false },
    },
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
  const pngBytes = makePngHeader(1024, 1024);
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
  assert.equal(document.bufferViews.length, 4);
  assert.ok((document.buffers[0]?.byteLength ?? 0) > 40_000);
});

test('quality gate rifiuta cubi e mesh placeholder anche se hanno materiale e texture', async (t) => {
  const directory = await mkdtemp(resolve(tmpdir(), 'gyo-glb-placeholder-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const input = resolve(directory, 'placeholder.glb');
  const output = resolve(directory, 'model.glb');
  await writeFile(input, makeFixtureGlb(makePngHeader(1024, 1024), 2));

  await assert.rejects(
    () => makeGlbNativeSafe(input, output),
    (error: unknown) => {
      assert.equal((error as { code?: string }).code, 'RECONSTRUCTION_QUALITY_FAILED');
      assert.match((error as Error).message, /placeholder|troppo semplice/i);
      return true;
    },
  );
});

test('quality gate rifiuta la frammentazione tipica di stanza, mano e supporto ricostruiti', async (t) => {
  const directory = await mkdtemp(resolve(tmpdir(), 'gyo-glb-fragments-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const input = resolve(directory, 'fragments.glb');
  const output = resolve(directory, 'model.glb');
  await writeFile(input, makeFixtureGlb(makePngHeader(1024, 1024), 64, true));

  await assert.rejects(
    () => makeGlbNativeSafe(input, output),
    (error: unknown) => {
      assert.equal((error as { code?: string }).code, 'RECONSTRUCTION_QUALITY_FAILED');
      assert.match((error as Error).message, /frammentata|stanza|supporto/i);
      return true;
    },
  );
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
    'photo',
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

test('KIRI usa Featureless per default e non invia parametri Photo Scan incompatibili', async (t) => {
  const directory = await mkdtemp(resolve(tmpdir(), 'gyo-kiri-featureless-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const videoPath = resolve(directory, 'orbit.mp4');
  await writeFile(videoPath, Buffer.from([1, 2, 3, 4]));
  const provider = new KiriProvider(
    'test-only-key',
    'https://api.kiriengine.app/api/v1/open',
    (async (input: string | URL | Request, init?: RequestInit) => {
      assert.equal(String(input), 'https://api.kiriengine.app/api/v1/open/featureless/video');
      const form = init?.body as FormData;
      assert.equal(form.get('fileFormat'), 'GLB');
      assert.equal(form.get('modelQuality'), null);
      assert.equal(form.get('textureQuality'), null);
      assert.equal(form.get('isMask'), null);
      return new Response(
        JSON.stringify({ code: 0, ok: true, data: { serialize: 'featureless-job' } }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }) as typeof fetch,
  );

  await provider.submit({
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
});

test('Tripo carica fronte e retro nei quattro slot ufficiali senza inventare i lati', async (t) => {
  const directory = await mkdtemp(resolve(tmpdir(), 'gyo-tripo-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const frontPath = resolve(directory, 'front.jpg');
  const backPath = resolve(directory, 'back.jpg');
  await writeFile(frontPath, Buffer.from([1, 2, 3]));
  await writeFile(backPath, Buffer.from([4, 5, 6]));
  const taskPayloads: Array<Record<string, unknown>> = [];
  const provider = new TripoProvider(
    'tripo-test-key',
    'https://api.tripo3d.ai/v2/openapi',
    (async (input: string | URL | Request, init?: RequestInit) => {
      assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer tripo-test-key');
      if (String(input).endsWith('/upload/sts')) {
        const file = (init?.body as FormData).get('file') as File;
        const token = file.name.includes('back') ? 'back-token' : 'front-token';
        return new Response(JSON.stringify({ code: 0, data: { image_token: token } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      assert.equal(String(input), 'https://api.tripo3d.ai/v2/openapi/task');
      taskPayloads.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return new Response(JSON.stringify({ code: 0, data: { task_id: 'tripo-job-1' } }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }) as typeof fetch,
  );

  const submitted = await provider.submit({
    video: null,
    images: [
      { field: 'photo', fileName: 'front.jpg', mimeType: 'image/jpeg', relativePath: 'front.jpg', byteLength: 3 },
      { field: 'photo_back', fileName: 'back.jpg', mimeType: 'image/jpeg', relativePath: 'back.jpg', byteLength: 3 },
    ],
    resolvePath: (relativePath) => resolve(directory, relativePath),
  });

  assert.deepEqual(submitted, { providerTaskId: 'tripo-job-1' });
  const taskPayload = taskPayloads[0];
  assert.ok(taskPayload);
  assert.deepEqual(taskPayload.files, [
    { type: 'jpg', file_token: 'front-token' },
    {},
    { type: 'jpg', file_token: 'back-token' },
    {},
  ]);
  assert.equal(taskPayload.type, 'multiview_to_model');
  assert.equal(taskPayload.model_version, 'v3.1-20260211');
  assert.equal(taskPayload.texture_quality, 'extreme');
  assert.equal(taskPayload.compress, false);
});

test('API instrada fronte+retro a Tripo e non usa mai KIRI come fallback', async (t) => {
  const directory = await mkdtemp(resolve(tmpdir(), 'gyo-routing-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const config: BackendConfig = {
    host: '127.0.0.1',
    port: 8787,
    publicBaseUrl: 'http://127.0.0.1:8787',
    dataDirectory: directory,
    kiriApiKey: 'configured',
    kiriBaseUrl: 'https://api.kiriengine.app/api/v1/open',
    kiriScanMode: 'featureless',
    tripoApiKey: 'configured',
    tripoBaseUrl: 'https://api.tripo3d.ai/v2/openapi',
    corsOrigins: [],
  };
  let kiriSubmits = 0;
  let tripoSubmits = 0;
  const videoProvider: ReconstructionProvider = {
    name: 'kiri', configured: true,
    async submit() { kiriSubmits += 1; return { providerTaskId: 'wrong-provider' }; },
    async getStatus() { return 'processing'; },
    async downloadResult() { return { format: 'zip' }; },
  };
  const dualViewProvider: ReconstructionProvider = {
    name: 'tripo', configured: true,
    async submit() { tripoSubmits += 1; return { providerTaskId: 'right-provider' }; },
    async getStatus() { return 'processing'; },
    async downloadResult() { return { format: 'glb' }; },
  };
  const repository = new JobRepository(resolve(directory, 'jobs.json'));
  await repository.initialize();
  const app = await buildApp({
    config,
    providers: { video: videoProvider, dualView: dualViewProvider },
    repository,
    artifactProcessor: new ArtifactProcessor(directory, config.publicBaseUrl),
  });
  t.after(() => app.close());

  const boundary = 'gyo-test-boundary';
  const response = await app.inject({
    method: 'POST',
    url: '/v1/garments/scan',
    headers: {
      'content-type': `multipart/form-data; boundary=${boundary}`,
      'idempotency-key': 'front-back-routing-test',
    },
    payload: multipartBody(boundary, [
      { name: 'captureMode', value: 'multi_view' },
      { name: 'photo', fileName: 'front.jpg', contentType: 'image/jpeg', bytes: Buffer.from([1]) },
      { name: 'photo_back', fileName: 'back.jpg', contentType: 'image/jpeg', bytes: Buffer.from([2]) },
    ]),
  });
  assert.equal(response.statusCode, 202, response.body);
  const garmentId = response.json().garment.id as string;
  assert.equal(repository.get(garmentId)?.provider, 'tripo');
  await new Promise((resolvePromise) => setImmediate(resolvePromise));
  assert.equal(kiriSubmits, 0);
  assert.equal(tripoSubmits, 1);

  const frontOnly = await app.inject({
    method: 'POST',
    url: '/v1/garments/scan',
    headers: {
      'content-type': `multipart/form-data; boundary=${boundary}`,
      'idempotency-key': 'front-only-routing-test',
    },
    payload: multipartBody(boundary, [
      { name: 'captureMode', value: 'multi_view' },
      { name: 'photo', fileName: 'front.jpg', contentType: 'image/jpeg', bytes: Buffer.from([1]) },
    ]),
  });
  assert.equal(frontOnly.statusCode, 422, frontOnly.body);
  assert.equal(frontOnly.json().error.code, 'FRONT_BACK_REQUIRED');
  assert.equal(kiriSubmits, 0);
});

test('API rifiuta fronte+retro senza Tripo e cancella gli upload orfani', async (t) => {
  const directory = await mkdtemp(resolve(tmpdir(), 'gyo-routing-no-tripo-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const config: BackendConfig = {
    host: '127.0.0.1', port: 8787,
    publicBaseUrl: 'http://127.0.0.1:8787', dataDirectory: directory,
    kiriApiKey: 'configured', kiriBaseUrl: 'https://api.kiriengine.app/api/v1/open',
    kiriScanMode: 'featureless', tripoApiKey: null,
    tripoBaseUrl: 'https://api.tripo3d.ai/v2/openapi', corsOrigins: [],
  };
  const videoProvider: ReconstructionProvider = {
    name: 'kiri', configured: true,
    async submit() { throw new Error('KIRI non deve essere invocato'); },
    async getStatus() { return 'processing'; },
    async downloadResult() { return { format: 'zip' }; },
  };
  const dualViewProvider: ReconstructionProvider = {
    name: 'tripo', configured: false,
    async submit() { throw new Error('Tripo non configurato'); },
    async getStatus() { return 'processing'; },
    async downloadResult() { return { format: 'glb' }; },
  };
  const repository = new JobRepository(resolve(directory, 'jobs.json'));
  await repository.initialize();
  const app = await buildApp({
    config,
    providers: { video: videoProvider, dualView: dualViewProvider },
    repository,
    artifactProcessor: new ArtifactProcessor(directory, config.publicBaseUrl),
  });
  t.after(() => app.close());
  const boundary = 'gyo-no-tripo-boundary';
  const response = await app.inject({
    method: 'POST', url: '/v1/garments/scan',
    headers: {
      'content-type': `multipart/form-data; boundary=${boundary}`,
      'idempotency-key': 'front-back-no-provider',
    },
    payload: multipartBody(boundary, [
      { name: 'captureMode', value: 'multi_view' },
      { name: 'photo', fileName: 'front.jpg', contentType: 'image/jpeg', bytes: Buffer.from([1]) },
      { name: 'photo_back', fileName: 'back.jpg', contentType: 'image/jpeg', bytes: Buffer.from([2]) },
    ]),
  });
  assert.equal(response.statusCode, 503, response.body);
  assert.equal(response.json().error.code, 'DUAL_VIEW_PROVIDER_NOT_CONFIGURED');
  assert.deepEqual(await readdir(resolve(directory, 'uploads')), []);
});

test('poll migra i job legacy con GLB già materializzato a review_ready terminale', async (t) => {
  const directory = await mkdtemp(resolve(tmpdir(), 'gyo-review-migration-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const config: BackendConfig = {
    host: '127.0.0.1', port: 8787,
    publicBaseUrl: 'https://cdn.example', dataDirectory: directory,
    kiriApiKey: 'configured', kiriBaseUrl: 'https://api.kiriengine.app/api/v1/open',
    kiriScanMode: 'featureless', tripoApiKey: null,
    tripoBaseUrl: 'https://api.tripo3d.ai/v2/openapi', corsOrigins: [],
  };
  const provider: ReconstructionProvider = {
    name: 'kiri', configured: true,
    async submit() { throw new Error('non deve essere invocato'); },
    async getStatus() { throw new Error('non deve essere invocato'); },
    async downloadResult() { throw new Error('non deve essere invocato'); },
  };
  const repository = new JobRepository(resolve(directory, 'jobs.json'));
  await repository.initialize();
  const id = 'garment_00000000-0000-4000-8000-000000000001';
  const artifactDirectory = resolve(directory, 'public', 'jobs', id);
  await mkdir(artifactDirectory, { recursive: true });
  await writeFile(
    resolve(artifactDirectory, 'model.glb'),
    makeFixtureGlb(makePngHeader(1024, 1024)),
  );
  await repository.create({
    id,
    idempotencyKey: 'legacy-review-ready-test',
    createdAt: '2026-07-28T10:00:00.000Z',
    updatedAt: '2026-07-28T10:05:00.000Z',
    nameHint: null,
    slotHint: null,
    captureMode: 'video_orbit',
    status: 'processing',
    stage: 'retopologizing',
    progress: 0.55,
    retryAfterMs: null,
    error: null,
    provider: 'kiri',
    providerTaskId: 'legacy-provider-task',
    providerState: 'succeeded',
    media: [],
    sourcePhotoRelativePath: `public/jobs/${id}/source.jpg`,
    reconstructionArtifact: {
      kind: 'reconstruction-review',
      uri: `https://cdn.example/artifacts/jobs/${id}/model.glb`,
      mimeType: 'model/gltf-binary',
      byteLength: 500_000,
      sha256: 'a'.repeat(64),
      textureUris: [`https://cdn.example/artifacts/jobs/${id}/textures/texture-000.jpg`],
      nativeSafe: true,
      wearable: false,
    },
  });
  const app = await buildApp({
    config,
    providers: { video: provider, dualView: { ...provider, name: 'tripo', configured: false } },
    repository,
    artifactProcessor: new ArtifactProcessor(directory, config.publicBaseUrl),
  });
  t.after(() => app.close());

  const response = await app.inject({ method: 'GET', url: `/v1/garments/${id}` });
  assert.equal(response.statusCode, 200, response.body);
  assert.equal(response.json().garment.job.stage, 'review_ready');
  assert.equal(response.json().garment.job.progress, 1);
  assert.equal(response.json().garment.job.retryAfterMs, null);
  assert.equal(repository.get(id)?.stage, 'review_ready');
  assert.equal(repository.get(id)?.reconstructionArtifact?.qualityGateVersion, 1);

  const badId = 'garment_00000000-0000-4000-8000-000000000002';
  const badArtifactDirectory = resolve(directory, 'public', 'jobs', badId);
  await mkdir(badArtifactDirectory, { recursive: true });
  await writeFile(
    resolve(badArtifactDirectory, 'model.glb'),
    makeFixtureGlb(makePngHeader(1024, 1024), 64, true),
  );
  const legacyArtifact = structuredClone(repository.get(id)!.reconstructionArtifact!);
  delete legacyArtifact.qualityGateVersion;
  await repository.create({
    ...repository.get(id)!,
    id: badId,
    idempotencyKey: 'legacy-fragmented-test',
    stage: 'retopologizing',
    progress: 0.55,
    reconstructionArtifact: {
      ...legacyArtifact,
      uri: `https://cdn.example/artifacts/jobs/${badId}/model.glb`,
    },
    sourcePhotoRelativePath: `public/jobs/${badId}/source.jpg`,
  });
  const badResponse = await app.inject({ method: 'GET', url: `/v1/garments/${badId}` });
  assert.equal(badResponse.statusCode, 200, badResponse.body);
  assert.equal(badResponse.json().garment.status, 'failed');
  assert.equal(badResponse.json().garment.job.stage, 'failed');
  assert.equal(badResponse.json().garment.job.error.code, 'asset_validation_failed');
  assert.equal(badResponse.json().garment.reviewArtifact, null);
});

function makeFixtureGlb(texture: Buffer, gridSize = 32, fragmented = false): Buffer {
  const vertexCount = gridSize * gridSize;
  const positions = Buffer.alloc(vertexCount * 3 * 4);
  const normals = Buffer.alloc(vertexCount * 3 * 4);
  const uvs = Buffer.alloc(vertexCount * 2 * 4);
  let positionOffset = 0;
  let normalOffset = 0;
  let uvOffset = 0;
  for (let row = 0; row < gridSize; row += 1) {
    for (let column = 0; column < gridSize; column += 1) {
      const x = column / (gridSize - 1);
      const y = row / (gridSize - 1);
      positions.writeFloatLE(x, positionOffset);
      positions.writeFloatLE(y, positionOffset + 4);
      positions.writeFloatLE(Math.sin(x * Math.PI) * Math.sin(y * Math.PI) * 0.08, positionOffset + 8);
      positionOffset += 12;
      normals.writeFloatLE(0, normalOffset);
      normals.writeFloatLE(0, normalOffset + 4);
      normals.writeFloatLE(1, normalOffset + 8);
      normalOffset += 12;
      uvs.writeFloatLE(x, uvOffset);
      uvs.writeFloatLE(y, uvOffset + 4);
      uvOffset += 8;
    }
  }
  const indexValues: number[] = [];
  const step = fragmented ? 2 : 1;
  for (let row = 0; row < gridSize - 1; row += step) {
    for (let column = 0; column < gridSize - 1; column += step) {
      const topLeft = row * gridSize + column;
      const bottomLeft = (row + 1) * gridSize + column;
      indexValues.push(topLeft, bottomLeft, topLeft + 1, topLeft + 1, bottomLeft, bottomLeft + 1);
    }
  }
  const indices = Buffer.alloc(indexValues.length * 2);
  indexValues.forEach((value, index) => indices.writeUInt16LE(value, index * 2));
  const geometry = Buffer.concat([positions, normals, uvs, indices]);
  const binary = Buffer.concat([geometry, texture]);
  const normalByteOffset = positions.byteLength;
  const uvByteOffset = normalByteOffset + normals.byteLength;
  const indexByteOffset = uvByteOffset + uvs.byteLength;
  const document = {
    asset: { version: '2.0' },
    buffers: [{ byteLength: binary.byteLength }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: positions.byteLength },
      { buffer: 0, byteOffset: normalByteOffset, byteLength: normals.byteLength },
      { buffer: 0, byteOffset: uvByteOffset, byteLength: uvs.byteLength },
      { buffer: 0, byteOffset: indexByteOffset, byteLength: indices.byteLength },
      { buffer: 0, byteOffset: geometry.byteLength, byteLength: texture.byteLength },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: vertexCount, type: 'VEC3' },
      { bufferView: 1, componentType: 5126, count: vertexCount, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count: vertexCount, type: 'VEC2' },
      { bufferView: 3, componentType: 5123, count: indexValues.length, type: 'SCALAR' },
    ],
    images: [{ bufferView: 4, mimeType: 'image/png' }],
    textures: [{ source: 0 }],
    materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 } } }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, material: 0 }] }],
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

function makePngHeader(width: number, height: number): Buffer {
  const bytes = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes, 0);
  bytes.writeUInt32BE(13, 8);
  bytes.write('IHDR', 12, 'ascii');
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes;
}

type MultipartPart =
  | { name: string; value: string }
  | { name: string; fileName: string; contentType: string; bytes: Buffer };

function multipartBody(boundary: string, parts: MultipartPart[]): Buffer {
  const chunks: Buffer[] = [];
  for (const part of parts) {
    chunks.push(Buffer.from(`--${boundary}\r\n`));
    if ('value' in part) {
      chunks.push(Buffer.from(
        `Content-Disposition: form-data; name="${part.name}"\r\n\r\n${part.value}\r\n`,
      ));
    } else {
      chunks.push(Buffer.from(
        `Content-Disposition: form-data; name="${part.name}"; filename="${part.fileName}"\r\n` +
        `Content-Type: ${part.contentType}\r\n\r\n`,
      ));
      chunks.push(part.bytes, Buffer.from('\r\n'));
    }
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  return Buffer.concat(chunks);
}
