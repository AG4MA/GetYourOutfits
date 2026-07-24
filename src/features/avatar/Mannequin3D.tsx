import { Canvas, useFrame } from '@react-three/fiber/native';
import { useMemo, useRef } from 'react';
import { PanResponder, View } from 'react-native';
import type { Group } from 'three';

import type { Garment, WardrobeSlot, WornGarments } from '@/domain/types';

interface Mannequin3DProps {
  skinTone: string;
  heightCm: number;
  weightKg: number;
  /** Capi indossati (opzionale): renderizzati come vestiti 3D "cartoon". */
  worn?: WornGarments;
  /** Risolutore capo per id (dallo store). */
  resolve?: (id: string | null) => Garment | undefined;
  size?: number;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

interface RotState {
  y: number;
  dragging: boolean;
  start: number;
}

/** Colore "cartoon" del capo: colore dominante, o photoUri se è già un hex. */
function garmentColor(g: Garment | undefined): string | null {
  if (!g) return null;
  if (g.colors && g.colors[0]) return g.colors[0];
  if (g.photoUri && g.photoUri.startsWith('#')) return g.photoUri;
  return '#8A8D9A'; // capo in elaborazione: grigio neutro finché non ha colore
}

/**
 * I capi 3D "cartoon": mesh semplici per slot, colorate dal colore del capo.
 * È il livello base della pipeline (foto -> colore -> vestito 3D). In futuro
 * queste mesh si sostituiscono con modelli veri senza toccare il resto.
 */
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
      {/* pantaloni: bacino + gambe */}
      {bottom ? (
        <>
          <mesh position={[0, 0.82, 0]}>
            <sphereGeometry args={[0.185, 16, 14]} />
            <meshStandardMaterial color={bottom} roughness={0.85} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={`p${s}`} position={[s * 0.1, 0.44, 0]}>
              <capsuleGeometry args={[0.1, 0.6, 6, 12]} />
              <meshStandardMaterial color={bottom} roughness={0.85} />
            </mesh>
          ))}
        </>
      ) : null}

      {/* maglia: busto */}
      {top ? (
        <mesh position={[0, 1.16, 0]}>
          <capsuleGeometry args={[0.205, 0.44, 8, 18]} />
          <meshStandardMaterial color={top} roughness={0.8} />
        </mesh>
      ) : null}

      {/* giacca: busto più grande + spalle/braccia */}
      {jacket ? (
        <>
          <mesh position={[0, 1.16, 0]}>
            <capsuleGeometry args={[0.235, 0.5, 8, 18]} />
            <meshStandardMaterial color={jacket} roughness={0.8} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={`j${s}`} position={[s * 0.29, 1.14, 0]} rotation={[0, 0, s * 0.1]}>
              <capsuleGeometry args={[0.07, 0.5, 6, 12]} />
              <meshStandardMaterial color={jacket} roughness={0.8} />
            </mesh>
          ))}
        </>
      ) : null}

      {/* scarpe */}
      {shoes
        ? [-1, 1].map((s) => (
            <mesh key={`s${s}`} position={[s * 0.1, 0.05, 0.06]}>
              <boxGeometry args={[0.14, 0.09, 0.28]} />
              <meshStandardMaterial color={shoes} roughness={0.7} />
            </mesh>
          ))
        : null}

      {/* cappello */}
      {hat ? (
        <group position={[0, 1.76, 0]}>
          <mesh position={[0, 0.02, 0]}>
            <cylinderGeometry args={[0.145, 0.15, 0.12, 20]} />
            <meshStandardMaterial color={hat} roughness={0.8} />
          </mesh>
          <mesh position={[0, -0.04, 0]}>
            <cylinderGeometry args={[0.22, 0.22, 0.02, 20]} />
            <meshStandardMaterial color={hat} roughness={0.8} />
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
    if (!rot.current.dragging) rot.current.y += delta * 0.5;
    g.rotation.y = rot.current.y;
  });

  const mat = <meshStandardMaterial color={skinTone} roughness={0.7} metalness={0.05} />;

  return (
    <group ref={group} position={[0, -0.95, 0]} scale={[girth, stretch, girth]}>
      {/* testa */}
      <mesh position={[0, 1.63, 0]}>
        <sphereGeometry args={[0.13, 24, 24]} />
        {mat}
      </mesh>
      {/* collo */}
      <mesh position={[0, 1.47, 0]}>
        <cylinderGeometry args={[0.05, 0.06, 0.1, 16]} />
        {mat}
      </mesh>
      {/* busto */}
      <mesh position={[0, 1.16, 0]}>
        <capsuleGeometry args={[0.19, 0.42, 8, 20]} />
        {mat}
      </mesh>
      {/* bacino */}
      <mesh position={[0, 0.82, 0]}>
        <sphereGeometry args={[0.17, 20, 16]} />
        {mat}
      </mesh>
      {/* braccia */}
      {[-1, 1].map((s) => (
        <mesh key={`arm${s}`} position={[s * 0.29, 1.14, 0]} rotation={[0, 0, s * 0.1]}>
          <capsuleGeometry args={[0.055, 0.52, 6, 14]} />
          {mat}
        </mesh>
      ))}
      {/* gambe */}
      {[-1, 1].map((s) => (
        <mesh key={`leg${s}`} position={[s * 0.1, 0.42, 0]}>
          <capsuleGeometry args={[0.085, 0.62, 6, 14]} />
          {mat}
        </mesh>
      ))}
      {/* piedi */}
      {[-1, 1].map((s) => (
        <mesh key={`foot${s}`} position={[s * 0.1, 0.06, 0.05]}>
          <boxGeometry args={[0.12, 0.06, 0.24]} />
          {mat}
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
    <View style={{ width: size, height: size * 1.35 }} {...pan.panHandlers}>
      <Canvas camera={{ position: [0, 0.15, 3.2], fov: 45 }} gl={{ antialias: true }}>
        <ambientLight intensity={0.75} />
        <directionalLight position={[3, 6, 4]} intensity={1.1} />
        <directionalLight position={[-4, 2, -3]} intensity={0.35} />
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
