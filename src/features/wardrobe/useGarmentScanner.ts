import { useCallback, useEffect, useRef, useState } from 'react';

import {
  garmentService,
  type DigitalGarment,
  type PendingGarment,
  type ScanRequest,
} from '@/services/garment';
import { ApiError } from '@/services/http';
import { useAppStore } from '@/store';

import { failedGarmentSnapshot } from './jobState';

const POLL_INTERVAL_MS = 1500;
const MAX_POLLS = 240; // fino a ~6 minuti per job GPU lenti
const MAX_CONSECUTIVE_ERRORS = 5;
const MAX_RETRY_DELAY_MS = 15_000;

/**
 * Orchestrazione della scansione: inserisce subito il capo in armadio come
 * 'processing' (UI ottimistica), poi fa polling sul backend finché non è
 * 'ready' o 'failed', aggiornando lo store. Il grosso del lavoro (foto -> 3D)
 * avviene sul server; qui gestiamo solo stato e attesa.
 */
export function useGarmentScanner() {
  const addGarment = useAppStore((s) => s.addGarment);
  const patchGarment = useAppStore((s) => s.patchGarment);
  const processingIds = useAppStore((s) =>
    s.garments
      .filter((garment) => garment.status === 'processing')
      .map((garment) => garment.id)
      .sort()
      .join('\u0000'),
  );
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const pollControllers = useRef(new Map<string, AbortController>());
  const scanControllers = useRef(new Set<AbortController>());
  const active = useRef(new Set<string>());
  const mounted = useRef(true);
  /** Snapshot ricco del job per processing/reveal; lo store resta domain-only. */
  const [jobs, setJobs] = useState<Record<string, DigitalGarment>>({});

  const stop = useCallback((id: string) => {
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    pollControllers.current.get(id)?.abort();
    timers.current.delete(id);
    pollControllers.current.delete(id);
    active.current.delete(id);
  }, []);

  const startPolling = useCallback(
    (garmentId: string, immediate = false) => {
      if (active.current.has(garmentId)) return;
      const persisted = useAppStore
        .getState()
        .garments.find((garment) => garment.id === garmentId);
      if (persisted?.status === 'processing') {
        garmentService.resume?.(persisted as PendingGarment);
      }
      active.current.add(garmentId);

      let polls = 0;
      let consecutiveErrors = 0;
      const updateLocalFailure = (
        message: string,
        code: 'internal_error' | 'worker_timeout' = 'internal_error',
      ) => {
        setJobs((current) => {
          const existing = current[garmentId];
          return existing
            ? { ...current, [garmentId]: failedGarmentSnapshot(existing, message, code) }
            : current;
        });
      };
      const tick = async () => {
        if (!mounted.current) return;
        polls += 1;
        const controller = new AbortController();
        pollControllers.current.set(garmentId, controller);
        let nextDelay = POLL_INTERVAL_MS;
        try {
          const updated = await garmentService.poll(garmentId, {
            signal: controller.signal,
          });
          if (!mounted.current) return;
          setJobs((current) => ({ ...current, [garmentId]: updated }));
          consecutiveErrors = 0;
          if (updated.status === 'ready') {
            patchGarment(garmentId, {
              status: 'ready',
              name: updated.name,
              slot: updated.slot,
              modelUri: updated.modelUri,
              colors: updated.colors,
              ...(updated.tags ? { tags: updated.tags } : {}),
            });
            stop(garmentId);
            return;
          }
          if (updated.status === 'failed' || polls >= MAX_POLLS) {
            if (updated.status !== 'failed') {
              updateLocalFailure(
                'Il servizio non ha completato il job entro il tempo massimo.',
                'worker_timeout',
              );
            }
            patchGarment(garmentId, { status: 'failed' });
            stop(garmentId);
            return;
          }
        } catch (error) {
          if (!mounted.current || controller.signal.aborted) return;
          consecutiveErrors += 1;
          const permanentApiError = error instanceof ApiError && !error.retryable;
          if (permanentApiError || consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
            updateLocalFailure(
              error instanceof Error ? error.message : 'Polling del job non riuscito.',
              permanentApiError ? 'internal_error' : 'worker_timeout',
            );
            patchGarment(garmentId, { status: 'failed' });
            stop(garmentId);
            return;
          }
          // Backoff sui soli errori di rete; un job sano resta sul ritmo normale.
          nextDelay = Math.min(
            POLL_INTERVAL_MS * 2 ** (consecutiveErrors - 1),
            MAX_RETRY_DELAY_MS,
          );
        } finally {
          if (pollControllers.current.get(garmentId) === controller) {
            pollControllers.current.delete(garmentId);
          }
        }

        if (mounted.current && active.current.has(garmentId)) {
          timers.current.set(garmentId, setTimeout(tick, nextDelay));
        }
      };

      timers.current.set(
        garmentId,
        setTimeout(tick, immediate ? 0 : POLL_INTERVAL_MS),
      );
    },
    [patchGarment, stop],
  );

  const scan = useCallback(
    async (input: ScanRequest) => {
      const controller = new AbortController();
      scanControllers.current.add(controller);
      try {
        const pending = await garmentService.scan(input, {
          signal: controller.signal,
        });
        if (!mounted.current) throw new Error('Scanner non più attivo');
        addGarment(pending);
        setJobs((current) => ({ ...current, [pending.id]: pending }));
        startPolling(pending.id);
        return pending;
      } finally {
        scanControllers.current.delete(controller);
      }
    },
    [addGarment, startPolling],
  );

  const dismissJob = useCallback((garmentId: string) => {
    setJobs((current) => {
      const { [garmentId]: _removed, ...rest } = current;
      return rest;
    });
  }, []);

  useEffect(() => {
    const currentTimers = timers.current;
    const currentPollControllers = pollControllers.current;
    const currentScanControllers = scanControllers.current;
    const currentActive = active.current;
    mounted.current = true;

    return () => {
      mounted.current = false;
      currentTimers.forEach(clearTimeout);
      currentPollControllers.forEach((controller) => controller.abort());
      currentScanControllers.forEach((controller) => controller.abort());
      currentTimers.clear();
      currentPollControllers.clear();
      currentScanControllers.clear();
      currentActive.clear();
    };
  }, []);

  // Reagisce anche all'hydration asincrona: i job persistiti ripartono davvero.
  useEffect(() => {
    const desiredIds = new Set(processingIds ? processingIds.split('\u0000') : []);
    active.current.forEach((id) => {
      if (!desiredIds.has(id)) stop(id);
    });
    desiredIds.forEach((id) => startPolling(id, true));
  }, [processingIds, startPolling, stop]);

  return { scan, jobs, dismissJob };
}
