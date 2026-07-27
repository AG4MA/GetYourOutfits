import type { WardrobeSlot } from '@/domain/types';

import type {
  DigitalGarment,
  GarmentAdditionalPhoto,
  GarmentCaptureMode,
} from './GarmentAssetContract';

/** Input dello scan: la foto scattata + eventuale slot suggerito dall'utente. */
export interface ScanRequest {
  /** Poster/front frame usato anche dall'armadio mentre il GLB viene prodotto. */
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
 * Un capo appena scattato ma non ancora elaborato: entra subito in armadio
 * con status 'processing', così l'utente non aspetta davanti a uno spinner.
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
   * Avvia la digitalizzazione: registra il capo (status 'processing') e
   * restituisce l'oggetto ottimistico da mostrare subito.
   */
  scan(req: ScanRequest, options?: GarmentRequestOptions): Promise<PendingGarment>;

  /**
   * Recupera lo stato aggiornato di un capo in elaborazione. La ricostruzione
   * 3D è asincrona (secondi/minuti su GPU): l'app fa polling finché è 'ready'
   * o 'failed'. Restituisce il capo con modelUri e colori valorizzati.
   */
  poll(garmentId: string, options?: GarmentRequestOptions): Promise<DigitalGarment>;
}
