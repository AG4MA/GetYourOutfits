import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Garment, Outfit } from '@/domain/types';
import { AvatarView } from '@/features/avatar/AvatarView';
import { useAppStore } from '@/store';
import { useTheme } from '@/theme/ThemeProvider';

import { formatPlan, wornGarments } from './helpers';

interface OutfitCardProps {
  outfit: Outfit;
  onWear: () => void;
  onShare: () => void;
  onPlan: () => void;
  onDelete: () => void;
}

export function OutfitCard({ outfit, onWear, onShare, onPlan, onDelete }: OutfitCardProps) {
  const theme = useTheme();
  const avatar = useAppStore((state) => state.avatar);
  const resolve = useAppStore((state) => state.garmentById);
  const items = wornGarments(outfit.worn, resolve);
  const itemNames = items.map((garment: Garment) => garment.name).join(' · ') || 'Capi non disponibili';
  const plan = formatPlan(outfit.plan);
  const unavailable = items.length === 0;

  const iconAction = (
    icon: keyof typeof Ionicons.glyphMap,
    label: string,
    onPress: () => void,
    danger = false,
    disabled = false,
  ) => (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.iconAction,
        {
          backgroundColor: theme.colors.surfaceAlt,
          opacity: disabled ? 0.35 : pressed ? 0.62 : 1,
        },
      ]}
    >
      <Ionicons
        name={icon}
        size={17}
        color={danger ? theme.colors.danger : theme.colors.textMuted}
      />
    </Pressable>
  );

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: theme.colors.surfaceRaised,
          borderRadius: theme.radius.xl,
          shadowColor: theme.colors.shadow,
        },
      ]}
    >
      <View style={[styles.visual, { backgroundColor: theme.colors.surfaceAlt }]}>
        <AvatarView
          avatar={avatar}
          worn={outfit.worn}
          resolve={resolve}
          size={72}
          idPrefix={`o-${outfit.id}`}
        />
      </View>

      <View style={styles.body}>
        <View style={styles.titleRow}>
          <Text numberOfLines={1} style={[styles.name, { color: theme.colors.text }]}>
            {outfit.name}
          </Text>
          <Text style={[styles.count, { color: theme.colors.textSubtle }]}>
            {items.length} {items.length === 1 ? 'capo' : 'capi'}
          </Text>
        </View>

        {plan ? (
          <View style={[styles.plan, { backgroundColor: theme.colors.accentSoft }]}>
            <Ionicons name="calendar-clear-outline" size={12} color={theme.colors.accent} />
            <Text numberOfLines={1} style={[styles.planText, { color: theme.colors.accent }]}>
              {plan}
            </Text>
          </View>
        ) : null}

        <Text numberOfLines={2} style={[styles.items, { color: theme.colors.textMuted }]}>
          {itemNames}
        </Text>

        <View style={styles.actions}>
          <Pressable
            onPress={onWear}
            disabled={unavailable}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.wear,
              {
                backgroundColor: theme.colors.accentSoft,
                opacity: unavailable ? 0.35 : pressed ? 0.68 : 1,
              },
            ]}
          >
            <Ionicons name="shirt-outline" size={16} color={theme.colors.accent} />
            <Text style={[styles.wearText, { color: theme.colors.accent }]}>Indossa</Text>
          </Pressable>
          {iconAction('share-outline', `Condividi ${outfit.name}`, onShare, false, unavailable)}
          {iconAction('calendar-outline', `Pianifica ${outfit.name}`, onPlan)}
          {iconAction('trash-outline', `Elimina ${outfit.name}`, onDelete, true)}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    gap: 14,
    padding: 12,
    marginBottom: 13,
    shadowOpacity: 0.07,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 7 },
    elevation: 2,
  },
  visual: {
    width: 94,
    height: 154,
    alignItems: 'center',
    justifyContent: 'flex-start',
    overflow: 'hidden',
    borderRadius: 20,
  },
  body: { flex: 1, minWidth: 0, paddingVertical: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 },
  name: { flex: 1, fontSize: 17, fontWeight: '700', letterSpacing: -0.35 },
  count: { fontSize: 9, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  plan: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 999,
    marginTop: 7,
  },
  planText: { flexShrink: 1, fontSize: 9, fontWeight: '700' },
  items: { fontSize: 11, lineHeight: 16, marginTop: 8, flex: 1 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 9 },
  wear: {
    minHeight: 36,
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 10,
    borderRadius: 12,
  },
  wearText: { fontSize: 11, fontWeight: '700' },
  iconAction: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
