import { useCallback, useRef } from 'react';

import type { WardrobeSlot } from '@/domain/types';
import { garmentService } from '@/services/garment';
import { useAppStore } from '@/store';

const POLL_INTERVAL_MS = 1500;
const MAX_POLLS = 40; // ~60s

/**
 * Orchestrazione della scansione: inserisce subito il capo in armadio come
 * 'processing' (UI ottimistica), poi fa polling sul backend finché non è
 * 'ready' o 'failed', aggiornando lo store. Il grosso del lavoro (foto -> 3D)
 * avviene sul server; qui gestiamo solo stato e attesa.
 */
export function useGarmentScanner() {
  const addGarment = useAppStore((s) => s.addGarment);
  const patchGarment = useAppStore((s) => s.patchGarment);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const scan = useCallback(
    async (input: { photoUri: string; name: string; slot: WardrobeSlot }) => {
      const pending = await garmentService.scan(input);
      addGarment(pending);

      let polls = 0;
      const tick = async () => {
        polls += 1;
        try {
          const updated = await garmentService.poll(pending.id);
          if (updated.status === 'ready') {
            patchGarment(pending.id, {
              status: 'ready',
              modelUri: updated.modelUri,
              colors: updated.colors,
            });
            return;
          }
          if (updated.status === 'failed' || polls >= MAX_POLLS) {
            patchGarment(pending.id, { status: 'failed' });
            return;
          }
        } catch {
          if (polls >= MAX_POLLS) {
            patchGarment(pending.id, { status: 'failed' });
            return;
          }
        }
        timers.current.push(setTimeout(tick, POLL_INTERVAL_MS));
      };

      timers.current.push(setTimeout(tick, POLL_INTERVAL_MS));
      return pending;
    },
    [addGarment, patchGarment],
  );

  return { scan };
}
