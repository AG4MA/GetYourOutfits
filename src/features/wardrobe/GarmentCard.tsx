import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { SLOT_LABEL } from '@/domain/labels';
import type { Garment } from '@/domain/types';
import { env } from '@/config/env';
import { useTheme } from '@/theme/ThemeProvider';
import { isColorPhoto } from '@/utils/photo';

interface GarmentCardProps {
  garment: Garment;
  worn: boolean;
  onToggle: () => void;
  onDelete: () => void;
  onRetry: () => void;
  onInspect: () => void;
}

export function GarmentCard({
  garment,
  worn,
  onToggle,
  onDelete,
  onRetry,
  onInspect,
}: GarmentCardProps) {
  const theme = useTheme();
  const processing = garment.status === 'processing';
  const failed = garment.status === 'failed';
  const demoProxy = env.useMockBackend || garment.modelUri?.startsWith('mock://');

  return (
    <Pressable
      onPress={failed ? onRetry : onToggle}
      disabled={processing}
      accessibilityRole="button"
      accessibilityLabel={failed ? `Riprova la scansione di ${garment.name}` : garment.name}
      accessibilityState={{ selected: worn, disabled: processing }}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: theme.colors.surfaceRaised,
          borderColor: worn ? theme.colors.accent : 'transparent',
          borderRadius: theme.radius.lg,
          shadowColor: theme.colors.shadow,
          opacity: processing ? 0.82 : pressed ? 0.9 : 1,
          transform: [{ scale: pressed ? 0.99 : 1 }],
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
            <Ionicons name="checkmark" size={13} color={theme.colors.accentInk} />
            <Text style={[styles.badgeText, { color: theme.colors.accentInk }]}>NEL LOOK</Text>
          </View>
        ) : null}

        {processing ? (
          <View style={[styles.statusStrip, { backgroundColor: theme.colors.overlay }]}>
            <ActivityIndicator size="small" color="#FFFFFF" />
            <Text style={styles.statusText}>
              {demoProxy ? 'Demo pipeline offline' : 'Creo il modello 3D'}
            </Text>
          </View>
        ) : failed ? (
          <View style={[styles.statusStrip, { backgroundColor: theme.colors.overlay }]}>
            <Ionicons name="refresh" size={14} color="#FFFFFF" />
            <Text style={styles.statusText}>Nuova acquisizione richiesta</Text>
          </View>
        ) : null}

        <Pressable
          onPress={onDelete}
          accessibilityRole="button"
          accessibilityLabel={`Elimina ${garment.name}`}
          hitSlop={8}
          style={styles.delete}
        >
          <Ionicons name="trash-outline" size={14} color="#FFFFFF" />
        </Pressable>

        {!processing && !failed ? (
          <Pressable
            onPress={(event) => {
              event.stopPropagation();
              onInspect();
            }}
            accessibilityRole="button"
            accessibilityLabel={`Apri modello di ${garment.name}`}
            hitSlop={8}
            style={styles.inspect}
          >
            <Ionicons name="cube-outline" size={15} color="#FFFFFF" />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.meta}>
        <Text numberOfLines={1} style={[styles.name, { color: theme.colors.text }]}>
          {garment.name}
        </Text>
        <Text style={[styles.slot, { color: theme.colors.textMuted }]}>
          {SLOT_LABEL[garment.slot]}{demoProxy ? ' · PROXY DEMO' : ''}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  thumbWrap: { position: 'relative', aspectRatio: 0.92 },
  thumb: { width: '100%', height: '100%' },
  badge: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 999,
  },
  badgeText: { fontSize: 8, fontWeight: '800', letterSpacing: 0.8 },
  statusStrip: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    minHeight: 38,
    flexDirection: 'row',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusText: { fontSize: 10, fontWeight: '700', color: '#FFFFFF' },
  delete: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(15,18,16,0.58)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inspect: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(15,18,16,0.68)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: { paddingHorizontal: 12, paddingTop: 11, paddingBottom: 13, gap: 3 },
  name: { fontSize: 14, fontWeight: '700', letterSpacing: -0.15 },
  slot: { fontSize: 9, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1 },
});
