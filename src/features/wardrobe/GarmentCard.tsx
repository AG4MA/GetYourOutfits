import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { SLOT_LABEL } from '@/domain/labels';
import type { Garment } from '@/domain/types';
import { useTheme } from '@/theme/ThemeProvider';
import { isColorPhoto } from '@/utils/photo';

interface GarmentCardProps {
  garment: Garment;
  worn: boolean;
  onToggle: () => void;
  onDelete: () => void;
}

export function GarmentCard({ garment, worn, onToggle, onDelete }: GarmentCardProps) {
  const theme = useTheme();
  const processing = garment.status === 'processing';
  const failed = garment.status === 'failed';
  const unavailable = garment.status !== 'ready';

  return (
    <Pressable
      onPress={onToggle}
      disabled={unavailable}
      accessibilityRole="button"
      accessibilityLabel={`${garment.name}, ${SLOT_LABEL[garment.slot]}${worn ? ', indossato' : ''}`}
      accessibilityHint={unavailable ? 'Il capo non è ancora disponibile' : 'Tocca per indossare o togliere il capo'}
      accessibilityState={{ selected: worn, disabled: unavailable }}
      style={[
        styles.card,
        {
          backgroundColor: theme.colors.bg,
          borderColor: worn ? theme.colors.accent : theme.colors.line,
          borderRadius: theme.radius.md,
          opacity: unavailable ? 0.7 : 1,
        },
      ]}
    >
      <View style={styles.thumbWrap}>
        {isColorPhoto(garment.photoUri) ? (
          <View style={[styles.thumb, { backgroundColor: garment.photoUri }]} />
        ) : (
          <Image source={{ uri: garment.photoUri }} style={styles.thumb} contentFit="cover" />
        )}

        {worn ? (
          <View style={[styles.badge, { backgroundColor: theme.colors.accent }]}>
            <Text style={[styles.badgeText, { color: theme.colors.accentInk }]}>ADDOSSO</Text>
          </View>
        ) : null}

        {processing ? (
          <View style={[styles.statusStrip, { backgroundColor: theme.colors.warning }]}>
            <Text style={styles.statusText}>Elaboro il 3D…</Text>
          </View>
        ) : failed ? (
          <View style={[styles.statusStrip, { backgroundColor: theme.colors.danger }]}>
            <Text style={styles.statusText}>Scansione fallita</Text>
          </View>
        ) : null}

        <Pressable
          onPress={onDelete}
          accessibilityRole="button"
          accessibilityLabel={`Elimina ${garment.name}`}
          hitSlop={8}
          style={styles.delete}
        >
          <Text style={styles.deleteText}>✕</Text>
        </Pressable>
      </View>

      <View style={styles.meta}>
        <Text numberOfLines={1} style={[styles.name, { color: theme.colors.text }]}>
          {garment.name}
        </Text>
        <Text style={[styles.slot, { color: theme.colors.textMuted }]}>
          {SLOT_LABEL[garment.slot]}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, overflow: 'hidden' },
  thumbWrap: { position: 'relative', aspectRatio: 1 },
  thumb: { width: '100%', height: '100%' },
  badge: {
    position: 'absolute',
    top: 6,
    left: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
  },
  badgeText: { fontSize: 9, fontWeight: '700', letterSpacing: 0.5 },
  statusStrip: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingVertical: 3,
    alignItems: 'center',
  },
  statusText: { fontSize: 10, fontWeight: '700', color: '#FFFFFF' },
  delete: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  meta: { paddingHorizontal: 8, paddingVertical: 8, gap: 2 },
  name: { fontSize: 12, fontWeight: '600' },
  slot: { fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.5 },
});
