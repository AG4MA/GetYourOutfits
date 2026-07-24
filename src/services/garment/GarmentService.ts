import type { Garment, WardrobeSlot } from '@/domain/types';

/** Input dello scan: la foto scattata + eventuale slot suggerito dall'utente. */
export interface ScanRequest {
  photoUri: string;
  name: string;
  slot: WardrobeSlot;
}

/**
 * Un capo appena scattato ma non ancora elaborato: entra subito in armadio
 * con status 'processing', così l'utente non aspetta davanti a uno spinner.
 */
export type PendingGarment = Garment & { status: 'processing' };

/**
 * Contratto del backend che trasforma una foto in un capo 3D e ne classifica
 * gli attributi. La UI dipende SOLO da questa interfaccia: che dietro ci sia
 * un mock, un modello open-source o una GPU cloud non cambia nulla a monte.
 */
export interface GarmentService {
  /**
   * Avvia la digitalizzazione: registra il capo (status 'processing') e
   * restituisce l'oggetto ottimistico da mostrare subito.
   */
  scan(req: ScanRequest): Promise<PendingGarment>;

  /**
   * Recupera lo stato aggiornato di un capo in elaborazione. La ricostruzione
   * 3D è asincrona (secondi/minuti su GPU): l'app fa polling finché è 'ready'
   * o 'failed'. Restituisce il capo con modelUri e colori valorizzati.
   */
  poll(garmentId: string): Promise<Garment>;
}
