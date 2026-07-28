import type { GarmentCaptureMode, GarmentCaptureView } from '@/services/garment';

export const CLOTHING_CAPTURE_VIEWS: readonly GarmentCaptureView[] = [
  'front',
  'back',
  'left',
  'right',
  'detail',
] as const;

/** Le sole viste richieste dal flusso fotografico esposto all'utente. */
export const CLOTHING_PHOTO_VIEWS = ['front', 'back'] as const satisfies readonly GarmentCaptureView[];

export type ClothingCaptureMethod = 'photos' | 'video';

export interface ClothingCapturePhoto {
  view: GarmentCaptureView;
  uri: string;
  width: number;
  height: number;
  fileSize?: number;
  mimeType?: string;
}

/**
 * Clip orbitale originale. Il poster viene conservato separatamente come foto
 * frontale per preview e quality gate: il backend riceve comunque il video.
 */
export interface ClothingCaptureVideo {
  uri: string;
  posterUri: string;
  width: number;
  height: number;
  durationMs: number;
  fileSize?: number;
  mimeType?: string;
}

/** Sottoinsieme strutturale di ImagePickerAsset, senza accoppiare il dominio a Expo. */
export interface CapturedImageAsset {
  uri: string;
  width: number;
  height: number;
  fileSize?: number;
  mimeType?: string;
}

export interface ClothingCaptureSession {
  id: string;
  photos: ClothingCapturePhoto[];
  sourceVideo: ClothingCaptureVideo | null;
  createdAt: string;
  updatedAt: string;
}

export interface CaptureQualityPolicy {
  minWidth: number;
  minHeight: number;
  maxFileBytes: number;
  supportedMimeTypes: readonly string[];
  supportedVideoMimeTypes: readonly string[];
  minVideoDurationMs: number;
  maxVideoDurationMs: number;
  maxVideoFileBytes: number;
  maxVideoLongEdge: number;
  maxVideoShortEdge: number;
}

export type CaptureIssueCode =
  | 'front_required'
  | 'back_required'
  | 'duplicate_view'
  | 'duplicate_photo'
  | 'invalid_view'
  | 'invalid_uri'
  | 'image_too_small'
  | 'file_too_large'
  | 'unsupported_mime_type'
  | 'video_too_short'
  | 'video_too_long'
  | 'video_too_large'
  | 'video_resolution_too_large'
  | 'inconsistent_orientation'
  | 'single_view_only';

export interface CaptureQualityIssue {
  code: CaptureIssueCode;
  severity: 'error' | 'warning';
  message: string;
  views: GarmentCaptureView[];
}

export interface CaptureDiagnostics {
  valid: boolean;
  captureMode: GarmentCaptureMode;
  photoCount: number;
  totalPixels: number;
  minWidth: number | null;
  minHeight: number | null;
  completedViews: GarmentCaptureView[];
  missingRecommendedViews: GarmentCaptureView[];
  errors: CaptureQualityIssue[];
  warnings: CaptureQualityIssue[];
}
