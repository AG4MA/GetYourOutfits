import * as THREE from 'three';

import type { Garment } from '@/domain/types';

import {
  applyAvatarDemoOutfitColors,
  collectAvatarOutfitTintTargets,
  getAvatarDemoOutfitColors,
} from './avatarOutfit';

function garment(patch: Partial<Garment> = {}): Garment {
  return {
    id: 'demo-tee-graphite',
    name: 'DEMO · T-shirt grafite',
    slot: 'top',
    status: 'ready',
    photoUri: 'demo://tee-graphite',
    modelUri: null,
    assetPreview: null,
    colors: ['#343A38'],
    tags: ['catalog-demo', 'avatar-preset'],
    createdAt: '2026-07-27T00:00:00.000Z',
    ...patch,
  };
}

describe('avatar built-in outfit presets', () => {
  it('accepts only strict catalog demos and maps their first color by real outfit slot', () => {
    expect(
      getAvatarDemoOutfitColors({
        top: garment(),
        bottom: garment({
          id: 'scan-1',
          name: 'DEMO · non valido',
          slot: 'bottom',
          photoUri: 'file:///user-photo.jpg',
        }),
        shoes: garment({
          id: 'demo-sneaker-white',
          name: 'DEMO · Sneaker bianca',
          slot: 'shoes',
          photoUri: 'demo://sneaker-white',
          colors: ['#F1F0EA'],
        }),
      }),
    ).toEqual({ top: '#343A38', shoes: '#F1F0EA' });
  });

  it('tints only the included Wolf3D outfit meshes and restores their authored colors', () => {
    const root = new THREE.Group();
    const original = new THREE.MeshStandardMaterial({ color: '#C4A078' });
    const includedTop = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), original);
    includedTop.name = 'Wolf3D_Outfit_Top';
    includedTop.visible = true;
    const unrelated = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({ color: '#123456' }),
    );
    unrelated.name = 'Proxy_Outfit_Top';
    root.add(includedTop, unrelated);
    const childCount = root.children.length;
    const targets = collectAvatarOutfitTintTargets(root);

    applyAvatarDemoOutfitColors(targets, { top: '#343A38' });

    expect(original.color.getHexString().toUpperCase()).toBe('343A38');
    expect((unrelated.material as THREE.MeshStandardMaterial).color.getHexString()).toBe('123456');
    expect(includedTop.visible).toBe(true);
    expect(root.children).toHaveLength(childCount);

    applyAvatarDemoOutfitColors(targets, {});
    expect(original.color.getHexString().toUpperCase()).toBe('C4A078');
  });
});
