import * as THREE from 'three';
import type {
  GLTF,
  GLTFLoader,
  GLTFLoaderPlugin,
  GLTFParser,
} from 'three/examples/jsm/loaders/GLTFLoader.js';

import { createAvatarTextureFailureRegistry } from './avatarRuntime';
import {
  BundledAvatarTextureLoader,
  configureExpoNativeGltfTextures,
  ExpoNativeTextureLoader,
} from './avatarTextureLoader';

describe('BundledAvatarTextureLoader', () => {
  it("decodes an Expo texture without touching Three's DOM TextureLoader", async () => {
    const domLoader = jest
      .spyOn(THREE.TextureLoader.prototype, 'load')
      .mockImplementation(() => {
        throw new Error("Property 'document' doesn't exist");
      });
    const failures = createAvatarTextureFailureRegistry();
    const resolveAssetUri = jest.fn(async () => 'file:///expo-cache/rpm-00.png');
    const getImageSize = jest.fn(async () => ({ width: 1024, height: 1024 }));
    const onLoad = jest.fn();
    const onError = jest.fn();
    let returnedTexture: THREE.Texture | undefined;
    const settled = new Promise<void>((resolve) => {
      const loader = new BundledAvatarTextureLoader(THREE.DefaultLoadingManager, {
        resolveModule: () => 101,
        failures,
        resolveAssetUri,
        getImageSize,
      });

      returnedTexture = loader.load(
        'ready-player-me-textures/rpm-00.png',
        (texture) => {
          onLoad(texture);
          resolve();
        },
        undefined,
        (error) => {
          onError(error);
          resolve();
        },
      );
    });

    await settled;

    expect(domLoader).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    expect(onLoad).toHaveBeenCalledWith(returnedTexture);
    expect(getImageSize).toHaveBeenCalledWith('file:///expo-cache/rpm-00.png');
    expect(returnedTexture).toMatchObject({
      flipY: true,
      isDataTexture: true,
      image: {
        data: { localUri: 'file:///expo-cache/rpm-00.png' },
        width: 1024,
        height: 1024,
      },
    });
    expect(failures.first()).toBeNull();
  });

  it('replaces the ESM GLTF parser texture loader used by garment reveals', () => {
    const pluginFactories: ((parser: GLTFParser) => GLTFLoaderPlugin)[] = [];
    const loader = {
      manager: THREE.DefaultLoadingManager,
      register(factory: (parser: GLTFParser) => GLTFLoaderPlugin) {
        pluginFactories.push(factory);
        return this;
      },
    };
    const failures = createAvatarTextureFailureRegistry();

    configureExpoNativeGltfTextures(loader as unknown as GLTFLoader, {
      resolveModule: (uri) => uri,
      failures,
    });

    const pluginFactory = pluginFactories.at(-1);
    expect(pluginFactory).toBeDefined();
    const parser = { textureLoader: new THREE.TextureLoader() } as GLTFParser;
    const plugin = pluginFactory?.(parser);

    expect(parser.textureLoader).toBeInstanceOf(ExpoNativeTextureLoader);
    expect(plugin).toMatchObject({ name: 'EXPO_native_textures' });

    failures.recordFailure('https://cdn.example/coat.jpg', new Error('Image decode failed'));
    expect(plugin?.afterRoot?.({} as GLTF)).rejects.toThrow('Native GLTF texture failed');
  });
});
