import type { AvatarSlice } from './slices/avatarSlice';
import type { OutfitSlice } from './slices/outfitSlice';
import type { WardrobeSlice } from './slices/wardrobeSlice';

/** Stato applicativo completo = unione degli slice. */
export type AppState = WardrobeSlice & AvatarSlice & OutfitSlice;
