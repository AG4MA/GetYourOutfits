import { Canvas, useFrame } from '@react-three/fiber/native';
import { useMemo, useRef } from 'react';
import { PanResponder, View } from 'react-native';
import type { Group } from 'three';

interface Mannequin3DProps {
  /** Colore pelle (hex). */
  skinTone: string;
  /** Altezza in cm: allunga il corpo. */
  heightCm: number;
  /** Peso in kg: ingrossa il corpo. */
  weightKg: number;
  /** Lato del riquadro (l'altezza è size * 1.35). */
  size?: number;
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Stato di rotazione condiviso tra il gesto (fuori dal Canvas) e la scena. */
interface RotState {
  y: number;
  dragging: boolean;
  start: number;
}

/**
 * Manichino base costruito con primitive 3D (three.js). Ruota da solo quando
 * è fermo e segue il dito quando lo trascini. È volutamente leggero: gira
 * fluido anche dentro Expo Go su telefoni datati. È il primo passo verso
 * l'avatar 3D vero e i capi 3D.
 */
function Body({
  skinTone,
  heightCm,
  weightKg,
  rot,
}: {
  skinTone: string;
  heightCm: number;
  weightKg: number;
  rot: React.MutableRefObject<RotState>;
}) {
  const group = useRef<Group>(null);
  const stretch = clamp(heightCm / 175, 0.9, 1.12);
  const girth = clamp(1 + (weightKg - 70) * 0.006, 0.85, 1.3);

  useFrame((_, delta) => {
    const g = group.current;
    if (!g) return;
    if (!rot.current.dragging) rot.current.y += delta * 0.5; // auto-rotazione lenta
    g.rotation.y = rot.current.y;
  });

  const mat = <meshStandardMaterial color={skinTone} roughness={0.7} metalness={0.05} />;

  return (
    <group ref={group} position={[0, -0.95, 0]} scale={[girth, stretch, girth]}>
      {/* testa */}
      <mesh position={[0, 1.63, 0]} castShadow>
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
    </group>
  );
}

export function Mannequin3D({
  skinTone,
  heightCm,
  weightKg,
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
          rot={rot}
        />
      </Canvas>
    </View>
  );
}
