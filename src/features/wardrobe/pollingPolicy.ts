export const DEFAULT_POLL_DELAY_MS = 1_500;
export const MIN_SERVER_POLL_DELAY_MS = 750;
export const MAX_SERVER_POLL_DELAY_MS = 60_000;
export const MAX_JOB_POLLING_DURATION_MS = 60 * 60 * 1_000;
export const MAX_NETWORK_RETRY_DELAY_MS = 60_000;

/**
 * Rispetta il ritmo indicato dal worker senza consentire busy-loop o pause
 * tanto lunghe da rendere la review apparentemente bloccata.
 */
export function resolveServerPollDelay(retryAfterMs: number | null | undefined): number {
  if (typeof retryAfterMs !== 'number' || !Number.isFinite(retryAfterMs)) {
    return DEFAULT_POLL_DELAY_MS;
  }

  return Math.min(
    MAX_SERVER_POLL_DELAY_MS,
    Math.max(MIN_SERVER_POLL_DELAY_MS, Math.round(retryAfterMs)),
  );
}

/** Backoff per errori di trasporto; non cambia mai lo stato remoto del job. */
export function resolveNetworkRetryDelay(consecutiveErrors: number): number {
  const safeErrorCount = Math.max(1, Math.floor(consecutiveErrors));
  return Math.min(
    DEFAULT_POLL_DELAY_MS * 2 ** Math.min(safeErrorCount - 1, 16),
    MAX_NETWORK_RETRY_DELAY_MS,
  );
}

/**
 * La policy e' temporale, non basata sul numero di poll. Un job reidratato
 * mantiene la sua deadline originale; timestamp non validi ripartono dalla
 * sessione corrente per evitare falsi timeout dovuti a dati corrotti/clock skew.
 */
export function hasJobPollingWindowElapsed(
  jobCreatedAt: string | null | undefined,
  pollingStartedAtMs: number,
  nowMs = Date.now(),
): boolean {
  const safeSessionStart =
    Number.isFinite(pollingStartedAtMs) && pollingStartedAtMs <= nowMs
      ? pollingStartedAtMs
      : nowMs;
  const parsedCreatedAt = jobCreatedAt ? Date.parse(jobCreatedAt) : Number.NaN;
  const deadlineOrigin =
    Number.isFinite(parsedCreatedAt) && parsedCreatedAt <= nowMs
      ? parsedCreatedAt
      : safeSessionStart;

  return nowMs - deadlineOrigin >= MAX_JOB_POLLING_DURATION_MS;
}
