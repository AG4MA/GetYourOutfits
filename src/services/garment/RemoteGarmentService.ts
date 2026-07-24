import type { Garment } from '@/domain/types';
import { request } from '@/services/http';

import type {
  GarmentService,
  PendingGarment,
  ScanRequest,
} from './GarmentService';

/**
 * Implementazione reale: parla con il backend GPU che esegue la ricostruzione
 * 3D del capo (e/o il try-on). Qui NON c'è computazione pesante — il telefono
 * carica la foto e fa polling; tutto il carico sta sul server.
 *
 * Endpoint attesi (da implementare backend-side):
 *   POST /v1/garments/scan   multipart: photo, name, slot  -> { garment }
 *   GET  /v1/garments/:id                                    -> { garment }
 */
export class RemoteGarmentService implements GarmentService {
  async scan(req: ScanRequest): Promise<PendingGarment> {
    const form = new FormData();
    form.append('name', req.name);
    form.append('slot', req.slot);
    form.append('photo', {
      uri: req.photoUri,
      name: 'garment.jpg',
      type: 'image/jpeg',
    } as unknown as Blob);

    const { garment } = await request<{ garment: Garment }>(
      '/v1/garments/scan',
      {
        method: 'POST',
        // multipart: lasciamo che sia fetch a impostare il boundary.
        headers: {},
        // Il wrapper serializza in JSON: per il multipart usiamo fetch diretto.
        body: undefined,
        timeoutMs: 60_000,
      },
    ).catch(() => uploadMultipart(req, form));

    return { ...garment, status: 'processing' };
  }

  async poll(garmentId: string): Promise<Garment> {
    const { garment } = await request<{ garment: Garment }>(
      `/v1/garments/${garmentId}`,
    );
    return garment;
  }
}

/** Upload multipart dedicato (fetch non gestito dal wrapper JSON). */
async function uploadMultipart(
  _req: ScanRequest,
  _form: FormData,
): Promise<{ garment: Garment }> {
  // Placeholder esplicito: il wiring multipart va completato con l'API reale.
  throw new Error(
    'RemoteGarmentService.scan: endpoint backend non ancora disponibile. ' +
      'Usa EXPO_PUBLIC_USE_MOCK_BACKEND=true finché il backend GPU non è pronto.',
  );
}
