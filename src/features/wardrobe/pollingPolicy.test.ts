import {
  DEFAULT_POLL_DELAY_MS,
  MAX_JOB_POLLING_DURATION_MS,
  MAX_NETWORK_RETRY_DELAY_MS,
  MAX_SERVER_POLL_DELAY_MS,
  MIN_SERVER_POLL_DELAY_MS,
  hasJobPollingWindowElapsed,
  resolveNetworkRetryDelay,
  resolveServerPollDelay,
} from './pollingPolicy';

describe('garment polling policy', () => {
  test('uses and clamps the server retryAfterMs hint', () => {
    expect(resolveServerPollDelay(null)).toBe(DEFAULT_POLL_DELAY_MS);
    expect(resolveServerPollDelay(undefined)).toBe(DEFAULT_POLL_DELAY_MS);
    expect(resolveServerPollDelay(0)).toBe(MIN_SERVER_POLL_DELAY_MS);
    expect(resolveServerPollDelay(8_000)).toBe(8_000);
    expect(resolveServerPollDelay(5 * 60_000)).toBe(MAX_SERVER_POLL_DELAY_MS);
  });

  test('backs off transport errors without exceeding the retry ceiling', () => {
    expect(resolveNetworkRetryDelay(1)).toBe(DEFAULT_POLL_DELAY_MS);
    expect(resolveNetworkRetryDelay(2)).toBe(DEFAULT_POLL_DELAY_MS * 2);
    expect(resolveNetworkRetryDelay(100)).toBe(MAX_NETWORK_RETRY_DELAY_MS);
  });

  test('allows a GPU job to remain processing for almost one hour', () => {
    const startedAt = Date.parse('2026-07-27T10:00:00.000Z');

    expect(
      hasJobPollingWindowElapsed(
        '2026-07-27T10:00:00.000Z',
        startedAt,
        startedAt + MAX_JOB_POLLING_DURATION_MS - 1,
      ),
    ).toBe(false);
    expect(
      hasJobPollingWindowElapsed(
        '2026-07-27T10:00:00.000Z',
        startedAt,
        startedAt + MAX_JOB_POLLING_DURATION_MS,
      ),
    ).toBe(true);
  });

  test('falls back to the local session for invalid or future timestamps', () => {
    const startedAt = Date.parse('2026-07-27T10:00:00.000Z');

    expect(
      hasJobPollingWindowElapsed(
        'invalid',
        startedAt,
        startedAt + MAX_JOB_POLLING_DURATION_MS - 1,
      ),
    ).toBe(false);
    expect(
      hasJobPollingWindowElapsed(
        '2026-07-28T10:00:00.000Z',
        startedAt,
        startedAt + MAX_JOB_POLLING_DURATION_MS,
      ),
    ).toBe(true);
  });
});
