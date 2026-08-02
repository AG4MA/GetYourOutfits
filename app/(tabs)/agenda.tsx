import { useMemo } from 'react';
import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import type { Outfit, OutfitPlan } from '@/domain/types';
import { AvatarView } from '@/features/avatar/AvatarView';
import { useAppStore } from '@/store';
import { useTheme } from '@/theme/ThemeProvider';
import { isValidIsoDate } from '@/utils/date';

type PlannedOutfit = Outfit & { plan: OutfitPlan };

function startOfToday(): number {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export default function AgendaScreen() {
  const router = useRouter();
  const theme = useTheme();
  const avatar = useAppStore((s) => s.avatar);
  const resolve = useAppStore((s) => s.garmentById);
  const outfits = useAppStore((s) => s.outfits);

  const planned = useMemo<PlannedOutfit[]>(
    () =>
      outfits
        .filter((o): o is PlannedOutfit => o.plan != null && isValidIsoDate(o.plan.date))
        .sort((a, b) => a.plan.date.localeCompare(b.plan.date)),
    [outfits],
  );

  const today = startOfToday();

  return (
    <Screen>
      <View style={styles.header}>
        <ScreenHeader
          title="La tua agenda"
          subtitle="Tieni pronti i look per i prossimi giorni e per gli eventi importanti."
        />
      </View>
      {planned.length === 0 ? (
        <EmptyState
          title="Niente in programma"
          subtitle="Salva un outfit e assegnalo a un giorno o evento."
          actionLabel="Vai agli outfit"
          onAction={() => router.navigate('/outfits')}
        />
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {planned.map((o) => {
            const d = new Date(`${o.plan.date}T12:00:00`);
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
                    backgroundColor: theme.colors.bg,
                    borderColor: theme.colors.line,
                    opacity: past ? 0.55 : 1,
                  },
                ]}
              >
                <View style={styles.date}>
                  <Text style={[styles.day, { color: theme.colors.text }]}>{day}</Text>
                  <Text style={[styles.month, { color: theme.colors.textMuted }]}>{month}</Text>
                </View>
                <View style={styles.body}>
                  <Text style={[styles.event, { color: theme.colors.text }]}>
                    {o.plan.event || o.name}
                  </Text>
                  <Text style={[styles.sub, { color: theme.colors.textMuted }]}>
                    {o.plan.event ? o.name : 'Outfit'}
                  </Text>
                </View>
                <AvatarView avatar={avatar} worn={o.worn} resolve={resolve} size={44} idPrefix={`a-${o.id}`} />
              </View>
            );
          })}
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingTop: 16 },
  content: { padding: 16, paddingBottom: 32 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
  },
  date: { width: 48, alignItems: 'center' },
  day: { fontSize: 20, fontWeight: '700', fontVariant: ['tabular-nums'] },
  month: { fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.8 },
  body: { flex: 1, minWidth: 0 },
  event: { fontSize: 14, fontWeight: '700' },
  sub: { fontSize: 12 },
});
