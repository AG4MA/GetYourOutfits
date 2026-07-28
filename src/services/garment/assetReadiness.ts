import type { Garment, GarmentAssetPreview } from '@/domain/types';

import type { DigitalGarment } from './GarmentAssetContract';

export type GarmentAssetReadiness =
  | { ready: true; preview: GarmentAssetPreview }
  | {
      ready: false;
      code:
        | 'GARMENT-NOT-READY'
        | 'GARMENT-RECONSTRUCTION-ONLY'
        | 'GARMENT-GLB-MISSING'
        | 'GARMENT-MANIFEST-MISSING'
        | 'GARMENT-PREVIEW-MISSING';
      message: string;
    };

export function isRealGarmentAssetUri(uri: string | null | undefined): uri is string {
  const normalized = uri?.trim();
  return Boolean(normalized && !normalized.startsWith('mock://'));
}

export function isRealGarmentModelUri(uri: string | null | undefined): uri is string {
  if (!isRealGarmentAssetUri(uri)) return false;
  const path = uri.trim().split(/[?#]/, 1)[0];
  return Boolean(path && /\.glb$/i.test(path));
}

/** Quality gate usato prima di rendere pubblicabile un risultato. */
export function inspectGarmentAsset(garment: DigitalGarment): GarmentAssetReadiness {
  if (garment.reconstructionArtifact) {
    return {
      ready: false,
      code: 'GARMENT-RECONSTRUCTION-ONLY',
      message: 'Il GLB è una ricostruzione reale in review, non un asset indossabile.',
    };
  }
  if (garment.status !== 'ready') {
    return {
      ready: false,
      code: 'GARMENT-NOT-READY',
      message: 'Il job di ricostruzione non ha ancora prodotto un asset definitivo.',
    };
  }
  if (
    !isRealGarmentModelUri(garment.modelUri) ||
    garment.modelUri.trim() === garment.photoUri.trim()
  ) {
    return {
      ready: false,
      code: 'GARMENT-GLB-MISSING',
      message: 'Il backend non ha consegnato un GLB reale caricabile.',
    };
  }
  if (!garment.asset) {
    return {
      ready: false,
      code: 'GARMENT-MANIFEST-MISSING',
      message: 'Il manifest validato del digital twin non è disponibile.',
    };
  }
  const defaultLod = garment.asset.lods.find(
    (lod) => lod.level === garment.asset?.defaultLod,
  );
  if (
    !defaultLod ||
    !isRealGarmentModelUri(defaultLod.uri) ||
    defaultLod.uri !== garment.modelUri
  ) {
    return {
      ready: false,
      code: 'GARMENT-GLB-MISSING',
      message: 'Il default LOD del manifest non punta a un GLB reale caricabile.',
    };
  }
  const preview = garment.asset.preview;
  if (
    !isRealGarmentAssetUri(preview.thumbnailUri) ||
    !isRealGarmentAssetUri(preview.turntablePosterUri) ||
    preview.thumbnailUri.trim() === garment.photoUri.trim() ||
    preview.turntablePosterUri.trim() === garment.photoUri.trim()
  ) {
    return {
      ready: false,
      code: 'GARMENT-PREVIEW-MISSING',
      message: 'Thumbnail e turntable devono essere renderizzati dall’asset 3D reale.',
    };
  }
  return {
    ready: true,
    preview: {
      thumbnailUri: preview.thumbnailUri,
      turntablePosterUri: preview.turntablePosterUri,
      transparentBackground: preview.transparentBackground,
    },
  };
}

/** Guardia difensiva per gli asset già pubblicati e reidratati. */
export function hasRealGarmentPresentation(
  garment: Pick<Garment, 'photoUri' | 'modelUri' | 'assetPreview'>,
): garment is Pick<Garment, 'photoUri' | 'modelUri' | 'assetPreview'> & {
  modelUri: string;
  assetPreview: GarmentAssetPreview;
} {
  return Boolean(
    isRealGarmentModelUri(garment.modelUri) &&
      garment.modelUri.trim() !== garment.photoUri.trim() &&
      garment.assetPreview &&
      isRealGarmentAssetUri(garment.assetPreview.thumbnailUri) &&
      isRealGarmentAssetUri(garment.assetPreview.turntablePosterUri) &&
      garment.assetPreview.thumbnailUri.trim() !== garment.photoUri.trim() &&
      garment.assetPreview.turntablePosterUri.trim() !== garment.photoUri.trim(),
  );
}
