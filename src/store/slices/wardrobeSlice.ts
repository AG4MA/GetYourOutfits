import type { StateCreator } from 'zustand';

import type { Garment, WardrobeSlot } from '@/domain/types';

import type { AppState } from '../types';

export interface WardrobeSlice {
  garments: Garment[];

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
