/**
 * Un capo campione usa un colore pieno al posto della foto (es. "#2B3F8C"),
 * così l'app parte con un armadio dimostrativo senza asset né rete. I capi
 * reali hanno invece un uri di file/remoto.
 */
export function isColorPhoto(uri: string): boolean {
  return uri.startsWith('#');
}
