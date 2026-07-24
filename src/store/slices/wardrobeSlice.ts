import type { StateCreator } from 'zustand';

import type { Garment, WardrobeSlot } from '@/domain/types';

import type { AppState } from '../types';

export interface WardrobeSlice {
  garments: Garment[];
  /** True dopo il primo popolamento: evita di re-inserire i capi campione. */
  initialized: boolean;

  /** Popola l'armadio con i capi campione, solo al primissimo avvio. */
  bootstrap: (seed: Garment[]) => void;
  addGarment: (garment: Garment) => void;
  /** Aggiorna un capo esistente con i campi ricevuti dal backend (patch). */
  patchGarment: (id: string, patch: Partial<Garment>) => void;
  removeGarment: (id: string) => void;

  garmentById: (id: string | null) => Garment | undefined;
  garmentsBySlot: (slot: WardrobeSlot) => Garment[];
}

export const createWardrobeSlice: StateCreator<
  AppState,
  [],
  [],
  WardrobeSlice
> = (set, get) => ({
  garments: [],
  initialized: false,

  bootstrap: (seed) =>
    set((s) => (s.initialized ? {} : { garments: seed, initialized: true })),

  addGarment: (garment) =>
    set((s) => ({ garments: [garment, ...s.garments] })),

  patchGarment: (id, patch) =>
    set((s) => ({
      garments: s.garments.map((g) => (g.id === id ? { ...g, ...patch } : g)),
    })),

  removeGarment: (id) =>
    set((s) => {
      // Se il capo era indossato, libera lo slot corrispondente.
      const worn = { ...s.worn };
      for (const slot of Object.keys(worn) as WardrobeSlot[]) {
        if (worn[slot] === id) worn[slot] = null;
      }
      return { garments: s.garments.filter((g) => g.id !== id), worn };
    }),

  garmentById: (id) =>
    id == null ? undefined : get().garments.find((g) => g.id === id),

  garmentsBySlot: (slot) => get().garments.filter((g) => g.slot === slot),
});
