import { afterEach, describe, expect, it, jest } from '@jest/globals';

import { ApiError } from '@/services/http';

import { RemoteGarmentService } from './RemoteGarmentService';

const processingGarment = {
  id: 'g_remote',
  name: 'Giacca',
  slot: 'jacket',
  status: 'processing',
  photoUri: 'https://cdn.example/giacca.jpg',
  modelUri: null,
  colors: [],
  createdAt: '2026-07-27T10:00:00.000Z',
};

function response(payload: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: jest.fn<() => Promise<unknown>>().mockResolvedValue(payload),
  } as unknown as Response;
}

describe('RemoteGarmentService', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('esegue upload multipart con chiave idempotente', async () => {
    const fetchMock = jest
      .spyOn(global, 'fetch')
      .mockResolvedValue(response({ garment: processingGarment }, 202));

    const result = await new RemoteGarmentService().scan({
      photoUri: 'file:///cache/giacca.jpg',
      name: 'Giacca',
      slot: 'jacket',
    });

    expect(result).toEqual(processingGarment);
    const [, init] = fetchMock.mock.calls[0]!;
    expect(init?.method).toBe('POST');
    expect(init?.body).toBeInstanceOf(FormData);
    expect(init?.headers).toEqual(
      expect.objectContaining({ 'Idempotency-Key': expect.stringMatching(/^scan_/) }),
    );
  });

  it('valida poll, id e presenza del modello 3D', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      response({
        garment: {
          ...processingGarment,
          status: 'ready',
          modelUri: 'https://cdn.example/giacca.glb',
          colors: ['#112233'],
        },
      }),
    );

    await expect(new RemoteGarmentService().poll('g_remote')).resolves.toMatchObject({
      status: 'ready',
      modelUri: 'https://cdn.example/giacca.glb',
    });
  });

  it('rifiuta una risposta backend incompleta senza forzare processing', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue(
      response({ garment: { ...processingGarment, status: 'ready' } }, 202),
    );

    await expect(
      new RemoteGarmentService().scan({
        photoUri: 'file:///cache/giacca.jpg',
        name: 'Giacca',
        slot: 'jacket',
      }),
    ).rejects.toMatchObject({ code: 'contract' });
    expect(new ApiError('contract', 502, undefined, 'contract').retryable).toBe(false);
  });
});
