import { describe, expect, it } from '@jest/globals';

import { dateAtLocalNoon, isValidIsoDate } from './date';

describe('date utilities', () => {
  it('accetta soltanto date di calendario reali', () => {
    expect(isValidIsoDate('2028-02-29')).toBe(true);
    expect(isValidIsoDate('2027-02-29')).toBe(false);
    expect(isValidIsoDate('2026-13-01')).toBe(false);
    expect(isValidIsoDate('27-07-2026')).toBe(false);
  });

  it('crea la data a mezzogiorno nel fuso locale', () => {
    const date = dateAtLocalNoon('2026-07-27');
    expect(date?.getFullYear()).toBe(2026);
    expect(date?.getMonth()).toBe(6);
    expect(date?.getDate()).toBe(27);
    expect(date?.getHours()).toBe(12);
  });

  it('non converte input non validi', () => {
    expect(dateAtLocalNoon('2026-02-30')).toBeNull();
  });
});
