import type { Garment } from '@/domain/types';

export const WARDROBE_DEMO_SEED_VERSION = 2;
export const DEMO_GARMENT_TAG = 'catalog-demo';

type DemoCandidate = Pick<
  Garment,
  'id' | 'name' | 'status' | 'photoUri' | 'modelUri' | 'assetPreview' | 'tags'
>;

/**
 * Guardia stretta: il tag da solo non basta a trasformare una scansione in demo.
 * I demo non possiedono mai foto utente, mesh o preview dichiarate come reali.
 */
export function isDemoGarment(garment: DemoCandidate): boolean {
  return Boolean(
    garment.id.startsWith('demo-') &&
      garment.name.startsWith('DEMO') &&
      garment.status === 'ready' &&
      garment.photoUri.startsWith('demo://') &&
      garment.modelUri === null &&
      garment.assetPreview === null &&
      garment.tags?.includes(DEMO_GARMENT_TAG),
  );
}

const CREATED_AT = '2026-07-27T00:00:00.000Z';

function demo(
  id: string,
  name: string,
  slot: Garment['slot'],
  colors: string[],
): Garment {
  return {
    id: `demo-${id}`,
    name: `DEMO · ${name}`,
    slot,
    status: 'ready',
    photoUri: `demo://${id}`,
    modelUri: null,
    assetPreview: null,
    colors,
    tags: [DEMO_GARMENT_TAG, 'avatar-preset', 'non-digitalizzato'],
    createdAt: CREATED_AT,
  };
}

/**
 * Preset del guardaroba già modellato nel GLB base: cambiano colore alle mesh
 * incluse, ma non rappresentano scansioni né nuovi asset 3D generati.
 */
export function buildSeedWardrobe(): Garment[] {
  return [
    demo('tee-ivory', 'T-shirt avorio', 'top', ['#E9E3D6']),
    demo('tee-graphite', 'T-shirt grafite', 'top', ['#343A38']),
    demo('trouser-sand', 'Pantalone sabbia', 'bottom', ['#B39C79']),
    demo('trouser-midnight', 'Pantalone midnight', 'bottom', ['#222B30']),
    demo('sneaker-white', 'Sneaker bianca', 'shoes', ['#F1F0EA']),
    demo('sneaker-sage', 'Sneaker salvia', 'shoes', ['#6F8B7D']),
  ];
}
