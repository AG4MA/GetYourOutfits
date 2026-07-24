import { Canvas, useFrame } from '@react-three/fiber/native';
import { useMemo, useRef } from 'react';
import { PanResponder, View } from 'react-native';
import type { Group } from 'three';

import type { Garment, WardrobeSlot, WornGarments } from '@/domain/types';

interface Mannequin3DProps {
  skinTone: string;
  heightCm: number;
  weightKg: number;
  worn?: WornGarments;
  resolve?: (id: string | null) => Garment | undefined;
  size?: number;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

interface RotState {
  y: number;
  dragging: boolean;
  start: number;
}

function garmentColor(g: Garment | undefined): string | null {
  if (!g) return null;
  if (g.colors && g.colors[0]) return g.colors[0];
  if (g.photoUri && g.photoUri.startsWith('#')) return g.photoUri;
  return '#8A8D9A';
}

/** Capi 3D "cartoon": mesh per slot colorate dal colore del capo. */
function Garments({
  worn,
  resolve,
}: {
  worn: WornGarments;
  resolve: (id: string | null) => Garment | undefined;
}) {
  const col = (slot: WardrobeSlot) => garmentColor(resolve(worn[slot]));
  const bottom = col('bottom');
  const top = col('top');
  const jacket = col('jacket');
  const shoes = col('shoes');
  const hat = col('hat');

  return (
    <>
      {bottom ? (
        <>
          <mesh position={[0, 0.86, 0]}>
            <capsuleGeometry args={[0.2, 0.12, 6, 20]} />
            <meshStandardMaterial color={bottom} roughness={0.9} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={`p${s}`} position={[s * 0.105, 0.45, 0]}>
              <capsuleGeometry args={[0.11, 0.6, 6, 16]} />
              <meshStandardMaterial color={bottom} roughness={0.9} />
            </mesh>
          ))}
        </>
      ) : null}

      {top ? (
        <mesh position={[0, 1.2, 0]}>
          <capsuleGeometry args={[0.215, 0.4, 8, 22]} />
          <meshStandardMaterial color={top} roughness={0.85} />
        </mesh>
      ) : null}

      {jacket ? (
        <>
          <mesh position={[0, 1.2, 0]}>
            <capsuleGeometry args={[0.245, 0.46, 8, 22]} />
            <meshStandardMaterial color={jacket} roughness={0.85} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh
              key={`j${s}`}
              position={[s * 0.265, 1.06, 0]}
              rotation={[0, 0, s * 0.06]}
            >
              <capsuleGeometry args={[0.075, 0.5, 6, 14]} />
              <meshStandardMaterial color={jacket} roughness={0.85} />
            </mesh>
          ))}
        </>
      ) : null}

      {shoes
        ? [-1, 1].map((s) => (
            <mesh key={`s${s}`} position={[s * 0.105, 0.04, 0.07]} scale={[1, 0.7, 1.5]}>
              <sphereGeometry args={[0.1, 16, 12]} />
              <meshStandardMaterial color={shoes} roughness={0.75} />
            </mesh>
          ))
        : null}

      {hat ? (
        <group position={[0, 1.82, 0]}>
          <mesh position={[0, 0.03, 0]}>
            <cylinderGeometry args={[0.15, 0.155, 0.14, 24]} />
            <meshStandardMaterial color={hat} roughness={0.85} />
          </mesh>
          <mesh position={[0, -0.05, 0]}>
            <cylinderGeometry args={[0.24, 0.24, 0.02, 24]} />
            <meshStandardMaterial color={hat} roughness={0.85} />
          </mesh>
        </group>
      ) : null}
    </>
  );
}

function Body({
  skinTone,
  heightCm,
  weightKg,
  worn,
  resolve,
  rot,
}: {
  skinTone: string;
  heightCm: number;
  weightKg: number;
  worn?: WornGarments;
  resolve?: (id: string | null) => Garment | undefined;
  rot: React.MutableRefObject<RotState>;
}) {
  const group = useRef<Group>(null);
  const stretch = clamp(heightCm / 175, 0.9, 1.12);
  const girth = clamp(1 + (weightKg - 70) * 0.006, 0.85, 1.3);

  useFrame((_, delta) => {
    const g = group.current;
    if (!g) return;
    if (!rot.current.dragging) rot.current.y += delta * 0.35;
    g.rotation.y = rot.current.y;
  });

  const skin = (extra?: object) => (
    <meshStandardMaterial color={skinTone} roughness={0.6} metalness={0.02} {...extra} />
  );

  return (
    <group ref={group} position={[0, -0.95, 0]} scale={[girth, stretch, girth]}>
      {/* ombra di contatto a terra */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0.02]}>
        <circleGeometry args={[0.42, 32]} />
        <meshBasicMaterial color="#000000" transparent opacity={0.16} />
      </mesh>

      {/* testa */}
      <mesh position={[0, 1.66, 0]}>
        <sphereGeometry args={[0.145, 28, 28]} />
        {skin()}
      </mesh>
      {/* collo */}
      <mesh position={[0, 1.48, 0]}>
        <cylinderGeometry args={[0.052, 0.062, 0.12, 18]} />
        {skin()}
      </mesh>
      {/* busto: due capsule per dare spalle e vita */}
      <mesh position={[0, 1.24, 0]}>
        <capsuleGeometry args={[0.2, 0.18, 10, 24]} />
        {skin()}
      </mesh>
      <mesh position={[0, 1.0, 0]}>
        <capsuleGeometry args={[0.17, 0.2, 10, 24]} />
        {skin()}
      </mesh>
      {/* bacino */}
      <mesh position={[0, 0.83, 0]}>
        <capsuleGeometry args={[0.175, 0.08, 8, 20]} />
        {skin()}
      </mesh>
      {/* braccia lungo il corpo */}
      {[-1, 1].map((s) => (
        <group key={`arm${s}`}>
          <mesh position={[s * 0.245, 1.16, 0]} rotation={[0, 0, s * 0.08]}>
            <capsuleGeometry args={[0.058, 0.34, 8, 16]} />
            {skin()}
          </mesh>
          <mesh position={[s * 0.275, 0.86, 0.01]} rotation={[0, 0, s * 0.04]}>
            <capsuleGeometry args={[0.05, 0.3, 8, 16]} />
            {skin()}
          </mesh>
        </group>
      ))}
      {/* gambe */}
      {[-1, 1].map((s) => (
        <mesh key={`leg${s}`} position={[s * 0.105, 0.44, 0]}>
          <capsuleGeometry args={[0.088, 0.66, 8, 16]} />
          {skin()}
        </mesh>
      ))}
      {/* piedi arrotondati */}
      {[-1, 1].map((s) => (
        <mesh key={`foot${s}`} position={[s * 0.105, 0.05, 0.06]} scale={[1, 0.7, 1.5]}>
          <sphereGeometry args={[0.085, 16, 12]} />
          {skin()}
        </mesh>
      ))}

      {worn && resolve ? <Garments worn={worn} resolve={resolve} /> : null}
    </group>
  );
}

export function Mannequin3D({
  skinTone,
  heightCm,
  weightKg,
  worn,
  resolve,
  size = 220,
}: Mannequin3DProps) {
  const rot = useRef<RotState>({ y: 0, dragging: false, start: 0 });

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          rot.current.dragging = true;
          rot.current.start = rot.current.y;
        },
        onPanResponderMove: (_e, gesture) => {
          rot.current.y = rot.current.start + gesture.dx * 0.012;
        },
        onPanResponderRelease: () => {
          rot.current.dragging = false;
        },
        onPanResponderTerminate: () => {
          rot.current.dragging = false;
        },
      }),
    [],
  );

  return (
    <View style={{ width: size, height: size * 1.4 }} {...pan.panHandlers}>
      <Canvas camera={{ position: [0, 0.35, 3.1], fov: 42 }} gl={{ antialias: true }}>
        <hemisphereLight args={['#ffffff', '#b0ada5', 1.0]} />
        <directionalLight position={[3, 6, 5]} intensity={1.15} />
        <directionalLight position={[-4, 2, -3]} intensity={0.3} />
        <Body
          skinTone={skinTone}
          heightCm={heightCm}
          weightKg={weightKg}
          worn={worn}
          resolve={resolve}
          rot={rot}
        />
      </Canvas>
    </View>
  );
}
