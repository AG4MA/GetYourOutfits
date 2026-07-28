import type { StateCreator } from 'zustand';

import type {
  Garment,
  GarmentReviewInput,
  WardrobeSlot,
  WornGarments,
} from '@/domain/types';
import type { DigitalGarment } from '@/services/garment/GarmentAssetContract';
import {
  isDemoGarment,
  WARDROBE_DEMO_SEED_VERSION,
} from '@/features/wardrobe/seed';
import {
  hasRealGarmentPresentation,
  inspectGarmentAsset,
} from '@/services/garment/assetReadiness';

import { normalizeWorn, withoutGarment } from '../integrity';
import type { AppState } from '../types';

export interface WardrobeSlice {
  garments: Garment[];
  /** Risultati tecnici persistiti ma invisibili finché la review non li pubblica. */
  garmentDrafts: GarmentDraft[];
  /** True dopo il primo popolamento: evita di re-inserire i capi campione. */
  initialized: boolean;
  /** Versione separata per migrare una sola volta installazioni già inizializzate. */
  wardrobeSeedVersion: number;

  /** Popola l'armadio con i capi campione, solo al primissimo avvio. */
  bootstrap: (seed: Garment[]) => void;
  addGarment: (garment: Garment) => void;
  /** Aggiorna un capo esistente con i campi ricevuti dal backend (patch). */
  patchGarment: (id: string, patch: Partial<Garment>) => void;
  removeGarment: (id: string) => void;
  upsertGarmentDraft: (draft: GarmentDraft) => void;
  updateGarmentDraft: (id: string, garment: DigitalGarment) => void;
  removeGarmentDraft: (id: string) => void;
  publishGarmentDraft: (id: string, input: GarmentReviewInput) => Garment | undefined;

  garmentById: (id: string | null) => Garment | undefined;
  garmentsBySlot: (slot: WardrobeSlot) => Garment[];
}

export interface GarmentDraft {
  garment: DigitalGarment;
  /** Capo pubblicato da rimuovere solo dopo la conferma del sostituto. */
  replacementTargetId: string | null;
}

export const createWardrobeSlice: StateCreator<
  AppState,
  [],
  [],
  WardrobeSlice
> = (set, get) => ({
  garments: [],
  garmentDrafts: [],
  initialized: false,
  wardrobeSeedVersion: 0,

  bootstrap: (seed) =>
    set((s) => {
      if (s.wardrobeSeedVersion >= WARDROBE_DEMO_SEED_VERSION) return {};
      // A un cambio catalogo sostituiamo soltanto i vecchi demo. Capi reali,
      // look e selezioni reali restano invariati; riferimenti demo obsoleti
      // vengono ripuliti con la stessa guardia usata alla reidratazione.
      const retainedGarments = s.garments.filter(
        (garment) => !isDemoGarment(garment),
      );
      const existingIds = new Set(retainedGarments.map((garment) => garment.id));
      const garments = [
        ...retainedGarments,
        ...seed.filter((garment) => !existingIds.has(garment.id)),
      ];
      return {
        garments,
        initialized: true,
        wardrobeSeedVersion: WARDROBE_DEMO_SEED_VERSION,
        worn: normalizeWorn(s.worn, garments),
        outfits: s.outfits.map((outfit) => ({
          ...outfit,
          worn: normalizeWorn(outfit.worn, garments),
        })),
      };
    }),

  addGarment: (garment) =>
    set((s) => {
      if (garment.status !== 'ready' || !hasRealGarmentPresentation(garment)) {
        return {};
      }
      const garments = [
        garment,
        ...s.garments.filter((item) => item.id !== garment.id),
      ];
      return {
        garments,
        worn: normalizeWorn(s.worn, garments),
        outfits: s.outfits.map((outfit) => ({
          ...outfit,
          worn: normalizeWorn(outfit.worn, garments),
        })),
      };
    }),

  patchGarment: (id, patch) =>
    set((s) => {
      const garments = s.garments.map((garment) =>
        garment.id === id ? { ...garment, ...patch, id } : garment,
      );
      return {
        garments,
        worn: normalizeWorn(s.worn, garments),
        outfits: s.outfits.map((outfit) => ({
          ...outfit,
          worn: normalizeWorn(outfit.worn, garments),
        })),
      };
    }),

  removeGarment: (id) =>
    set((s) => {
      // Se il capo era indossato, libera lo slot corrispondente.
      const worn = withoutGarment(s.worn, id);
      return {
        garments: s.garments.filter((g) => g.id !== id),
        garmentDrafts: s.garmentDrafts.map((draft) =>
          draft.replacementTargetId === id
            ? { ...draft, replacementTargetId: null }
            : draft,
        ),
        worn,
        outfits: s.outfits.map((outfit) => ({
          ...outfit,
          worn: withoutGarment(outfit.worn, id),
        })),
      };
    }),

  upsertGarmentDraft: (draft) =>
    set((s) => ({
      garmentDrafts: [
        draft,
        ...s.garmentDrafts.filter((item) => item.garment.id !== draft.garment.id),
      ],
    })),

  updateGarmentDraft: (id, garment) =>
    set((s) => {
      const existing = s.garmentDrafts.find((item) => item.garment.id === id);
      if (!existing) return {};
      return {
        garmentDrafts: s.garmentDrafts.map((item) =>
          item.garment.id === id ? { ...item, garment: { ...garment, id } } : item,
        ),
      };
    }),

  removeGarmentDraft: (id) =>
    set((s) => ({
      garmentDrafts: s.garmentDrafts.filter((item) => item.garment.id !== id),
    })),

  publishGarmentDraft: (id, input) => {
    let published: Garment | undefined;
    set((s) => {
      const draft = s.garmentDrafts.find((item) => item.garment.id === id);
      if (!draft) return {};
      const readiness = inspectGarmentAsset(draft.garment);
      if (!readiness.ready) return {};

      const confirmed: Garment = {
        id: draft.garment.id,
        name: input.name,
        slot: input.slot,
        status: 'ready',
        photoUri: draft.garment.photoUri,
        modelUri: draft.garment.modelUri,
        assetPreview: readiness.preview,
        colors: [...draft.garment.colors],
        tags: [...input.tags],
        createdAt: draft.garment.createdAt,
      };
      published = confirmed;
      const replacementTarget = draft.replacementTargetId
        ? s.garments.find((item) => item.id === draft.replacementTargetId)
        : undefined;
      const garments = [
        confirmed,
        ...s.garments.filter(
          (item) =>
            item.id !== confirmed.id && item.id !== draft.replacementTargetId,
        ),
      ];
      const remapReplacement = (worn: WornGarments): WornGarments => {
        if (
          replacementTarget &&
          replacementTarget.slot === confirmed.slot &&
          worn[replacementTarget.slot] === replacementTarget.id
        ) {
          return { ...worn, [confirmed.slot]: confirmed.id };
        }
        return worn;
      };
      return {
        garments,
        garmentDrafts: s.garmentDrafts.filter((item) => item.garment.id !== id),
        worn: normalizeWorn(remapReplacement(s.worn), garments),
        outfits: s.outfits.map((outfit) => ({
          ...outfit,
          worn: normalizeWorn(remapReplacement(outfit.worn), garments),
        })),
      };
    });
    return published;
  },

  garmentById: (id) =>
    id == null ? undefined : get().garments.find((g) => g.id === id),

  garmentsBySlot: (slot) => get().garments.filter((g) => g.slot === slot),
});
