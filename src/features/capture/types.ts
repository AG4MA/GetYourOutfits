import type { GarmentCaptureView } from '@/services/garment';

export const CLOTHING_CAPTURE_VIEWS: readonly GarmentCaptureView[] = [
  'front',
  'back',
  'left',
  'right',
  'detail',
] as const;

export interface ClothingCapturePhoto {
  view: GarmentCaptureView;
  uri: string;
  width: number;
  height: number;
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
  createdAt: string;
  updatedAt: string;
}

export interface CaptureQualityPolicy {
  minWidth: number;
  minHeight: number;
  maxFileBytes: number;
  supportedMimeTypes: readonly string[];
}

export type CaptureIssueCode =
  | 'front_required'
  | 'duplicate_view'
  | 'duplicate_photo'
  | 'invalid_view'
  | 'invalid_uri'
  | 'image_too_small'
  | 'file_too_large'
  | 'unsupported_mime_type'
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
  captureMode: 'single_image_ai' | 'multi_view';
  photoCount: number;
  totalPixels: number;
  minWidth: number | null;
  minHeight: number | null;
  completedViews: GarmentCaptureView[];
  missingRecommendedViews: GarmentCaptureView[];
  errors: CaptureQualityIssue[];
  warnings: CaptureQualityIssue[];
}
