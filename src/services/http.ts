import { env } from '@/config/env';

/** Errore di rete tipizzato, con status per gestire i casi in UI. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  /** Corpo multipart. Il Content-Type viene impostato da fetch con il boundary. */
  formData?: FormData;
  /** Timeout in ms (default 30s). Le elaborazioni 3D sono lente: alza dove serve. */
  timeoutMs?: number;
}

/**
 * Client HTTP minimale e tipizzato costruito sopra fetch. Concentra qui
 * base URL, timeout, header e parsing degli errori: i services non li ripetono.
 */
export async function request<T>(
  path: string,
  { body, formData, timeoutMs = 30_000, headers, ...init }: RequestOptions = {},
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${env.apiBaseUrl}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(body != null && formData == null ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: formData ?? (body != null ? JSON.stringify(body) : undefined),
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
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ApiError(`Timeout su ${path}`, 408);
    }
    throw new ApiError(`Errore di rete su ${path}`, 0, err);
  } finally {
    clearTimeout(timer);
  }
}
