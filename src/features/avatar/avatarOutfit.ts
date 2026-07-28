import * as THREE from 'three';

import type { Garment, WardrobeSlot } from '@/domain/types';
import { isDemoGarment } from '@/features/wardrobe/seed';

export type AvatarBaseOutfitSlot = Extract<WardrobeSlot, 'top' | 'bottom' | 'shoes'>;
export type AvatarDemoOutfitColors = Partial<Record<AvatarBaseOutfitSlot, string>>;
export type AvatarOutfitEquipment = Partial<Record<WardrobeSlot, Garment>>;

const BASE_OUTFIT_MESHES: Readonly<Record<AvatarBaseOutfitSlot, string>> = {
  top: 'Wolf3D_Outfit_Top',
  bottom: 'Wolf3D_Outfit_Bottom',
  shoes: 'Wolf3D_Outfit_Footwear',
};

const SLOT_BY_MESH = new Map<string, AvatarBaseOutfitSlot>(
  Object.entries(BASE_OUTFIT_MESHES).map(([slot, mesh]) => [mesh, slot as AvatarBaseOutfitSlot]),
);

export type AvatarOutfitTintTarget = {
  slot: AvatarBaseOutfitSlot;
  materials: {
    material: THREE.Material & { color: THREE.Color };
    authoredColor: THREE.Color;
  }[];
};

/** Demo dichiarativi: colorano il capo già modellato, non fingono un nuovo asset. */
export function getAvatarDemoOutfitColors(
  equipment: AvatarOutfitEquipment,
): AvatarDemoOutfitColors {
  const colors: AvatarDemoOutfitColors = {};
  (Object.keys(BASE_OUTFIT_MESHES) as AvatarBaseOutfitSlot[]).forEach((slot) => {
    const garment = equipment[slot];
    const color = garment?.colors[0];
    if (garment && isDemoGarment(garment) && color) colors[slot] = color;
  });
  return colors;
}

/** Raccoglie esclusivamente i materiali delle mesh outfit realmente incluse nel GLB. */
export function collectAvatarOutfitTintTargets(
  root: THREE.Object3D,
): AvatarOutfitTintTarget[] {
  const targets: AvatarOutfitTintTarget[] = [];
  root.traverse((object) => {
    const slot = SLOT_BY_MESH.get(object.name);
    if (!slot || !(object instanceof THREE.Mesh)) return;
    const source = Array.isArray(object.material) ? object.material : [object.material];
    const materials = source.flatMap((material) => {
      if (!('color' in material) || !(material.color instanceof THREE.Color)) return [];
      const tintable = material as THREE.Material & { color: THREE.Color };
      return [{ material: tintable, authoredColor: tintable.color.clone() }];
    });
    if (materials.length > 0) targets.push({ slot, materials });
  });
  return targets;
}

export function applyAvatarDemoOutfitColors(
  targets: readonly AvatarOutfitTintTarget[],
  colors: AvatarDemoOutfitColors,
): void {
  targets.forEach(({ slot, materials }) => {
    const tint = colors[slot];
    materials.forEach(({ material, authoredColor }) => {
      material.color.copy(tint ? new THREE.Color(tint) : authoredColor);
      material.needsUpdate = true;
    });
  });
}
