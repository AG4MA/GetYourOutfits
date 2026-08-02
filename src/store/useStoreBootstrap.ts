import { useEffect, useState } from 'react';

import { buildSeedWardrobe } from '@/features/wardrobe/seed';

import { useAppStore } from './index';

/**
 * Attende la reidratazione dello store da AsyncStorage e, al primo avvio,
 * popola l'armadio con i capi campione. Ritorna true quando è pronto:
 * le schermate aspettano questo prima di renderizzare, evitando "flash" vuoti.
 */
export function useStoreBootstrap(): boolean {
  const [hydrated, setHydrated] = useState(() =>
    useAppStore.persist.hasHydrated(),
  );

  useEffect(() => {
    let active = true;
    const finish = () => {
      if (active) setHydrated(true);
    };
    const unsubscribe = useAppStore.persist.onFinishHydration(finish);

    // Forza una lettura verificabile: anche se lo storage non è disponibile
    // (privacy mode/web), l'app parte con lo stato locale invece di restare vuota.
    void Promise.resolve(useAppStore.persist.rehydrate()).finally(finish);

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (hydrated) {
      useAppStore.getState().bootstrap(buildSeedWardrobe());
    }
  }, [hydrated]);

  return hydrated;
}
