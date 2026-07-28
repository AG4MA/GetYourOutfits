export class BackendError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
    readonly code: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = 'BackendError';
  }
}

export class ProviderError extends BackendError {
  constructor(message: string, code = 'GPU_PROVIDER_ERROR', details?: unknown) {
    super(message, 502, code, details);
    this.name = 'ProviderError';
  }
}
