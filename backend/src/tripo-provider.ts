import { createWriteStream } from 'node:fs';
import { open } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

import type {
  ProviderState,
  ReconstructionProvider,
  StoredMedia,
} from './domain.js';
import { BackendError, ProviderError } from './errors.js';

interface TripoEnvelope<T> {
  code?: number;
  message?: string;
  data?: T;
}

interface TripoTask {
  task_id?: string;
  status?: string;
  progress?: number;
  output?: {
    pbr_model?: string;
    model?: string;
  };
}

const TRIPO_STATE: Record<string, ProviderState> = {
  queued: 'queued',
  running: 'processing',
  success: 'succeeded',
  failed: 'failed',
  banned: 'failed',
  cancelled: 'failed',
  unknown: 'failed',
  expired: 'expired',
};

/**
 * Provider generativo dedicato a fronte+retro. Non è fotogrammetria: le parti
 * non visibili vengono inferite dal modello, mentre texture e silhouette delle
 * viste consegnate restano gli input vincolanti.
 */
export class TripoProvider implements ReconstructionProvider {
  readonly name = 'tripo' as const;

  constructor(
    private readonly apiKey: string | null,
    private readonly baseUrl: string,
    private readonly fetchImpl: typeof fetch = fetch,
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
    if (input.video) {
      throw new BackendError(
        'Tripo multiview non accetta il video orbitale.',
        422,
        'INVALID_PROVIDER_ROUTE',
      );
    }

    const byField = new Map(input.images.map((image) => [image.field, image]));
    const front = byField.get('photo');
    const back = byField.get('photo_back');
    if (!front || !back) {
      throw new BackendError(
        'La ricostruzione fronte/retro richiede entrambe le foto.',
        422,
        'FRONT_BACK_REQUIRED',
      );
    }

    const ordered = [
      front,
      byField.get('photo_left'),
      back,
      byField.get('photo_right'),
    ] as const;
    const uploaded = await Promise.all(
      ordered.map((media) =>
        media ? this.upload(media, input.resolvePath) : Promise.resolve(null),
      ),
    );
    const files = uploaded.map((item) =>
      item ? { type: item.type, file_token: item.token } : {},
    );

    const body = await this.request<TripoTask>('/task', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        type: 'multiview_to_model',
        model_version: 'v3.1-20260211',
        files,
        texture: true,
        pbr: true,
        texture_quality: 'extreme',
        // Il backend deve leggere accessor/indici per il quality gate e Expo
        // Go non configura un decoder meshopt nel renderer corrente.
        compress: false,
      }),
      signal: AbortSignal.timeout(60_000),
    });
    const providerTaskId = body.data?.task_id?.trim();
    if (!providerTaskId) {
      throw new ProviderError(
        'Tripo non ha restituito l’identificativo del job.',
        'TRIPO_BAD_RESPONSE',
      );
    }
    return { providerTaskId };
  }

  async getStatus(providerTaskId: string): Promise<ProviderState> {
    this.requireApiKey();
    const task = await this.getTask(providerTaskId);
    const state = task.status ? TRIPO_STATE[task.status] : undefined;
    if (!state) {
      throw new ProviderError(
        'Tripo ha restituito uno stato sconosciuto.',
        'TRIPO_BAD_STATUS',
        { status: task.status },
      );
    }
    return state;
  }

  async downloadResult(
    providerTaskId: string,
    destinationPath: string,
  ): Promise<{ format: 'zip' | 'glb' }> {
    this.requireApiKey();
    const task = await this.getTask(providerTaskId);
    if (task.status !== 'success') {
      throw new ProviderError(
        'Il risultato Tripo non è ancora scaricabile.',
        'TRIPO_RESULT_NOT_READY',
        { status: task.status },
      );
    }
    const modelUrl = task.output?.pbr_model?.trim() || task.output?.model?.trim();
    if (!modelUrl || !/^https:\/\//i.test(modelUrl)) {
      throw new ProviderError(
        'Tripo non ha restituito un URL HTTPS per il modello PBR.',
        'TRIPO_BAD_MODEL_URL',
      );
    }

    const response = await this.fetchImpl(modelUrl, {
      method: 'GET',
      signal: AbortSignal.timeout(10 * 60_000),
    });
    if (!response.ok || !response.body) {
      throw new ProviderError(
        `Download del modello Tripo fallito (${response.status}).`,
        'TRIPO_DOWNLOAD_FAILED',
      );
    }
    await pipeline(
      Readable.fromWeb(response.body as import('node:stream/web').ReadableStream),
      createWriteStream(destinationPath, { flags: 'wx' }),
    );

    const handle = await open(destinationPath, 'r');
    try {
      const header = Buffer.alloc(4);
      const { bytesRead } = await handle.read(header, 0, header.byteLength, 0);
      if (bytesRead === 4 && header.toString('ascii') === 'glTF') return { format: 'glb' };
      if (bytesRead >= 2 && header[0] === 0x50 && header[1] === 0x4b) return { format: 'zip' };
    } finally {
      await handle.close();
    }
    throw new ProviderError(
      'Tripo ha restituito un artifact che non è né GLB né ZIP.',
      'TRIPO_BAD_ARTIFACT',
    );
  }

  private async upload(
    media: StoredMedia,
    resolvePath: (relativePath: string) => string,
  ): Promise<{ token: string; type: 'jpg' | 'png' | 'webp' }> {
    const form = new FormData();
    form.append(
      'file',
      await import('node:fs').then(({ openAsBlob }) =>
        openAsBlob(resolvePath(media.relativePath), { type: media.mimeType }),
      ),
      media.fileName,
    );
    const body = await this.request<{ image_token?: string }>('/upload/sts', {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(3 * 60_000),
    });
    const token = body.data?.image_token?.trim();
    if (!token) {
      throw new ProviderError(
        'Tripo non ha restituito il token dell’immagine.',
        'TRIPO_BAD_UPLOAD_RESPONSE',
      );
    }
    return { token, type: tripoImageType(media.mimeType) };
  }

  private async getTask(providerTaskId: string): Promise<TripoTask> {
    const body = await this.request<TripoTask>(
      `/task/${encodeURIComponent(providerTaskId)}`,
      { method: 'GET', signal: AbortSignal.timeout(30_000) },
    );
    return body.data ?? {};
  }

  private async request<T>(path: string, init: RequestInit): Promise<TripoEnvelope<T>> {
    const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        ...Object.fromEntries(new Headers(init.headers).entries()),
        Authorization: `Bearer ${this.requireApiKey()}`,
      },
    });
    const text = await response.text();
    let body: TripoEnvelope<T>;
    try {
      body = JSON.parse(text) as TripoEnvelope<T>;
    } catch {
      throw new ProviderError(
        `Tripo ha restituito una risposta non JSON (${response.status}).`,
        'TRIPO_BAD_RESPONSE',
      );
    }
    if (!response.ok || body.code !== 0) {
      throw new ProviderError(
        body.message?.trim() || `Richiesta Tripo fallita (${response.status}).`,
        'TRIPO_REQUEST_FAILED',
        { httpStatus: response.status, providerCode: body.code },
      );
    }
    return body;
  }

  private requireApiKey(): string {
    if (!this.apiKey) {
      throw new BackendError(
        'TRIPO_API_KEY non configurata: fronte+retro non verranno inoltrati a KIRI né sostituiti con geometria finta.',
        503,
        'DUAL_VIEW_PROVIDER_NOT_CONFIGURED',
      );
    }
    return this.apiKey;
  }
}

function tripoImageType(mimeType: string): 'jpg' | 'png' | 'webp' {
  if (mimeType === 'image/png') return 'png';
  if (mimeType === 'image/webp') return 'webp';
  return 'jpg';
}
