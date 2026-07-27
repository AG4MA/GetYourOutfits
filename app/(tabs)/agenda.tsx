import { Ionicons } from '@expo/vector-icons';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { Screen } from '@/components/Screen';
import type { Outfit, OutfitPlan } from '@/domain/types';
import { AvatarView } from '@/features/avatar/AvatarView';
import { useAppStore } from '@/store';
import { useTheme } from '@/theme/ThemeProvider';
import { dateAtLocalNoon, isValidIsoDate } from '@/utils/date';

type PlannedOutfit = Outfit & { plan: OutfitPlan };

function startOfToday(): number {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export default function AgendaScreen() {
  const theme = useTheme();
  const avatar = useAppStore((s) => s.avatar);
  const resolve = useAppStore((s) => s.garmentById);
  const outfits = useAppStore((s) => s.outfits);

  const planned = useMemo<PlannedOutfit[]>(
    () =>
      outfits
        .filter(
          (o): o is PlannedOutfit =>
            o.plan != null && isValidIsoDate(o.plan.date),
        )
        .sort((a, b) => a.plan.date.localeCompare(b.plan.date)),
    [outfits],
  );

  const today = startOfToday();

  return (
    <Screen title="Agenda" subtitle="I look che hai pianificato">
      {planned.length === 0 ? (
        <EmptyState
          title="Niente in programma"
          subtitle="Salva un outfit e assegnalo a un giorno o evento."
          icon="calendar-clear-outline"
        />
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {planned.map((o) => {
            const d = dateAtLocalNoon(o.plan.date)!;
            const past = d.getTime() < today;
            const day = d.getDate();
            const month = d
              .toLocaleDateString('it-IT', { month: 'short' })
              .replace('.', '');
            return (
              <View
                key={o.id}
                style={[
                  styles.card,
                  {
                    backgroundColor: theme.colors.surfaceRaised,
                    shadowColor: theme.colors.shadow,
                    opacity: past ? 0.55 : 1,
                  },
                ]}
              >
                <View style={[styles.date, { backgroundColor: theme.colors.accentSoft }]}>
                  <Text style={[styles.day, { color: theme.colors.accent }]}>{day}</Text>
                  <Text style={[styles.month, { color: theme.colors.accent }]}>{month}</Text>
                </View>
                <View style={styles.body}>
                  <Text style={[styles.event, { color: theme.colors.text }]}>
                    {o.plan.event || o.name}
                  </Text>
                  <Text style={[styles.sub, { color: theme.colors.textMuted }]}>
                    {o.plan.event ? o.name : 'Outfit'}
                  </Text>
                </View>
                <View style={[styles.avatar, { backgroundColor: theme.colors.surfaceAlt }]}>
                  <AvatarView avatar={avatar} worn={o.worn} resolve={resolve} size={40} idPrefix={`a-${o.id}`} />
                </View>
                <Ionicons name="chevron-forward" size={16} color={theme.colors.textSubtle} />
              </View>
            );
          })}
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 38 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 22,
    padding: 11,
    marginBottom: 12,
    shadowOpacity: 0.07,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  date: { width: 52, height: 58, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  day: { fontSize: 21, fontWeight: '700', letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  month: { fontSize: 8, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 1 },
  body: { flex: 1, minWidth: 0 },
  event: { fontSize: 15, fontWeight: '700', letterSpacing: -0.2 },
  sub: { fontSize: 11, marginTop: 2 },
  avatar: { width: 51, height: 65, borderRadius: 17, overflow: 'hidden', alignItems: 'center' },
});
