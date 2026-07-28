import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system/legacy';
import { Image, Platform } from 'react-native';
import * as THREE from 'three';
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import {
  createAvatarTextureFailureRegistry,
  type AvatarAssetSource,
  type AvatarTextureFailure,
} from './avatarRuntime';

type TextureModuleResolver = (uri: string) => AvatarAssetSource | undefined;

type TextureFailureRegistry = {
  recordFailure: (uri: string, error: unknown) => void;
  recordSuccess: (uri: string) => void;
  first: () => AvatarTextureFailure | null;
  clear: () => void;
};

export type BundledAvatarTextureLoaderOptions = {
  resolveModule: TextureModuleResolver;
  failures: TextureFailureRegistry;
  resolveAssetUri?: (source: AvatarAssetSource) => Promise<AvatarAssetSource>;
  getImageSize?: (uri: string) => Promise<{ width: number; height: number }>;
};

async function resolveBundledTextureUri(source: AvatarAssetSource): Promise<string> {
  if (typeof source === 'string' && source.startsWith('file://')) return source;
  const asset = await Asset.fromModule(source).downloadAsync();
  let uri = asset.localUri || asset.uri;
  if (!uri) throw new Error('Expo Asset downloaded the avatar texture without a URI');
  if (uri.includes(':')) return uri;

  // Le risorse raw di una build Android possono non avere uno schema. Expo GL
  // decodifica invece soltanto file locali, quindi le materializziamo in cache.
  if (!FileSystem.cacheDirectory) {
    throw new Error('Expo FileSystem cache is unavailable for the avatar texture');
  }
  const fingerprint = asset.hash || asset.name;
  const localUri = `${FileSystem.cacheDirectory}AvatarTexture-${fingerprint}.${asset.type}`;
  await FileSystem.copyAsync({ from: uri, to: localUri });
  return localUri;
}

function getNativeImageSize(uri: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    Image.getSize(uri, (width, height) => resolve({ width, height }), reject);
  });
}

/** Loader dedicato alle texture esterne del digital human incluso nel bundle. */
export class ExpoNativeTextureLoader extends THREE.Loader<THREE.Texture> {
  private readonly options: BundledAvatarTextureLoaderOptions;

  constructor(
    manager: THREE.LoadingManager,
    options: BundledAvatarTextureLoaderOptions,
  ) {
    super(manager);
    this.options = options;
  }

  override load(
    url: string,
    onLoad: (texture: THREE.Texture) => void,
    onProgress?: (event: ProgressEvent) => void,
    onError?: (error: unknown) => void,
  ): THREE.Texture {
    const texture = new THREE.Texture();
    const moduleSource = this.options.resolveModule(url);
    if (moduleSource === undefined) {
      const error = new Error(`Bundled avatar texture is missing: ${url}`);
      this.options.failures.recordFailure(url, error);
      onError?.(error);
      return texture;
    }

    const resolveAsset = this.options.resolveAssetUri ?? resolveBundledTextureUri;
    const getImageSize = this.options.getImageSize ?? getNativeImageSize;
    this.manager.itemStart(url);
    void resolveAsset(moduleSource)
      .then(async (resolvedSource) => {
        if (typeof resolvedSource !== 'string' || !resolvedSource.startsWith('file://')) {
          throw new Error('Expo did not provide a local file URI for the avatar texture');
        }
        const { width, height } = await getImageSize(resolvedSource);
        texture.image = {
          data: { localUri: resolvedSource },
          width,
          height,
        };
        texture.flipY = true;
        // WebGLTextures usa così il ramo non-DOM e passa `data.localUri` a
        // EXGLImageUtils, che decodifica direttamente PNG/JPEG nel renderer.
        (texture as THREE.Texture & { isDataTexture: boolean }).isDataTexture = true;
        texture.needsUpdate = true;
        this.options.failures.recordSuccess(url);
        onLoad(texture);
      })
      .catch((error: unknown) => {
        this.options.failures.recordFailure(url, error);
        this.manager.itemError(url);
        onError?.(error);
      })
      .finally(() => {
        this.manager.itemEnd(url);
      });

    return texture;
  }
}

/** Nome retrocompatibile che esplicita l'uso nel digital human incluso. */
export class BundledAvatarTextureLoader extends ExpoNativeTextureLoader {}

const configuredGltfLoaders = new WeakSet<object>();

/**
 * GLTFLoader ESM crea un TextureLoader ESM distinto da quello corretto dalla
 * build CJS di R3F/native. Il plugin sostituisce l'istanza direttamente nel
 * parser, includendo anche le texture esterne dei GLB remoti.
 */
export function configureExpoNativeGltfTextures(
  loader: GLTFLoader,
  options?: BundledAvatarTextureLoaderOptions,
): void {
  if (Platform.OS === 'web') return;
  if (configuredGltfLoaders.has(loader)) return;
  configuredGltfLoaders.add(loader);
  loader.register((parser) => {
    const failures = options?.failures ?? createAvatarTextureFailureRegistry();
    parser.textureLoader = new ExpoNativeTextureLoader(loader.manager, {
      resolveModule: options?.resolveModule ?? ((uri) => uri),
      failures,
      resolveAssetUri: options?.resolveAssetUri,
      getImageSize: options?.getImageSize,
    }) as unknown as THREE.TextureLoader;
    return {
      name: 'EXPO_native_textures',
      afterRoot: () => {
        const failure = failures.first();
        if (!failure) return null;
        return Promise.reject(
          new Error(`Native GLTF texture failed (${failure.uri}): ${failure.detail}`),
        );
      },
    };
  });
}
