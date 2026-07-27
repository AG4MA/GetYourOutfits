import { useEffect, useSyncExternalStore } from 'react';

import { buildSeedWardrobe } from '@/features/wardrobe/seed';

import { useAppStore } from './index';

/**
 * Attende la reidratazione dello store da AsyncStorage e, al primo avvio,
 * popola l'armadio con i capi campione. Ritorna true quando è pronto:
 * le schermate aspettano questo prima di renderizzare, evitando "flash" vuoti.
 */
export function useStoreBootstrap(): boolean {
  const hydrated = useSyncExternalStore(
    useAppStore.persist.onFinishHydration,
    useAppStore.persist.hasHydrated,
    () => false,
  );

  useEffect(() => {
    if (hydrated) {
      useAppStore.getState().bootstrap(buildSeedWardrobe());
    }
  }, [hydrated]);

  return hydrated;
}
