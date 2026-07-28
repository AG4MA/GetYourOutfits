import type { WardrobeSlot } from '@/domain/types';

import type {
  DigitalGarment,
  GarmentAdditionalPhoto,
  GarmentCaptureMode,
} from './GarmentAssetContract';

/** Input dello scan: la foto scattata + eventuale slot suggerito dall'utente. */
export interface ScanRequest {
  /** Stabile per lo stesso capture; evita job/addebiti duplicati dopo un timeout. */
  clientRequestId?: string;
  /** Poster/front frame mostrato solo nel processing/review, mai come preview pubblicata. */
  photoUri: string;
  /** Clip orbitale originale: non viene sostituito dal poster durante l'upload. */
  sourceVideoUri?: string;
  sourceVideoMimeType?: string;
  /** Hint facoltativi. Nel nuovo flusso non vengono imposti prima dell'acquisizione. */
  name?: string;
  slot?: WardrobeSlot;
  /** Più viste reali aumentano fedeltà e texture coverage rispetto al single-image. */
  additionalPhotos?: GarmentAdditionalPhoto[];
  captureMode?: GarmentCaptureMode;
}

/** Opzioni comuni alle chiamate, utili per annullare upload/polling allo smontaggio. */
export interface GarmentRequestOptions {
  signal?: AbortSignal;
}

/**
 * Un capo appena scattato ma non ancora elaborato: resta una bozza tecnica
 * separata dall'armadio pubblicato finché l'utente non conferma la review.
 */
export type PendingGarment = DigitalGarment & { status: 'processing'; asset: null };

/**
 * Contratto del backend che trasforma una foto in un capo 3D e ne classifica
 * gli attributi. La UI dipende SOLO da questa interfaccia: che dietro ci sia
 * un mock, un modello open-source o una GPU cloud non cambia nulla a monte.
 */
export interface GarmentService {
  /**
   * Reidrata eventuale stato locale del service. Il remoto non ne ha bisogno;
   * il mock lo usa per riprendere job persistiti dopo un riavvio dell'app.
   */
  resume?(garment: PendingGarment): void;

  /**
   * Avvia la digitalizzazione e restituisce la bozza `processing` da
   * persistere nel contenitore draft dell'app.
   */
  scan(req: ScanRequest, options?: GarmentRequestOptions): Promise<PendingGarment>;

  /**
   * Recupera lo stato aggiornato di un capo in elaborazione. La ricostruzione
   * 3D è asincrona (secondi/minuti su GPU): l'app fa polling finché è 'ready'
   * o 'failed'. Può esporre prima un `reconstructionArtifact` reale ma non
   * indossabile; `modelUri` arriva soltanto col manifest definitivo.
   */
  poll(garmentId: string, options?: GarmentRequestOptions): Promise<DigitalGarment>;
}
