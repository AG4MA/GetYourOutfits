import { useCallback, useEffect, useMemo, useRef } from 'react';

import {
  garmentService,
  type DigitalGarment,
  type PendingGarment,
  type ScanRequest,
} from '@/services/garment';
import { ApiError } from '@/services/http';
import { useAppStore } from '@/store';

import { failedGarmentSnapshot } from './jobState';
import {
  hasJobPollingWindowElapsed,
  resolveNetworkRetryDelay,
  resolveServerPollDelay,
} from './pollingPolicy';

/**
 * Orchestrazione della scansione: conserva il capo in uno store draft
 * persistito mentre fa polling sul backend. Soltanto la conferma della review
 * lo promuove nell'armadio; i job ripartono dopo la reidratazione. Il grosso
 * del lavoro (foto -> 3D) avviene sul server.
 */
export function useGarmentScanner() {
  const garmentDrafts = useAppStore((s) => s.garmentDrafts);
  const upsertGarmentDraft = useAppStore((s) => s.upsertGarmentDraft);
  const updateGarmentDraft = useAppStore((s) => s.updateGarmentDraft);
  const removeGarmentDraft = useAppStore((s) => s.removeGarmentDraft);
  const processingIds = useAppStore((s) =>
    s.garmentDrafts
      .filter((draft) => draft.garment.status === 'processing')
      .map((draft) => draft.garment.id)
      .sort()
      .join('\u0000'),
  );
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const pollControllers = useRef(new Map<string, AbortController>());
  const scanControllers = useRef(new Set<AbortController>());
  const active = useRef(new Set<string>());
  const mounted = useRef(true);
  const jobs = useMemo(
    () =>
      Object.fromEntries(
        garmentDrafts.map((draft) => [draft.garment.id, draft.garment]),
      ) as Record<string, DigitalGarment>,
    [garmentDrafts],
  );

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
      const draft = useAppStore
        .getState()
        .garmentDrafts.find((item) => item.garment.id === garmentId);
      if (!draft || draft.garment.status !== 'processing') return;
      garmentService.resume?.(draft.garment as PendingGarment);
      active.current.add(garmentId);

      const pollingStartedAtMs = Date.now();
      let consecutiveErrors = 0;
      const updateLocalFailure = (
        message: string,
        code: 'internal_error' | 'worker_timeout' = 'internal_error',
      ) => {
        const current = useAppStore
          .getState()
          .garmentDrafts.find((item) => item.garment.id === garmentId)?.garment;
        if (current) {
          updateGarmentDraft(garmentId, failedGarmentSnapshot(current, message, code));
        }
      };
      const tick = async () => {
        if (!mounted.current) return;
        const controller = new AbortController();
        pollControllers.current.set(garmentId, controller);
        let nextDelay = resolveServerPollDelay(null);
        try {
          const updated = await garmentService.poll(garmentId, {
            signal: controller.signal,
          });
          if (!mounted.current) return;
          updateGarmentDraft(garmentId, updated);
          consecutiveErrors = 0;
          if (updated.status === 'ready') {
            stop(garmentId);
            return;
          }
          if (updated.status === 'failed') {
            stop(garmentId);
            return;
          }
          if (
            updated.job.stage === 'review_ready' &&
            updated.reconstructionArtifact !== null
          ) {
            // Il GLB grezzo ha superato il quality gate ed è pronto per la
            // review/retake. Non è ancora un wearable asset e non va ripollato.
            stop(garmentId);
            return;
          }
          if (
            hasJobPollingWindowElapsed(
              updated.job.createdAt,
              pollingStartedAtMs,
            )
          ) {
            updateLocalFailure(
              'Il servizio non ha completato il job entro un\'ora.',
              'worker_timeout',
            );
            stop(garmentId);
            return;
          }
          nextDelay = resolveServerPollDelay(updated.job.retryAfterMs);
        } catch (error) {
          if (!mounted.current || controller.signal.aborted) return;
          consecutiveErrors += 1;
          const permanentApiError = error instanceof ApiError && !error.retryable;
          if (permanentApiError) {
            updateLocalFailure(
              error instanceof Error ? error.message : 'Polling del job non riuscito.',
              'internal_error',
            );
            stop(garmentId);
            return;
          }
          // Gli errori di rete non trasformano mai un job GPU sano in failed.
          nextDelay = resolveNetworkRetryDelay(consecutiveErrors);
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
        setTimeout(
          tick,
          immediate ? 0 : resolveServerPollDelay(draft.garment.job.retryAfterMs),
        ),
      );
    },
    [stop, updateGarmentDraft],
  );

  const scan = useCallback(
    async (input: ScanRequest, replacementTargetId: string | null = null) => {
      const controller = new AbortController();
      scanControllers.current.add(controller);
      try {
        const pending = await garmentService.scan(input, {
          signal: controller.signal,
        });
        if (!mounted.current) throw new Error('Scanner non più attivo');
        // Resta una bozza persistita fino alla conferma della schermata review.
        // In questo modo Home, Studio e Armadio non possono usare un risultato
        // che l'utente non ha ancora nominato e approvato.
        upsertGarmentDraft({ garment: pending, replacementTargetId });
        startPolling(pending.id);
        return pending;
      } finally {
        scanControllers.current.delete(controller);
      }
    },
    [startPolling, upsertGarmentDraft],
  );

  const dismissJob = useCallback(
    (garmentId: string) => {
      stop(garmentId);
      removeGarmentDraft(garmentId);
    },
    [removeGarmentDraft, stop],
  );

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
