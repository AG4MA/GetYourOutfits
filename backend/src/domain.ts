export const WARDROBE_SLOTS = ['hat', 'jacket', 'top', 'bottom', 'shoes'] as const;

export type WardrobeSlot = (typeof WARDROBE_SLOTS)[number];
export type CaptureMode = 'single_image_ai' | 'multi_view' | 'video_orbit';
export type ReconstructionProviderName = 'kiri' | 'tripo';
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
  /** Assente sugli artifact creati prima dell'introduzione del quality gate. */
  qualityGateVersion?: 1;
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
    | 'review_ready'
    | 'failed';
  progress: number;
  retryAfterMs: number | null;
  error: { code: string; message: string; retryable: boolean } | null;
  provider: ReconstructionProviderName;
  providerTaskId: string | null;
  providerState: ProviderState | null;
  media: StoredMedia[];
  sourcePhotoRelativePath: string;
  reconstructionArtifact: ReconstructionArtifact | null;
}

export interface ReconstructionProvider {
  readonly name: ReconstructionProviderName;
  readonly configured: boolean;
  submit(input: {
    video: StoredMedia | null;
    images: StoredMedia[];
    resolvePath(relativePath: string): string;
  }): Promise<{ providerTaskId: string }>;
  getStatus(providerTaskId: string): Promise<ProviderState>;
  downloadResult(
    providerTaskId: string,
    destinationPath: string,
  ): Promise<{ format: 'zip' | 'glb' }>;
}
