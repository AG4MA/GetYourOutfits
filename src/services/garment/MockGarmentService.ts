import type { Garment } from '@/domain/types';
import { createId } from '@/utils/id';

import type {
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
  /** Istante in cui ogni capo finto diventa 'ready'. */
  private readyAt = new Map<string, number>();
  private readonly processingMs: number;

  constructor(processingMs = 2500) {
    this.processingMs = processingMs;
  }

  async scan(req: ScanRequest): Promise<PendingGarment> {
    const id = createId('g_');
    this.readyAt.set(id, Date.now() + this.processingMs);
    return {
      id,
      name: req.name,
      slot: req.slot,
      status: 'processing',
      photoUri: req.photoUri,
      modelUri: null,
      colors: [],
      createdAt: new Date().toISOString(),
    };
  }

  async poll(garmentId: string): Promise<Garment> {
    const due = this.readyAt.get(garmentId) ?? 0;
    const ready = Date.now() >= due;
    const colors = FAKE_COLORS[Math.floor(Math.random() * FAKE_COLORS.length)]!;
    return {
      id: garmentId,
      // La UI riconcilia i campi noti; qui contano status/model/colors.
      name: '',
      slot: 'top',
      status: ready ? 'ready' : 'processing',
      photoUri: '',
      modelUri: ready ? `mock://model/${garmentId}.glb` : null,
      colors: ready ? colors : [],
      createdAt: new Date().toISOString(),
    };
  }
}
