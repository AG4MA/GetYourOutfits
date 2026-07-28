// 2K conserva cuciture, trama e piccoli pattern utili al texture fitting senza
// inviare alla pipeline i 12/48 MP originali della fotocamera.
const MAX_LONG_EDGE = 2048;
const MIN_SHORT_EDGE = 720;

/**
 * Riduce il peso senza far scendere il lato corto sotto il quality gate.
 * Ritorna null quando l'immagine è già piccola o le dimensioni non sono valide.
 */
export function targetPhotoWidth(width: number, height: number): number | null {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return null;
  }

  const longEdge = Math.max(width, height);
  const shortEdge = Math.min(width, height);
  if (longEdge <= MAX_LONG_EDGE || shortEdge < MIN_SHORT_EDGE) return null;

  const scaleForLongEdge = MAX_LONG_EDGE / longEdge;
  const scaleForQualityGate = MIN_SHORT_EDGE / shortEdge;
  const scale = Math.min(1, Math.max(scaleForLongEdge, scaleForQualityGate));
  const resizedWidth = Math.round(width * scale);
  return resizedWidth < width ? resizedWidth : null;
}
