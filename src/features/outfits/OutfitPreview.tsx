import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import type { Garment, WardrobeSlot } from '@/domain/types';
import { hasRealGarmentPresentation } from '@/services/garment/assetReadiness';
import { useTheme } from '@/theme/ThemeProvider';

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
  return hasRealGarmentPresentation(garment) ? (
    <Image
      source={{ uri: garment.assetPreview.turntablePosterUri }}
      contentFit="contain"
      transition={140}
      style={[styles.image, { backgroundColor: theme.colors.surfaceAlt }]}
    />
  ) : (
    <View style={[styles.missingVisual, { backgroundColor: theme.colors.surfaceAlt }]}>
      <Ionicons name="warning-outline" size={18} color={theme.colors.danger} />
    </View>
  );
}

/** Anteprima editoriale costruita soltanto con le acquisizioni reali dell'armadio. */
export function OutfitPreview({ garments, variant = 'card', style }: OutfitPreviewProps) {
  const theme = useTheme();
  const compact = variant === 'compact';
  const ordered = garments
    .filter(hasRealGarmentPresentation)
    .sort((left, right) => PREVIEW_PRIORITY[left.slot] - PREVIEW_PRIORITY[right.slot]);
  const hero = ordered[0];
  const supporting = ordered.slice(1, compact ? 3 : 4);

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
  missingVisual: {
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
});
