import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import * as VideoThumbnails from 'expo-video-thumbnails';
import { useCallback } from 'react';
import { Alert } from 'react-native';

import type { ClothingCaptureVideo } from '@/features/capture';
import { targetPhotoWidth } from '@/features/capture/photoResize';

/**
 * Selezione o scatto di una foto del capo, con ridimensionamento per non
 * appesantire storage e upload. Ritorna l'uri locale pronto o null se annullato.
 */
export function useImagePicker() {
  const processPhoto = useCallback(async (asset: ImagePicker.ImagePickerAsset) => {
    const width = targetPhotoWidth(asset.width, asset.height);
    const result = await ImageManipulator.manipulateAsync(
      asset.uri,
      width ? [{ resize: { width } }] : [],
      { compress: 0.95, format: ImageManipulator.SaveFormat.JPEG },
    );
    return result.uri;
  }, []);

  const pickFromLibrary = useCallback(async (): Promise<string | null> => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permesso negato', 'Consenti l’accesso alle foto per aggiungere capi.');
      return null;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 1,
    });
    if (res.canceled || !res.assets[0]) return null;
    return processPhoto(res.assets[0]);
  }, [processPhoto]);

  const captureFromCamera = useCallback(async (): Promise<string | null> => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permesso negato', 'Consenti la fotocamera per scansionare i capi.');
      return null;
    }
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
    if (res.canceled || !res.assets[0]) return null;
    return processPhoto(res.assets[0]);
  }, [processPhoto]);

  const prepareVideo = useCallback(
    async (asset: ImagePicker.ImagePickerAsset): Promise<ClothingCaptureVideo | null> => {
      const longEdge = Math.max(asset.width, asset.height);
      const shortEdge = Math.min(asset.width, asset.height);
      if (longEdge > 1920 || shortEdge > 1080) {
        Alert.alert(
          'Video oltre 1080p',
          'Esporta o registra il video in Full HD: il motore fotogrammetrico non accetta il 4K.',
        );
        return null;
      }
      const durationMs = asset.duration ?? 0;
      const poster = await VideoThumbnails.getThumbnailAsync(asset.uri, {
        time: Math.min(1_000, Math.max(0, Math.floor(durationMs / 3))),
        quality: 0.9,
      });
      return {
        uri: asset.uri,
        posterUri: poster.uri,
        width: asset.width,
        height: asset.height,
        durationMs,
        ...(asset.fileSize != null ? { fileSize: asset.fileSize } : {}),
        ...(asset.mimeType ? { mimeType: asset.mimeType } : {}),
      };
    },
    [],
  );

  const pickVideoFromLibrary = useCallback(async (): Promise<ClothingCaptureVideo | null> => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permesso negato', 'Consenti l’accesso ai video per digitalizzare il capo.');
      return null;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['videos'],
      videoMaxDuration: 30,
      videoExportPreset: ImagePicker.VideoExportPreset.H264_1920x1080,
    });
    if (res.canceled || !res.assets[0]) return null;
    return prepareVideo(res.assets[0]);
  }, [prepareVideo]);

  const captureVideoFromCamera = useCallback(async (): Promise<ClothingCaptureVideo | null> => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permesso negato', 'Consenti la fotocamera per registrare il capo.');
      return null;
    }
    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ['videos'],
      videoMaxDuration: 30,
      videoQuality: ImagePicker.UIImagePickerControllerQualityType.High,
      videoExportPreset: ImagePicker.VideoExportPreset.H264_1920x1080,
    });
    if (res.canceled || !res.assets[0]) return null;
    return prepareVideo(res.assets[0]);
  }, [prepareVideo]);

  return {
    pickFromLibrary,
    captureFromCamera,
    pickVideoFromLibrary,
    captureVideoFromCamera,
  };
}
