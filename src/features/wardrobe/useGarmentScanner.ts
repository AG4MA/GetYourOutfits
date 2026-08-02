import { useCallback, useEffect, useRef } from 'react';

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
  const activeIds = useRef(new Set<string>());
  const disposed = useRef(false);

  const pollUntilSettled = useCallback(
    (garmentId: string) => {
      if (disposed.current) return;
      if (activeIds.current.has(garmentId)) return;
      activeIds.current.add(garmentId);
      let polls = 0;

      const finish = () => activeIds.current.delete(garmentId);
      const tick = async () => {
        polls += 1;
        try {
          const updated = await garmentService.poll(garmentId);
          if (disposed.current) {
            finish();
            return;
          }
          if (updated.status === 'ready') {
            patchGarment(garmentId, {
              status: 'ready',
              modelUri: updated.modelUri,
              colors: updated.colors,
            });
            finish();
            return;
          }
          if (updated.status === 'failed' || polls >= MAX_POLLS) {
            patchGarment(garmentId, { status: 'failed' });
            finish();
            return;
          }
        } catch {
          if (disposed.current) {
            finish();
            return;
          }
          if (polls >= MAX_POLLS) {
            patchGarment(garmentId, { status: 'failed' });
            finish();
            return;
          }
        }
        if (!disposed.current) {
          timers.current.push(setTimeout(tick, POLL_INTERVAL_MS));
        }
      };

      timers.current.push(setTimeout(tick, POLL_INTERVAL_MS));
    },
    [patchGarment],
  );

  useEffect(() => {
    disposed.current = false;
    const activeGarments = activeIds.current;
    useAppStore
      .getState()
      .garments.filter((garment) => garment.status === 'processing')
      .forEach((garment) => pollUntilSettled(garment.id));

    return () => {
      disposed.current = true;
      timers.current.forEach(clearTimeout);
      timers.current = [];
      activeGarments.clear();
    };
  }, [pollUntilSettled]);

  const scan = useCallback(
    async (input: { photoUri: string; name: string; slot: WardrobeSlot }) => {
      const pending = await garmentService.scan(input);
      addGarment(pending);
      pollUntilSettled(pending.id);
      return pending;
    },
    [addGarment, pollUntilSettled],
  );

  return { scan };
}
