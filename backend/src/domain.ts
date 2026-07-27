export const WARDROBE_SLOTS = ['hat', 'jacket', 'top', 'bottom', 'shoes'] as const;

export type WardrobeSlot = (typeof WARDROBE_SLOTS)[number];
export type CaptureMode = 'single_image_ai' | 'multi_view' | 'video_orbit';
export type ProviderState =
  | 'queued'
  | 'uploading'
  | 'processing'
  | 'succeeded'
  | 'failed'
  | 'expired';

export interface StoredMedia {
  field: string;
  fileName: string;
  mimeType: string;
  relativePath: string;
  byteLength: number;
}

export interface ReconstructionArtifact {
  kind: 'reconstruction-review';
  uri: string;
  mimeType: 'model/gltf-binary';
  byteLength: number;
  sha256: string;
  textureUris: string[];
  nativeSafe: true;
  wearable: false;
}

export interface GarmentJobRecord {
  id: string;
  idempotencyKey: string;
  createdAt: string;
  updatedAt: string;
  nameHint: string | null;
  slotHint: WardrobeSlot | null;
  captureMode: CaptureMode;
  status: 'processing' | 'failed';
  stage:
    | 'queued'
    | 'preprocessing'
    | 'reconstructing'
    | 'retopologizing'
    | 'failed';
  progress: number;
  retryAfterMs: number | null;
  error: { code: string; message: string; retryable: boolean } | null;
  provider: 'kiri';
  providerTaskId: string | null;
  providerState: ProviderState | null;
  media: StoredMedia[];
  sourcePhotoRelativePath: string;
  reconstructionArtifact: ReconstructionArtifact | null;
}

export interface ReconstructionProvider {
  readonly name: 'kiri';
  readonly configured: boolean;
  submit(input: {
    video: StoredMedia | null;
    images: StoredMedia[];
    resolvePath(relativePath: string): string;
  }): Promise<{ providerTaskId: string }>;
  getStatus(providerTaskId: string): Promise<ProviderState>;
  downloadResult(providerTaskId: string, destinationZipPath: string): Promise<void>;
}
