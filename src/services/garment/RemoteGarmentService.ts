import { Platform } from 'react-native';

import { ApiError, request, requestMultipart } from '@/services/http';
import { createId } from '@/utils/id';

import {
  GARMENT_ASSET_PROFILE,
  parseGarmentEnvelope,
  type DigitalGarment,
} from './GarmentAssetContract';
import type {
  GarmentRequestOptions,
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
  async scan(
    req: ScanRequest,
    options?: GarmentRequestOptions,
  ): Promise<PendingGarment> {
    const form = new FormData();
    const requestId = createId('scan_');
    form.append('name', req.name);
    form.append('slot', req.slot);
    form.append('clientRequestId', requestId);
    form.append('assetProfile', GARMENT_ASSET_PROFILE);
    const captureMode = req.captureMode ?? (req.additionalPhotos?.length ? 'multi_view' : 'single_image_ai');
    form.append('captureMode', captureMode);
    await appendPhoto(form, 'photo', req.photoUri, options?.signal);
    for (const photo of req.additionalPhotos ?? []) {
      await appendPhoto(form, `photo_${photo.view}`, photo.uri, options?.signal);
    }

    const payload = await requestMultipart<unknown>(
      '/v1/garments/scan',
      form,
      {
        signal: options?.signal,
        headers: { 'Idempotency-Key': requestId },
      },
    );
    const garment = parseGarmentEnvelope(payload);
    if (garment.status !== 'processing') {
      throw contractError(
        'POST /v1/garments/scan deve restituire un capo in processing',
        payload,
      );
    }

    return garment as PendingGarment;
  }

  async poll(
    garmentId: string,
    options?: GarmentRequestOptions,
  ): Promise<DigitalGarment> {
    const payload = await request<unknown>(
      `/v1/garments/${encodeURIComponent(garmentId)}`,
      { signal: options?.signal },
    );
    const garment = parseGarmentEnvelope(payload);
    if (garment.id !== garmentId) {
      throw contractError('Il backend ha restituito un garment id diverso', payload);
    }
    return garment;
  }
}

async function appendPhoto(
  form: FormData,
  field: string,
  uri: string,
  signal?: AbortSignal,
): Promise<void> {
  const fileName = photoFileName(uri);
  if (Platform.OS === 'web') {
    let response: Response;
    try {
      response = await fetch(uri, { signal });
    } catch (error) {
      if (signal?.aborted) {
        throw new ApiError('Preparazione foto annullata', 0, undefined, 'aborted');
      }
      throw new ApiError('Impossibile leggere la foto selezionata', 0, error, 'network');
    }
    if (!response.ok) {
      throw new ApiError('Impossibile leggere la foto selezionata', response.status);
    }
    form.append(field, await response.blob(), fileName);
    return;
  }

  // React Native accetta il descrittore { uri, name, type } nel FormData.
  form.append(field, {
    uri,
    name: fileName,
    type: photoMimeType(fileName),
  } as unknown as Blob);
}

function photoFileName(uri: string): string {
  const withoutQuery = uri.split(/[?#]/, 1)[0] ?? '';
  const encodedName = withoutQuery.slice(withoutQuery.lastIndexOf('/') + 1);
  let name = encodedName;
  try {
    name = decodeURIComponent(encodedName);
  } catch {
    // Un URI malformato non deve impedire l'upload: usiamo il nome di fallback.
  }
  return /\.(?:jpe?g|png|webp)$/i.test(name) ? name : 'garment.jpg';
}

function photoMimeType(fileName: string): string {
  if (/\.png$/i.test(fileName)) return 'image/png';
  if (/\.webp$/i.test(fileName)) return 'image/webp';
  return 'image/jpeg';
}

function contractError(message: string, body: unknown): ApiError {
  return new ApiError(`Contratto API 3D non valido: ${message}`, 502, body, 'contract');
}
