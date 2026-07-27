/* eslint-disable react/no-unknown-property -- JSX Three usa proprietà della scena, non DOM. */
import { Canvas, useFrame, useLoader } from '@react-three/fiber/native';
import { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  PanResponder,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';

import type { Avatar, Garment, WardrobeSlot, WornGarments } from '@/domain/types';

import defaultAvatarModule from '../../../assets/models/ready-player-me-default.glb';

export type AvatarEnvironment = 'atelier' | 'loft' | 'night';
export type AvatarSceneMode = 'studio' | 'wardrobe' | 'editor';
export type ModelFit = 'slot' | 'authored';

export interface Avatar3DAsset {
  uri: string;
  fit?: ModelFit;
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: number | [number, number, number];
}

export interface Avatar3DProps {
  avatar: Avatar;
  worn: WornGarments;
  resolve: (id: string | null) => Garment | undefined;
  /** Consente al backend di fornire trasformazioni per GLB già allineati al rig. */
  modelForGarment?: (garment: Garment) => Avatar3DAsset | undefined;
  /** GLB full-body premium. `false` nasconde l'avatar; non esiste un fallback low-quality. */
  baseAvatarAsset?: Avatar3DAsset | false;
  /** Capi visibili nell'armadio 3D; se omesso usa quelli attualmente indossati. */
  wardrobeGarments?: Garment[];
  sceneMode?: AvatarSceneMode;
  environment?: AvatarEnvironment;
  interactive?: boolean;
  style?: StyleProp<ViewStyle>;
  onReady?: () => void;
  onError?: (error: Error) => void;
}

export const DEFAULT_READY_PLAYER_ME_AVATAR: Avatar3DAsset = {
  // `useLoader` native accetta i module id Expo, anche se i tipi Three
  // dichiarano soltanto stringhe. Su web Metro lo risolve nell'URL dell'asset.
  uri: defaultAvatarModule as unknown as string,
  fit: 'slot',
};

type SlotEquipment = Partial<Record<WardrobeSlot, Garment>>;
type RotationState = {
  yaw: number;
  distance: number;
  yawVelocity: number;
  interacting: boolean;
};

type GestureSnapshot = {
  touchCount: number;
  x: number;
  y: number;
  pinch: number;
  timestamp: number;
};

const TWO_PI = Math.PI * 2;
const ROTATION_SENSITIVITY = 0.009;
const MAX_YAW_VELOCITY = 2.45;

const CAMERA: Record<
  AvatarSceneMode,
  { distance: number; minDistance: number; maxDistance: number; fov: number; targetY: number }
> = {
  studio: { distance: 10.8, minDistance: 8.4, maxDistance: 12.3, fov: 39, targetY: 0.08 },
  wardrobe: { distance: 10.5, minDistance: 8.6, maxDistance: 12.2, fov: 39, targetY: 0.02 },
  editor: { distance: 8.55, minDistance: 7.35, maxDistance: 10.8, fov: 36, targetY: 0.08 },
};

const SLOT_COLORS: Record<WardrobeSlot, string> = {
  hat: '#22252b',
  jacket: '#2b3340',
  top: '#e7e2da',
  bottom: '#202936',
  shoes: '#17191d',
};

const ENVIRONMENT: Record<
  AvatarEnvironment,
  { wall: string; floor: string; accent: string; light: string; horizon: string }
> = {
  atelier: {
    wall: '#ddd8cf',
    floor: '#82776b',
    accent: '#9d7655',
    light: '#fff4df',
    horizon: '#b8aa98',
  },
  loft: {
    wall: '#bfc1bd',
    floor: '#615d58',
    accent: '#796b5d',
    light: '#f5eee5',
    horizon: '#929791',
  },
  night: {
    wall: '#151923',
    floor: '#0b0e14',
    accent: '#7267d8',
    light: '#cbd7ff',
    horizon: '#252b3b',
  },
};

const SLOT_TARGETS: Record<
  WardrobeSlot,
  { size: THREE.Vector3; center: THREE.Vector3 }
> = {
  hat: {
    size: new THREE.Vector3(0.9, 0.5, 0.9),
    center: new THREE.Vector3(0, 2.35, 0),
  },
  jacket: {
    size: new THREE.Vector3(1.45, 1.55, 0.65),
    center: new THREE.Vector3(0, 0.85, 0),
  },
  top: {
    size: new THREE.Vector3(1.15, 1.25, 0.58),
    center: new THREE.Vector3(0, 0.9, 0),
  },
  bottom: {
    size: new THREE.Vector3(1.0, 1.8, 0.58),
    center: new THREE.Vector3(0, -0.55, 0),
  },
  shoes: {
    size: new THREE.Vector3(1.05, 0.38, 0.95),
    center: new THREE.Vector3(0, -2.05, 0.14),
  },
};

export function buildAvatarEquipment(
  worn: WornGarments,
  resolve: Avatar3DProps['resolve'],
): SlotEquipment {
  const equipment: SlotEquipment = {};
  (Object.keys(worn) as WardrobeSlot[]).forEach((slot) => {
    const garment = resolve(worn[slot]);
    if (garment) equipment[slot] = garment;
  });
  return equipment;
}

function garmentColor(garment: Garment | undefined, fallback: string) {
  const candidate = garment?.colors[0];
  return candidate && /^#[\da-f]{6}$/i.test(candidate) ? candidate : fallback;
}

function castAndReceive(object: THREE.Object3D) {
  object.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      child.frustumCulled = true;
      const materials = Array.isArray(child.material) ? child.material : [child.material];
      materials.forEach((material) => {
        if ('roughness' in material) {
          (material as THREE.MeshStandardMaterial).roughness = Math.max(
            0.48,
            (material as THREE.MeshStandardMaterial).roughness,
          );
        }
      });
    }
  });
}

function LoadedGarment({ asset, slot }: { asset: Avatar3DAsset; slot: WardrobeSlot }) {
  const gltf = useLoader(GLTFLoader, asset.uri) as GLTF;
  const prepared = useMemo(() => {
    const copy = cloneSkeleton(gltf.scene);
    const ownedMaterials: THREE.Material[] = [];
    copy.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const source = Array.isArray(object.material) ? object.material : [object.material];
      const clones = source.map((material) => {
        const clone = material.clone();
        ownedMaterials.push(clone);
        return clone;
      });
      object.material = Array.isArray(object.material) ? clones : clones[0];
    });
    castAndReceive(copy);

    if ((asset.fit ?? 'slot') === 'slot') {
      const bounds = new THREE.Box3().setFromObject(copy);
      const size = bounds.getSize(new THREE.Vector3());
      const center = bounds.getCenter(new THREE.Vector3());
      const target = SLOT_TARGETS[slot];
      const fitScale = Math.min(
        target.size.x / Math.max(size.x, 0.001),
        target.size.y / Math.max(size.y, 0.001),
        target.size.z / Math.max(size.z, 0.001),
      );
      copy.scale.setScalar(fitScale);
      copy.position.copy(target.center).sub(center.multiplyScalar(fitScale));
    }

    return { model: copy, ownedMaterials };
  }, [asset.fit, gltf.scene, slot]);

  useEffect(
    () => () => {
      prepared.ownedMaterials.forEach((material) => material.dispose());
    },
    [prepared.ownedMaterials],
  );

  return (
    <primitive
      object={prepared.model}
      position={asset.position}
      rotation={asset.rotation}
      scale={asset.scale}
    />
  );
}

function LoadedBaseAvatar({
  asset,
  hiddenSlots,
  avatar,
  onReady,
}: {
  asset: Avatar3DAsset;
  hiddenSlots: WardrobeSlot[];
  avatar: Avatar;
  onReady?: (assetUri: string) => void;
}) {
  const gltf = useLoader(GLTFLoader, asset.uri) as GLTF;
  const prepared = useMemo(() => {
    const copy = cloneSkeleton(gltf.scene);
    const ownedMaterials: THREE.Material[] = [];
    const heads: { object: THREE.Bone; scale: THREE.Vector3 }[] = [];
    const hairs: { object: THREE.Object3D; visible: boolean }[] = [];
    const tintTargets: { role: 'hair' | 'skin' | 'eye'; materials: THREE.Material[] }[] = [];

    copy.traverse((object) => {
      if (object instanceof THREE.Bone && object.name === 'Head') {
        heads.push({ object, scale: object.scale.clone() });
      }
      if (object.name === 'Wolf3D_Hair') {
        hairs.push({ object, visible: object.visible });
      }

      if (!(object instanceof THREE.Mesh)) return;
      const sourceMaterial = object.material as THREE.Material | THREE.Material[];
      const materialWasArray = Array.isArray(sourceMaterial);
      const materials: THREE.Material[] = materialWasArray ? sourceMaterial : [sourceMaterial];
      const clonedMaterials = materials.map((material) => {
        const clone = material.clone();
        ownedMaterials.push(clone);
        return clone;
      });
      object.material = materialWasArray ? clonedMaterials : clonedMaterials[0];

      const materialRole = `${object.name} ${clonedMaterials.map((material) => material.name).join(' ')}`;
      const role = /Wolf3D_Hair/i.test(materialRole)
        ? 'hair'
        : /Wolf3D_(Skin|Head)/i.test(materialRole)
          ? 'skin'
          : /Wolf3D_Eye/i.test(materialRole)
            ? 'eye'
            : null;
      if (role) tintTargets.push({ role, materials: clonedMaterials });
    });
    castAndReceive(copy);

    if ((asset.fit ?? 'slot') === 'slot') {
      const bounds = new THREE.Box3().setFromObject(copy);
      const size = bounds.getSize(new THREE.Vector3());
      const center = bounds.getCenter(new THREE.Vector3());
      const scale = 4.62 / Math.max(size.y, 0.001);
      copy.scale.setScalar(scale);
      copy.position.set(-center.x * scale, -2.18 - bounds.min.y * scale, -center.z * scale);
    }
    return { model: copy, ownedMaterials, heads, hairs, tintTargets };
  }, [asset.fit, gltf.scene]);

  useEffect(() => {
    const hidden = new Set(hiddenSlots);
    prepared.model.traverse((object) => {
      if (object.name === 'Wolf3D_Outfit_Top') object.visible = !hidden.has('top');
      if (object.name === 'Wolf3D_Outfit_Bottom') object.visible = !hidden.has('bottom');
      if (object.name === 'Wolf3D_Outfit_Footwear') object.visible = !hidden.has('shoes');
      if (/headwear/i.test(object.name)) object.visible = !hidden.has('hat');
      if (object.name === 'Wolf3D_Glasses') object.visible = avatar.accessory === 'glasses';
    });
  }, [avatar.accessory, hiddenSlots, prepared.model]);

  useEffect(() => {
    const faceScale: Record<Avatar['faceShape'], { x: number; z: number }> = {
      oval: { x: 0.98, z: 1.01 },
      soft: { x: 1.045, z: 1.025 },
      defined: { x: 0.985, z: 0.97 },
      angular: { x: 0.95, z: 0.965 },
    };
    const shape = faceScale[avatar.faceShape];
    prepared.heads.forEach(({ object, scale }) => {
      object.scale.set(scale.x * shape.x, scale.y, scale.z * shape.z);
    });
  }, [avatar.faceShape, prepared.heads]);

  useEffect(() => {
    // Il modello locale include una pettinatura corta reale; il rasato la
    // nasconde. Non deformiamo la mesh fingendo acconciature inesistenti.
    prepared.hairs.forEach(({ object, visible }) => {
      object.visible = avatar.hairStyle !== 'buzz' && visible;
    });
  }, [avatar.hairStyle, prepared.hairs]);

  useEffect(() => {
    const colors = {
      hair: avatar.hairColor,
      skin: avatar.skinTone,
      eye: avatar.eyeColor,
    } as const;
    prepared.tintTargets.forEach(({ role, materials }) => {
      materials.forEach((material) => {
        if (!('color' in material) || !(material.color instanceof THREE.Color)) return;
        const hasTexture = 'map' in material && Boolean((material as THREE.MeshStandardMaterial).map);
        material.color.copy(
          new THREE.Color(colors[role]).lerp(new THREE.Color('#ffffff'), hasTexture ? 0.28 : 0),
        );
        material.needsUpdate = true;
      });
    });
  }, [avatar.eyeColor, avatar.hairColor, avatar.skinTone, prepared.tintTargets]);

  useEffect(() => {
    onReady?.(asset.uri);
  }, [asset.uri, onReady, prepared.model]);

  useEffect(
    () => () => {
      prepared.ownedMaterials.forEach((material) => material.dispose());
    },
    [prepared.ownedMaterials],
  );

  return (
    <primitive
      object={prepared.model}
      position={asset.position}
      rotation={asset.rotation}
      scale={asset.scale}
    />
  );
}

class ModelBoundary extends Component<
  { children: React.ReactNode; fallback: React.ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidUpdate(previous: Readonly<{ children: React.ReactNode }>) {
    if (previous.children !== this.props.children && this.state.failed) {
      this.setState({ failed: false });
    }
  }

  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function Capsule({
  position,
  rotation,
  radius,
  length,
  color,
  roughness = 0.67,
}: {
  position: [number, number, number];
  rotation?: [number, number, number];
  radius: number;
  length: number;
  color: string;
  roughness?: number;
}) {
  return (
    <mesh castShadow receiveShadow position={position} rotation={rotation}>
      <capsuleGeometry args={[radius, length, 8, 20]} />
      <meshStandardMaterial color={color} roughness={roughness} metalness={0.01} />
    </mesh>
  );
}

function ProceduralGarment({
  slot,
  garment,
  opacity = 1,
}: {
  slot: WardrobeSlot;
  garment: Garment;
  opacity?: number;
}) {
  const color = garmentColor(garment, SLOT_COLORS[slot]);
  const common = { color, roughness: 0.74, transparent: opacity < 1, opacity };

  if (slot === 'top') {
    return (
      <group>
        <mesh castShadow position={[0, 0.92, 0]} scale={[1, 1.05, 0.72]}>
          <capsuleGeometry args={[0.54, 0.72, 8, 28]} />
          <meshStandardMaterial {...common} />
        </mesh>
        <Capsule position={[-0.63, 0.92, 0]} rotation={[0, 0, -0.16]} radius={0.19} length={0.48} color={color} />
        <Capsule position={[0.63, 0.92, 0]} rotation={[0, 0, 0.16]} radius={0.19} length={0.48} color={color} />
      </group>
    );
  }

  if (slot === 'jacket') {
    return (
      <group>
        <mesh castShadow position={[0, 0.82, -0.01]} scale={[1.13, 1.14, 0.82]}>
          <capsuleGeometry args={[0.57, 0.82, 8, 28]} />
          <meshStandardMaterial {...common} />
        </mesh>
        <Capsule position={[-0.69, 0.55, 0]} rotation={[0, 0, -0.08]} radius={0.22} length={1.14} color={color} />
        <Capsule position={[0.69, 0.55, 0]} rotation={[0, 0, 0.08]} radius={0.22} length={1.14} color={color} />
        <mesh position={[0, 0.95, 0.48]} rotation={[0, 0, Math.PI / 4]}>
          <boxGeometry args={[0.08, 0.9, 0.035]} />
          <meshStandardMaterial color="#d7d2c8" roughness={0.65} />
        </mesh>
      </group>
    );
  }

  if (slot === 'bottom') {
    return (
      <group>
        <mesh castShadow position={[0, 0.03, 0]} scale={[1.08, 0.8, 0.82]}>
          <sphereGeometry args={[0.58, 28, 16]} />
          <meshStandardMaterial {...common} />
        </mesh>
        <Capsule position={[-0.28, -0.72, 0]} radius={0.27} length={1.28} color={color} />
        <Capsule position={[0.28, -0.72, 0]} radius={0.27} length={1.28} color={color} />
      </group>
    );
  }

  if (slot === 'shoes') {
    return (
      <group>
        {([-0.29, 0.29] as const).map((x) => (
          <mesh key={x} castShadow position={[x, -2.09, 0.18]} scale={[0.28, 0.19, 0.52]}>
            <sphereGeometry args={[1, 24, 12]} />
            <meshStandardMaterial {...common} />
          </mesh>
        ))}
      </group>
    );
  }

  return (
    <group>
      <mesh castShadow position={[0, 2.42, 0]} scale={[0.53, 0.22, 0.57]}>
        <sphereGeometry args={[1, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.62]} />
        <meshStandardMaterial {...common} />
      </mesh>
      <mesh castShadow position={[0, 2.35, 0.28]}>
        <boxGeometry args={[1.14, 0.06, 0.52]} />
        <meshStandardMaterial {...common} />
      </mesh>
    </group>
  );
}

function Figure({
  avatar,
  equipment,
  modelForGarment,
  baseAvatarAsset,
  reflected = false,
  onBaseReady,
}: {
  avatar: Avatar;
  equipment: SlotEquipment;
  modelForGarment?: Avatar3DProps['modelForGarment'];
  baseAvatarAsset: Avatar3DAsset | false;
  reflected?: boolean;
  onBaseReady?: (assetUri: string) => void;
}) {
  const stretch = THREE.MathUtils.clamp(avatar.heightCm / 175, 0.88, 1.12);
  const bmi = avatar.weightKg / ((avatar.heightCm / 100) ** 2);
  const width = THREE.MathUtils.clamp(0.92 + (bmi - 22) * 0.018, 0.82, 1.24);
  const equippedSlots = useMemo(
    () => Object.keys(equipment) as WardrobeSlot[],
    [equipment],
  );

  const layer = (slot: WardrobeSlot) => {
    const garment = equipment[slot];
    if (!garment) return null;
    const asset = modelForGarment?.(garment) ??
      (garment.modelUri ? { uri: garment.modelUri, fit: 'slot' as const } : undefined);
    const demoProxy =
      garment.modelUri?.startsWith('mock://') === true ||
      asset?.uri.startsWith('mock://') === true;

    if (demoProxy) {
      return (
        <ProceduralGarment
          slot={slot}
          garment={garment}
          opacity={reflected ? 0.72 : 1}
        />
      );
    }
    if (!asset) return null;

    return (
      <ModelBoundary key={`${garment.id}-${asset.uri}`} fallback={null}>
        <Suspense fallback={null}>
          <LoadedGarment asset={asset} slot={slot} />
        </Suspense>
      </ModelBoundary>
    );
  };

  return (
    <group scale={[width, stretch, width]}>
      {baseAvatarAsset ? (
        <Suspense fallback={null}>
          <LoadedBaseAvatar
            asset={baseAvatarAsset}
            hiddenSlots={equippedSlots}
            avatar={avatar}
            onReady={onBaseReady}
          />
        </Suspense>
      ) : null}

      {layer('bottom')}
      {layer('shoes')}
      {layer('top')}
      {layer('jacket')}
      {layer('hat')}
    </group>
  );
}

function Wardrobe({
  palette,
  garments,
}: {
  palette: (typeof ENVIRONMENT)[AvatarEnvironment];
  garments: Garment[];
}) {
  const displayGarments = garments.slice(0, 5);
  const railItems = displayGarments.length
    ? displayGarments
    : ([
        { id: 'demo-1', colors: ['#7c4343'], status: 'ready' },
        { id: 'demo-2', colors: ['#d7d0c6'], status: 'ready' },
        { id: 'demo-3', colors: ['#4f596a'], status: 'ready' },
        { id: 'demo-4', colors: ['#73624f'], status: 'ready' },
      ] as Pick<Garment, 'id' | 'colors' | 'status'>[]);
  return (
    <group position={[-2.25, 0, -0.46]}>
      <mesh castShadow receiveShadow position={[0, 0.05, 0]}>
        <boxGeometry args={[1.7, 4.65, 0.72]} />
        <meshStandardMaterial color={palette.accent} roughness={0.73} />
      </mesh>
      <mesh position={[0, 0.15, 0.39]}>
        <boxGeometry args={[1.46, 4.2, 0.05]} />
        <meshStandardMaterial color="#292925" roughness={0.7} />
      </mesh>
      <mesh position={[0, 1.35, 0.5]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.025, 0.025, 1.35, 12]} />
        <meshStandardMaterial color="#b89d70" metalness={0.65} roughness={0.24} />
      </mesh>
      {railItems.map((garment, index) => {
        const spacing = 1.08 / Math.max(railItems.length - 1, 1);
        const x = -0.54 + index * spacing;
        const color = garment.colors[0] ?? SLOT_COLORS.top;
        return (
        <group key={garment.id} position={[x, 0.75, 0.52]}>
          <mesh position={[0, 0.47, 0]} rotation={[0, 0, Math.PI / 4]}>
            <torusGeometry args={[0.18, 0.015, 8, 18, Math.PI]} />
            <meshStandardMaterial color="#c6a66e" metalness={0.5} roughness={0.3} />
          </mesh>
          <mesh castShadow position={[0, 0, 0]} scale={[0.34, 0.65, 0.12]}>
            <capsuleGeometry args={[0.42, 0.55, 6, 18]} />
            <meshStandardMaterial
              color={color}
              transparent={garment.status !== 'ready'}
              opacity={garment.status === 'failed' ? 0.45 : garment.status === 'processing' ? 0.72 : 1}
              roughness={0.8}
            />
          </mesh>
        </group>
        );
      })}
      {[-1.45, -1.85].map((y) => (
        <mesh key={y} castShadow position={[0, y, 0.48]}>
          <boxGeometry args={[1.4, 0.32, 0.58]} />
          <meshStandardMaterial color={palette.accent} roughness={0.74} />
        </mesh>
      ))}
    </group>
  );
}

function FloatingGarment({
  garment,
  index,
  count,
}: {
  garment: Garment;
  index: number;
  count: number;
}) {
  const group = useRef<THREE.Group>(null);
  const center = SLOT_TARGETS[garment.slot].center;
  const spacing = 1.15;
  const x = (index - (count - 1) / 2) * spacing + 0.55;
  const realModelUri =
    garment.modelUri && !garment.modelUri.startsWith('mock://')
      ? garment.modelUri
      : null;

  useFrame(({ clock }) => {
    if (!group.current) return;
    group.current.position.y = 0.15 + Math.sin(clock.elapsedTime * 1.15 + index) * 0.09;
    group.current.rotation.y = clock.elapsedTime * 0.2 + index * 0.65;
  });

  return (
    <group ref={group} position={[x, 0.15, 0.22]} scale={0.62}>
      <group position={[-center.x, -center.y, -center.z]}>
        {realModelUri ? (
          <ModelBoundary key={`${garment.id}-${realModelUri}`} fallback={null}>
            <Suspense fallback={null}>
              <LoadedGarment asset={{ uri: realModelUri, fit: 'slot' }} slot={garment.slot} />
            </Suspense>
          </ModelBoundary>
        ) : (
          <ProceduralGarment slot={garment.slot} garment={garment} />
        )}
      </group>
      <pointLight position={[0.4, 1.3, 1.4]} intensity={2.5} distance={3} color="#fff7e8" />
    </group>
  );
}

function FloatingWardrobe({ garments }: { garments: Garment[] }) {
  const visible = garments.filter((garment) => garment.status !== 'failed').slice(0, 3);
  return (
    <group>
      {visible.map((garment, index) => (
        <FloatingGarment
          key={garment.id}
          garment={garment}
          index={index}
          count={visible.length}
        />
      ))}
    </group>
  );
}

function Mirror({
  avatar,
  equipment,
  palette,
  yaw,
  baseAvatarAsset,
}: {
  avatar: Avatar;
  equipment: SlotEquipment;
  palette: (typeof ENVIRONMENT)[AvatarEnvironment];
  yaw: React.MutableRefObject<number>;
  baseAvatarAsset: Avatar3DAsset | false;
}) {
  const reflection = useRef<THREE.Group>(null);
  useFrame(() => {
    if (reflection.current) reflection.current.rotation.y = -yaw.current;
  });
  return (
    <group position={[2.17, 0.16, -0.38]}>
      <mesh castShadow position={[0, 0, 0]}>
        <boxGeometry args={[1.58, 4.58, 0.16]} />
        <meshStandardMaterial color="#ae956b" metalness={0.42} roughness={0.27} />
      </mesh>
      <mesh position={[0, 0, 0.095]}>
        <planeGeometry args={[1.38, 4.34]} />
        <meshPhysicalMaterial
          color={palette.horizon}
          metalness={0.78}
          roughness={0.18}
          clearcoat={0.8}
          clearcoatRoughness={0.16}
        />
      </mesh>
      <group ref={reflection} position={[0, -0.05, 0.13]} scale={0.53}>
        <Figure
          avatar={avatar}
          equipment={equipment}
          baseAvatarAsset={baseAvatarAsset}
          reflected
        />
      </group>
      <mesh position={[-0.38, 0.45, 0.16]} rotation={[0, 0, -0.18]}>
        <planeGeometry args={[0.13, 3.25]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.12} />
      </mesh>
    </group>
  );
}

function FashionRoom({
  avatar,
  equipment,
  environment,
  rotation,
  modelForGarment,
  baseAvatarAsset,
  wardrobeGarments,
  sceneMode,
  onBaseReady,
}: {
  avatar: Avatar;
  equipment: SlotEquipment;
  environment: AvatarEnvironment;
  rotation: React.MutableRefObject<RotationState>;
  modelForGarment?: Avatar3DProps['modelForGarment'];
  baseAvatarAsset: Avatar3DAsset | false;
  wardrobeGarments: Garment[];
  sceneMode: AvatarSceneMode;
  onBaseReady?: (assetUri: string) => void;
}) {
  const avatarGroup = useRef<THREE.Group>(null);
  const yaw = useRef(rotation.current.yaw);
  const palette = ENVIRONMENT[environment];
  const cameraProfile = CAMERA[sceneMode];
  const isEditor = sceneMode === 'editor';
  const avatarBaseY = isEditor ? 0 : 0.04;

  useFrame(({ camera, clock }, delta) => {
    const controls = rotation.current;
    if (!controls.interacting && Math.abs(controls.yawVelocity) > 0.001) {
      controls.yaw += controls.yawVelocity * delta;
      controls.yawVelocity = damp(controls.yawVelocity, 0, 5.2, delta);
    }

    // Evita la perdita di precisione dopo molte rotazioni complete, senza creare salti visivi.
    if (!controls.interacting && Math.abs(controls.yaw) > TWO_PI * 24) {
      const completedTurns = Math.trunc(controls.yaw / TWO_PI) * TWO_PI;
      controls.yaw -= completedTurns;
      yaw.current -= completedTurns;
    }

    yaw.current = damp(yaw.current, controls.yaw, controls.interacting ? 20 : 13, delta);
    if (avatarGroup.current) {
      const breath = Math.sin(clock.elapsedTime * 1.35);
      avatarGroup.current.rotation.y = yaw.current;
      avatarGroup.current.rotation.z = breath * 0.0025;
      avatarGroup.current.position.y = avatarBaseY + breath * 0.007;
    }
    const distance = damp(camera.position.z, controls.distance, 15, delta);
    camera.position.set(0, cameraProfile.targetY + 0.04, distance);
    camera.lookAt(0, cameraProfile.targetY, 0);
  });

  const background = isEditor ? '#e8e7e3' : palette.wall;

  return (
    <>
      <color attach="background" args={[background]} />
      <fog attach="fog" args={[background, isEditor ? 11.5 : 9.5, isEditor ? 18 : 16]} />
      <ambientLight intensity={isEditor ? 1.15 : 0.82} color={isEditor ? '#fffdfa' : palette.light} />
      <hemisphereLight args={[isEditor ? '#ffffff' : palette.light, isEditor ? '#aaa7a0' : palette.floor, isEditor ? 1.55 : 1.25]} />
      <directionalLight
        castShadow
        color={isEditor ? '#fff8ed' : palette.light}
        intensity={isEditor ? 3.2 : 2.7}
        position={isEditor ? [3.4, 5.8, 5.2] : [2.8, 5.7, 4.8]}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-camera-near={0.5}
        shadow-camera-far={15}
        shadow-camera-left={-4.5}
        shadow-camera-right={4.5}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
        shadow-bias={-0.0003}
      />
      <pointLight
        position={[-3.2, 1.8, 2.8]}
        color={isEditor ? '#cfddff' : palette.accent}
        intensity={isEditor ? 5.5 : 7}
        distance={8}
      />

      {isEditor ? (
        <>
          <mesh receiveShadow position={[0, -2.31, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[14, 14]} />
            <meshStandardMaterial color="#d8d6d1" roughness={0.92} metalness={0.01} />
          </mesh>
          <mesh receiveShadow position={[0, 0.34, -1.38]}>
            <planeGeometry args={[12, 6]} />
            <meshStandardMaterial color="#e8e7e3" roughness={0.96} />
          </mesh>
          <mesh receiveShadow position={[0, -2.25, 0.14]}>
            <cylinderGeometry args={[1.45, 1.55, 0.12, 64]} />
            <meshPhysicalMaterial
              color="#c9c6bf"
              roughness={0.46}
              metalness={0.08}
              clearcoat={0.36}
              clearcoatRoughness={0.5}
            />
          </mesh>
          <mesh position={[0, -2.18, 0.14]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[1.27, 0.012, 8, 64]} />
            <meshBasicMaterial color="#ffffff" transparent opacity={0.7} />
          </mesh>
          <spotLight
            position={[-2.8, 3.8, 3.6]}
            target-position={[0, 0.2, 0]}
            intensity={22}
            distance={9}
            angle={0.46}
            penumbra={0.88}
            color="#ffffff"
          />
          <spotLight
            position={[2.5, 2.2, 2.1]}
            target-position={[0, 0.55, 0]}
            intensity={10}
            distance={8}
            angle={0.52}
            penumbra={0.9}
            color="#ffe7cf"
          />
          <group ref={avatarGroup} position={[0, 0, 0.2]}>
            <Figure
              avatar={avatar}
              equipment={equipment}
              modelForGarment={modelForGarment}
              baseAvatarAsset={baseAvatarAsset}
              onBaseReady={onBaseReady}
            />
          </group>
        </>
      ) : (
        <>
          <mesh receiveShadow position={[0, -2.28, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[14, 14]} />
            <meshStandardMaterial color={palette.floor} roughness={0.84} metalness={0.025} />
          </mesh>
          <mesh receiveShadow position={[0, 0.35, -1.18]}>
            <planeGeometry args={[12, 6]} />
            <meshPhysicalMaterial color={palette.wall} roughness={0.86} clearcoat={0.06} />
          </mesh>
          {[-3.65, -1.82, 0, 1.82, 3.65].map((x) => (
            <mesh key={x} position={[x, 0.34, -1.145]}>
              <planeGeometry args={[1.62, 4.75]} />
              <meshStandardMaterial
                color={palette.horizon}
                transparent
                opacity={environment === 'night' ? 0.1 : 0.12}
                roughness={0.9}
              />
            </mesh>
          ))}
          <mesh position={[0, -2.08, -1.08]}>
            <boxGeometry args={[12, 0.16, 0.16]} />
            <meshStandardMaterial color={palette.accent} roughness={0.58} />
          </mesh>
          <mesh position={[0, 2.9, -0.72]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.065, 0.065, 5.4, 20]} />
            <meshStandardMaterial color="#817466" metalness={0.62} roughness={0.22} />
          </mesh>
          {[-1.65, -0.55, 0.55, 1.65].map((x) => (
            <spotLight
              key={x}
              position={[x, 2.82, 0.4]}
              target-position={[x * 0.22, 0.05, 0]}
              intensity={9}
              distance={7}
              angle={0.4}
              penumbra={0.82}
              color={palette.light}
            />
          ))}

          <Wardrobe palette={palette} garments={wardrobeGarments} />
          {sceneMode === 'studio' ? (
            <>
              <mesh receiveShadow position={[0, -2.245, 0.12]}>
                <cylinderGeometry args={[1.08, 1.16, 0.07, 64]} />
                <meshStandardMaterial color={palette.horizon} roughness={0.62} metalness={0.05} />
              </mesh>
              <group ref={avatarGroup} position={[0, 0.04, 0.18]}>
                <Figure
                  avatar={avatar}
                  equipment={equipment}
                  modelForGarment={modelForGarment}
                  baseAvatarAsset={baseAvatarAsset}
                  onBaseReady={onBaseReady}
                />
              </group>
              <Mirror
                avatar={avatar}
                equipment={equipment}
                palette={palette}
                yaw={yaw}
                baseAvatarAsset={baseAvatarAsset}
              />
              <mesh receiveShadow position={[0, -2.195, 0.12]} rotation={[-Math.PI / 2, 0, 0]}>
                <circleGeometry args={[1.03, 64]} />
                <shadowMaterial transparent opacity={environment === 'night' ? 0.48 : 0.25} />
              </mesh>
            </>
          ) : (
            <FloatingWardrobe garments={wardrobeGarments} />
          )}
        </>
      )}
    </>
  );
}

class SceneBoundary extends Component<
  { children: React.ReactNode; onError?: (error: Error) => void; fallback: React.ReactNode },
  { error: Error | null }
> {
  override state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  override componentDidCatch(error: Error) {
    this.props.onError?.(error);
  }

  override render() {
    return this.state.error ? this.props.fallback : this.props.children;
  }
}

export function Avatar3D({
  avatar,
  worn,
  resolve,
  modelForGarment,
  baseAvatarAsset = DEFAULT_READY_PLAYER_ME_AVATAR,
  wardrobeGarments,
  sceneMode = 'studio',
  environment = 'atelier',
  interactive = true,
  style,
  onReady,
  onError,
}: Avatar3DProps) {
  const equipment = useMemo(() => buildAvatarEquipment(worn, resolve), [resolve, worn]);
  const roomGarments = useMemo(
    () => wardrobeGarments ?? Object.values(equipment),
    [equipment, wardrobeGarments],
  );
  const cameraProfile = CAMERA[sceneMode];
  const baseAssetKey = baseAvatarAsset
    ? JSON.stringify({
        uri: String(baseAvatarAsset.uri),
        fit: baseAvatarAsset.fit ?? 'slot',
        position: baseAvatarAsset.position,
        rotation: baseAvatarAsset.rotation,
        scale: baseAvatarAsset.scale,
      })
    : 'hidden';
  const sceneKey = `${sceneMode}:${baseAssetKey}`;
  const requiresBaseAvatar = sceneMode !== 'wardrobe' && Boolean(baseAvatarAsset);
  const [canvasReadyKey, setCanvasReadyKey] = useState<string | null>(null);
  const [baseReadyKey, setBaseReadyKey] = useState<string | null>(null);
  const [failedSceneKey, setFailedSceneKey] = useState<string | null>(null);
  const notifiedReadyKey = useRef<string | null>(null);
  const assetReady =
    canvasReadyKey === sceneKey && (!requiresBaseAvatar || baseReadyKey === sceneKey);
  const ready = assetReady || failedSceneKey === sceneKey;
  const rotation = useRef<RotationState>({
    yaw: 0.12,
    distance: cameraProfile.distance,
    yawVelocity: 0,
    interacting: false,
  });
  const gestureSnapshot = useRef<GestureSnapshot>({
    touchCount: 0,
    x: 0,
    y: 0,
    pinch: 0,
    timestamp: 0,
  });

  const panResponder = useMemo(
    () => {
      const wantsControl = (event: GestureResponderEvent, dx: number, dy: number) => {
        if (!interactive) return false;
        if (event.nativeEvent.touches.length > 1) return true;
        const horizontalDistance = Math.abs(dx);
        return horizontalDistance > 4 && horizontalDistance > Math.abs(dy) * 0.82;
      };

      const beginGesture = (event: GestureResponderEvent) => {
        rotation.current.interacting = true;
        rotation.current.yawVelocity = 0;
        gestureSnapshot.current = readGestureSnapshot(event);
      };

      const moveGesture = (event: GestureResponderEvent) => {
        const previous = gestureSnapshot.current;
        const next = readGestureSnapshot(event);
        const controls = rotation.current;

        if (next.touchCount > 1) {
          if (previous.touchCount > 1 && previous.pinch > 0 && next.pinch > 0) {
            controls.distance = THREE.MathUtils.clamp(
              controls.distance * (previous.pinch / next.pinch),
              cameraProfile.minDistance,
              cameraProfile.maxDistance,
            );
          }
          controls.yawVelocity = 0;
        } else if (previous.touchCount <= 1) {
          const elapsedSeconds = THREE.MathUtils.clamp(
            (next.timestamp - previous.timestamp) / 1000,
            1 / 120,
            0.08,
          );
          // Limita solo i picchi anomali del bridge, non la rotazione completa.
          const horizontalDelta = THREE.MathUtils.clamp(next.x - previous.x, -42, 42);
          const yawDelta = horizontalDelta * ROTATION_SENSITIVITY;
          controls.yaw += yawDelta;
          const instantVelocity = THREE.MathUtils.clamp(
            yawDelta / elapsedSeconds,
            -MAX_YAW_VELOCITY,
            MAX_YAW_VELOCITY,
          );
          controls.yawVelocity = THREE.MathUtils.lerp(controls.yawVelocity, instantVelocity, 0.32);
        }

        gestureSnapshot.current = next;
      };

      const releaseGesture = () => {
        rotation.current.interacting = false;
        rotation.current.yawVelocity = THREE.MathUtils.clamp(
          rotation.current.yawVelocity,
          -MAX_YAW_VELOCITY,
          MAX_YAW_VELOCITY,
        );
        if (Math.abs(rotation.current.yawVelocity) < 0.08) rotation.current.yawVelocity = 0;
      };

      return PanResponder.create({
        onStartShouldSetPanResponder: (event) =>
          interactive && event.nativeEvent.touches.length > 1,
        onStartShouldSetPanResponderCapture: (event) =>
          interactive && event.nativeEvent.touches.length > 1,
        onMoveShouldSetPanResponder: (event, gesture) =>
          wantsControl(event, gesture.dx, gesture.dy),
        onMoveShouldSetPanResponderCapture: (event, gesture) =>
          wantsControl(event, gesture.dx, gesture.dy),
        onPanResponderGrant: beginGesture,
        onPanResponderMove: moveGesture,
        onPanResponderRelease: releaseGesture,
        onPanResponderTerminate: () => {
          rotation.current.interacting = false;
          rotation.current.yawVelocity = 0;
        },
        onPanResponderTerminationRequest: () => false,
        onShouldBlockNativeResponder: () => true,
      });
    },
    [cameraProfile.maxDistance, cameraProfile.minDistance, interactive],
  );

  const handleBaseReady = useCallback(
    (assetUri: string) => {
      if (!baseAvatarAsset || String(baseAvatarAsset.uri) !== String(assetUri)) return;
      setBaseReadyKey(sceneKey);
    },
    [baseAvatarAsset, sceneKey],
  );

  const handleSceneError = useCallback(
    (error: Error) => {
      setFailedSceneKey(sceneKey);
      onError?.(error);
    },
    [onError, sceneKey],
  );

  useEffect(() => {
    if (!assetReady || notifiedReadyKey.current === sceneKey) return;
    notifiedReadyKey.current = sceneKey;
    onReady?.();
  }, [assetReady, onReady, sceneKey]);

  const fallback = (
    <View style={styles.unavailable}>
      <Text style={styles.unavailableTitle}>Anteprima 3D non disponibile</Text>
      <Text style={styles.unavailableCopy}>Il tuo look resta salvato. Riapri la stanza per riprovare.</Text>
    </View>
  );

  return (
    <View
      accessibilityRole="adjustable"
      accessibilityLabel="Avatar 3D nella dressing room"
      accessibilityHint="Trascina a destra o sinistra per ruotare l'avatar a 360 gradi. Usa due dita per lo zoom."
      style={[styles.container, style]}
      {...panResponder.panHandlers}
    >
      <SceneBoundary key={sceneKey} fallback={fallback} onError={handleSceneError}>
        <Canvas
          shadows
          camera={{
            fov: cameraProfile.fov,
            near: 0.1,
            far: 40,
            position: [0, cameraProfile.targetY + 0.04, cameraProfile.distance],
          }}
          gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
          onCreated={({ gl }) => {
            gl.toneMapping = THREE.ACESFilmicToneMapping;
            gl.toneMappingExposure = environment === 'night' ? 1.14 : 1.02;
            gl.outputColorSpace = THREE.SRGBColorSpace;
            setCanvasReadyKey(sceneKey);
          }}
        >
          <Suspense fallback={null}>
            <FashionRoom
              avatar={avatar}
              equipment={equipment}
              environment={environment}
              rotation={rotation}
              modelForGarment={modelForGarment}
              baseAvatarAsset={baseAvatarAsset}
              wardrobeGarments={roomGarments}
              sceneMode={sceneMode}
              onBaseReady={handleBaseReady}
            />
          </Suspense>
        </Canvas>
      </SceneBoundary>
      {!ready ? (
        <View style={styles.loading} pointerEvents="none">
          <ActivityIndicator color="#ffffff" />
          <Text style={styles.loadingText}>Caricamento digital human 3D…</Text>
        </View>
      ) : null}
      {interactive && ready ? (
        <View style={styles.gestureHint} pointerEvents="none">
          <Text style={styles.gestureHintText}>360° · TRASCINA · PIZZICA PER ZOOM</Text>
        </View>
      ) : null}
    </View>
  );
}

function touchDistance(event: GestureResponderEvent) {
  const [first, second] = event.nativeEvent.touches;
  if (!first || !second) return 0;
  return Math.hypot(first.pageX - second.pageX, first.pageY - second.pageY);
}

function readGestureSnapshot(event: GestureResponderEvent): GestureSnapshot {
  const touches = event.nativeEvent.touches;
  const first = touches[0];
  const second = touches[1];
  const touchCount = Math.max(touches.length, 1);
  const x = first
    ? second
      ? (first.pageX + second.pageX) / 2
      : first.pageX
    : event.nativeEvent.pageX;
  const y = first
    ? second
      ? (first.pageY + second.pageY) / 2
      : first.pageY
    : event.nativeEvent.pageY;
  const nativeTimestamp = event.nativeEvent.timestamp;

  return {
    touchCount,
    x,
    y,
    pinch: touchDistance(event),
    timestamp: nativeTimestamp > 0 ? nativeTimestamp : Date.now(),
  };
}

function damp(current: number, target: number, lambda: number, delta: number) {
  return THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * delta));
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    height: '100%',
    overflow: 'hidden',
    backgroundColor: '#d8d3ca',
  },
  loading: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: 'rgba(18, 20, 24, 0.42)',
  },
  loadingText: { color: '#ffffff', fontSize: 11, fontWeight: '800', letterSpacing: 0.7 },
  gestureHint: {
    position: 'absolute',
    alignSelf: 'center',
    bottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(16, 17, 20, 0.76)',
  },
  gestureHintText: { color: '#ffffff', fontSize: 8, fontWeight: '900', letterSpacing: 0.7 },
  unavailable: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    backgroundColor: '#24262d',
  },
  unavailableTitle: { color: '#ffffff', fontSize: 16, fontWeight: '800', textAlign: 'center' },
  unavailableCopy: { color: '#bbbcc2', marginTop: 8, fontSize: 12, textAlign: 'center' },
});
