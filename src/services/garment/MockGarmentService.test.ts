import { describe, expect, it } from '@jest/globals';

import { parseGarmentEnvelope } from './GarmentAssetContract';
import { MockGarmentService } from './MockGarmentService';

describe('MockGarmentService', () => {
  it('completa il flusso di scansione senza backend', async () => {
    const service = new MockGarmentService(0);
    const pending = await service.scan({
      photoUri: 'file:///maglia.jpg',
      name: 'Maglia test',
      slot: 'top',
    });

    expect(pending.status).toBe('processing');
    const ready = await service.poll(pending.id);
    expect(ready.status).toBe('ready');
    expect(ready).toMatchObject({
      id: pending.id,
      name: 'Maglia test',
      slot: 'top',
      photoUri: 'file:///maglia.jpg',
      createdAt: pending.createdAt,
    });
    expect(ready.modelUri).toContain(pending.id);
    expect(ready.colors.length).toBeGreaterThan(0);
    expect(() => parseGarmentEnvelope({ garment: ready })).not.toThrow();
  });

  it('mantiene processing prima della scadenza e segnala job sconosciuti', async () => {
    const service = new MockGarmentService(60_000);
    const pending = await service.scan({
      photoUri: 'file:///scarpe.jpg',
      name: 'Scarpe test',
      slot: 'shoes',
    });

    await expect(service.poll(pending.id)).resolves.toMatchObject({
      status: 'processing',
      modelUri: null,
      colors: [],
    });
    await expect(service.poll('inesistente')).rejects.toThrow('non trovato');
  });

  it('rispetta AbortSignal come il servizio remoto', async () => {
    const service = new MockGarmentService();
    const controller = new AbortController();
    controller.abort();

    await expect(
      service.scan(
        { photoUri: 'file:///x.jpg', name: 'X', slot: 'top' },
        { signal: controller.signal },
      ),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('riprende un job persistito dopo la ricreazione del service', async () => {
    const firstService = new MockGarmentService(0);
    const pending = await firstService.scan({
      photoUri: 'file:///persistita.jpg',
      name: 'Persistita',
      slot: 'bottom',
    });
    const restartedService = new MockGarmentService(0);

    restartedService.resume(pending);

    await expect(restartedService.poll(pending.id)).resolves.toMatchObject({
      id: pending.id,
      name: pending.name,
      status: 'ready',
    });
  });
});
