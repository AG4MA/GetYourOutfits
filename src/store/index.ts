import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { persistentStorage } from '@/services/storage';

import { createAvatarSlice } from './slices/avatarSlice';
import { createOutfitSlice } from './slices/outfitSlice';
import { createWardrobeSlice } from './slices/wardrobeSlice';
import type { AppState } from './types';

/**
 * Store globale unico, composto dagli slice e reso persistente su AsyncStorage.
 * Solo i dati (non le funzioni) vengono serializzati via `partialize`.
 */
export const useAppStore = create<AppState>()(
  persist(
    (...a) => ({
      ...createWardrobeSlice(...a),
      ...createAvatarSlice(...a),
      ...createOutfitSlice(...a),
    }),
    {
      name: 'gyo-store-v1',
      version: 1,
      storage: createJSONStorage(() => persistentStorage),
      partialize: (s) => ({
        garments: s.garments,
        initialized: s.initialized,
        avatar: s.avatar,
        worn: s.worn,
        outfits: s.outfits,
      }),
    },
  ),
);

export type { AppState } from './types';
