import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { request } from '../http';

jest.mock('@/config/env', () => ({
  env: { apiBaseUrl: 'https://api.test', useMockBackend: true },
}));

const originalFetch = global.fetch;

afterEach(() => {
  global.fetch = originalFetch;
  jest.restoreAllMocks();
});

describe('request', () => {
  it('serializza il JSON e aggiunge gli header corretti', async () => {
    const fetchMock = jest.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => ({
      ok: true,
      status: 200,
      json: async () => ({ ok: true }),
    } as Response));
    global.fetch = fetchMock as typeof fetch;

    await request('/test', { method: 'POST', body: { name: 'Camicia' } });

    const [, init] = fetchMock.mock.calls[0]!;
    expect(init?.body).toBe('{"name":"Camicia"}');
    expect(init?.headers).toMatchObject({ 'Content-Type': 'application/json' });
  });

  it('invia FormData senza forzare il Content-Type', async () => {
    const fetchMock = jest.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => ({
      ok: true,
      status: 200,
      json: async () => ({ ok: true }),
    } as Response));
    global.fetch = fetchMock as typeof fetch;
    const formData = new FormData();
    formData.append('name', 'Camicia');

    await request('/upload', { method: 'POST', formData });

    const [, init] = fetchMock.mock.calls[0]!;
    expect(init?.body).toBe(formData);
    expect(init?.headers).not.toHaveProperty('Content-Type');
  });

  it('espone status e payload degli errori API', async () => {
    global.fetch = jest.fn(async () => ({
      ok: false,
      status: 422,
      json: async () => ({ error: 'invalid' }),
    } as Response)) as typeof fetch;

    await expect(request('/invalid')).rejects.toEqual(
      expect.objectContaining({ status: 422, body: { error: 'invalid' } }),
    );
  });
});
