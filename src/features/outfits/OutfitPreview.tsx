import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import type { Garment, WardrobeSlot } from '@/domain/types';
import { useTheme } from '@/theme/ThemeProvider';
import { isColorPhoto } from '@/utils/photo';

const PREVIEW_PRIORITY: Record<WardrobeSlot, number> = {
  jacket: 0,
  top: 1,
  bottom: 2,
  shoes: 3,
  hat: 4,
};

interface OutfitPreviewProps {
  garments: Garment[];
  variant?: 'card' | 'compact';
  style?: StyleProp<ViewStyle>;
}

function GarmentVisual({ garment }: { garment: Garment }) {
  const theme = useTheme();
  return isColorPhoto(garment.photoUri) ? (
    <View style={[styles.colorVisual, { backgroundColor: garment.photoUri }]}>
      <Ionicons name="shirt-outline" size={18} color="rgba(255,255,255,0.82)" />
    </View>
  ) : (
    <Image
      source={{ uri: garment.photoUri }}
      contentFit="cover"
      transition={140}
      style={[styles.image, { backgroundColor: theme.colors.surfaceAlt }]}
    />
  );
}

/** Anteprima editoriale costruita soltanto con le acquisizioni reali dell'armadio. */
export function OutfitPreview({ garments, variant = 'card', style }: OutfitPreviewProps) {
  const theme = useTheme();
  const compact = variant === 'compact';
  const ordered = [...garments].sort(
    (left, right) => PREVIEW_PRIORITY[left.slot] - PREVIEW_PRIORITY[right.slot],
  );
  const hero = ordered[0];
  const supporting = ordered.slice(1, compact ? 3 : 4);
  const containsDemo = ordered.some((garment) => isColorPhoto(garment.photoUri));

  return (
    <View
      accessibilityLabel={
        ordered.length
          ? `Anteprima outfit con ${ordered.length} ${ordered.length === 1 ? 'capo' : 'capi'}`
          : 'Anteprima outfit non disponibile'
      }
      style={[
        styles.root,
        compact && styles.rootCompact,
        { backgroundColor: theme.colors.surfaceAlt },
        style,
      ]}
    >
      {hero ? (
        <GarmentVisual garment={hero} />
      ) : (
        <View style={styles.empty}>
          <Ionicons name="images-outline" size={compact ? 18 : 24} color={theme.colors.textSubtle} />
        </View>
      )}

      {supporting.length ? (
        <View
          style={[
            styles.supporting,
            compact && styles.supportingCompact,
            { backgroundColor: theme.colors.surfaceRaised, borderColor: theme.colors.surfaceRaised },
          ]}
        >
          {supporting.map((garment) => (
            <View key={garment.id} style={styles.supportingItem}>
              <GarmentVisual garment={garment} />
            </View>
          ))}
        </View>
      ) : null}

      {hero?.status === 'processing' ? (
        <View style={[styles.processing, { backgroundColor: theme.colors.warning }]}>
          <Ionicons name="time-outline" size={compact ? 9 : 11} color="#FFFFFF" />
        </View>
      ) : null}
      {containsDemo ? (
        <View style={[styles.demo, compact && styles.demoCompact]}>
          <Text style={[styles.demoText, compact && styles.demoTextCompact]}>DEMO</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    width: '100%',
    height: '100%',
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 20,
  },
  rootCompact: { borderRadius: 14 },
  image: { width: '100%', height: '100%' },
  colorVisual: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  supporting: {
    position: 'absolute',
    left: 7,
    right: 7,
    bottom: 7,
    height: 45,
    flexDirection: 'row',
    gap: 3,
    padding: 3,
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  supportingCompact: {
    left: 4,
    right: 4,
    bottom: 4,
    height: 23,
    gap: 2,
    padding: 2,
    borderRadius: 7,
  },
  supportingItem: { flex: 1, overflow: 'hidden', borderRadius: 8 },
  processing: {
    position: 'absolute',
    top: 7,
    right: 7,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  demo: {
    position: 'absolute',
    top: 7,
    left: 7,
    minHeight: 20,
    justifyContent: 'center',
    paddingHorizontal: 6,
    borderRadius: 7,
    backgroundColor: 'rgba(16,18,17,0.76)',
  },
  demoCompact: { top: 3, left: 3, minHeight: 14, paddingHorizontal: 4, borderRadius: 5 },
  demoText: { color: '#FFFFFF', fontSize: 7, fontWeight: '900', letterSpacing: 0.7 },
  demoTextCompact: { fontSize: 5, letterSpacing: 0.4 },
});
