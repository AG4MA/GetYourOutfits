import type { StateCreator } from 'zustand';

import type { Outfit, OutfitPlan } from '@/domain/types';
import { createId } from '@/utils/id';

import type { AppState } from '../types';

/** Outfit garantito con pianificazione (usato dall'agenda). */
export type PlannedOutfit = Outfit & { plan: OutfitPlan };

export interface OutfitSlice {
  outfits: Outfit[];

  /** Salva la combinazione attualmente indossata come nuovo outfit. */
  saveCurrentOutfit: (input: { name: string; plan?: OutfitPlan | null }) => Outfit;
  updateOutfitPlan: (id: string, plan: OutfitPlan | null) => void;
  removeOutfit: (id: string) => void;

  /** Outfit con pianificazione, ordinati per data crescente (per l'agenda). */
  plannedOutfits: () => PlannedOutfit[];
}

export const createOutfitSlice: StateCreator<AppState, [], [], OutfitSlice> = (
  set,
  get,
) => ({
  outfits: [],

  saveCurrentOutfit: ({ name, plan = null }) => {
    const outfit: Outfit = {
      id: createId('o_'),
      name,
      worn: { ...get().worn },
      plan,
      createdAt: new Date().toISOString(),
    };
    set((s) => ({ outfits: [outfit, ...s.outfits] }));
    return outfit;
  },

  updateOutfitPlan: (id, plan) =>
    set((s) => ({
      outfits: s.outfits.map((o) => (o.id === id ? { ...o, plan } : o)),
    })),

  removeOutfit: (id) =>
    set((s) => ({ outfits: s.outfits.filter((o) => o.id !== id) })),

  plannedOutfits: () =>
    get()
      .outfits.filter((o): o is PlannedOutfit => o.plan != null)
      .sort((a, b) => a.plan.date.localeCompare(b.plan.date)),
});
