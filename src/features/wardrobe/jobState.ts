import type { DigitalGarment } from '@/services/garment';

type FailureCode = NonNullable<DigitalGarment['job']['error']>['code'];

/** Produce uno snapshot terminale coerente per store UI e modal. */
export function failedGarmentSnapshot(
  garment: DigitalGarment,
  message: string,
  code: FailureCode = 'internal_error',
): DigitalGarment {
  return {
    ...garment,
    status: 'failed',
    modelUri: null,
    asset: null,
    reconstructionArtifact: null,
    job: {
      ...garment.job,
      stage: 'failed',
      retryAfterMs: null,
      updatedAt: new Date().toISOString(),
      error: { code, message, retryable: true },
    },
  };
}
