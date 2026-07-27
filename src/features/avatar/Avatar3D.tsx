/* eslint-disable react/no-unknown-property -- JSX Three usa proprietà della scena, non DOM. */
import { Canvas, useFrame, useLoader } from '@react-three/fiber/native';
import { Component, Suspense, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  PanResponder,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type PanResponderGestureState,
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
export type AvatarSceneMode = 'studio' | 'wardrobe';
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
  /** GLB full-body. `false` forza il manichino procedurale offline. */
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
  pitch: number;
  distance: number;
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
  const model = useMemo(() => {
    const copy = cloneSkeleton(gltf.scene);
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

    return copy;
  }, [asset.fit, gltf.scene, slot]);

  return (
    <primitive
      object={model}
      position={asset.position}
      rotation={asset.rotation}
      scale={asset.scale}
    />
  );
}

function LoadedBaseAvatar({
  asset,
  hiddenSlots,
}: {
  asset: Avatar3DAsset;
  hiddenSlots: WardrobeSlot[];
}) {
  const gltf = useLoader(GLTFLoader, asset.uri) as GLTF;
  const model = useMemo(() => {
    const copy = cloneSkeleton(gltf.scene);
    castAndReceive(copy);
    const hidden = new Set(hiddenSlots);
    copy.traverse((object) => {
      if (hidden.has('top') && object.name === 'Wolf3D_Outfit_Top') object.visible = false;
      if (hidden.has('bottom') && object.name === 'Wolf3D_Outfit_Bottom') object.visible = false;
      if (hidden.has('shoes') && object.name === 'Wolf3D_Outfit_Footwear') object.visible = false;
      if (hidden.has('hat') && /headwear/i.test(object.name)) object.visible = false;
    });
    if ((asset.fit ?? 'slot') === 'slot') {
      const bounds = new THREE.Box3().setFromObject(copy);
      const size = bounds.getSize(new THREE.Vector3());
      const center = bounds.getCenter(new THREE.Vector3());
      const scale = 4.62 / Math.max(size.y, 0.001);
      copy.scale.setScalar(scale);
      copy.position.set(-center.x * scale, -2.18 - bounds.min.y * scale, -center.z * scale);
    }
    return copy;
  }, [asset.fit, gltf.scene, hiddenSlots]);

  return (
    <primitive
      object={model}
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

function Hair({ avatar }: { avatar: Avatar }) {
  const long = avatar.hairStyle === 'long' || avatar.hairStyle === 'ponytail';
  const curly = avatar.hairStyle === 'curly';
  return (
    <group>
      <mesh castShadow position={[0, 2.35, -0.04]} scale={[0.47, long ? 0.62 : 0.43, 0.47]}>
        <sphereGeometry args={[1, 28, 20, 0, Math.PI * 2, 0, Math.PI * (long ? 0.92 : 0.58)]} />
        <meshStandardMaterial color={avatar.hairColor} roughness={0.92} />
      </mesh>
      {curly
        ? ([-0.3, -0.1, 0.12, 0.31] as const).map((x, index) => (
            <mesh key={x} castShadow position={[x, 2.43 + (index % 2) * 0.08, 0.04]}>
              <sphereGeometry args={[0.22, 16, 12]} />
              <meshStandardMaterial color={avatar.hairColor} roughness={0.94} />
            </mesh>
          ))
        : null}
      {avatar.hairStyle === 'ponytail' ? (
        <Capsule position={[0.42, 2.15, -0.22]} rotation={[0, 0, -0.65]} radius={0.15} length={0.52} color={avatar.hairColor} />
      ) : null}
    </group>
  );
}

function ProceduralBody({ avatar }: { avatar: Avatar }) {
  return (
    <group>
      <Capsule position={[-0.28, -0.87, 0]} radius={0.23} length={1.38} color={avatar.skinTone} />
      <Capsule position={[0.28, -0.87, 0]} radius={0.23} length={1.38} color={avatar.skinTone} />
      <mesh castShadow position={[-0.29, -2.06, 0.17]} scale={[0.26, 0.16, 0.45]}>
        <sphereGeometry args={[1, 20, 12]} />
        <meshStandardMaterial color={avatar.skinTone} roughness={0.68} />
      </mesh>
      <mesh castShadow position={[0.29, -2.06, 0.17]} scale={[0.26, 0.16, 0.45]}>
        <sphereGeometry args={[1, 20, 12]} />
        <meshStandardMaterial color={avatar.skinTone} roughness={0.68} />
      </mesh>
      <mesh castShadow position={[0, 0.63, 0]} scale={[0.89, 1.18, 0.65]}>
        <capsuleGeometry args={[0.55, 0.62, 10, 32]} />
        <meshStandardMaterial color="#bbb8b2" roughness={0.8} />
      </mesh>
      <Capsule position={[-0.67, 0.45, 0]} rotation={[0, 0, -0.08]} radius={0.18} length={1.45} color={avatar.skinTone} />
      <Capsule position={[0.67, 0.45, 0]} rotation={[0, 0, 0.08]} radius={0.18} length={1.45} color={avatar.skinTone} />
      <Capsule position={[0, 1.57, 0]} radius={0.18} length={0.22} color={avatar.skinTone} />
      <mesh castShadow position={[0, 2.05, 0]} scale={[0.78, 1.02, 0.82]}>
        <capsuleGeometry args={[0.42, 0.28, 10, 32]} />
        <meshStandardMaterial color={avatar.skinTone} roughness={0.64} />
      </mesh>
      <Hair avatar={avatar} />
      <mesh position={[-0.15, 2.1, 0.37]}>
        <sphereGeometry args={[0.035, 12, 8]} />
        <meshStandardMaterial color="#202127" roughness={0.4} />
      </mesh>
      <mesh position={[0.15, 2.1, 0.37]}>
        <sphereGeometry args={[0.035, 12, 8]} />
        <meshStandardMaterial color="#202127" roughness={0.4} />
      </mesh>
      <mesh position={[0, 1.96, 0.4]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.09, 0.012, 8, 18, Math.PI]} />
        <meshStandardMaterial color="#8b4e49" roughness={0.65} />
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
}: {
  avatar: Avatar;
  equipment: SlotEquipment;
  modelForGarment?: Avatar3DProps['modelForGarment'];
  baseAvatarAsset: Avatar3DAsset | false;
  reflected?: boolean;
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
    const fallback = <ProceduralGarment slot={slot} garment={garment} opacity={reflected ? 0.72 : 1} />;
    if (!asset || reflected) return fallback;
    return (
      <ModelBoundary key={`${garment.id}-${asset.uri}`} fallback={fallback}>
        <Suspense fallback={fallback}>
          <LoadedGarment asset={asset} slot={slot} />
        </Suspense>
      </ModelBoundary>
    );
  };

  return (
    <group scale={[width, stretch, width]}>
      {baseAvatarAsset ? (
        <ModelBoundary fallback={<ProceduralBody avatar={avatar} />}>
          <Suspense fallback={<ProceduralBody avatar={avatar} />}>
            <LoadedBaseAvatar asset={baseAvatarAsset} hiddenSlots={equippedSlots} />
          </Suspense>
        </ModelBoundary>
      ) : (
        <ProceduralBody avatar={avatar} />
      )}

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

  useFrame(({ clock }) => {
    if (!group.current) return;
    group.current.position.y = 0.15 + Math.sin(clock.elapsedTime * 1.15 + index) * 0.09;
    group.current.rotation.y = clock.elapsedTime * 0.2 + index * 0.65;
  });

  return (
    <group ref={group} position={[x, 0.15, 0.22]} scale={0.62}>
      <group position={[-center.x, -center.y, -center.z]}>
        <ProceduralGarment slot={garment.slot} garment={garment} />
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
}: {
  avatar: Avatar;
  equipment: SlotEquipment;
  environment: AvatarEnvironment;
  rotation: React.MutableRefObject<RotationState>;
  modelForGarment?: Avatar3DProps['modelForGarment'];
  baseAvatarAsset: Avatar3DAsset | false;
  wardrobeGarments: Garment[];
  sceneMode: AvatarSceneMode;
}) {
  const avatarGroup = useRef<THREE.Group>(null);
  const yaw = useRef(rotation.current.yaw);
  const palette = ENVIRONMENT[environment];

  useFrame(({ camera }) => {
    yaw.current = THREE.MathUtils.lerp(yaw.current, rotation.current.yaw, 0.14);
    if (avatarGroup.current) avatarGroup.current.rotation.y = yaw.current;
    const distance = THREE.MathUtils.lerp(camera.position.z, rotation.current.distance, 0.1);
    camera.position.set(0, rotation.current.pitch, distance);
    camera.lookAt(0, 0.15, 0);
  });

  return (
    <>
      <color attach="background" args={[palette.wall]} />
      <fog attach="fog" args={[palette.wall, 8.5, 15]} />
      <ambientLight intensity={0.9} color={palette.light} />
      <hemisphereLight args={[palette.light, palette.floor, 1.3]} />
      <directionalLight
        castShadow
        color={palette.light}
        intensity={2.5}
        position={[2.8, 5.7, 4.8]}
        shadow-mapSize-width={512}
        shadow-mapSize-height={512}
        shadow-camera-near={0.5}
        shadow-camera-far={15}
        shadow-camera-left={-4.5}
        shadow-camera-right={4.5}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
        shadow-bias={-0.0003}
      />
      <pointLight position={[-3, 1.7, 2.2]} color={palette.accent} intensity={8} distance={7} />

      <mesh receiveShadow position={[0, -2.28, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[14, 14]} />
        <meshStandardMaterial color={palette.floor} roughness={0.88} metalness={0.02} />
      </mesh>
      <mesh receiveShadow position={[0, 0.35, -1.18]}>
        <planeGeometry args={[12, 6]} />
        <meshStandardMaterial color={palette.wall} roughness={0.93} />
      </mesh>
      <mesh position={[0, 2.9, -0.72]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.07, 0.07, 5.2, 18]} />
        <meshStandardMaterial color="#6f6255" metalness={0.4} roughness={0.3} />
      </mesh>
      {[-1.65, -0.55, 0.55, 1.65].map((x) => (
        <spotLight
          key={x}
          position={[x, 2.82, 0.4]}
          target-position={[x * 0.25, 0, 0]}
          intensity={10}
          distance={7}
          angle={0.43}
          penumbra={0.75}
          color={palette.light}
        />
      ))}

      <Wardrobe palette={palette} garments={wardrobeGarments} />
      {sceneMode === 'studio' ? (
        <>
          <group ref={avatarGroup} position={[0, 0, 0.18]}>
            <Figure
              avatar={avatar}
              equipment={equipment}
              modelForGarment={modelForGarment}
              baseAvatarAsset={baseAvatarAsset}
            />
          </group>
          <Mirror
            avatar={avatar}
            equipment={equipment}
            palette={palette}
            yaw={yaw}
            baseAvatarAsset={baseAvatarAsset}
          />
        </>
      ) : (
        <FloatingWardrobe garments={wardrobeGarments} />
      )}

      {sceneMode === 'studio' ? (
        <mesh receiveShadow position={[0, -2.245, 0.12]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[1.1, 48]} />
          <shadowMaterial transparent opacity={environment === 'night' ? 0.5 : 0.28} />
        </mesh>
      ) : null}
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
  const [ready, setReady] = useState(false);
  const equipment = useMemo(() => buildAvatarEquipment(worn, resolve), [resolve, worn]);
  const roomGarments = useMemo(
    () => wardrobeGarments ?? Object.values(equipment),
    [equipment, wardrobeGarments],
  );
  const rotation = useRef<RotationState>({ yaw: 0.14, pitch: 0.2, distance: 10.1 });
  const gestureStart = useRef({ yaw: 0, pitch: 0, distance: 10.1, pinch: 0 });

  const beginGesture = (event: GestureResponderEvent) => {
    gestureStart.current = {
      yaw: rotation.current.yaw,
      pitch: rotation.current.pitch,
      distance: rotation.current.distance,
      pinch: touchDistance(event),
    };
  };

  const moveGesture = (event: GestureResponderEvent, gesture: PanResponderGestureState) => {
    if (event.nativeEvent.touches.length > 1) {
      const pinch = touchDistance(event);
      if (gestureStart.current.pinch > 0 && pinch > 0) {
        rotation.current.distance = THREE.MathUtils.clamp(
          gestureStart.current.distance * (gestureStart.current.pinch / pinch),
          7.8,
          11.2,
        );
      }
      return;
    }
    rotation.current.yaw = gestureStart.current.yaw + gesture.dx * 0.012;
    rotation.current.pitch = THREE.MathUtils.clamp(
      gestureStart.current.pitch - gesture.dy * 0.007,
      -0.45,
      0.85,
    );
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => interactive,
        onMoveShouldSetPanResponder: (_, gesture) =>
          interactive && (Math.abs(gesture.dx) > 3 || Math.abs(gesture.dy) > 3),
        onMoveShouldSetPanResponderCapture: (_, gesture) =>
          interactive && (Math.abs(gesture.dx) > 6 || Math.abs(gesture.dy) > 6),
        onPanResponderGrant: beginGesture,
        onPanResponderMove: moveGesture,
      }),
    [interactive],
  );

  const markReady = () => {
    requestAnimationFrame(() => {
      setReady(true);
      onReady?.();
    });
  };

  const handleSceneError = (error: Error) => {
    setReady(true);
    onError?.(error);
  };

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
      <SceneBoundary fallback={fallback} onError={handleSceneError}>
        <Canvas
          shadows
          camera={{ fov: 36, near: 0.1, far: 40, position: [0, 0.2, 10.1] }}
          gl={{ antialias: true, alpha: false, powerPreference: 'high-performance' }}
          onCreated={markReady}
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
            />
          </Suspense>
        </Canvas>
      </SceneBoundary>
      {!ready ? (
        <View style={styles.loading} pointerEvents="none">
          <ActivityIndicator color="#ffffff" />
          <Text style={styles.loadingText}>Preparazione atelier 3D…</Text>
        </View>
      ) : null}
      {interactive && ready ? (
        <View style={styles.gestureHint} pointerEvents="none">
          <Text style={styles.gestureHintText}>↔ TRASCINA PER RUOTARE · PIZZICA PER ZOOM</Text>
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
