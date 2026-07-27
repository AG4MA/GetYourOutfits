import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import { createId } from './id';

const GARMENTS_DIRECTORY_NAME = 'garments';

/**
 * Un capo campione usa un colore pieno al posto della foto (es. "#2B3F8C"),
 * così l'app parte con un armadio dimostrativo senza asset né rete. I capi
 * reali hanno invece un uri di file/remoto.
 */
export function isColorPhoto(uri: string): boolean {
  return uri.startsWith('#');
}

/**
 * Sposta una foto elaborata dalla cache alla cartella documenti dell'app.
 * I file in cache possono essere rimossi dal sistema; quelli in documenti no.
 */
export async function persistGarmentPhoto(uri: string): Promise<string> {
  if (
    Platform.OS === 'web' ||
    isColorPhoto(uri) ||
    !uri.startsWith('file://') ||
    isManagedGarmentPhoto(uri)
  ) {
    return uri;
  }

  const directory = garmentDirectory();
  directory.create({ idempotent: true, intermediates: true });
  const destination = new File(directory, `${createId('garment_')}.jpg`);
  await new File(uri).copy(destination);
  return destination.uri;
}

/** Elimina soltanto le copie gestite dall'app, mai URL remoti o asset seed. */
export function removePersistedPhoto(uri: string): void {
  if (Platform.OS === 'web' || !isManagedGarmentPhoto(uri)) return;

  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // La rimozione del capo non deve fallire per un file già assente.
  }
}

/** Verifica il confine esatto della directory gestita, non l'intero document root. */
function isManagedGarmentPhoto(uri: string): boolean {
  const directoryUri = garmentDirectory().uri;
  const prefix = directoryUri.endsWith('/') ? directoryUri : `${directoryUri}/`;
  return uri.startsWith(prefix);
}

function garmentDirectory(): Directory {
  return new Directory(Paths.document, GARMENTS_DIRECTORY_NAME);
}
