import Constants from 'expo-constants';

/**
 * Configurazione centralizzata. Legge prima le env pubbliche di Expo
 * (EXPO_PUBLIC_*), poi il blocco `extra` di app.json come fallback.
 * Unico punto in cui l'app conosce URL e flag: niente valori sparsi nel codice.
 */

type Extra = {
  apiBaseUrl?: string;
  useMockBackend?: boolean;
};

const extra = (Constants.expoConfig?.extra ?? {}) as Extra;

function bool(value: string | undefined, fallback: boolean): boolean {
  if (value == null) return fallback;
  return value === 'true' || value === '1';
}

export const env = {
  apiBaseUrl:
    process.env.EXPO_PUBLIC_API_BASE_URL ??
    extra.apiBaseUrl ??
    'https://api.getyouroutfit.dev',

  /**
   * Con il mock attivo l'app funziona end-to-end senza backend/GPU:
   * indispensabile per sviluppo, demo e test. In produzione va a false.
   */
  useMockBackend: bool(
    process.env.EXPO_PUBLIC_USE_MOCK_BACKEND,
    extra.useMockBackend ?? true,
  ),
} as const;
