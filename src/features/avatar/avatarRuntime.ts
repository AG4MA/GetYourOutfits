import { Asset } from 'expo-asset';

export type AvatarAssetSource = string | number;
export type AvatarRuntimeStage = 'canvas' | 'asset' | 'scene';

export interface AvatarTextureFailure {
  uri: string;
  detail: string;
}

function normalizedAvatarAssetPath(uri: string): string {
  const unstablePath = uri.match(/[?&]unstable_path=([^&#]+)/i)?.[1];
  let source = uri;
  if (unstablePath) {
    try {
      source = decodeURIComponent(unstablePath);
    } catch {
      source = unstablePath;
    }
  }
  return source.split(/[?#]/, 1)[0]?.replaceAll('\\', '/') ?? source;
}

/**
 * GLTFLoader considera non fatale il fallimento di una texture e restituisce
 * comunque la scena. Il registro rende quel degrado osservabile, così un
 * digital human senza materiali non può essere annunciato come pronto.
 */
export function createAvatarTextureFailureRegistry() {
  const failures = new Map<string, AvatarTextureFailure>();
  const keyFor = normalizedAvatarAssetPath;

  return {
    recordFailure(uri: string, error: unknown) {
      const key = keyFor(uri);
      failures.set(key, {
        uri: key,
        detail: error instanceof Error ? error.message : String(error ?? 'Texture non leggibile'),
      });
    },
    recordSuccess(uri: string) {
      failures.delete(keyFor(uri));
    },
    first(): AvatarTextureFailure | null {
      return failures.values().next().value ?? null;
    },
    clear() {
      failures.clear();
    },
  };
}

export function createAvatarSceneKey(
  sceneMode: string,
  baseAssetKey: string,
  loadAttempt: number,
): string {
  return `${sceneMode}:${baseAssetKey}:attempt-${loadAttempt}`;
}

export interface Avatar3DDiagnostic {
  code: 'AV3D-GL-01' | 'AV3D-ASSET-02' | 'AV3D-TEX-03' | 'AV3D-SCENE-04';
  title: string;
  message: string;
  detail: string;
  stage: AvatarRuntimeStage;
}

type ExpoAssetDownload = {
  localUri?: string | null;
  uri?: string | null;
};

type ExpoAssetModule = {
  downloadAsync: () => Promise<ExpoAssetDownload>;
};

type ExpoAssetFromModule = (moduleId: number) => ExpoAssetModule;

/** Resolves a Metro module before it reaches the native Three/R3F loaders. */
export async function resolveAvatarAssetUri(
  source: AvatarAssetSource,
  fromModule: ExpoAssetFromModule = (moduleId) => Asset.fromModule(moduleId),
): Promise<AvatarAssetSource> {
  if (typeof source === 'string') {
    if (!source.trim()) throw new Error('Avatar asset URI is empty');
    return source;
  }

  const downloaded = await fromModule(source).downloadAsync();
  const uri = downloaded.localUri || downloaded.uri;
  if (!uri) throw new Error('Expo Asset downloaded the avatar without a readable URI');

  // Android may expose a Metro raw resource without a URI scheme. In that
  // case R3F must keep receiving the original module id; iOS/EAS use file://.
  return uri.includes(':') ? uri : source;
}

export function createAvatarTextureModuleResolver(
  modules: Readonly<Record<string, AvatarAssetSource>>,
) {
  return (uri: string): AvatarAssetSource | undefined => {
    const cleanUri = normalizedAvatarAssetPath(uri);
    const fileName = cleanUri?.slice(cleanUri.lastIndexOf('/') + 1);
    return fileName ? modules[fileName] : undefined;
  };
}

export type ExpoGlPixelStoreContext = {
  UNPACK_FLIP_Y_WEBGL: number;
  UNPACK_ALIGNMENT: number;
  pixelStorei: (parameter: number, value: number) => void;
};

const patchedPixelStoreContexts = new WeakSet<object>();

/** Keeps only the pixel-store operations implemented reliably by Expo GL. */
export function patchExpoGlPixelStore(context: ExpoGlPixelStoreContext): boolean {
  if (patchedPixelStoreContexts.has(context)) return false;
  const originalPixelStore = context.pixelStorei.bind(context);

  try {
    context.pixelStorei = (parameter, value) => {
      if (
        parameter === context.UNPACK_FLIP_Y_WEBGL ||
        parameter === context.UNPACK_ALIGNMENT
      ) {
        originalPixelStore(parameter, value);
      }
    };
    patchedPixelStoreContexts.add(context);
    return true;
  } catch {
    return false;
  }
}

function sanitizedRuntimeDetail(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? 'Errore non specificato');
  return (
    raw
      .replace(/(?:file|https?):\/\/[^\s"')]+/gi, '[asset]')
      .replace(/\/assets\/\?[^\s"')]+/gi, '[asset]')
      .replace(/(token|signature|key)=[^\s&]+/gi, '$1=[redacted]')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120) || 'Errore non specificato'
  );
}

export function classifyAvatar3DError(
  error: unknown,
  stage: AvatarRuntimeStage,
): Avatar3DDiagnostic {
  const detail = sanitizedRuntimeDetail(error);

  if (/texture|image|getsize|pixelstore|base64|blob/i.test(detail)) {
    return {
      code: 'AV3D-TEX-03',
      title: 'Materiali avatar non caricati',
      message: 'Le texture premium non sono state preparate dal dispositivo.',
      detail,
      stage,
    };
  }
  if (stage === 'canvas' || /webgl|glview|renderer|shader|graphic context/i.test(detail)) {
    return {
      code: 'AV3D-GL-01',
      title: 'Motore 3D non avviato',
      message: 'Expo Go non ha inizializzato il contesto grafico richiesto.',
      detail,
      stage,
    };
  }
  if (stage === 'asset' || /gltf|glb|could not load|asset|file|magic|json/i.test(detail)) {
    return {
      code: 'AV3D-ASSET-02',
      title: 'Avatar non caricato',
      message: 'Il modello premium non è stato letto dall’update installato.',
      detail,
      stage,
    };
  }
  return {
    code: 'AV3D-SCENE-04',
    title: 'Scena 3D interrotta',
    message: 'Il renderer ha fermato la scena durante la preparazione.',
    detail,
    stage,
  };
}

export class Avatar3DRuntimeError extends Error {
  readonly code: Avatar3DDiagnostic['code'];
  readonly stage: AvatarRuntimeStage;

  constructor(diagnostic: Avatar3DDiagnostic) {
    super(`${diagnostic.code}: ${diagnostic.detail}`);
    this.name = 'Avatar3DRuntimeError';
    this.code = diagnostic.code;
    this.stage = diagnostic.stage;
  }
}
