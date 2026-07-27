import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { Screen } from '@/components/Screen';
import type { Outfit, OutfitPlan } from '@/domain/types';
import { wornGarments } from '@/features/outfits/helpers';
import { OutfitPreview } from '@/features/outfits/OutfitPreview';
import { OutfitRouteHeader } from '@/features/outfits/OutfitRouteHeader';
import { useAppStore } from '@/store';
import { useTheme } from '@/theme/ThemeProvider';
import { dateAtLocalNoon, isValidIsoDate } from '@/utils/date';

type PlannedOutfit = Outfit & { plan: OutfitPlan };

function startOfToday(): number {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

function scheduleLabel(timestamp: number, today: number): string {
  const dayDistance = Math.round((timestamp - today) / 86_400_000);
  if (dayDistance === 0) return 'Oggi';
  if (dayDistance === 1) return 'Domani';
  if (dayDistance < 0) return 'Archiviato';
  return `Tra ${dayDistance} giorni`;
}

export default function AgendaScreen() {
  const router = useRouter();
  const theme = useTheme();
  const resolve = useAppStore((state) => state.garmentById);
  const outfits = useAppStore((state) => state.outfits);
  const setWorn = useAppStore((state) => state.setWorn);

  const planned = useMemo<PlannedOutfit[]>(
    () =>
      outfits
        .filter(
          (outfit): outfit is PlannedOutfit =>
            outfit.plan != null && isValidIsoDate(outfit.plan.date),
        )
        .sort((left, right) => left.plan.date.localeCompare(right.plan.date)),
    [outfits],
  );

  const today = startOfToday();
  const upcoming = planned.filter((outfit) => dateAtLocalNoon(outfit.plan.date)!.getTime() >= today);
  const history = planned
    .filter((outfit) => dateAtLocalNoon(outfit.plan.date)!.getTime() < today)
    .reverse();

  const openInStudio = (outfit: PlannedOutfit) => {
    setWorn(outfit.worn);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    router.navigate('/');
  };

  const renderCard = (outfit: PlannedOutfit, past: boolean) => {
    const date = dateAtLocalNoon(outfit.plan.date)!;
    const items = wornGarments(outfit.worn, resolve);
    const unavailable = items.length === 0;
    const day = date.getDate();
    const month = date.toLocaleDateString('it-IT', { month: 'short' }).replace('.', '');

    return (
      <Pressable
        key={outfit.id}
        accessibilityRole="button"
        accessibilityLabel={
          unavailable
            ? `${outfit.name}, capi non più disponibili`
            : `Indossa ${outfit.name} nello Studio`
        }
        disabled={unavailable}
        onPress={() => openInStudio(outfit)}
        style={({ pressed }) => [
          styles.card,
          {
            backgroundColor: theme.colors.surfaceRaised,
            borderColor: theme.colors.line,
            opacity: unavailable ? 0.4 : past ? 0.7 : pressed ? 0.74 : 1,
            transform: [{ scale: pressed ? 0.992 : 1 }],
          },
        ]}
      >
        <View style={[styles.date, { borderRightColor: theme.colors.line }]}>
          <Text style={[styles.day, { color: past ? theme.colors.textMuted : theme.colors.accent }]}>{day}</Text>
          <Text style={[styles.month, { color: past ? theme.colors.textMuted : theme.colors.accent }]}>{month}</Text>
        </View>

        <View style={styles.body}>
          <Text style={[styles.schedule, { color: past ? theme.colors.textSubtle : theme.colors.accent }]}>
            {scheduleLabel(date.getTime(), today)}
          </Text>
          <Text numberOfLines={1} style={[styles.event, { color: theme.colors.text }]}>
            {outfit.plan.event || outfit.name}
          </Text>
          <Text numberOfLines={1} style={[styles.sub, { color: theme.colors.textMuted }]}>
            {outfit.plan.event ? outfit.name : `${items.length} ${items.length === 1 ? 'capo' : 'capi'}`}
          </Text>
        </View>

        <OutfitPreview garments={items} variant="compact" style={styles.preview} />
        <View style={[styles.openIcon, { backgroundColor: theme.colors.accentSoft }]}>
          <Ionicons name="arrow-forward" size={14} color={theme.colors.accent} />
        </View>
      </Pressable>
    );
  };

  return (
    <Screen>
      <OutfitRouteHeader
        eyebrow="Planner"
        title="Agenda"
        subtitle={
          upcoming.length
            ? `${upcoming.length} ${upcoming.length === 1 ? 'look in programma' : 'look in programma'}`
            : 'I look che hai pianificato'
        }
      />
      {planned.length === 0 ? (
        <EmptyState
          title="Niente in programma"
          subtitle="Pianifica un look salvato: apparirà qui e potrai aprirlo direttamente nello Studio."
          icon="calendar-clear-outline"
        />
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {upcoming.length ? (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Prossimi</Text>
                <View style={[styles.sectionLine, { backgroundColor: theme.colors.line }]} />
                <Text style={[styles.sectionCount, { color: theme.colors.textSubtle }]}>
                  {upcoming.length}
                </Text>
              </View>
              {upcoming.map((outfit) => renderCard(outfit, false))}
            </View>
          ) : null}

          {history.length ? (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Cronologia</Text>
                <View style={[styles.sectionLine, { backgroundColor: theme.colors.line }]} />
                <Text style={[styles.sectionCount, { color: theme.colors.textSubtle }]}>
                  {history.length}
                </Text>
              </View>
              {history.map((outfit) => renderCard(outfit, true))}
            </View>
          ) : null}
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 2, paddingBottom: 28, gap: 18 },
  section: { gap: 7 },
  sectionHeader: { minHeight: 28, flexDirection: 'row', alignItems: 'center', gap: 9 },
  sectionTitle: {
    fontSize: 10,
    fontWeight: '900',
    textTransform: 'uppercase',
    letterSpacing: 1.05,
  },
  sectionLine: { flex: 1, height: StyleSheet.hairlineWidth },
  sectionCount: { fontSize: 9, fontWeight: '800', fontVariant: ['tabular-nums'] },
  card: {
    minHeight: 74,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 15,
    padding: 8,
  },
  date: {
    width: 43,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  day: { fontSize: 19, fontWeight: '800', letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  month: { fontSize: 8, fontWeight: '900', textTransform: 'uppercase', letterSpacing: 1 },
  body: { flex: 1, minWidth: 0 },
  schedule: { fontSize: 8, fontWeight: '900', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 3 },
  event: { fontSize: 13, fontWeight: '800', letterSpacing: -0.15 },
  sub: { fontSize: 9, marginTop: 2 },
  preview: { width: 46, height: 56 },
  openIcon: { width: 26, height: 26, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
});
