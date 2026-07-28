import { createWriteStream } from 'node:fs';
import { copyFile, mkdir, readdir, rm, stat } from 'node:fs/promises';
import { basename, extname, relative, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';

import unzipper from 'unzipper';

import type {
  ReconstructionArtifact,
  ReconstructionProvider,
} from './domain.js';
import { BackendError } from './errors.js';
import { makeGlbNativeSafe, validateReconstructionGlb } from './glb-native-safe.js';

const MAX_ARCHIVE_FILES = 512;
const MAX_UNCOMPRESSED_BYTES = 750_000_000;

export class ArtifactProcessor {
  constructor(
    private readonly dataDirectory: string,
    private readonly publicBaseUrl: string,
  ) {}

  async materialize(
    jobId: string,
    providerTaskId: string,
    provider: ReconstructionProvider,
  ): Promise<ReconstructionArtifact> {
    assertSafeIdentifier(jobId);
    const workDirectory = resolve(this.dataDirectory, 'work', jobId);
    const rawDirectory = resolve(workDirectory, 'raw');
    const publicDirectory = resolve(this.dataDirectory, 'public', 'jobs', jobId);
    const downloadPath = resolve(workDirectory, 'provider-result');
    await rm(rawDirectory, { recursive: true, force: true });
    await mkdir(rawDirectory, { recursive: true });
    await mkdir(publicDirectory, { recursive: true });

    // Un retry può lasciare solo un download parziale; il target è esatto e
    // confinato nella cartella di questo job.
    await rm(downloadPath, { force: true });
    const downloaded = await provider.downloadResult(providerTaskId, downloadPath);
    if (downloaded.format === 'zip') {
      await extractZipSafely(downloadPath, rawDirectory);
    } else {
      await copyFile(downloadPath, resolve(rawDirectory, 'provider-model.glb'));
    }
    const glbPath = await findLargestGlb(rawDirectory);
    const outputPath = resolve(publicDirectory, 'model.glb');
    await rm(outputPath, { force: true });
    await rm(resolve(publicDirectory, 'textures'), { recursive: true, force: true });
    const converted = await makeGlbNativeSafe(glbPath, outputPath);

    const prefix = `${this.publicBaseUrl}/artifacts/jobs/${encodeURIComponent(jobId)}`;
    return {
      kind: 'reconstruction-review',
      uri: `${prefix}/model.glb`,
      mimeType: 'model/gltf-binary',
      byteLength: converted.byteLength,
      sha256: converted.sha256,
      textureUris: converted.textureFiles.map(
        (texture) => `${prefix}/${texture.relativeUri}`,
      ),
      nativeSafe: true,
      wearable: false,
      qualityGateVersion: 1,
    };
  }

  async validateExisting(jobId: string): Promise<void> {
    assertSafeIdentifier(jobId);
    await validateReconstructionGlb(
      resolve(this.dataDirectory, 'public', 'jobs', jobId, 'model.glb'),
    );
  }
}

async function extractZipSafely(archivePath: string, destination: string): Promise<void> {
  const archive = await unzipper.Open.file(archivePath);
  if (archive.files.length > MAX_ARCHIVE_FILES) {
    throw invalidArchive(`troppi file (${archive.files.length})`);
  }
  const total = archive.files.reduce((sum, entry) => sum + (entry.uncompressedSize ?? 0), 0);
  if (total > MAX_UNCOMPRESSED_BYTES) {
    throw invalidArchive(`dimensione decompressa eccessiva (${total} byte)`);
  }

  for (const entry of archive.files) {
    const normalized = entry.path.replaceAll('\\', '/');
    if (!normalized || normalized.startsWith('/') || /^[A-Za-z]:/.test(normalized)) {
      throw invalidArchive('percorso assoluto non ammesso');
    }
    const target = safeChildPath(destination, normalized);
    if (entry.type === 'Directory') {
      await mkdir(target, { recursive: true });
      continue;
    }
    if (entry.type !== 'File') throw invalidArchive(`tipo entry non ammesso: ${entry.type}`);
    await mkdir(resolve(target, '..'), { recursive: true });
    await pipeline(entry.stream(), createWriteStream(target, { flags: 'wx' }));
  }
}

async function findLargestGlb(directory: string): Promise<string> {
  const candidates = await collectGlbFiles(directory);
  if (!candidates.length) throw invalidArchive('nessun GLB presente');
  const measured = await Promise.all(
    candidates.map(async (path) => ({ path, size: (await stat(path)).size })),
  );
  measured.sort((left, right) => right.size - left.size);
  const selected = measured[0];
  if (!selected || selected.size < 20) throw invalidArchive('GLB vuoto o troncato');
  return selected.path;
}

async function collectGlbFiles(directory: string): Promise<string[]> {
  const result: string[] = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) result.push(...(await collectGlbFiles(path)));
    else if (entry.isFile() && extname(entry.name).toLowerCase() === '.glb') result.push(path);
  }
  return result;
}

function safeChildPath(root: string, relativePath: string): string {
  const normalizedRoot = resolve(root);
  const target = resolve(normalizedRoot, relativePath);
  if (target !== normalizedRoot && !target.startsWith(`${normalizedRoot}${sep}`)) {
    throw invalidArchive(`zip traversal: ${basename(relativePath)}`);
  }
  if (relative(normalizedRoot, target).split(/[\\/]/).includes('..')) {
    throw invalidArchive('zip traversal');
  }
  return target;
}

function assertSafeIdentifier(value: string): void {
  if (!/^[A-Za-z0-9_-]{8,100}$/.test(value)) {
    throw new BackendError('Identificativo job non valido.', 400, 'INVALID_JOB_ID');
  }
}

function invalidArchive(message: string): BackendError {
  return new BackendError(`Archivio provider rifiutato: ${message}`, 422, 'INVALID_PROVIDER_ARCHIVE');
}
