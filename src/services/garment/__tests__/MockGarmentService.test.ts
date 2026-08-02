import { describe, expect, it } from '@jest/globals';

import { MockGarmentService } from '../MockGarmentService';

describe('MockGarmentService', () => {
  it('porta una scansione da processing a ready', async () => {
    const service = new MockGarmentService(0);
    const pending = await service.scan({
      photoUri: 'file://garment.jpg',
      name: 'Camicia',
      slot: 'top',
    });

    expect(pending).toMatchObject({ name: 'Camicia', slot: 'top', status: 'processing' });

    const ready = await service.poll(pending.id);
    expect(ready.status).toBe('ready');
    expect(ready.modelUri).toContain(pending.id);
    expect(ready.colors.length).toBeGreaterThan(0);
  });
});
