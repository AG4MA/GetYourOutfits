import type { Garment } from '@/domain/types';
import { createId } from '@/utils/id';

import type {
  GarmentRequestOptions,
  GarmentService,
  PendingGarment,
  ScanRequest,
} from './GarmentService';

/** Palette plausibile per simulare l'estrazione colori dalla foto. */
const FAKE_COLORS = [
  ['#2B3F8C', '#1C1D26'],
  ['#7A2F35', '#E8E4D8'],
  ['#5A6247', '#2E2A22'],
  ['#F1F0EA', '#B8BCC6'],
  ['#26262E', '#4A4A55'],
];

/**
 * Backend finto: nessuna rete, nessuna GPU. Simula un'elaborazione asincrona
 * (una foto diventa "pronta" dopo qualche secondo) così l'intero flusso
 * dell'app — scan, attesa, capo pronto — è testabile e demo-abile offline.
 */
export class MockGarmentService implements GarmentService {
  /** Job completi, non solo scadenze: il mock rispetta lo stesso contratto del server. */
  private jobs = new Map<
    string,
    { garment: PendingGarment; readyAt: number; colors: string[] }
  >();
  private readonly processingMs: number;

  constructor(processingMs = 2500) {
    this.processingMs = processingMs;
  }

  resume(garment: PendingGarment): void {
    if (this.jobs.has(garment.id)) return;
    this.jobs.set(garment.id, {
      garment: { ...garment },
      readyAt: Date.now() + this.processingMs,
      colors: paletteFor(garment.id),
    });
  }

  async scan(
    req: ScanRequest,
    options?: GarmentRequestOptions,
  ): Promise<PendingGarment> {
    throwIfAborted(options?.signal);
    const id = createId('g_');
    const garment: PendingGarment = {
      id,
      name: req.name,
      slot: req.slot,
      status: 'processing',
      photoUri: req.photoUri,
      modelUri: null,
      colors: [],
      createdAt: new Date().toISOString(),
    };
    // Scelta deterministica: test, screenshot e demo non cambiano a ogni poll.
    this.jobs.set(id, {
      garment,
      readyAt: Date.now() + this.processingMs,
      colors: paletteFor(id),
    });
    return { ...garment };
  }

  async poll(
    garmentId: string,
    options?: GarmentRequestOptions,
  ): Promise<Garment> {
    throwIfAborted(options?.signal);
    const job = this.jobs.get(garmentId);
    if (!job) {
      throw new Error(`Mock garment job non trovato: ${garmentId}`);
    }

    const ready = Date.now() >= job.readyAt;
    return {
      ...job.garment,
      status: ready ? 'ready' : 'processing',
      modelUri: ready ? `mock://model/${garmentId}.glb` : null,
      colors: ready ? [...job.colors] : [],
    };
  }
}

function hash(value: string): number {
  let result = 0;
  for (let index = 0; index < value.length; index += 1) {
    result = (result * 31 + value.charCodeAt(index)) >>> 0;
  }
  return result;
}

function paletteFor(id: string): string[] {
  return [...FAKE_COLORS[hash(id) % FAKE_COLORS.length]!];
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    const error = new Error('Operazione annullata');
    error.name = 'AbortError';
    throw error;
  }
}
