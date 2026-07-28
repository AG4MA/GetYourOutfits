import { describe, expect, it } from '@jest/globals';

import { targetPhotoWidth } from './photoResize';

describe('targetPhotoWidth', () => {
  it('mantiene una foto landscape sopra il quality gate', () => {
    expect(targetPhotoWidth(1920, 1080)).toBeNull();
    const width = targetPhotoWidth(4000, 1000);
    expect(width).toBe(2880);
    expect(Math.round(1000 * (width! / 4000))).toBe(720);
    expect(targetPhotoWidth(4032, 3024)).toBe(2048);
  });

  it('non ingrandisce immagini piccole o già nel budget', () => {
    expect(targetPhotoWidth(1024, 768)).toBeNull();
    expect(targetPhotoWidth(640, 480)).toBeNull();
    expect(targetPhotoWidth(Number.NaN, 1080)).toBeNull();
  });
});
