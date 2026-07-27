import type { WardrobeSlot } from '@/domain/types';
import type { ScanRequest } from '@/services/garment';
import { createId } from '@/utils/id';

import {
  CLOTHING_CAPTURE_VIEWS,
  type CaptureDiagnostics,
  type CaptureQualityIssue,
  type CaptureQualityPolicy,
  type CapturedImageAsset,
  type ClothingCapturePhoto,
  type ClothingCaptureSession,
} from './types';

export const DEFAULT_CAPTURE_QUALITY_POLICY: CaptureQualityPolicy = {
  minWidth: 720,
  minHeight: 720,
  maxFileBytes: 20_000_000,
  supportedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
};

const OPTIONAL_VIEW_ORDER = ['back', 'left', 'right', 'detail'] as const;
const RECOMMENDED_MULTI_VIEW = ['back', 'left', 'right'] as const;
const SUPPORTED_URI = /^(?:(?:file|content|ph|https?):\/\/|blob:)/i;

export class CaptureQualityError extends Error {
  constructor(readonly diagnostics: CaptureDiagnostics) {
    super('La sessione foto non supera il quality gate locale');
    this.name = 'CaptureQualityError';
  }
}

export function createClothingCaptureSession(
  id = createId('capture_'),
  now = new Date().toISOString(),
): ClothingCaptureSession {
  return { id, photos: [], createdAt: now, updatedAt: now };
}

export function capturePhotoFromAsset(
  view: ClothingCapturePhoto['view'],
  asset: CapturedImageAsset,
): ClothingCapturePhoto {
  return {
    view,
    uri: asset.uri,
    width: asset.width,
    height: asset.height,
    ...(asset.fileSize != null ? { fileSize: asset.fileSize } : {}),
    ...(asset.mimeType ? { mimeType: asset.mimeType } : {}),
  };
}

/** Sostituisce la foto della stessa vista: lo stato non può accumulare doppioni. */
export function setCapturePhoto(
  session: ClothingCaptureSession,
  photo: ClothingCapturePhoto,
  now = new Date().toISOString(),
): ClothingCaptureSession {
  return {
    ...session,
    photos: [...session.photos.filter((item) => item.view !== photo.view), photo],
    updatedAt: now,
  };
}

export function removeCapturePhoto(
  session: ClothingCaptureSession,
  view: ClothingCapturePhoto['view'],
  now = new Date().toISOString(),
): ClothingCaptureSession {
  return {
    ...session,
    photos: session.photos.filter((photo) => photo.view !== view),
    updatedAt: now,
  };
}

export function validateClothingCapture(
  session: ClothingCaptureSession,
  policy: CaptureQualityPolicy = DEFAULT_CAPTURE_QUALITY_POLICY,
): CaptureDiagnostics {
  const errors: CaptureQualityIssue[] = [];
  const warnings: CaptureQualityIssue[] = [];
  const validPhotos: ClothingCapturePhoto[] = [];
  const seenViews = new Set<string>();
  const seenUris = new Map<string, ClothingCapturePhoto['view']>();

  for (const photo of session.photos) {
    if (!CLOTHING_CAPTURE_VIEWS.includes(photo.view)) {
      errors.push(issue('invalid_view', 'error', 'Vista foto non riconosciuta.', []));
      continue;
    }
    if (seenViews.has(photo.view)) {
      errors.push(issue('duplicate_view', 'error', `La vista ${photo.view} è presente più volte.`, [photo.view]));
    }
    seenViews.add(photo.view);

    const uri = photo.uri.trim();
    if (!uri || !SUPPORTED_URI.test(uri)) {
      errors.push(issue('invalid_uri', 'error', `URI non valido per la vista ${photo.view}.`, [photo.view]));
    } else {
      const canonicalUri = normalizePhotoUri(uri);
      const existingView = seenUris.get(canonicalUri);
      if (existingView) {
        errors.push(issue(
          'duplicate_photo',
          'error',
          'La stessa immagine è stata assegnata a viste diverse.',
          [existingView, photo.view],
        ));
      } else {
        seenUris.set(canonicalUri, photo.view);
      }
    }

    if (
      !Number.isInteger(photo.width) ||
      !Number.isInteger(photo.height) ||
      photo.width < policy.minWidth ||
      photo.height < policy.minHeight
    ) {
      errors.push(issue(
        'image_too_small',
        'error',
        `La vista ${photo.view} deve essere almeno ${policy.minWidth}×${policy.minHeight}px.`,
        [photo.view],
      ));
    }
    if (photo.fileSize != null && (!Number.isFinite(photo.fileSize) || photo.fileSize <= 0 || photo.fileSize > policy.maxFileBytes)) {
      errors.push(issue('file_too_large', 'error', `Dimensione file non valida per ${photo.view}.`, [photo.view]));
    }
    if (photo.mimeType && !policy.supportedMimeTypes.includes(photo.mimeType.toLowerCase())) {
      errors.push(issue('unsupported_mime_type', 'error', `Formato non supportato per ${photo.view}.`, [photo.view]));
    }
    validPhotos.push({ ...photo, uri });
  }

  if (!seenViews.has('front')) {
    errors.push(issue('front_required', 'error', 'La foto frontale è obbligatoria.', ['front']));
  }

  const completedViews = CLOTHING_CAPTURE_VIEWS.filter((view) => seenViews.has(view));
  const captureMode = completedViews.some((view) => view !== 'front')
    ? 'multi_view'
    : 'single_image_ai';
  const basePhotos = validPhotos.filter((photo) => photo.view !== 'detail');
  if (basePhotos.length > 1) {
    const orientations = new Set(basePhotos.map(imageOrientation));
    if (orientations.size > 1) {
      warnings.push(issue(
        'inconsistent_orientation',
        'warning',
        'Mantieni lo stesso orientamento tra fronte, retro e lati.',
        basePhotos.map((photo) => photo.view),
      ));
    }
  }
  if (captureMode === 'single_image_ai' && seenViews.has('front')) {
    warnings.push(issue(
      'single_view_only',
      'warning',
      'Una sola foto produce geometria generativa; aggiungi retro o lati per maggiore fedeltà.',
      ['front'],
    ));
  }

  const widths = validPhotos.map((photo) => photo.width).filter(Number.isFinite);
  const heights = validPhotos.map((photo) => photo.height).filter(Number.isFinite);
  return {
    valid: errors.length === 0,
    captureMode,
    photoCount: validPhotos.length,
    totalPixels: validPhotos.reduce((sum, photo) => sum + photo.width * photo.height, 0),
    minWidth: widths.length ? Math.min(...widths) : null,
    minHeight: heights.length ? Math.min(...heights) : null,
    completedViews,
    missingRecommendedViews: RECOMMENDED_MULTI_VIEW.filter((view) => !seenViews.has(view)),
    errors,
    warnings,
  };
}

export function buildClothingScanRequest(
  session: ClothingCaptureSession,
  garment: { name: string; slot: WardrobeSlot },
  policy: CaptureQualityPolicy = DEFAULT_CAPTURE_QUALITY_POLICY,
): ScanRequest {
  const diagnostics = validateClothingCapture(session, policy);
  if (!diagnostics.valid) throw new CaptureQualityError(diagnostics);

  const front = session.photos.find((photo) => photo.view === 'front');
  if (!front) throw new CaptureQualityError(diagnostics);
  const additionalPhotos = OPTIONAL_VIEW_ORDER.flatMap((view) => {
    const photo = session.photos.find((candidate) => candidate.view === view);
    return photo ? [{ uri: photo.uri.trim(), view }] : [];
  });

  return {
    photoUri: front.uri.trim(),
    name: garment.name.trim(),
    slot: garment.slot,
    captureMode: diagnostics.captureMode,
    ...(additionalPhotos.length ? { additionalPhotos } : {}),
  };
}

function normalizePhotoUri(uri: string): string {
  const withoutVolatileSuffix = uri.split(/[?#]/, 1)[0] ?? uri;
  return withoutVolatileSuffix.replace(/^([A-Z]+):\/\//, (match) => match.toLowerCase());
}

function imageOrientation(photo: ClothingCapturePhoto): 'portrait' | 'landscape' | 'square' {
  if (photo.width === photo.height) return 'square';
  return photo.width > photo.height ? 'landscape' : 'portrait';
}

function issue(
  code: CaptureQualityIssue['code'],
  severity: CaptureQualityIssue['severity'],
  message: string,
  views: CaptureQualityIssue['views'],
): CaptureQualityIssue {
  return { code, severity, message, views };
}
