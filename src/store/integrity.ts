import type {
  Avatar,
  AvatarAccessory,
  AvatarFaceShape,
  Garment,
  GarmentAssetPreview,
  GarmentStatus,
  HairStyle,
  Outfit,
  OutfitPlan,
  WardrobeSlot,
  WornGarments,
} from '@/domain/types';
import { EMPTY_WORN, WARDROBE_SLOTS } from '@/domain/types';
import { isDemoGarment } from '@/features/wardrobe/seed';
import {
  parseGarmentEnvelope,
  type DigitalGarment,
} from '@/services/garment/GarmentAssetContract';
import { hasRealGarmentPresentation } from '@/services/garment/assetReadiness';
import { isValidIsoDate } from '@/utils/date';

import type { GarmentDraft } from './slices/wardrobeSlice';

const SLOT_SET = new Set<string>(WARDROBE_SLOTS);
const STATUS_SET = new Set<GarmentStatus>(['processing', 'ready', 'failed']);
const HAIR_STYLE_SET = new Set<HairStyle>([
  'short',
  'buzz',
]);
const FACE_SHAPE_SET = new Set<AvatarFaceShape>(['oval', 'soft', 'defined', 'angular']);
const AVATAR_ACCESSORY_SET = new Set<AvatarAccessory>(['none', 'glasses']);
const FALLBACK_AVATAR: Avatar = {
  hairStyle: 'short',
  hairColor: '#3B2513',
  skinTone: '#E8B98F',
  faceShape: 'oval',
  eyeColor: '#4B3527',
  accessory: 'glasses',
  heightCm: 175,
  weightKg: 70,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value != null && !Array.isArray(value);
}

function isWardrobeSlot(value: unknown): value is WardrobeSlot {
  return typeof value === 'string' && SLOT_SET.has(value);
}

function normalizeAssetPreview(value: unknown): GarmentAssetPreview | null {
  if (
    !isRecord(value) ||
    typeof value.thumbnailUri !== 'string' ||
    typeof value.turntablePosterUri !== 'string' ||
    typeof value.transparentBackground !== 'boolean'
  ) {
    return null;
  }
  return {
    thumbnailUri: value.thumbnailUri,
    turntablePosterUri: value.turntablePosterUri,
    transparentBackground: value.transparentBackground,
  };
}

function normalizeGarment(value: unknown): Garment | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.id !== 'string' ||
    !value.id ||
    typeof value.name !== 'string' ||
    !isWardrobeSlot(value.slot) ||
    typeof value.status !== 'string' ||
    !STATUS_SET.has(value.status as GarmentStatus) ||
    typeof value.photoUri !== 'string' ||
    !(typeof value.modelUri === 'string' || value.modelUri === null) ||
    !Array.isArray(value.colors) ||
    !value.colors.every((color) => typeof color === 'string') ||
    typeof value.createdAt !== 'string'
  ) {
    return null;
  }

  return {
    id: value.id,
    name: value.name,
    slot: value.slot,
    status: value.status as GarmentStatus,
    photoUri: value.photoUri,
    modelUri: value.modelUri,
    assetPreview: normalizeAssetPreview(value.assetPreview),
    colors: value.colors,
    ...(Array.isArray(value.tags) && value.tags.every((tag) => typeof tag === 'string')
      ? { tags: value.tags }
      : {}),
    createdAt: value.createdAt,
  };
}

export function normalizeGarments(value: unknown): Garment[] {
  if (!Array.isArray(value)) return [];

  const ids = new Set<string>();
  const result: Garment[] = [];
  for (const candidate of value) {
    const garment = normalizeGarment(candidate);
    if (garment && !ids.has(garment.id)) {
      ids.add(garment.id);
      result.push(garment);
    }
  }
  return result;
}

function legacyGarmentDraft(garment: Garment): GarmentDraft {
  const createdAt = Number.isNaN(Date.parse(garment.createdAt))
    ? '1970-01-01T00:00:00.000Z'
    : garment.createdAt;
  const processing = garment.status === 'processing';
  const snapshot: DigitalGarment = {
    ...garment,
    createdAt,
    status: processing ? 'processing' : 'failed',
    modelUri: null,
    assetPreview: null,
    colors: [...garment.colors],
    job: {
      id: `job_${garment.id}`,
      stage: processing ? 'queued' : 'failed',
      progress: processing ? 0 : 1,
      attempt: 1,
      retryAfterMs: processing ? 1500 : null,
      createdAt,
      updatedAt: createdAt,
      error: processing
        ? null
        : garment.status === 'ready'
        ? {
            code: 'asset_validation_failed',
            message: 'Asset legacy privo di GLB o preview reali: nuova acquisizione richiesta.',
            retryable: true,
          }
        : {
            code: 'internal_error',
            message: 'Bozza migrata da una versione precedente.',
            retryable: true,
          },
    },
    asset: null,
    reconstructionArtifact: null,
  };
  return { garment: snapshot, replacementTargetId: null };
}

export function normalizeGarmentDrafts(
  value: unknown,
  publishedGarments: readonly Garment[],
  legacyGarments: readonly Garment[] = [],
): GarmentDraft[] {
  const publishedIds = new Set(publishedGarments.map((garment) => garment.id));
  const ids = new Set<string>();
  const drafts: GarmentDraft[] = [];

  if (Array.isArray(value)) {
    for (const candidate of value) {
      if (!isRecord(candidate)) continue;
      try {
        const garment = parseGarmentEnvelope({ garment: candidate.garment });
        if (ids.has(garment.id) || publishedIds.has(garment.id)) continue;
        const replacementTargetId =
          typeof candidate.replacementTargetId === 'string' &&
          publishedIds.has(candidate.replacementTargetId)
            ? candidate.replacementTargetId
            : null;
        drafts.push({ garment, replacementTargetId });
        ids.add(garment.id);
      } catch {
        // Uno snapshot incompleto non deve bloccare l'intera reidratazione.
      }
    }
  }

  for (const legacy of legacyGarments) {
    if (ids.has(legacy.id) || publishedIds.has(legacy.id)) continue;
    drafts.push(legacyGarmentDraft(legacy));
    ids.add(legacy.id);
  }
  return drafts;
}

/**
 * Accetta dati provenienti sia dall'app sia dallo storage e conserva soltanto
 * capi esistenti nel proprio slot. In questo modo uno snapshot vecchio non può
 * vestire, per esempio, una giacca nello slot delle scarpe.
 */
export function normalizeWorn(
  value: unknown,
  garments: readonly Garment[],
): WornGarments {
  const result: WornGarments = { ...EMPTY_WORN };
  if (!isRecord(value)) return result;

  const byId = new Map(garments.map((garment) => [garment.id, garment]));
  for (const slot of WARDROBE_SLOTS) {
    const id = value[slot];
    const garment = typeof id === 'string' ? byId.get(id) : undefined;
    if (
      garment?.slot === slot &&
      garment.status === 'ready' &&
      (hasRealGarmentPresentation(garment) || isDemoGarment(garment))
    ) {
      result[slot] = garment.id;
    }
  }
  return result;
}

export function normalizePlan(value: unknown): OutfitPlan | null {
  if (!isRecord(value) || typeof value.date !== 'string') return null;
  if (!isValidIsoDate(value.date)) return null;

  const event =
    typeof value.event === 'string' && value.event.trim()
      ? value.event.trim()
      : undefined;
  return { date: value.date, event };
}

function normalizeOutfits(
  value: unknown,
  garments: readonly Garment[],
): Outfit[] {
  if (!Array.isArray(value)) return [];

  const ids = new Set<string>();
  const result: Outfit[] = [];
  for (const candidate of value) {
    if (
      !isRecord(candidate) ||
      typeof candidate.id !== 'string' ||
      !candidate.id ||
      ids.has(candidate.id) ||
      typeof candidate.name !== 'string' ||
      typeof candidate.createdAt !== 'string'
    ) {
      continue;
    }
    ids.add(candidate.id);
    result.push({
      id: candidate.id,
      name: candidate.name,
      worn: normalizeWorn(candidate.worn, garments),
      plan: normalizePlan(candidate.plan),
      createdAt: candidate.createdAt,
    });
  }
  return result;
}

function normalizeAvatar(value: unknown): Avatar {
  if (!isRecord(value)) return { ...FALLBACK_AVATAR };
  return {
    hairStyle:
      typeof value.hairStyle === 'string' &&
      HAIR_STYLE_SET.has(value.hairStyle as HairStyle)
        ? (value.hairStyle as HairStyle)
        : FALLBACK_AVATAR.hairStyle,
    hairColor:
      typeof value.hairColor === 'string'
        ? value.hairColor
        : FALLBACK_AVATAR.hairColor,
    skinTone:
      typeof value.skinTone === 'string'
        ? value.skinTone
        : FALLBACK_AVATAR.skinTone,
    faceShape:
      typeof value.faceShape === 'string' &&
      FACE_SHAPE_SET.has(value.faceShape as AvatarFaceShape)
        ? (value.faceShape as AvatarFaceShape)
        : FALLBACK_AVATAR.faceShape,
    eyeColor:
      typeof value.eyeColor === 'string'
        ? value.eyeColor
        : FALLBACK_AVATAR.eyeColor,
    accessory:
      typeof value.accessory === 'string' &&
      AVATAR_ACCESSORY_SET.has(value.accessory as AvatarAccessory)
        ? (value.accessory as AvatarAccessory)
        : FALLBACK_AVATAR.accessory,
    heightCm:
      typeof value.heightCm === 'number' && Number.isFinite(value.heightCm)
        ? value.heightCm
        : FALLBACK_AVATAR.heightCm,
    weightKg:
      typeof value.weightKg === 'number' && Number.isFinite(value.weightKg)
        ? value.weightKg
        : FALLBACK_AVATAR.weightKg,
  };
}

export interface PersistedAppState {
  garments: Garment[];
  garmentDrafts: GarmentDraft[];
  initialized: boolean;
  wardrobeSeedVersion: number;
  avatar: Avatar;
  worn: WornGarments;
  outfits: Outfit[];
}

/** Migrazione difensiva applicata a ogni reidratazione, non solo ai dati v1. */
export function normalizePersistedState(value: unknown): PersistedAppState {
  const source = isRecord(value) ? value : {};
  const allGarments = normalizeGarments(source.garments);
  const garments = allGarments.filter(
    (garment) =>
      garment.status === 'ready' &&
      (hasRealGarmentPresentation(garment) || isDemoGarment(garment)),
  );
  const publishedIds = new Set(garments.map((garment) => garment.id));
  const garmentDrafts = normalizeGarmentDrafts(
    source.garmentDrafts,
    garments,
    allGarments.filter((garment) => !publishedIds.has(garment.id)),
  );
  return {
    garments,
    garmentDrafts,
    initialized: source.initialized === true && Array.isArray(source.garments),
    wardrobeSeedVersion:
      typeof source.wardrobeSeedVersion === 'number' &&
      Number.isInteger(source.wardrobeSeedVersion) &&
      source.wardrobeSeedVersion >= 0
        ? source.wardrobeSeedVersion
        : 0,
    avatar: normalizeAvatar(source.avatar),
    worn: normalizeWorn(source.worn, garments),
    outfits: normalizeOutfits(source.outfits, garments),
  };
}

/** Rimuove un capo da tutti gli snapshot che potrebbero referenziarlo. */
export function withoutGarment(
  worn: WornGarments,
  garmentId: string,
): WornGarments {
  const result = { ...worn };
  for (const slot of WARDROBE_SLOTS) {
    if (result[slot] === garmentId) result[slot] = null;
  }
  return result;
}
