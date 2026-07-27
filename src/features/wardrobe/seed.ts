import type { Garment } from '@/domain/types';

/** Un'installazione nuova parte vuota: nessun proxy viene spacciato per un capo. */
export function buildSeedWardrobe(): Garment[] {
  return [];
}
