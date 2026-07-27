import { Ionicons } from '@expo/vector-icons';
import {
  ActionSheetIOS,
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import type { Garment, Outfit } from '@/domain/types';
import { useAppStore } from '@/store';
import { useTheme } from '@/theme/ThemeProvider';

import { formatPlan, wornGarments } from './helpers';
import { OutfitPreview } from './OutfitPreview';

interface OutfitCardProps {
  outfit: Outfit;
  onWear: () => void;
  onShare: () => void;
  onPlan: () => void;
  onDelete: () => void;
}

export function OutfitCard({ outfit, onWear, onShare, onPlan, onDelete }: OutfitCardProps) {
  const theme = useTheme();
  const resolve = useAppStore((state) => state.garmentById);
  const items = wornGarments(outfit.worn, resolve);
  const itemNames = items.map((garment: Garment) => garment.name).join(' · ') || 'Capi non disponibili';
  const plan = formatPlan(outfit.plan);
  const unavailable = items.length === 0;

  const openActions = () => {
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: [
            'Annulla',
            'Condividi',
            outfit.plan ? 'Modifica pianificazione' : 'Pianifica',
            'Elimina',
          ],
          cancelButtonIndex: 0,
          destructiveButtonIndex: 3,
          title: outfit.name,
          userInterfaceStyle: theme.isDark ? 'dark' : 'light',
        },
        (buttonIndex) => {
          if (buttonIndex === 1) onShare();
          else if (buttonIndex === 2) onPlan();
          else if (buttonIndex === 3) onDelete();
        },
      );
      return;
    }

    Alert.alert('Azioni look', outfit.name, [
      { text: 'Condividi', onPress: onShare },
      { text: outfit.plan ? 'Modifica pianificazione' : 'Pianifica', onPress: onPlan },
      { text: 'Elimina', style: 'destructive', onPress: onDelete },
      { text: 'Annulla', style: 'cancel' },
    ]);
  };

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: theme.colors.surfaceRaised,
          borderColor: theme.colors.line,
          borderRadius: theme.radius.md,
        },
      ]}
    >
      <View style={[styles.visual, { backgroundColor: theme.colors.surfaceAlt }]}>
        <OutfitPreview garments={items} variant="compact" />
      </View>

      <View style={styles.body}>
        <Text numberOfLines={1} style={[styles.name, { color: theme.colors.text }]}>
          {outfit.name}
        </Text>

        <Text style={[styles.count, { color: theme.colors.textSubtle }]}>
          {items.length} {items.length === 1 ? 'capo' : 'capi'}
        </Text>

        {plan ? (
          <View style={styles.plan}>
            <Ionicons name="calendar-clear-outline" size={12} color={theme.colors.accent} />
            <Text numberOfLines={1} style={[styles.planText, { color: theme.colors.accent }]}>
              {plan}
            </Text>
          </View>
        ) : null}

        <Text numberOfLines={1} style={[styles.items, { color: theme.colors.textMuted }]}>
          {itemNames}
        </Text>
      </View>

      <View style={styles.actions}>
        <Pressable
          onPress={onWear}
          disabled={unavailable}
          accessibilityRole="button"
          accessibilityLabel={`Indossa ${outfit.name} nello Studio`}
          style={({ pressed }) => [
            styles.primaryAction,
            {
              backgroundColor: theme.colors.accent,
              opacity: unavailable ? 0.3 : pressed ? 0.72 : 1,
            },
          ]}
        >
          <Ionicons name="arrow-forward" size={18} color={theme.colors.accentInk} />
        </Pressable>
        <Pressable
          onPress={openActions}
          accessibilityRole="button"
          accessibilityLabel={`Altre azioni per ${outfit.name}`}
          accessibilityHint="Condividi, pianifica o elimina il look"
          style={({ pressed }) => [
            styles.moreAction,
            {
              backgroundColor: theme.colors.surfaceAlt,
              opacity: pressed ? 0.62 : 1,
            },
          ]}
        >
          <Ionicons name="ellipsis-horizontal" size={19} color={theme.colors.textMuted} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 10,
    minHeight: 110,
    padding: 9,
    marginBottom: 8,
    borderWidth: 1,
  },
  visual: {
    width: 76,
    height: 92,
    overflow: 'hidden',
    borderRadius: 13,
  },
  body: { flex: 1, minWidth: 0, paddingVertical: 3 },
  name: { fontSize: 15, fontWeight: '800', letterSpacing: -0.25 },
  count: {
    fontSize: 9,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.75,
    marginTop: 3,
  },
  plan: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 8,
  },
  planText: { flexShrink: 1, fontSize: 9, fontWeight: '700' },
  items: { fontSize: 10, lineHeight: 14, marginTop: 7 },
  actions: {
    width: 44,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  primaryAction: {
    width: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
  moreAction: {
    width: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
});
