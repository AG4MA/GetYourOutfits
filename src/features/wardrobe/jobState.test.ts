import { describe, expect, it } from '@jest/globals';

import type { DigitalGarment } from '@/services/garment';

import { failedGarmentSnapshot } from './jobState';

const processing = {
  id: 'g_test',
  name: 'Analisi',
  slot: 'top',
  status: 'processing',
  photoUri: 'file:///poster.jpg',
  modelUri: null,
  colors: [],
  createdAt: '2026-07-27T10:00:00.000Z',
  job: {
    id: 'job_test',
    stage: 'reconstructing',
    progress: 0.4,
    attempt: 1,
    retryAfterMs: 1500,
    createdAt: '2026-07-27T10:00:00.000Z',
    updatedAt: '2026-07-27T10:00:00.000Z',
    error: null,
  },
  asset: null,
} satisfies DigitalGarment;

describe('failedGarmentSnapshot', () => {
  it('rende terminale anche un errore client/polling', () => {
    expect(failedGarmentSnapshot(processing, 'Timeout', 'worker_timeout')).toMatchObject({
      status: 'failed',
      modelUri: null,
      asset: null,
      job: {
        stage: 'failed',
        retryAfterMs: null,
        error: { code: 'worker_timeout', message: 'Timeout', retryable: true },
      },
    });
  });
});
