import AsyncStorage from '@react-native-async-storage/async-storage';
import type { StateStorage } from 'zustand/middleware';

/**
 * Adapter di persistenza per zustand. Isolare AsyncStorage dietro questa
 * interfaccia permette di sostituirlo (es. con MMKV o storage cifrato) senza
 * toccare lo store.
 */
export const persistentStorage: StateStorage = {
  getItem: (name) => AsyncStorage.getItem(name),
  setItem: (name, value) => AsyncStorage.setItem(name, value),
  removeItem: (name) => AsyncStorage.removeItem(name),
};
