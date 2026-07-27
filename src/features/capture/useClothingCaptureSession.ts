import { useCallback, useMemo, useState } from 'react';

import {
  buildClothingScanRequest,
  createClothingCaptureSession,
  removeCapturePhoto,
  removeCaptureVideo,
  setCapturePhoto,
  setCaptureVideo,
  validateClothingCapture,
} from './session';
import {
  CLOTHING_CAPTURE_VIEWS,
  type ClothingCapturePhoto,
  type ClothingCaptureVideo,
} from './types';

/** Controller UI-agnostic pronto per camera, galleria o wizard della route Armadio. */
export function useClothingCaptureSession() {
  const [session, setSession] = useState(createClothingCaptureSession);
  const diagnostics = useMemo(() => validateClothingCapture(session), [session]);
  const nextSuggestedView = CLOTHING_CAPTURE_VIEWS.find(
    (view) => !diagnostics.completedViews.includes(view),
  ) ?? null;

  const setPhoto = useCallback((photo: ClothingCapturePhoto) => {
    setSession((current) =>
      setCapturePhoto(photo.view === 'front' ? removeCaptureVideo(current) : current, photo),
    );
  }, []);

  const removePhoto = useCallback((view: ClothingCapturePhoto['view']) => {
    setSession((current) => {
      const withoutPhoto = removeCapturePhoto(current, view);
      return view === 'front' ? removeCaptureVideo(withoutPhoto) : withoutPhoto;
    });
  }, []);

  const setVideo = useCallback((video: ClothingCaptureVideo) => {
    setSession((current) => setCaptureVideo(current, video));
  }, []);

  const reset = useCallback(() => setSession(createClothingCaptureSession()), []);

  const toScanRequest = useCallback(() => buildClothingScanRequest(session), [session]);

  return {
    session,
    diagnostics,
    canSubmit: diagnostics.valid,
    nextSuggestedView,
    setPhoto,
    setVideo,
    removePhoto,
    reset,
    toScanRequest,
  };
}
