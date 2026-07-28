import { env } from '@/config/env';

/** Errore di rete tipizzato, con status per gestire i casi in UI. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body?: unknown,
    readonly code: 'http' | 'network' | 'timeout' | 'aborted' | 'contract' = 'http',
  ) {
    super(message);
    this.name = 'ApiError';
  }

  /** Solo questi errori possono ragionevolmente risolversi riprovando. */
  get retryable(): boolean {
    if (this.code === 'aborted' || this.code === 'contract') return false;
    return (
      this.code === 'network' ||
      this.code === 'timeout' ||
      this.status === 408 ||
      this.status === 425 ||
      this.status === 429 ||
      this.status >= 500
    );
  }
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  /** Timeout in ms (default 30s). Le elaborazioni 3D sono lente: alza dove serve. */
  timeoutMs?: number;
}

interface MultipartRequestOptions {
  timeoutMs?: number;
  headers?: HeadersInit;
  signal?: AbortSignal;
}

/**
 * Client HTTP minimale e tipizzato costruito sopra fetch. Concentra qui
 * base URL, timeout, header e parsing degli errori: i services non li ripetono.
 */
export async function request<T>(
  path: string,
  { body, timeoutMs = 30_000, headers, ...init }: RequestOptions = {},
): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const abortFromCaller = () => controller.abort();
  if (init.signal?.aborted) controller.abort();
  else init.signal?.addEventListener('abort', abortFromCaller, { once: true });
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const res = await fetch(apiUrl(path), {
      ...init,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(body != null ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body != null ? JSON.stringify(body) : undefined,
    });

    const payload = await res.json().catch(() => undefined);
    if (!res.ok) {
      throw new ApiError(
        `Richiesta a ${path} fallita (${res.status})`,
        res.status,
        payload,
      );
    }
    return payload as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (controller.signal.aborted) {
      if (timedOut) throw new ApiError(`Timeout su ${path}`, 408, undefined, 'timeout');
      throw new ApiError(`Richiesta annullata su ${path}`, 0, undefined, 'aborted');
    }
    throw new ApiError(`Errore di rete su ${path}`, 0, err, 'network');
  } finally {
    clearTimeout(timer);
    init.signal?.removeEventListener('abort', abortFromCaller);
  }
}

/** Variante multipart: non imposta Content-Type, così fetch aggiunge il boundary. */
export async function requestMultipart<T>(
  path: string,
  body: FormData,
  {
    timeoutMs = 60_000,
    headers,
    signal,
  }: MultipartRequestOptions = {},
): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;
  const abortFromCaller = () => controller.abort();
  if (signal?.aborted) controller.abort();
  else signal?.addEventListener('abort', abortFromCaller, { once: true });
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const res = await fetch(apiUrl(path), {
      method: 'POST',
      signal: controller.signal,
      headers: { Accept: 'application/json', ...headers },
      body,
    });
    const payload = await res.json().catch(() => undefined);
    if (!res.ok) {
      throw new ApiError(
        `Richiesta a ${path} fallita (${res.status})`,
        res.status,
        payload,
      );
    }
    return payload as T;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (controller.signal.aborted) {
      if (timedOut) throw new ApiError(`Timeout su ${path}`, 408, undefined, 'timeout');
      throw new ApiError(`Richiesta annullata su ${path}`, 0, undefined, 'aborted');
    }
    throw new ApiError(`Errore di rete su ${path}`, 0, err, 'network');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abortFromCaller);
  }
}

function apiUrl(path: string): string {
  return `${env.apiBaseUrl.replace(/\/$/, '')}/${path.replace(/^\//, '')}`;
}
