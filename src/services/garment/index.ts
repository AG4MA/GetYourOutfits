import { env } from '@/config/env';

import type { GarmentService } from './GarmentService';
import { MockGarmentService } from './MockGarmentService';
import { RemoteGarmentService } from './RemoteGarmentService';

/**
 * Factory: sceglie l'implementazione in base alla config. Il resto dell'app
 * importa solo `garmentService` e ignora quale backend c'è dietro.
 */
export const garmentService: GarmentService = env.useMockBackend
  ? new MockGarmentService()
  : new RemoteGarmentService();

export type {
  GarmentRequestOptions,
  GarmentService,
  ScanRequest,
  PendingGarment,
} from './GarmentService';
export {
  GARMENT_ASSET_CONTRACT_VERSION,
  GARMENT_ASSET_PROFILE,
  GARMENT_JOB_STAGES,
  GARMENT_LOD_LIMITS,
  GARMENT_GPU_JOB_POLICY,
  GARMENT_RIG_JOINTS,
  GARMENT_RIG_PROFILE,
  parseGarmentEnvelope,
} from './GarmentAssetContract';
export type {
  DigitalGarment,
  GarmentAdditionalPhoto,
  GarmentAssetManifest,
  GarmentCaptureMode,
  GarmentCaptureView,
  GarmentJobStage,
  GarmentProcessingJob,
  GarmentReconstructionArtifact,
} from './GarmentAssetContract';
