import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useCallback } from 'react';
import { Alert } from 'react-native';

/**
 * Selezione o scatto di una foto del capo, con ridimensionamento per non
 * appesantire storage e upload. Ritorna l'uri locale pronto o null se annullato.
 */
export function useImagePicker() {
  const process = useCallback(async (uri: string) => {
    const result = await ImageManipulator.manipulateAsync(
      uri,
      [{ resize: { width: 1024 } }],
      { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG },
    );
    return result.uri;
  }, []);

  const pickFromLibrary = useCallback(async (): Promise<string | null> => {
    try {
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
      return await process(res.assets[0].uri);
    } catch {
      Alert.alert('Foto non disponibile', 'Non siamo riusciti ad aprire la galleria. Riprova.');
      return null;
    }
  }, [process]);

  const captureFromCamera = useCallback(async (): Promise<string | null> => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert('Permesso negato', 'Consenti la fotocamera per scansionare i capi.');
        return null;
      }
      const res = await ImagePicker.launchCameraAsync({ quality: 1 });
      if (res.canceled || !res.assets[0]) return null;
      return await process(res.assets[0].uri);
    } catch {
      Alert.alert('Fotocamera non disponibile', 'Non siamo riusciti ad aprire la fotocamera. Riprova.');
      return null;
    }
  }, [process]);

  return { pickFromLibrary, captureFromCamera };
}
