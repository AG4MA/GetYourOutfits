import { Image } from 'expo-image';

import { capturePhotoFromAsset } from './session';
import type { ClothingCapturePhoto } from './types';

/** Legge le dimensioni reali del file già elaborato, senza caricare asset binari in JS. */
export async function resolveCapturePhoto(
  view: ClothingCapturePhoto['view'],
  uri: string,
): Promise<ClothingCapturePhoto> {
  const image = await Image.loadAsync(uri);
  try {
    return capturePhotoFromAsset(view, {
      uri,
      width: Math.round(image.width * image.scale),
      height: Math.round(image.height * image.scale),
      ...(image.mediaType ? { mimeType: image.mediaType } : {}),
    });
  } finally {
    image.release();
  }
}
