import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import type { Garment } from '@/domain/types';
import { useTheme } from '@/theme/ThemeProvider';

const ICON: Record<Garment['slot'], keyof typeof Ionicons.glyphMap> = {
  hat: 'baseball-outline',
  jacket: 'shirt-outline',
  top: 'shirt-outline',
  bottom: 'remove-outline',
  shoes: 'walk-outline',
};

interface DemoGarmentPreviewProps {
  garment: Garment;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
}

/** Preset colore delle mesh outfit già incluse nel GLB base dell'avatar. */
export function DemoGarmentPreview({
  garment,
  style,
  compact = false,
}: DemoGarmentPreviewProps) {
  const theme = useTheme();
  const color = garment.colors[0] ?? theme.colors.textMuted;

  return (
    <View
      style={[
        styles.root,
        { backgroundColor: theme.colors.surfaceAlt },
        style,
      ]}
    >
      <View
        style={[
          styles.iconStage,
          compact && styles.iconStageCompact,
          { borderColor: color, backgroundColor: `${color}22` },
        ]}
      >
        <Ionicons
          name={ICON[garment.slot]}
          size={compact ? 24 : 42}
          color={color}
        />
      </View>
      <View style={[styles.label, { backgroundColor: theme.colors.overlay }]}>
        <Text style={styles.labelTitle}>{compact ? 'PRESET' : 'PRESET AVATAR'}</Text>
        {!compact ? <Text style={styles.labelDetail}>MESH INCLUSA</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  iconStage: {
    width: 88,
    height: 88,
    borderRadius: 30,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-4deg' }],
  },
  iconStageCompact: { width: 50, height: 50, borderRadius: 17 },
  label: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    minHeight: 25,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    borderRadius: 999,
  },
  labelTitle: { color: '#FFFFFF', fontSize: 7, fontWeight: '900', letterSpacing: 0.9 },
  labelDetail: { color: 'rgba(255,255,255,0.68)', fontSize: 7, fontWeight: '800', letterSpacing: 0.5 },
});
