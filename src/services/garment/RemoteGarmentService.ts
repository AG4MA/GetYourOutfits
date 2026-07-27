import { Platform } from 'react-native';

import {
  WARDROBE_SLOTS,
  type Garment,
  type GarmentStatus,
  type WardrobeSlot,
} from '@/domain/types';
import { ApiError, request, requestMultipart } from '@/services/http';
import { createId } from '@/utils/id';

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
    await appendPhoto(form, req.photoUri, options?.signal);

    const payload = await requestMultipart<unknown>(
      '/v1/garments/scan',
      form,
      {
        signal: options?.signal,
        headers: { 'Idempotency-Key': requestId },
      },
    );
    const garment = parseEnvelope(payload);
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
  ): Promise<Garment> {
    const payload = await request<unknown>(
      `/v1/garments/${encodeURIComponent(garmentId)}`,
      { signal: options?.signal },
    );
    const garment = parseEnvelope(payload);
    if (garment.id !== garmentId) {
      throw contractError('Il backend ha restituito un garment id diverso', payload);
    }
    return garment;
  }
}

async function appendPhoto(
  form: FormData,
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
    form.append('photo', await response.blob(), fileName);
    return;
  }

  // React Native accetta il descrittore { uri, name, type } nel FormData.
  form.append('photo', {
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

function parseEnvelope(value: unknown): Garment {
  if (!isRecord(value) || !('garment' in value)) {
    throw contractError('Risposta priva del campo garment', value);
  }
  return parseGarment(value.garment);
}

function parseGarment(value: unknown): Garment {
  if (!isRecord(value)) throw contractError('Garment non valido', value);

  const id = requiredString(value.id, 'id', value);
  const name = requiredString(value.name, 'name', value);
  const photoUri = requiredString(value.photoUri, 'photoUri', value);
  const createdAt = requiredString(value.createdAt, 'createdAt', value);
  if (!WARDROBE_SLOTS.includes(value.slot as WardrobeSlot)) {
    throw contractError('Slot garment non valido', value);
  }
  if (!isStatus(value.status)) throw contractError('Status garment non valido', value);
  if (!Array.isArray(value.colors) || !value.colors.every(isNonEmptyString)) {
    throw contractError('Colors garment non valido', value);
  }
  if (value.modelUri !== null && !isNonEmptyString(value.modelUri)) {
    throw contractError('Model URI garment non valido', value);
  }
  if (value.status === 'ready' && !isNonEmptyString(value.modelUri)) {
    throw contractError('Un garment ready deve avere modelUri', value);
  }

  return {
    id,
    name,
    slot: value.slot as WardrobeSlot,
    status: value.status,
    photoUri,
    modelUri: value.modelUri,
    colors: [...value.colors],
    createdAt,
  };
}

function requiredString(value: unknown, field: string, body: unknown): string {
  if (!isNonEmptyString(value)) throw contractError(`Campo ${field} non valido`, body);
  return value;
}

function isStatus(value: unknown): value is GarmentStatus {
  return value === 'processing' || value === 'ready' || value === 'failed';
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function contractError(message: string, body: unknown): ApiError {
  return new ApiError(`Contratto API non valido: ${message}`, 502, body, 'contract');
}
