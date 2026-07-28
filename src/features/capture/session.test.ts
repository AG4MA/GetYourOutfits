import { describe, expect, it } from '@jest/globals';

import {
  buildClothingScanRequest,
  capturePhotoFromAsset,
  CaptureQualityError,
  createClothingCaptureSession,
  setCaptureVideo,
  setCapturePhoto,
  validateClothingCapture,
} from './session';
import type { ClothingCapturePhoto, ClothingCaptureSession } from './types';

const NOW = '2026-07-27T10:00:00.000Z';

function photo(
  view: ClothingCapturePhoto['view'],
  overrides: Partial<ClothingCapturePhoto> = {},
): ClothingCapturePhoto {
  return {
    view,
    uri: `file:///capture/${view}.jpg`,
    width: 2048,
    height: 2732,
    fileSize: 2_000_000,
    mimeType: 'image/jpeg',
    ...overrides,
  };
}

function session(photos: ClothingCapturePhoto[]): ClothingCaptureSession {
  return { id: 'capture_test', photos, sourceVideo: null, createdAt: NOW, updatedAt: NOW };
}

describe('clothing capture session', () => {
  it('richiede la vista frontale', () => {
    const diagnostics = validateClothingCapture(session([photo('back')]));

    expect(diagnostics.valid).toBe(false);
    expect(diagnostics.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: 'front_required' })]),
    );
  });

  it('in modalità foto richiede fronte e retro', () => {
    const diagnostics = validateClothingCapture(session([photo('front')]));

    expect(diagnostics.valid).toBe(false);
    expect(diagnostics.captureMode).toBe('single_image_ai');
    expect(diagnostics.errors).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: 'back_required' })]),
    );
    expect(diagnostics.missingRecommendedViews).toEqual(['back']);
  });

  it('accetta la coppia fronte e retro senza richiedere fotografie laterali', () => {
    const diagnostics = validateClothingCapture(session([photo('front'), photo('back')]));

    expect(diagnostics).toMatchObject({
      valid: true,
      captureMode: 'multi_view',
      completedViews: ['front', 'back'],
      missingRecommendedViews: [],
      errors: [],
    });
  });

  it('blocca immagini piccole, URI duplicati e viste duplicate', () => {
    const diagnostics = validateClothingCapture(session([
      photo('front'),
      photo('back', { uri: 'file:///capture/front.jpg?copy=1' }),
      photo('back', { uri: 'file:///capture/second.jpg', width: 640 }),
    ]));

    expect(diagnostics.valid).toBe(false);
    expect(diagnostics.errors.map((error) => error.code)).toEqual(
      expect.arrayContaining(['duplicate_photo', 'duplicate_view', 'image_too_small']),
    );
  });

  it('costruisce uno ScanRequest multi_view con fronte e retro', () => {
    const capture = session([photo('front'), photo('back')]);

    expect(buildClothingScanRequest(capture, { name: ' Giacca ', slot: 'jacket' })).toEqual({
      clientRequestId: `capture_test:${NOW}`,
      photoUri: 'file:///capture/front.jpg',
      name: 'Giacca',
      slot: 'jacket',
      captureMode: 'multi_view',
      additionalPhotos: [
        { uri: 'file:///capture/back.jpg', view: 'back' },
      ],
    });
  });

  it('conserva il video originale nel request e usa il poster come front', () => {
    const withPoster = session([photo('front', { uri: 'file:///capture/poster.jpg' })]);
    const withVideo = setCaptureVideo(withPoster, {
      uri: 'file:///capture/orbit.mp4',
      posterUri: 'file:///capture/poster.jpg',
      width: 1920,
      height: 1080,
      durationMs: 8_000,
      mimeType: 'video/mp4',
    }, NOW);

    expect(validateClothingCapture(withVideo)).toMatchObject({
      valid: true,
      captureMode: 'video_orbit',
    });
    expect(buildClothingScanRequest(withVideo)).toEqual({
      clientRequestId: `capture_test:${NOW}`,
      photoUri: 'file:///capture/poster.jpg',
      sourceVideoUri: 'file:///capture/orbit.mp4',
      sourceVideoMimeType: 'video/mp4',
      captureMode: 'video_orbit',
    });
  });

  it('rifiuta un video 4K prima di inviarlo al provider 1080p', () => {
    const withPoster = session([photo('front', { uri: 'file:///capture/poster.jpg' })]);
    const withVideo = setCaptureVideo(withPoster, {
      uri: 'file:///capture/orbit-4k.mp4',
      posterUri: 'file:///capture/poster.jpg',
      width: 3840,
      height: 2160,
      durationMs: 8_000,
      mimeType: 'video/mp4',
    }, NOW);

    expect(validateClothingCapture(withVideo)).toMatchObject({
      valid: false,
      errors: [expect.objectContaining({ code: 'video_resolution_too_large' })],
    });
    expect(() => buildClothingScanRequest(withVideo)).toThrow(CaptureQualityError);
  });

  it('non costruisce richieste quando il quality gate fallisce', () => {
    const invalid = session([photo('front', { uri: 'relative/image.jpg' })]);

    expect(() =>
      buildClothingScanRequest(invalid, { name: 'Top', slot: 'top' }),
    ).toThrow(CaptureQualityError);
  });

  it('upsert della stessa vista sostituisce la foto e conserva la sessione', () => {
    const initial = createClothingCaptureSession('capture_fixed', NOW);
    const withFront = setCapturePhoto(initial, photo('front'), NOW);
    const replaced = setCapturePhoto(
      withFront,
      photo('front', { uri: 'file:///capture/front-new.jpg' }),
      '2026-07-27T10:01:00.000Z',
    );

    expect(replaced.id).toBe(initial.id);
    expect(replaced.photos).toHaveLength(1);
    expect(replaced.photos[0]?.uri).toContain('front-new.jpg');
    expect(replaced.updatedAt).toBe('2026-07-27T10:01:00.000Z');
  });

  it('adatta un asset ImagePicker e accetta blob URI web', () => {
    const front = capturePhotoFromAsset('front', {
      uri: 'blob:http://localhost/photo-id',
      width: 1600,
      height: 1200,
      mimeType: 'image/jpeg',
    });

    expect(validateClothingCapture(session([front, photo('back')])).valid).toBe(true);
    expect(front).toEqual(expect.objectContaining({ view: 'front', width: 1600 }));
  });
});
