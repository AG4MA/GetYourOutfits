import { useCallback, useMemo, useState } from 'react';

import type { WardrobeSlot } from '@/domain/types';

import {
  buildClothingScanRequest,
  createClothingCaptureSession,
  removeCapturePhoto,
  setCapturePhoto,
  validateClothingCapture,
} from './session';
import { CLOTHING_CAPTURE_VIEWS, type ClothingCapturePhoto } from './types';

/** Controller UI-agnostic pronto per camera, galleria o wizard della route Armadio. */
export function useClothingCaptureSession() {
  const [session, setSession] = useState(createClothingCaptureSession);
  const diagnostics = useMemo(() => validateClothingCapture(session), [session]);
  const nextSuggestedView = CLOTHING_CAPTURE_VIEWS.find(
    (view) => !diagnostics.completedViews.includes(view),
  ) ?? null;

  const setPhoto = useCallback((photo: ClothingCapturePhoto) => {
    setSession((current) => setCapturePhoto(current, photo));
  }, []);

  const removePhoto = useCallback((view: ClothingCapturePhoto['view']) => {
    setSession((current) => removeCapturePhoto(current, view));
  }, []);

  const reset = useCallback(() => setSession(createClothingCaptureSession()), []);

  const toScanRequest = useCallback(
    (garment: { name: string; slot: WardrobeSlot }) =>
      buildClothingScanRequest(session, garment),
    [session],
  );

  return {
    session,
    diagnostics,
    canSubmit: diagnostics.valid,
    nextSuggestedView,
    setPhoto,
    removePhoto,
    reset,
    toScanRequest,
  };
}
