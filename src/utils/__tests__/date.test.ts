import { describe, expect, it } from '@jest/globals';

import { isValidIsoDate } from '../date';

describe('isValidIsoDate', () => {
  it.each(['2026-08-02', '2024-02-29', '2000-01-01'])(
    'accetta la data valida %s',
    (value) => expect(isValidIsoDate(value)).toBe(true),
  );

  it.each(['', '02-08-2026', '2026-2-02', '2026-13-01', '2026-04-31', '2025-02-29'])(
    'rifiuta la data non valida %s',
    (value) => expect(isValidIsoDate(value)).toBe(false),
  );
});
