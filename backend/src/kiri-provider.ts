import { openAsBlob } from 'node:fs';
import { createWriteStream } from 'node:fs';
import { basename } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

import type {
  ProviderState,
  ReconstructionProvider,
  StoredMedia,
} from './domain.js';
import { BackendError, ProviderError } from './errors.js';

interface KiriEnvelope<T> {
  code?: number;
  msg?: string;
  ok?: boolean;
  data?: T;
}

const KIRI_STATUS: Record<number, ProviderState> = {
  [-1]: 'uploading',
  0: 'processing',
  1: 'failed',
  2: 'succeeded',
  3: 'queued',
  4: 'expired',
};

const KIRI_SUCCESS_CODES = new Set([0, 200]);

export class KiriProvider implements ReconstructionProvider {
  readonly name = 'kiri' as const;

  constructor(
    private readonly apiKey: string | null,
    private readonly baseUrl: string,
    private readonly fetchImpl: typeof fetch = fetch,
    readonly scanMode: 'photo' | 'featureless' = 'featureless',
  ) {}

  get configured(): boolean {
    return Boolean(this.apiKey);
  }

  async submit(input: {
    video: StoredMedia | null;
    images: StoredMedia[];
    resolvePath(relativePath: string): string;
  }): Promise<{ providerTaskId: string }> {
    this.requireApiKey();
    const form = new FormData();
    let endpoint: string;

    if (input.video) {
      endpoint = `/${this.scanMode}/video`;
      form.append(
        'videoFile',
        await fileBlob(input.video, input.resolvePath),
        input.video.fileName,
      );
    } else {
      if (input.images.length < 20 || input.images.length > 300) {
        throw new BackendError(
          'La fotogrammetria fedele richiede un video orbitale oppure 20–300 foto.',
          422,
          'CAPTURE_NOT_PHOTOGRAMMETRIC',
          { imageCount: input.images.length },
        );
      }
      endpoint = `/${this.scanMode}/image`;
      for (const image of input.images) {
        form.append(
          'imagesFiles',
          await fileBlob(image, input.resolvePath),
          image.fileName,
        );
      }
    }

    form.append('fileFormat', 'GLB');
    if (this.scanMode === 'photo') {
      // Preset fidelity-first documentato per Photo Scan. Featureless espone
      // soltanto fileFormat e rifiuta parametri del pipeline fotogrammetrico.
      form.append('modelQuality', '3');
      form.append('textureQuality', '3');
      form.append('isMask', '1');
      form.append('textureSmoothing', '0');
    }

    const body = await this.request<{ serialize?: string }>(endpoint, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(15 * 60_000),
    });
    const providerTaskId = body.data?.serialize?.trim();
    if (!providerTaskId) {
      throw new ProviderError('KIRI non ha restituito l’identificativo del job.', 'KIRI_BAD_RESPONSE');
    }
    return { providerTaskId };
  }

  async getStatus(providerTaskId: string): Promise<ProviderState> {
    this.requireApiKey();
    const body = await this.request<{ status?: number }>(
      `/model/getStatus?serialize=${encodeURIComponent(providerTaskId)}`,
      { method: 'GET', signal: AbortSignal.timeout(30_000) },
    );
    const state = body.data?.status == null ? undefined : KIRI_STATUS[body.data.status];
    if (!state) {
      throw new ProviderError('KIRI ha restituito uno stato sconosciuto.', 'KIRI_BAD_STATUS', body.data);
    }
    return state;
  }

  async downloadResult(
    providerTaskId: string,
    destinationZipPath: string,
  ): Promise<{ format: 'zip' }> {
    this.requireApiKey();
    const body = await this.request<{ modelUrl?: string }>(
      `/model/getModelZip?serialize=${encodeURIComponent(providerTaskId)}`,
      { method: 'GET', signal: AbortSignal.timeout(30_000) },
    );
    const modelUrl = body.data?.modelUrl?.trim();
    if (!modelUrl || !/^https:\/\//i.test(modelUrl)) {
      throw new ProviderError('KIRI non ha restituito un URL HTTPS per il modello.', 'KIRI_BAD_MODEL_URL');
    }

    const response = await this.fetchImpl(modelUrl, {
      method: 'GET',
      signal: AbortSignal.timeout(10 * 60_000),
    });
    if (!response.ok || !response.body) {
      throw new ProviderError(
        `Download del modello KIRI fallito (${response.status}).`,
        'KIRI_DOWNLOAD_FAILED',
      );
    }
    await pipeline(
      Readable.fromWeb(response.body as import('node:stream/web').ReadableStream),
      createWriteStream(destinationZipPath, { flags: 'wx' }),
    );
    return { format: 'zip' };
  }

  private async request<T>(path: string, init: RequestInit): Promise<KiriEnvelope<T>> {
    const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        ...headersToRecord(init.headers),
        Authorization: `Bearer ${this.requireApiKey()}`,
      },
    });
    const text = await response.text();
    let body: KiriEnvelope<T>;
    try {
      body = JSON.parse(text) as KiriEnvelope<T>;
    } catch {
      throw new ProviderError(
        `KIRI ha restituito una risposta non JSON (${response.status}).`,
        'KIRI_BAD_RESPONSE',
      );
    }
    if (
      !response.ok ||
      body.ok !== true ||
      body.code === undefined ||
      !KIRI_SUCCESS_CODES.has(body.code)
    ) {
      throw new ProviderError(
        body.msg?.trim() || `Richiesta KIRI fallita (${response.status}).`,
        'KIRI_REQUEST_FAILED',
        { httpStatus: response.status, providerCode: body.code },
      );
    }
    return body;
  }

  private requireApiKey(): string {
    if (!this.apiKey) {
      throw new BackendError(
        'KIRI_API_KEY non configurata: nessun modello fittizio verrà generato.',
        503,
        'GPU_PROVIDER_NOT_CONFIGURED',
      );
    }
    return this.apiKey;
  }
}

async function fileBlob(
  media: StoredMedia,
  resolvePath: (relativePath: string) => string,
): Promise<Blob> {
  return openAsBlob(resolvePath(media.relativePath), { type: media.mimeType });
}

function headersToRecord(headers: HeadersInit | undefined): Record<string, string> {
  if (!headers) return {};
  return Object.fromEntries(new Headers(headers).entries());
}
