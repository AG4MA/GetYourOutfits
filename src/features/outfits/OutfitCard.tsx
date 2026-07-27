import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Garment, Outfit } from '@/domain/types';
import { AvatarView } from '@/features/avatar/AvatarView';
import { useTheme } from '@/theme/ThemeProvider';
import { useAppStore } from '@/store';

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
  const avatar = useAppStore((s) => s.avatar);
  const resolve = useAppStore((s) => s.garmentById);

  const items = wornGarments(outfit.worn, resolve);
  const itemNames = items.map((g: Garment) => g.name).join(' · ') || 'Capi non più in armadio';
  const plan = formatPlan(outfit.plan);

  const action = (
    label: string,
    onPress: () => void,
    tone?: 'accent' | 'danger',
    disabled = false,
  ) => (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={[
        styles.action,
        {
          borderColor:
            tone === 'accent'
              ? theme.colors.accent
              : tone === 'danger'
                ? theme.colors.danger
                : theme.colors.line,
          backgroundColor: theme.colors.surface,
          opacity: disabled ? 0.45 : 1,
        },
      ]}
    >
      <Text
        style={{
          fontSize: 12,
          fontWeight: '600',
          color:
            tone === 'accent'
              ? theme.colors.accent
              : tone === 'danger'
                ? theme.colors.danger
                : theme.colors.text,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );

  return (
    <View style={[styles.card, { backgroundColor: theme.colors.bg, borderColor: theme.colors.line }]}>
      <View style={styles.mini}>
        <AvatarView avatar={avatar} worn={outfit.worn} resolve={resolve} size={60} idPrefix={`o-${outfit.id}`} />
      </View>
      <View style={styles.body}>
        <Text style={[styles.name, { color: theme.colors.text }]}>{outfit.name}</Text>
        {plan ? (
          <Text style={[styles.plan, { color: theme.colors.accent }]}>📅 {plan}</Text>
        ) : null}
        <Text numberOfLines={2} style={[styles.items, { color: theme.colors.textMuted }]}>
          {itemNames}
        </Text>
        <View style={styles.actions}>
          {action('Indossa', onWear, 'accent', items.length === 0)}
          {action('Condividi', onShare, undefined, items.length === 0)}
          {action(outfit.plan ? 'Data' : 'Pianifica', onPlan)}
          {action('Elimina', onDelete, 'danger')}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', gap: 12, borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 10 },
  mini: { width: 60, alignItems: 'center' },
  body: { flex: 1, minWidth: 0 },
  name: { fontSize: 15, fontWeight: '700', marginBottom: 2 },
  plan: { fontSize: 12, fontWeight: '600', marginBottom: 4 },
  items: { fontSize: 12, lineHeight: 17, marginBottom: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  action: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1 },
});
