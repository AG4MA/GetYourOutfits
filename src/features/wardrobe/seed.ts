import type { Garment } from '@/domain/types';
import { createId } from '@/utils/id';

/** Capi campione (colore al posto della foto) per un armadio già popolato. */
const SAMPLES: Omit<Garment, 'id' | 'createdAt'>[] = [
  { name: 'Maglia bianca', slot: 'top', status: 'ready', photoUri: '#F1F0EA', modelUri: 'mock://s1', colors: ['#F1F0EA'] },
  { name: 'Maglia blu', slot: 'top', status: 'ready', photoUri: '#2B3F8C', modelUri: 'mock://s2', colors: ['#2B3F8C'] },
  { name: 'Maglia bordeaux', slot: 'top', status: 'ready', photoUri: '#7A2F35', modelUri: 'mock://s3', colors: ['#7A2F35'] },
  { name: 'Jeans', slot: 'bottom', status: 'ready', photoUri: '#4A6B9E', modelUri: 'mock://s4', colors: ['#4A6B9E'] },
  { name: 'Pantaloni neri', slot: 'bottom', status: 'ready', photoUri: '#26262E', modelUri: 'mock://s5', colors: ['#26262E'] },
  { name: 'Sneakers bianche', slot: 'shoes', status: 'ready', photoUri: '#EDEDEA', modelUri: 'mock://s6', colors: ['#EDEDEA'] },
  { name: 'Giacca kaki', slot: 'jacket', status: 'ready', photoUri: '#5A6247', modelUri: 'mock://s7', colors: ['#5A6247'] },
  { name: 'Cappellino nero', slot: 'hat', status: 'ready', photoUri: '#22232B', modelUri: 'mock://s8', colors: ['#22232B'] },
];

export function buildSeedWardrobe(): Garment[] {
  const now = Date.now();
  return SAMPLES.map((s, i) => ({
    ...s,
    id: createId('seed_'),
    createdAt: new Date(now - i * 1000).toISOString(),
  }));
}
