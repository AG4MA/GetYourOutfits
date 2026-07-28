/**
 * Modello di dominio dell'app. Nessuna dipendenza da UI, storage o rete:
 * questi tipi sono la "lingua" condivisa da store, services e schermate.
 */

/** Punti in cui un capo può essere indossato sull'avatar (uno per slot). */
export type WardrobeSlot = 'hat' | 'jacket' | 'top' | 'bottom' | 'shoes';

export const WARDROBE_SLOTS: readonly WardrobeSlot[] = [
  'hat',
  'jacket',
  'top',
  'bottom',
  'shoes',
] as const;

/** Ordine di vestizione, dal capo più interno/basso al più esterno/alto. */
export const WEAR_ORDER: readonly WardrobeSlot[] = [
  'bottom',
  'shoes',
  'top',
  'jacket',
  'hat',
] as const;

/**
 * Stato di elaborazione di un capo. Dopo lo scatto il capo viene inviato al
 * backend che lo trasforma in un asset 3D: fino ad allora è "processing".
 */
export type GarmentStatus = 'processing' | 'ready' | 'failed';

/** Un capo digitalizzato nell'armadio. */
export interface Garment {
  id: string;
  name: string;
  slot: WardrobeSlot;
  status: GarmentStatus;
  /** Foto originale scattata dall'utente (uri locale o remota). */
  photoUri: string;
  /** URL dell'asset 3D generato dal backend (glTF/GLB). Null finché non pronto. */
  modelUri: string | null;
  /** Preview generate dal digital twin, mai dalla foto sorgente. */
  assetPreview: GarmentAssetPreview | null;
  /** Colori dominanti estratti dalla foto, per filtri e abbinamenti. */
  colors: string[];
  /** Tag riconosciuti dal servizio o confermati dall'utente nel reveal. */
  tags?: string[];
  createdAt: string; // ISO 8601
}

export interface GarmentAssetPreview {
  thumbnailUri: string;
  turntablePosterUri: string;
  transparentBackground: boolean;
}

/** Dati modificabili che rendono definitivo un risultato di digitalizzazione. */
export interface GarmentReviewInput {
  name: string;
  slot: WardrobeSlot;
  tags: string[];
}

/** Aspetto del digital human personalizzabile. */
export interface Avatar {
  hairStyle: HairStyle;
  hairColor: string;
  skinTone: string;
  /** Linea del volto scelta nell'editor nativo. */
  faceShape: AvatarFaceShape;
  /** Colore iride in formato esadecimale. */
  eyeColor: string;
  /** Accessorio viso applicato al modello. */
  accessory: AvatarAccessory;
  /** Altezza in cm. */
  heightCm: number;
  /** Peso in kg. */
  weightKg: number;
}

/** Pettinature realmente supportate dal GLB incluso. */
export type HairStyle = 'short' | 'buzz';

export type AvatarFaceShape = 'oval' | 'soft' | 'defined' | 'angular';

export type AvatarAccessory = 'none' | 'glasses';

/** Capi indossati, uno per slot. Null = slot vuoto. */
export type WornGarments = Record<WardrobeSlot, string | null>;

export const EMPTY_WORN: WornGarments = {
  hat: null,
  jacket: null,
  top: null,
  bottom: null,
  shoes: null,
};

/** Pianificazione di un outfit per un giorno/evento (agenda). */
export interface OutfitPlan {
  /** Data in formato YYYY-MM-DD. */
  date: string;
  event?: string;
}

/** Un outfit salvato: combinazione di capi + eventuale pianificazione. */
export interface Outfit {
  id: string;
  name: string;
  worn: WornGarments;
  plan: OutfitPlan | null;
  createdAt: string; // ISO 8601
}
