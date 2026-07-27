/* eslint-disable react/no-unknown-property -- proprietà JSX di Three.js, non DOM. */
import { Ionicons } from '@expo/vector-icons';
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
import { PanResponder, Platform, StyleSheet, Text, View } from 'react-native';
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';

import {
  patchExpoGlPixelStore,
  type ExpoGlPixelStoreContext,
} from '@/features/avatar/avatarRuntime';
import { configureExpoNativeGltfTextures } from '@/features/avatar/avatarTextureLoader';
import {
  fetchAndValidateRemoteGlb,
  RemoteGlbError,
} from '@/features/garment3d';
import type { GarmentReconstructionArtifact } from '@/services/garment';
import { isRealGarmentModelUri } from '@/services/garment/assetReadiness';
import { useTheme } from '@/theme/ThemeProvider';

interface GarmentRevealSharedProps {
  onPreviewStateChange?: (state: GarmentPreviewState) => void;
}

type GarmentReveal3DProps = GarmentRevealSharedProps &
  (
    | {
        mode?: 'publishable';
        modelUri: string | null;
        reconstructionArtifact?: never;
      }
    | {
        mode: 'reconstruction-review';
        reconstructionArtifact: GarmentReconstructionArtifact;
        modelUri?: never;
      }
  );

export type GarmentPreviewState = 'loading' | 'ready' | 'failed';
export type GarmentRevealMode = 'publishable' | 'reconstruction-review';

function LoadedGarment({ uri, onLoaded }: { uri: string; onLoaded: () => void }) {
  const gltf = useLoader(GLTFLoader, uri, configureExpoNativeGltfTextures) as GLTF;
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

function FloatingRig({ children, yaw }: { children: ReactNode; yaw: number }) {
  const group = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!group.current) return;
    group.current.position.y = Math.sin(clock.elapsedTime * 1.15) * 0.055;
    group.current.rotation.y = yaw + clock.elapsedTime * 0.075;
  });
  return <group ref={group}>{children}</group>;
}

function ProductStage({ dark }: { dark: boolean }) {
  return (
    <group>
      <mesh receiveShadow position={[0, -1.42, 0]}>
        <cylinderGeometry args={[1.22, 1.38, 0.13, 64]} />
        <meshStandardMaterial color={dark ? '#26302C' : '#D9DDD7'} roughness={0.72} metalness={0.08} />
      </mesh>
      <mesh position={[0, -1.345, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.88, 1.08, 64]} />
        <meshBasicMaterial color={dark ? '#7FAF9D' : '#436E60'} transparent opacity={0.28} />
      </mesh>
      <mesh receiveShadow position={[0, 0, -1.28]}>
        <planeGeometry args={[6.5, 5]} />
        <meshStandardMaterial color={dark ? '#121715' : '#E6E9E4'} roughness={0.96} />
      </mesh>
    </group>
  );
}

class RevealBoundary extends Component<
  { children: ReactNode; resetKey: string; onError: (error: Error) => void },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: Error) {
    this.props.onError(error);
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

export function GarmentReveal3D(props: GarmentReveal3DProps) {
  const theme = useTheme();
  const mode = props.mode ?? 'publishable';
  const reconstructionReview = mode === 'reconstruction-review';
  const reconstructionArtifact = reconstructionReview
    ? props.reconstructionArtifact
    : null;
  const onPreviewStateChange = props.onPreviewStateChange;
  const publishableModelUri = reconstructionReview ? null : props.modelUri;
  const artifactTextureKey = reconstructionArtifact?.textureUris.join('\u0000') ?? '';
  const artifactUri = reconstructionArtifact?.uri ?? null;
  const artifactByteLength = reconstructionArtifact?.byteLength ?? null;
  const artifactSha256 = reconstructionArtifact?.sha256 ?? null;
  const artifactKind = reconstructionArtifact?.kind ?? null;
  const artifactMimeType = reconstructionArtifact?.mimeType ?? null;
  const artifactNativeSafe = reconstructionArtifact?.nativeSafe ?? null;
  const artifactWearable = reconstructionArtifact?.wearable ?? null;
  const artifactValidationKey = reconstructionArtifact
    ? [
        artifactKind,
        artifactUri,
        artifactByteLength,
        artifactSha256,
        artifactTextureKey,
        artifactNativeSafe,
        artifactWearable,
      ].join(':')
    : 'missing';
  const [validatedReview, setValidatedReview] = useState<{
    key: string;
    uri: string;
  } | null>(null);
  const [validationErrorCode, setValidationErrorCode] = useState<string | null>(null);
  const modelUri = reconstructionReview && validatedReview?.key === artifactValidationKey
    ? validatedReview.uri
    : reconstructionReview
      ? null
      : publishableModelUri;
  const [yaw, setYaw] = useState(0);
  const [previewState, setPreviewState] = useState<GarmentPreviewState>(
    reconstructionReview
      ? 'loading'
      : isRealGarmentModelUri(publishableModelUri)
        ? 'loading'
        : 'failed',
  );
  const yawRef = useRef(0);
  const startYaw = useRef(0);
  yawRef.current = yaw;
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, gesture) =>
          Math.abs(gesture.dx) > 4 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
        onPanResponderGrant: () => {
          startYaw.current = yawRef.current;
        },
        onPanResponderMove: (_, gesture) => {
          setYaw(startYaw.current + gesture.dx * 0.012);
        },
        onPanResponderTerminationRequest: () => false,
      }),
    [],
  );
  const handleLoaded = useCallback(() => {
    setValidationErrorCode(null);
    setPreviewState('ready');
  }, []);
  const handleError = useCallback((_error: Error) => {
    setValidationErrorCode('GLTF-LOAD-FAILED');
    setPreviewState('failed');
  }, []);
  const sceneKey = `${mode}:${modelUri ?? 'missing'}:${reconstructionArtifact?.sha256 ?? 'final'}:garment-reveal`;

  useEffect(() => {
    if (!reconstructionReview) {
      setValidatedReview(null);
      setValidationErrorCode(null);
      setPreviewState(isRealGarmentModelUri(publishableModelUri) ? 'loading' : 'failed');
      return;
    }

    setValidatedReview(null);
    setValidationErrorCode(null);
    setPreviewState('loading');
    if (
      !artifactUri ||
      artifactByteLength == null ||
      !artifactSha256 ||
      artifactKind !== 'reconstruction-review' ||
      artifactMimeType !== 'model/gltf-binary' ||
      artifactNativeSafe !== true ||
      artifactWearable !== false
    ) {
      setValidationErrorCode('DESCRIPTOR_INVALID');
      setPreviewState('failed');
      return;
    }

    const controller = new AbortController();
    let active = true;
    void fetchAndValidateRemoteGlb({
      kind: 'reconstruction-review',
      uri: artifactUri,
      mimeType: 'model/gltf-binary',
      byteLength: artifactByteLength,
      sha256: artifactSha256,
      textureUris: artifactTextureKey ? artifactTextureKey.split('\u0000') : [],
      nativeSafe: true,
      wearable: false,
    }, {
      allowHttpLocalhost: __DEV__,
      signal: controller.signal,
    })
      .then((validated) => {
        if (!active) return;
        setValidatedReview({
          key: artifactValidationKey,
          uri: validated.descriptor.uri,
        });
      })
      .catch((error: unknown) => {
        if (!active) return;
        setValidationErrorCode(
          error instanceof RemoteGlbError ? error.code : 'REMOTE_VALIDATION_FAILED',
        );
        setPreviewState('failed');
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    artifactByteLength,
    artifactValidationKey,
    artifactKind,
    artifactMimeType,
    artifactNativeSafe,
    artifactSha256,
    artifactTextureKey,
    artifactUri,
    artifactWearable,
    publishableModelUri,
    reconstructionReview,
  ]);

  useEffect(() => {
    onPreviewStateChange?.(previewState);
  }, [onPreviewStateChange, previewState]);

  return (
    <View
      {...panResponder.panHandlers}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={
        reconstructionReview
          ? 'Ricostruzione 3D reale del capo, ancora non indossabile'
          : 'Modello digitale reale del capo in 3D'
      }
      accessibilityHint="Scorri orizzontalmente per ruotare il capo di 360 gradi"
      accessibilityActions={[
        { name: 'decrement', label: 'Ruota a sinistra' },
        { name: 'increment', label: 'Ruota a destra' },
      ]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'increment') setYaw((value) => value + Math.PI / 6);
        if (event.nativeEvent.actionName === 'decrement') setYaw((value) => value - Math.PI / 6);
      }}
      style={[
        styles.container,
        {
          backgroundColor: theme.isDark ? '#101513' : '#E7EAE5',
          borderColor: theme.colors.line,
        },
      ]}
    >
      {isRealGarmentModelUri(modelUri) ? (
        <RevealBoundary resetKey={sceneKey} onError={handleError}>
          <Canvas
            shadows
            camera={{ position: [0, 0.15, 4.2], fov: 36, near: 0.1, far: 100 }}
            gl={{ antialias: true, alpha: false }}
            onCreated={({ gl }) => {
              if (Platform.OS !== 'web') {
                patchExpoGlPixelStore(
                  gl.getContext() as unknown as ExpoGlPixelStoreContext,
                );
              }
            }}
          >
            <color attach="background" args={[theme.isDark ? '#101513' : '#E7EAE5']} />
            <ambientLight intensity={0.95} />
            <hemisphereLight args={['#F3FFF8', theme.isDark ? '#202723' : '#B8C1BA', 1.35]} />
            <directionalLight castShadow position={[3.4, 5, 4.5]} intensity={3.5} />
            <pointLight position={[-3, 1.6, 2.2]} intensity={2.1} color="#A9E8D2" />
            <ProductStage dark={theme.isDark} />
            <FloatingRig yaw={yaw}>
              <Suspense fallback={null}>
                <LoadedGarment uri={modelUri} onLoaded={handleLoaded} />
              </Suspense>
            </FloatingRig>
          </Canvas>
        </RevealBoundary>
      ) : null}
      <View pointerEvents="none" style={styles.topChrome}>
        <View style={styles.chromePill}>
          <View
            style={[
              styles.statusDot,
              {
                backgroundColor:
                  previewState === 'failed'
                    ? theme.colors.danger
                    : previewState === 'loading'
                      ? theme.colors.warning
                      : theme.colors.success,
              },
            ]}
          />
          <Text style={styles.chromeText}>
            {previewState === 'loading'
              ? 'VERIFYING'
              : previewState === 'failed'
                ? 'ASSET ERROR'
                : reconstructionReview
                  ? 'RAW GLB REAL'
                  : 'GLB READY'}
          </Text>
        </View>
        <View style={styles.chromePill}>
          <Ionicons name="cube-outline" size={13} color="#FFFFFF" />
          <Text style={styles.chromeText}>
            {reconstructionReview ? 'NOT WEARABLE' : '360° VIEW'}
          </Text>
        </View>
      </View>
      {previewState === 'loading' ? (
        <View style={[styles.stateOverlay, { backgroundColor: theme.colors.overlay }]}>
          <View style={styles.stateIcon}>
            <Ionicons name="cube-outline" size={23} color="#D8F0E6" />
          </View>
          <Text style={styles.stateEyebrow}>
            {reconstructionReview ? 'RICOSTRUZIONE REALE' : 'ASSET IN VERIFICA'}
          </Text>
          <Text style={styles.stateTitle}>
            {reconstructionReview
              ? 'Download del GLB grezzo in validazione…'
              : 'Download e preparazione del modello reale…'}
          </Text>
        </View>
      ) : previewState === 'failed' ? (
        <View style={[styles.stateOverlay, { backgroundColor: theme.colors.overlay }]}>
          <View style={styles.stateIcon}>
            <Ionicons name="warning-outline" size={23} color="#FFFFFF" />
          </View>
          <Text style={styles.stateEyebrow}>ERRORE ASSET 3D</Text>
          <Text style={styles.stateTitle}>
            {reconstructionReview
              ? validationErrorCode ?? 'RECONSTRUCTION-GLB-LOAD'
              : 'GARMENT-GLB-MISSING'} · Il GLB non è caricabile o non supera la validazione. Il sistema non lo sostituisce con un falso risultato.
          </Text>
        </View>
      ) : null}
      {previewState === 'ready' ? (
        <View style={[styles.gestureHint, { backgroundColor: theme.colors.overlay }]}>
          <Text style={styles.gestureText}>
            {reconstructionReview ? 'REALE · IN VALIDAZIONE · ' : ''}TRASCINA PER RUOTARE · 360°
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { height: 296, overflow: 'hidden', borderRadius: 22, borderWidth: StyleSheet.hairlineWidth },
  topChrome: {
    position: 'absolute',
    top: 11,
    left: 11,
    right: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  chromePill: {
    minHeight: 30,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 9,
    borderRadius: 999,
    backgroundColor: 'rgba(12,16,14,0.7)',
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  chromeText: { color: '#FFFFFF', fontSize: 7, fontWeight: '900', letterSpacing: 0.9 },
  gestureHint: {
    position: 'absolute',
    bottom: 11,
    alignSelf: 'center',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  gestureText: { color: '#FFFFFF', fontSize: 8, fontWeight: '900', letterSpacing: 0.75 },
  stateOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 34,
  },
  stateIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    backgroundColor: 'rgba(255,255,255,0.11)',
  },
  stateEyebrow: { color: '#B9DDCF', fontSize: 9, fontWeight: '900', letterSpacing: 1.2 },
  stateTitle: { color: '#FFFFFF', fontSize: 12, lineHeight: 18, fontWeight: '700', textAlign: 'center', marginTop: 6, maxWidth: 290 },
});
