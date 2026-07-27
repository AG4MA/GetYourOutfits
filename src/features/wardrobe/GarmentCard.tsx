import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { SLOT_LABEL } from '@/domain/labels';
import type { Garment } from '@/domain/types';
import { hasRealGarmentPresentation } from '@/services/garment/assetReadiness';
import { useTheme } from '@/theme/ThemeProvider';

import { DemoGarmentPreview } from './DemoGarmentPreview';
import { isDemoGarment } from './seed';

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
  const demo = isDemoGarment(garment);
  const publishable = garment.status === 'ready' && hasRealGarmentPresentation(garment);
  const assetFailure = garment.status === 'ready' && !publishable && !demo;
  const statusLabel = demo
    ? 'PRESET AVATAR'
    : processing
    ? 'GENERAZIONE 3D'
    : failed
      ? 'DA RIACQUISIRE'
      : assetFailure
        ? 'ASSET ERROR'
        : 'ASSET 3D';

  const openMenu = () => {
    const primaryAction = demo
      ? null
      : failed || assetFailure
      ? { text: 'Rifai acquisizione', onPress: onRetry }
      : processing
        ? null
        : { text: 'Apri modello 3D', onPress: onInspect };
    Alert.alert(
      garment.name,
      demo
        ? `${SLOT_LABEL[garment.slot]} · colora le mesh outfit reali già incluse nell’avatar. È un preset, non una scansione né una mesh inventata.`
        : `${SLOT_LABEL[garment.slot]} · ${statusLabel}`,
      [
      ...(primaryAction ? [primaryAction] : []),
      { text: 'Elimina dall’armadio', style: 'destructive' as const, onPress: onDelete },
      { text: 'Chiudi', style: 'cancel' as const },
      ],
    );
  };

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: theme.colors.surfaceRaised,
          borderColor: worn ? theme.colors.accent : theme.colors.line,
          borderRadius: theme.radius.md,
          shadowColor: theme.colors.shadow,
        },
      ]}
    >
      <Pressable
        onPress={failed || assetFailure ? onRetry : onToggle}
        disabled={processing}
        accessibilityRole="button"
        accessibilityLabel={
          demo
            ? `${garment.name}, capo demo non digitalizzato`
            : failed || assetFailure
              ? `Riprova la scansione di ${garment.name}`
              : garment.name
        }
        accessibilityHint={
          failed || assetFailure
            ? 'Avvia una nuova acquisizione'
            : processing
              ? 'Il capo è ancora in elaborazione'
              : worn
                ? 'Rimuove il capo dal look corrente'
                : 'Indossa il capo nel look corrente'
        }
        accessibilityState={{ selected: worn, disabled: processing }}
        style={({ pressed }) => [
          styles.cardActionArea,
          { opacity: processing ? 0.76 : pressed ? 0.9 : 1 },
        ]}
      >
        <View style={styles.thumbWrap}>
          {demo ? (
            <DemoGarmentPreview garment={garment} style={styles.thumb} />
          ) : publishable ? (
            <Image
              source={{ uri: garment.assetPreview.turntablePosterUri }}
              style={styles.thumb}
              contentFit="contain"
              transition={160}
            />
          ) : (
            <View style={[styles.missingAsset, { backgroundColor: theme.colors.surfaceAlt }]}>
              <Ionicons name="warning-outline" size={24} color={theme.colors.danger} />
              <Text style={[styles.missingAssetCode, { color: theme.colors.danger }]}>ASSET 3D NON DISPONIBILE</Text>
            </View>
          )}

          <View style={styles.photoShade} pointerEvents="none" />

          {worn ? (
            <View style={[styles.badge, { backgroundColor: theme.colors.accent }]}>
              <Ionicons name="checkmark" size={13} color={theme.colors.accentInk} />
              <Text style={[styles.badgeText, { color: theme.colors.accentInk }]}>NEL LOOK</Text>
            </View>
          ) : null}

          {processing ? (
            <View style={[styles.statusStrip, { backgroundColor: theme.colors.overlay }]}>
              <ActivityIndicator size="small" color="#FFFFFF" />
              <Text style={styles.statusText}>Generazione modello 3D</Text>
            </View>
          ) : failed ? (
            <View style={[styles.statusStrip, { backgroundColor: theme.colors.overlay }]}>
              <Ionicons name="refresh" size={14} color="#FFFFFF" />
              <Text style={styles.statusText}>Riacquisizione richiesta</Text>
            </View>
          ) : assetFailure ? (
            <View style={[styles.statusStrip, { backgroundColor: theme.colors.overlay }]}>
              <Ionicons name="warning-outline" size={14} color="#FFFFFF" />
              <Text style={styles.statusText}>GLB o preview reale mancante</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.meta}>
          <Text numberOfLines={1} style={[styles.name, { color: theme.colors.text }]}>
            {garment.name}
          </Text>
          <View style={styles.assetLine}>
            <View
              style={[
                styles.assetDot,
                {
                  backgroundColor: failed || assetFailure
                    ? theme.colors.danger
                    : demo
                      ? theme.colors.warning
                    : processing
                      ? theme.colors.warning
                      : worn
                        ? theme.colors.success
                        : theme.colors.textSubtle,
                },
              ]}
            />
            <Text numberOfLines={1} style={[styles.slot, { color: theme.colors.textMuted }]}>
              {SLOT_LABEL[garment.slot]} · {statusLabel}
            </Text>
          </View>
        </View>
      </Pressable>

      <Pressable
        onPress={openMenu}
        accessibilityRole="button"
        accessibilityLabel={`Azioni per ${garment.name}`}
        accessibilityHint="Apre il menu con anteprima, nuova acquisizione ed eliminazione"
        style={({ pressed }) => [styles.menu, { opacity: pressed ? 0.7 : 1 }]}
      >
        <Ionicons name="ellipsis-horizontal" size={18} color="#FFFFFF" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    shadowOpacity: 0.06,
    shadowRadius: 9,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  cardActionArea: { width: '100%' },
  thumbWrap: { position: 'relative', aspectRatio: 1.03 },
  thumb: { width: '100%', height: '100%' },
  missingAsset: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 18,
  },
  missingAssetCode: { fontSize: 8, lineHeight: 12, fontWeight: '900', letterSpacing: 0.8, textAlign: 'center' },
  photoShade: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(8,12,10,0.04)',
  },
  badge: {
    position: 'absolute',
    top: 8,
    left: 8,
    minHeight: 26,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 999,
  },
  badgeText: { fontSize: 7, fontWeight: '900', letterSpacing: 0.8 },
  statusStrip: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    minHeight: 44,
    flexDirection: 'row',
    gap: 7,
    paddingHorizontal: 10,
    paddingVertical: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusText: { flexShrink: 1, fontSize: 9, lineHeight: 13, fontWeight: '800', color: '#FFFFFF', textAlign: 'center' },
  menu: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(15,18,16,0.64)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  meta: { minHeight: 56, paddingHorizontal: 10, paddingTop: 9, paddingBottom: 10, gap: 5 },
  name: { fontSize: 13, fontWeight: '800', letterSpacing: -0.15 },
  assetLine: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  assetDot: { width: 5, height: 5, borderRadius: 3 },
  slot: { flexShrink: 1, fontSize: 7, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.72 },
});
