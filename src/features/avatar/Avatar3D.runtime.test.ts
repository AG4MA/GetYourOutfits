import {
  classifyAvatar3DError,
  createAvatarSceneKey,
  createAvatarTextureFailureRegistry,
  createAvatarTextureModuleResolver,
  patchExpoGlPixelStore,
  resolveAvatarAssetUri,
} from './avatarRuntime';

describe('Avatar3D native runtime', () => {
  it('changes the error-boundary key for every retry attempt', () => {
    const first = createAvatarSceneKey('studio', 'premium-local-avatar', 0);
    const retry = createAvatarSceneKey('studio', 'premium-local-avatar', 1);

    expect(first).toBe('studio:premium-local-avatar:attempt-0');
    expect(retry).toBe('studio:premium-local-avatar:attempt-1');
    expect(retry).not.toBe(first);
  });

  it('resolves Metro module ids before they reach GLTFLoader', async () => {
    const downloadAsync = jest.fn(async () => ({
      localUri: 'file:///expo-cache/avatar.glb',
      uri: 'https://updates.example/avatar.glb',
    }));
    const fromModule = jest.fn(() => ({ downloadAsync }));

    await expect(resolveAvatarAssetUri(42, fromModule)).resolves.toBe(
      'file:///expo-cache/avatar.glb',
    );
    expect(fromModule).toHaveBeenCalledWith(42);
    expect(downloadAsync).toHaveBeenCalledTimes(1);
  });

  it('keeps explicit file and remote URIs unchanged', async () => {
    const fromModule = jest.fn();

    await expect(resolveAvatarAssetUri('file:///avatar.glb', fromModule)).resolves.toBe(
      'file:///avatar.glb',
    );
    await expect(resolveAvatarAssetUri('https://cdn.example/avatar.glb', fromModule)).resolves.toBe(
      'https://cdn.example/avatar.glb',
    );
    expect(fromModule).not.toHaveBeenCalled();
  });

  it('maps GLB texture filenames to bundled Metro module ids', () => {
    const resolveTexture = createAvatarTextureModuleResolver({
      'rpm-00.png': 101,
      'rpm-01.jpg': 102,
    });

    expect(resolveTexture('ready-player-me-textures/rpm-00.png')).toBe(101);
    expect(resolveTexture('file:///cache/ready-player-me-textures/rpm-01.jpg?update=7')).toBe(102);
    expect(
      resolveTexture(
        '/assets/?unstable_path=.%2Fassets%2Fmodels%2Fready-player-me-textures%2Frpm-00.png',
      ),
    ).toBe(101);
    expect(resolveTexture('ready-player-me-textures/missing.jpg')).toBeUndefined();
  });

  it('keeps texture decode failures observable until the same asset succeeds', () => {
    const failures = createAvatarTextureFailureRegistry();
    failures.recordFailure(
      'ready-player-me-textures/rpm-03.jpg?update=7',
      new Error('Image decode failed'),
    );

    expect(failures.first()).toMatchObject({
      uri: 'ready-player-me-textures/rpm-03.jpg',
      detail: 'Image decode failed',
    });

    failures.recordSuccess('ready-player-me-textures/rpm-03.jpg');
    expect(failures.first()).toBeNull();
  });

  it('forwards only the pixel-store operations supported by Expo GL', () => {
    const calls: [number, number][] = [];
    const context = {
      UNPACK_FLIP_Y_WEBGL: 0x9240,
      UNPACK_ALIGNMENT: 0x0cf5,
      pixelStorei(parameter: number, value: number) {
        calls.push([parameter, value]);
      },
    };

    expect(patchExpoGlPixelStore(context)).toBe(true);
    context.pixelStorei(context.UNPACK_FLIP_Y_WEBGL, 1);
    context.pixelStorei(context.UNPACK_ALIGNMENT, 4);
    context.pixelStorei(0x9241, 1);

    expect(calls).toEqual([
      [context.UNPACK_FLIP_Y_WEBGL, 1],
      [context.UNPACK_ALIGNMENT, 4],
    ]);
    expect(patchExpoGlPixelStore(context)).toBe(false);
  });

  it.each([
    ['Error creating WebGL context', 'canvas', 'AV3D-GL-01'],
    ['Could not load 42: File not found', 'asset', 'AV3D-ASSET-02'],
    ["THREE.GLTFLoader: Couldn't load texture rpm-00.png", 'asset', 'AV3D-TEX-03'],
    ['Cannot read properties of undefined', 'scene', 'AV3D-SCENE-04'],
  ] as const)('classifies %s as %s', (message, stage, code) => {
    expect(classifyAvatar3DError(new Error(message), stage)).toMatchObject({ code });
  });

  it('sanitizes runtime details shown to the user', () => {
    const diagnostic = classifyAvatar3DError(
      new Error('Could not load file:///private/user/alessandro/avatar.glb?token=secret-value'),
      'asset',
    );

    expect(diagnostic.detail).not.toContain('alessandro');
    expect(diagnostic.detail).not.toContain('secret-value');
    expect(diagnostic.detail.length).toBeLessThanOrEqual(120);
  });
});
