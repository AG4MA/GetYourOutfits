import { createHash, randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { copyFile, mkdir, rm, stat } from 'node:fs/promises';
import { basename, extname, relative, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';

import cors from '@fastify/cors';
import multipart, { type MultipartFile } from '@fastify/multipart';
import fastify, { type FastifyInstance } from 'fastify';

import { ArtifactProcessor } from './artifact-processor.js';
import type { BackendConfig } from './config.js';
import {
  WARDROBE_SLOTS,
  type CaptureMode,
  type GarmentJobRecord,
  type ProviderState,
  type ReconstructionProviderName,
  type ReconstructionProvider,
  type StoredMedia,
  type WardrobeSlot,
} from './domain.js';
import { BackendError } from './errors.js';
import { JobRepository } from './repository.js';

interface AppDependencies {
  config: BackendConfig;
  providers: {
    video: ReconstructionProvider;
    dualView: ReconstructionProvider;
  };
  repository: JobRepository;
  artifactProcessor: ArtifactProcessor;
}

const ALLOWED_FILE_FIELDS = new Set([
  'photo',
  'sourceVideo',
  'photo_back',
  'photo_left',
  'photo_right',
  'photo_detail',
]);
const refreshLocks = new Map<string, Promise<GarmentJobRecord>>();
const submissionLocks = new Map<string, Promise<GarmentJobRecord>>();

export async function buildApp(dependencies: AppDependencies): Promise<FastifyInstance> {
  const { config, providers, repository } = dependencies;
  const app = fastify({ logger: true, bodyLimit: 170_000_000 });

  await app.register(cors, {
    origin:
      config.corsOrigins.length === 0
        ? false
        : (origin, callback) => {
            callback(null, !origin || config.corsOrigins.includes(origin));
          },
  });
  await app.register(multipart, {
    limits: {
      fieldNameSize: 100,
      fieldSize: 20_000,
      fields: 20,
      fileSize: 160_000_000,
      files: 22,
      parts: 50,
    },
  });

  app.setErrorHandler((error, _request, reply) => {
    const known = error instanceof BackendError;
    const multipartError = app.multipartErrors && error instanceof app.multipartErrors.RequestFileTooLargeError;
    const statusCode = known ? error.statusCode : multipartError ? 413 : 500;
    const code = known ? error.code : multipartError ? 'UPLOAD_TOO_LARGE' : 'INTERNAL_ERROR';
    if (!known && !multipartError) app.log.error(error);
    return reply.status(statusCode).send({
      error: {
        code,
        message: known
          ? error.message
          : multipartError
            ? 'Il media supera il limite di upload.'
            : 'Errore interno del backend.',
        ...(known && error.details !== undefined ? { details: error.details } : {}),
      },
    });
  });

  app.get('/health', async () => ({
    ok: true,
    service: 'getyouroutfit-reconstruction',
    provider: providers.video.name,
    providerConfigured: providers.video.configured,
    providers: {
      video: { name: providers.video.name, configured: providers.video.configured },
      dualView: { name: providers.dualView.name, configured: providers.dualView.configured },
    },
    fakeGeometryEnabled: false,
  }));

  app.get('/artifacts/jobs/:jobId/:fileName', async (request, reply) => {
    const { jobId, fileName } = request.params as { jobId: string; fileName: string };
    const path = publicArtifactPath(config.dataDirectory, jobId, fileName);
    const bytes = await import('node:fs/promises').then(({ readFile }) => readFile(path));
    return reply
      .header('Cache-Control', 'public, max-age=31536000, immutable')
      .type(contentType(fileName))
      .send(bytes);
  });

  app.get('/artifacts/jobs/:jobId/textures/:fileName', async (request, reply) => {
    const { jobId, fileName } = request.params as { jobId: string; fileName: string };
    const path = publicArtifactPath(config.dataDirectory, jobId, `textures/${fileName}`);
    const bytes = await import('node:fs/promises').then(({ readFile }) => readFile(path));
    return reply
      .header('Cache-Control', 'public, max-age=31536000, immutable')
      .type(contentType(fileName))
      .send(bytes);
  });

  app.post('/v1/garments/scan', async (request, reply) => {
    if (!providers.video.configured && !providers.dualView.configured) {
      throw new BackendError(
        'Nessun provider 3D configurato: il backend non produrrà geometria finta.',
        503,
        'GPU_PROVIDER_NOT_CONFIGURED',
      );
    }
    if (!request.isMultipart()) {
      throw new BackendError('È richiesto multipart/form-data.', 415, 'MULTIPART_REQUIRED');
    }
    const idempotencyKey = idempotencyKeyFrom(request.headers['idempotency-key']);
    const existing = repository.findByIdempotencyKey(idempotencyKey);
    if (existing) return reply.status(202).send(toEnvelope(existing, config.publicBaseUrl));

    const jobId = `garment_${randomUUID()}`;
    const uploadDirectory = resolve(config.dataDirectory, 'uploads', jobId);
    const publicDirectory = resolve(config.dataDirectory, 'public', 'jobs', jobId);
    await mkdir(uploadDirectory, { recursive: true });
    const fields = new Map<string, string>();
    const media: StoredMedia[] = [];
    let record: GarmentJobRecord;

    try {
      for await (const part of request.parts()) {
        if (part.type === 'field') {
          fields.set(part.fieldname, String(part.value));
          continue;
        }
        if (!ALLOWED_FILE_FIELDS.has(part.fieldname)) {
          part.file.resume();
          throw new BackendError(
            `Campo media non riconosciuto: ${part.fieldname}`,
            422,
            'UNEXPECTED_MEDIA_FIELD',
          );
        }
        media.push(await persistPart(part, uploadDirectory));
      }

      const photo = media.find((item) => item.field === 'photo');
      if (!photo) throw new BackendError('La foto frontale è obbligatoria.', 422, 'PHOTO_REQUIRED');
      const video = media.find((item) => item.field === 'sourceVideo') ?? null;
      const images = media.filter((item) => item.field === 'photo' || item.field.startsWith('photo_'));
      const captureMode = captureModeFrom(fields.get('captureMode'), video, images.length);
      const selectedProvider = selectProvider(video, images, providers);
      if (!selectedProvider.configured) {
        const dualView = selectedProvider.name === providers.dualView.name && !video;
        throw new BackendError(
          dualView
            ? 'TRIPO_API_KEY non configurata: fronte+retro richiedono il provider multiview dedicato e non verranno inoltrati a KIRI.'
            : 'KIRI_API_KEY non configurata: il video non produrrà geometria finta.',
          503,
          dualView ? 'DUAL_VIEW_PROVIDER_NOT_CONFIGURED' : 'GPU_PROVIDER_NOT_CONFIGURED',
        );
      }
      const slotHint = slotFrom(fields.get('slot'));
      const now = new Date().toISOString();
      const publicSourceName = `source${extensionForMime(photo.mimeType)}`;
      await mkdir(publicDirectory, { recursive: true });
      await copyFile(resolveStoredPath(config.dataDirectory, photo.relativePath), resolve(publicDirectory, publicSourceName));

      record = {
        id: jobId,
        idempotencyKey,
        createdAt: now,
        updatedAt: now,
        nameHint: cleanOptional(fields.get('name')),
        slotHint,
        captureMode,
        status: 'processing',
        stage: 'queued',
        progress: 0,
        retryAfterMs: 5_000,
        error: null,
        provider: selectedProvider.name,
        providerTaskId: null,
        providerState: 'queued',
        media,
        sourcePhotoRelativePath: relative(
          config.dataDirectory,
          resolve(publicDirectory, publicSourceName),
        ).replaceAll('\\', '/'),
        reconstructionArtifact: null,
      };
      await repository.create(record);
    } catch (error) {
      await Promise.all([
        rm(uploadDirectory, { recursive: true, force: true }),
        rm(publicDirectory, { recursive: true, force: true }),
      ]);
      throw error;
    }

    // Il client non deve restare collegato mentre il backend ricarica il video
    // verso KIRI. Il job persistito viene inviato in background e ripreso al
    // prossimo polling anche dopo un riavvio del processo.
    void ensureSubmitted(record, dependencies);
    return reply.status(202).send(toEnvelope(record, config.publicBaseUrl));
  });

  app.get('/v1/garments/:id', async (request, reply) => {
    const { id } = request.params as { id: string };
    const current = repository.get(id);
    if (!current) throw new BackendError('Job non trovato.', 404, 'JOB_NOT_FOUND');
    const refreshed = await refreshJob(current, dependencies);
    return reply.send(toEnvelope(refreshed, config.publicBaseUrl));
  });

  return app;
}

async function refreshJob(
  current: GarmentJobRecord,
  dependencies: AppDependencies,
): Promise<GarmentJobRecord> {
  if (
    current.status === 'processing' &&
    current.reconstructionArtifact &&
    current.reconstructionArtifact.qualityGateVersion !== 1
  ) {
    try {
      await dependencies.artifactProcessor.validateExisting(current.id);
      return dependencies.repository.update(current.id, (job) => ({
        ...job,
        reconstructionArtifact: job.reconstructionArtifact
          ? { ...job.reconstructionArtifact, qualityGateVersion: 1 }
          : null,
        stage: 'review_ready',
        progress: 1,
        retryAfterMs: null,
        updatedAt: new Date().toISOString(),
      }));
    } catch (error) {
      return dependencies.repository.update(current.id, (job) => ({
        ...job,
        status: 'failed',
        stage: 'failed',
        progress: 1,
        retryAfterMs: null,
        reconstructionArtifact: null,
        error: {
          code: 'asset_validation_failed',
          message: error instanceof Error
            ? error.message
            : 'L’artifact legacy non supera il quality gate.',
          retryable: true,
        },
        updatedAt: new Date().toISOString(),
      }));
    }
  }
  if (
    current.status === 'processing' &&
    current.reconstructionArtifact &&
    current.stage !== 'review_ready'
  ) {
    return dependencies.repository.update(current.id, (job) => ({
      ...job,
      stage: 'review_ready',
      progress: 1,
      retryAfterMs: null,
      updatedAt: new Date().toISOString(),
    }));
  }
  if (current.status === 'failed' || current.reconstructionArtifact || !current.providerTaskId) {
    if (current.status === 'processing' && !current.providerTaskId) {
      void ensureSubmitted(current, dependencies);
    }
    return current;
  }
  const existingLock = refreshLocks.get(current.id);
  if (existingLock) return existingLock;
  const work = refreshJobUnlocked(current, dependencies).finally(() => {
    refreshLocks.delete(current.id);
  });
  refreshLocks.set(current.id, work);
  return work;
}

async function ensureSubmitted(
  current: GarmentJobRecord,
  { config, providers, repository }: AppDependencies,
): Promise<GarmentJobRecord> {
  if (current.status === 'failed' || current.providerTaskId) return current;
  const existingLock = submissionLocks.get(current.id);
  if (existingLock) return existingLock;
  const provider = providerForName(current.provider, providers);
  const work = submitJobUnlocked(current, config, provider, repository).finally(() => {
    submissionLocks.delete(current.id);
  });
  submissionLocks.set(current.id, work);
  return work;
}

async function submitJobUnlocked(
  current: GarmentJobRecord,
  config: BackendConfig,
  provider: ReconstructionProvider,
  repository: JobRepository,
): Promise<GarmentJobRecord> {
  const video = current.media.find((item) => item.field === 'sourceVideo') ?? null;
  const images = current.media.filter(
    (item) => item.field === 'photo' || item.field.startsWith('photo_'),
  );
  try {
    const submitted = await provider.submit({
      video,
      images,
      resolvePath: (path) => resolveStoredPath(config.dataDirectory, path),
    });
    return repository.update(current.id, (job) => ({
      ...job,
      providerTaskId: submitted.providerTaskId,
      providerState: 'processing',
      stage: 'reconstructing',
      progress: 0.05,
      updatedAt: new Date().toISOString(),
    }));
  } catch (error) {
    return repository.update(current.id, (job) => ({
      ...job,
      status: 'failed',
      stage: 'failed',
      retryAfterMs: null,
      error: {
        code: 'reconstruction_failed',
        message: error instanceof Error ? error.message : 'Invio al motore 3D fallito.',
        retryable: true,
      },
      updatedAt: new Date().toISOString(),
    }));
  }
}

async function refreshJobUnlocked(
  current: GarmentJobRecord,
  { providers, repository, artifactProcessor }: AppDependencies,
): Promise<GarmentJobRecord> {
  const provider = providerForName(current.provider, providers);
  try {
    const providerState = await provider.getStatus(current.providerTaskId!);
    if (providerState === 'failed' || providerState === 'expired') {
      return repository.update(current.id, (job) => ({
        ...job,
        status: 'failed',
        stage: 'failed',
        providerState,
        retryAfterMs: null,
        error: {
          code: 'reconstruction_failed',
          message: providerState === 'expired'
            ? `Il risultato ${provider.name} è scaduto.`
            : `${provider.name} non ha ricostruito il capo.`,
          retryable: true,
        },
        updatedAt: new Date().toISOString(),
      }));
    }
    if (providerState !== 'succeeded') {
      return repository.update(current.id, (job) => ({
        ...job,
        providerState,
        stage: providerState === 'queued' || providerState === 'uploading' ? 'queued' : 'reconstructing',
        retryAfterMs: 5_000,
        updatedAt: new Date().toISOString(),
      }));
    }

    const artifact = await artifactProcessor.materialize(
      current.id,
      current.providerTaskId!,
      provider,
    );
    return repository.update(current.id, (job) => ({
      ...job,
      providerState: 'succeeded',
      reconstructionArtifact: artifact,
      stage: 'review_ready',
      progress: 1,
      retryAfterMs: null,
      updatedAt: new Date().toISOString(),
    }));
  } catch (error) {
    return repository.update(current.id, (job) => ({
      ...job,
      status: 'failed',
      stage: 'failed',
      retryAfterMs: null,
      error: {
        code: error instanceof BackendError && error.code === 'RECONSTRUCTION_QUALITY_FAILED'
          ? 'asset_validation_failed'
          : 'reconstruction_failed',
        message: error instanceof Error ? error.message : 'Materializzazione GLB fallita.',
        retryable: true,
      },
      updatedAt: new Date().toISOString(),
    }));
  }
}

function selectProvider(
  video: StoredMedia | null,
  images: StoredMedia[],
  providers: AppDependencies['providers'],
): ReconstructionProvider {
  if (video) return providers.video;
  const fields = new Set(images.map((image) => image.field));
  if (!fields.has('photo_back')) {
    throw new BackendError(
      'Senza video servono due sole viste obbligatorie: fronte e retro. I lati sono facoltativi.',
      422,
      'FRONT_BACK_REQUIRED',
      { receivedViews: [...fields] },
    );
  }
  return providers.dualView;
}

function providerForName(
  name: ReconstructionProviderName,
  providers: AppDependencies['providers'],
): ReconstructionProvider {
  const provider = [providers.video, providers.dualView].find(
    (candidate) => candidate.name === name,
  );
  if (!provider) {
    throw new BackendError(
      `Provider ${name} non disponibile per riprendere il job.`,
      503,
      'JOB_PROVIDER_NOT_CONFIGURED',
    );
  }
  return provider;
}

async function persistPart(part: MultipartFile, uploadDirectory: string): Promise<StoredMedia> {
  const extension = extensionForMime(part.mimetype);
  const fileName = `${part.fieldname}${extension}`;
  const absolutePath = resolve(uploadDirectory, fileName);
  await pipeline(part.file, createWriteStream(absolutePath, { flags: 'wx' }));
  if (part.file.truncated) {
    throw new BackendError(`File ${part.fieldname} troppo grande.`, 413, 'UPLOAD_TOO_LARGE');
  }
  const measured = await stat(absolutePath);
  if (measured.size === 0) throw new BackendError(`File ${part.fieldname} vuoto.`, 422, 'EMPTY_UPLOAD');
  return {
    field: part.fieldname,
    fileName,
    mimeType: normalizedMime(part.mimetype),
    relativePath: relative(resolve(uploadDirectory, '..', '..'), absolutePath).replaceAll('\\', '/'),
    byteLength: measured.size,
  };
}

function toEnvelope(job: GarmentJobRecord, publicBaseUrl: string): object {
  const photoUri = `${publicBaseUrl}/artifacts/${job.sourcePhotoRelativePath.replace(/^public\//, '')}`;
  return {
    garment: {
      id: job.id,
      name: job.nameHint ?? 'Classificazione in corso',
      // Compatibilità temporanea col client v1: classificationPending impedisce
      // di trattare questo hint come risultato automatico definitivo.
      slot: job.slotHint ?? 'top',
      classificationPending: job.nameHint == null || job.slotHint == null,
      status: job.status,
      photoUri,
      modelUri: null,
      assetPreview: null,
      colors: [],
      tags: [],
      createdAt: job.createdAt,
      reviewArtifact: job.reconstructionArtifact,
      job: {
        id: job.id,
        stage: job.stage,
        progress: job.progress,
        attempt: 1,
        retryAfterMs: job.retryAfterMs,
        createdAt: job.createdAt,
        updatedAt: job.updatedAt,
        error: job.error,
      },
      asset: null,
    },
  };
}

function idempotencyKeyFrom(value: string | string[] | undefined): string {
  const key = Array.isArray(value) ? value[0] : value;
  if (!key || key.length < 8 || key.length > 160 || /[\r\n]/.test(key)) {
    throw new BackendError('Header Idempotency-Key non valido.', 400, 'INVALID_IDEMPOTENCY_KEY');
  }
  return key;
}

function captureModeFrom(
  value: string | undefined,
  video: StoredMedia | null,
  imageCount: number,
): CaptureMode {
  const inferred: CaptureMode = video ? 'video_orbit' : imageCount > 1 ? 'multi_view' : 'single_image_ai';
  if (!value) return inferred;
  if (value !== 'video_orbit' && value !== 'multi_view' && value !== 'single_image_ai') {
    throw new BackendError('captureMode non valida.', 422, 'INVALID_CAPTURE_MODE');
  }
  if ((value === 'video_orbit') !== Boolean(video)) {
    throw new BackendError('captureMode incoerente col media inviato.', 422, 'INVALID_CAPTURE_MODE');
  }
  if (!video && value !== 'multi_view') {
    throw new BackendError(
      'Fronte+retro devono usare captureMode multi_view.',
      422,
      'INVALID_CAPTURE_MODE',
    );
  }
  return value;
}

function slotFrom(value: string | undefined): WardrobeSlot | null {
  if (!value) return null;
  if (!WARDROBE_SLOTS.includes(value as WardrobeSlot)) {
    throw new BackendError('slot hint non valido.', 422, 'INVALID_SLOT');
  }
  return value as WardrobeSlot;
}

function cleanOptional(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed.slice(0, 120) : null;
}

function normalizedMime(value: string): string {
  const normalized = value.split(';', 1)[0]?.toLowerCase();
  if (
    normalized === 'image/jpeg' ||
    normalized === 'image/png' ||
    normalized === 'image/webp' ||
    normalized === 'video/mp4' ||
    normalized === 'video/quicktime'
  ) {
    return normalized;
  }
  throw new BackendError(`MIME media non supportato: ${value}`, 415, 'UNSUPPORTED_MEDIA_TYPE');
}

function extensionForMime(value: string): string {
  switch (normalizedMime(value)) {
    case 'image/png': return '.png';
    case 'image/webp': return '.webp';
    case 'video/mp4': return '.mp4';
    case 'video/quicktime': return '.mov';
    default: return '.jpg';
  }
}

function resolveStoredPath(dataDirectory: string, relativePath: string): string {
  const root = resolve(dataDirectory);
  const target = resolve(root, relativePath);
  if (!target.startsWith(`${root}${sep}`)) {
    throw new BackendError('Percorso storage non valido.', 500, 'INVALID_STORAGE_PATH');
  }
  return target;
}

function publicArtifactPath(dataDirectory: string, jobId: string, fileName: string): string {
  if (!/^garment_[A-Za-z0-9-]{20,}$/.test(jobId)) {
    throw new BackendError('Identificativo artifact non valido.', 400, 'INVALID_JOB_ID');
  }
  if (!fileName || fileName.includes('\0') || /^[A-Za-z]:/.test(fileName)) {
    throw new BackendError('Nome artifact non valido.', 400, 'INVALID_ARTIFACT_PATH');
  }
  const root = resolve(dataDirectory, 'public', 'jobs', jobId);
  const target = resolve(root, fileName);
  if (!target.startsWith(`${root}${sep}`)) {
    throw new BackendError('Percorso artifact non valido.', 400, 'INVALID_ARTIFACT_PATH');
  }
  return target;
}

function contentType(fileName: string): string {
  switch (extname(fileName).toLowerCase()) {
    case '.glb': return 'model/gltf-binary';
    case '.png': return 'image/png';
    case '.webp': return 'image/webp';
    default: return 'image/jpeg';
  }
}
