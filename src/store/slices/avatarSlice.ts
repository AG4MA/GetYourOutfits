import type { StateCreator } from 'zustand';

import type { Avatar, WardrobeSlot, WornGarments } from '@/domain/types';
import { EMPTY_WORN } from '@/domain/types';
import { isDemoGarment } from '@/features/wardrobe/seed';
import { hasRealGarmentPresentation } from '@/services/garment/assetReadiness';

import { normalizeWorn } from '../integrity';
import type { AppState } from '../types';

export const DEFAULT_AVATAR: Avatar = {
  hairStyle: 'short',
  hairColor: '#3B2513',
  skinTone: '#E8B98F',
  faceShape: 'oval',
  eyeColor: '#4B3527',
  accessory: 'glasses',
  heightCm: 175,
  weightKg: 70,
};

export interface AvatarSlice {
  avatar: Avatar;
  /** Capi attualmente indossati sull'avatar (bozza corrente, non salvata). */
  worn: WornGarments;

  updateAvatar: (patch: Partial<Avatar>) => void;
  /** Indossa/toglie un capo nel suo slot (toggle). */
  toggleWear: (slot: WardrobeSlot, garmentId: string) => void;
  clearSlot: (slot: WardrobeSlot) => void;
  setWorn: (worn: WornGarments) => void;
  resetWorn: () => void;
}

export const createAvatarSlice: StateCreator<AppState, [], [], AvatarSlice> = (
  set,
) => ({
  avatar: DEFAULT_AVATAR,
  worn: { ...EMPTY_WORN },

  updateAvatar: (patch) =>
    set((s) => ({ avatar: { ...s.avatar, ...patch } })),

  toggleWear: (slot, garmentId) =>
    set((s) => {
      const garment = s.garments.find((item) => item.id === garmentId);
      if (
        !garment ||
        garment.slot !== slot ||
        garment.status !== 'ready' ||
        (!hasRealGarmentPresentation(garment) && !isDemoGarment(garment))
      ) {
        return {};
      }
      return {
        worn: {
          ...s.worn,
          [slot]: s.worn[slot] === garmentId ? null : garmentId,
        },
      };
    }),

  clearSlot: (slot) =>
    set((s) => ({ worn: { ...s.worn, [slot]: null } })),

  setWorn: (worn) =>
    set((state) => ({ worn: normalizeWorn(worn, state.garments) })),

  resetWorn: () => set({ worn: { ...EMPTY_WORN } }),
});
