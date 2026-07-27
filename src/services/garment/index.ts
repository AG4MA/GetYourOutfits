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
