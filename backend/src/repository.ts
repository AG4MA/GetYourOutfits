import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import type { GarmentJobRecord } from './domain.js';

interface RepositorySnapshot {
  version: 1;
  jobs: GarmentJobRecord[];
}

export class JobRepository {
  private readonly jobs = new Map<string, GarmentJobRecord>();
  private readonly byIdempotencyKey = new Map<string, string>();
  private writeChain: Promise<void> = Promise.resolve();

  constructor(private readonly snapshotPath: string) {}

  async initialize(): Promise<void> {
    await mkdir(dirname(this.snapshotPath), { recursive: true });
    try {
      const parsed = JSON.parse(await readFile(this.snapshotPath, 'utf8')) as RepositorySnapshot;
      if (parsed.version !== 1 || !Array.isArray(parsed.jobs)) {
        throw new Error('versione snapshot non supportata');
      }
      for (const job of parsed.jobs) {
        this.jobs.set(job.id, structuredClone(job));
        this.byIdempotencyKey.set(job.idempotencyKey, job.id);
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }

  get(id: string): GarmentJobRecord | null {
    const job = this.jobs.get(id);
    return job ? structuredClone(job) : null;
  }

  findByIdempotencyKey(key: string): GarmentJobRecord | null {
    const id = this.byIdempotencyKey.get(key);
    return id ? this.get(id) : null;
  }

  async create(job: GarmentJobRecord): Promise<void> {
    if (this.jobs.has(job.id) || this.byIdempotencyKey.has(job.idempotencyKey)) {
      throw new Error('job o idempotency key duplicati');
    }
    this.jobs.set(job.id, structuredClone(job));
    this.byIdempotencyKey.set(job.idempotencyKey, job.id);
    await this.persist();
  }

  async update(
    id: string,
    mutate: (current: GarmentJobRecord) => GarmentJobRecord,
  ): Promise<GarmentJobRecord> {
    const current = this.jobs.get(id);
    if (!current) throw new Error(`job ${id} inesistente`);
    const updated = mutate(structuredClone(current));
    if (updated.id !== id || updated.idempotencyKey !== current.idempotencyKey) {
      throw new Error('id e idempotency key sono immutabili');
    }
    this.jobs.set(id, structuredClone(updated));
    await this.persist();
    return structuredClone(updated);
  }

  private async persist(): Promise<void> {
    const run = async () => {
      const snapshot: RepositorySnapshot = {
        version: 1,
        jobs: [...this.jobs.values()],
      };
      const temporaryPath = `${this.snapshotPath}.tmp`;
      await writeFile(temporaryPath, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
      await rename(temporaryPath, this.snapshotPath);
    };
    this.writeChain = this.writeChain.then(run, run);
    await this.writeChain;
  }
}
