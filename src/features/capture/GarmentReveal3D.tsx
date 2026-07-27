/* eslint-disable react/no-unknown-property -- proprietà JSX di Three.js, non DOM. */
import { Canvas, useFrame, useLoader } from '@react-three/fiber/native';
import {
  Component,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { PanResponder, StyleSheet, Text, View } from 'react-native';
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';

import type { WardrobeSlot } from '@/domain/types';
import { useTheme } from '@/theme/ThemeProvider';

interface GarmentReveal3DProps {
  modelUri: string | null;
  slot: WardrobeSlot;
  color?: string;
  demoProxy?: boolean;
  onPreviewStateChange?: (state: GarmentPreviewState) => void;
}

export type GarmentPreviewState = 'demo' | 'loading' | 'ready' | 'failed';

function isLoadableModel(uri: string | null): uri is string {
  return Boolean(uri && !uri.startsWith('mock://'));
}

function LoadedGarment({ uri, onLoaded }: { uri: string; onLoaded: () => void }) {
  const gltf = useLoader(GLTFLoader, uri) as GLTF;
  const model = useMemo(() => {
    const copy = cloneSkeleton(gltf.scene);
    copy.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    const bounds = new THREE.Box3().setFromObject(copy);
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    const scale = 2.45 / Math.max(size.x, size.y, size.z, 0.001);
    copy.scale.setScalar(scale);
    copy.position.copy(center).multiplyScalar(-scale);
    return copy;
  }, [gltf.scene]);

  useEffect(onLoaded, [onLoaded]);

  return <primitive object={model} />;
}

function DemoGarment({ slot, color }: { slot: WardrobeSlot; color: string }) {
  const material = () => (
    <meshStandardMaterial color={color} roughness={0.58} metalness={0.04} />
  );

  if (slot === 'bottom') {
    return (
      <group position={[0, 0.05, 0]}>
        <mesh castShadow position={[-0.32, -0.5, 0]}>{/* gamba sinistra */}
          <boxGeometry args={[0.52, 1.75, 0.38]} />
          {material()}
        </mesh>
        <mesh castShadow position={[0.32, -0.5, 0]}>
          <boxGeometry args={[0.52, 1.75, 0.38]} />
          {material()}
        </mesh>
        <mesh castShadow position={[0, 0.48, 0]}>
          <boxGeometry args={[1.2, 0.36, 0.42]} />
          {material()}
        </mesh>
      </group>
    );
  }

  if (slot === 'shoes') {
    return (
      <group position={[0, -0.15, 0]}>
        {[-0.48, 0.48].map((x) => (
          <mesh key={x} castShadow position={[x, 0, 0.18]}>
            <boxGeometry args={[0.72, 0.42, 1.22]} />
            {material()}
          </mesh>
        ))}
      </group>
    );
  }

  if (slot === 'hat') {
    return (
      <group>
        <mesh castShadow position={[0, 0.18, 0]}>
          <sphereGeometry args={[0.82, 32, 22, 0, Math.PI * 2, 0, Math.PI / 2]} />
          {material()}
        </mesh>
        <mesh castShadow position={[0, 0, 0.32]}>
          <boxGeometry args={[1.35, 0.12, 0.72]} />
          {material()}
        </mesh>
      </group>
    );
  }

  const jacket = slot === 'jacket';
  return (
    <group>
      <mesh castShadow>
        <boxGeometry args={[1.35, jacket ? 1.9 : 1.65, 0.42]} />
        {material()}
      </mesh>
      <mesh castShadow position={[-0.91, 0.02, 0]} rotation={[0, 0, -0.12]}>
        <capsuleGeometry args={[0.23, 1.35, 8, 16]} />
        {material()}
      </mesh>
      <mesh castShadow position={[0.91, 0.02, 0]} rotation={[0, 0, 0.12]}>
        <capsuleGeometry args={[0.23, 1.35, 8, 16]} />
        {material()}
      </mesh>
      {jacket ? (
        <mesh position={[0, 0.1, 0.225]}>
          <boxGeometry args={[0.035, 1.45, 0.025]} />
          <meshStandardMaterial color="#D8D4CA" roughness={0.4} />
        </mesh>
      ) : null}
    </group>
  );
}

function FloatingRig({ children, yaw }: { children: ReactNode; yaw: number }) {
  const group = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!group.current) return;
    group.current.position.y = Math.sin(clock.elapsedTime * 1.25) * 0.09;
    group.current.rotation.y = yaw + clock.elapsedTime * 0.12;
  });
  return <group ref={group}>{children}</group>;
}

class RevealBoundary extends Component<
  { children: ReactNode; resetKey: string; onError: () => void },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch() {
    this.props.onError();
  }

  override componentDidUpdate(previous: Readonly<{ resetKey: string }>) {
    if (previous.resetKey !== this.props.resetKey && this.state.failed) {
      this.setState({ failed: false });
    }
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function GarmentReveal3D({
  modelUri,
  slot,
  color = '#395D56',
  demoProxy = false,
  onPreviewStateChange,
}: GarmentReveal3DProps) {
  const theme = useTheme();
  const [yaw, setYaw] = useState(0);
  const [previewState, setPreviewState] = useState<GarmentPreviewState>(
    demoProxy ? 'demo' : isLoadableModel(modelUri) ? 'loading' : 'failed',
  );
  const yawRef = useRef(0);
  const startYaw = useRef(0);
  yawRef.current = yaw;
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dx) > 2,
        onPanResponderGrant: () => {
          startYaw.current = yawRef.current;
        },
        onPanResponderMove: (_, gesture) => {
          setYaw(startYaw.current + gesture.dx * 0.012);
        },
      }),
    [],
  );
  const proxy = <DemoGarment slot={slot} color={color} />;
  const handleLoaded = useCallback(() => setPreviewState('ready'), []);
  const handleError = useCallback(() => setPreviewState('failed'), []);

  useEffect(() => {
    setPreviewState(demoProxy ? 'demo' : isLoadableModel(modelUri) ? 'loading' : 'failed');
  }, [demoProxy, modelUri]);

  useEffect(() => {
    onPreviewStateChange?.(previewState);
  }, [onPreviewStateChange, previewState]);

  return (
    <View
      {...panResponder.panHandlers}
      style={[styles.container, { backgroundColor: theme.isDark ? '#101615' : '#E8ECE8' }]}
    >
      <Canvas
        shadows
        camera={{ position: [0, 0.15, 4.2], fov: 36, near: 0.1, far: 100 }}
        gl={{ antialias: true, alpha: true }}
      >
        <ambientLight intensity={1.2} />
        <directionalLight castShadow position={[3, 5, 4]} intensity={3.2} />
        <pointLight position={[-3, 1, 2]} intensity={1.8} color="#A9E8D2" />
        <FloatingRig yaw={yaw}>
          {demoProxy ? (
            proxy
          ) : isLoadableModel(modelUri) ? (
            <RevealBoundary
              resetKey={modelUri}
              onError={handleError}
            >
              <Suspense fallback={null}>
                <LoadedGarment uri={modelUri} onLoaded={handleLoaded} />
              </Suspense>
            </RevealBoundary>
          ) : (
            null
          )}
        </FloatingRig>
      </Canvas>
      {previewState === 'loading' ? (
        <View style={[styles.stateOverlay, { backgroundColor: theme.colors.overlay }]}>
          <Text style={styles.stateEyebrow}>GLB VALIDATO</Text>
          <Text style={styles.stateTitle}>Caricamento modello reale…</Text>
        </View>
      ) : previewState === 'failed' ? (
        <View style={[styles.stateOverlay, { backgroundColor: theme.colors.overlay }]}>
          <Text style={styles.stateEyebrow}>ERRORE ASSET 3D</Text>
          <Text style={styles.stateTitle}>Il GLB non è caricabile. Nessun proxy è stato mostrato.</Text>
        </View>
      ) : null}
      {previewState === 'ready' || previewState === 'demo' ? (
        <View style={[styles.gestureHint, { backgroundColor: theme.colors.overlay }]}>
          <Text style={styles.gestureText}>TRASCINA PER RUOTARE · 360°</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { height: 330, overflow: 'hidden', borderRadius: 28 },
  gestureHint: {
    position: 'absolute',
    bottom: 14,
    alignSelf: 'center',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  gestureText: { color: '#FFFFFF', fontSize: 9, fontWeight: '800', letterSpacing: 0.8 },
  stateOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 34,
  },
  stateEyebrow: { color: '#B9DDCF', fontSize: 9, fontWeight: '900', letterSpacing: 1.2 },
  stateTitle: { color: '#FFFFFF', fontSize: 13, lineHeight: 19, fontWeight: '700', textAlign: 'center', marginTop: 7 },
});
