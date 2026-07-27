import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { EmptyState } from '@/components/EmptyState';
import { Screen } from '@/components/Screen';
import type { Outfit } from '@/domain/types';
import { wornGarments } from '@/features/outfits/helpers';
import { OutfitCard } from '@/features/outfits/OutfitCard';
import { OutfitFormModal } from '@/features/outfits/OutfitFormModal';
import { OutfitRouteHeader } from '@/features/outfits/OutfitRouteHeader';
import { useAppStore } from '@/store';
import { useTheme } from '@/theme/ThemeProvider';

export default function OutfitsScreen() {
  const router = useRouter();
  const theme = useTheme();
  const outfits = useAppStore((s) => s.outfits);
  const resolve = useAppStore((s) => s.garmentById);
  const setWorn = useAppStore((s) => s.setWorn);
  const updateOutfitPlan = useAppStore((s) => s.updateOutfitPlan);
  const removeOutfit = useAppStore((s) => s.removeOutfit);

  const [planTarget, setPlanTarget] = useState<Outfit | null>(null);
  const plannedCount = outfits.filter((outfit) => outfit.plan != null).length;

  const share = async (outfit: Outfit) => {
    const itemList = wornGarments(outfit.worn, resolve);
    if (itemList.length === 0) {
      Alert.alert('Outfit non disponibile', 'I capi di questo outfit non sono più nell’armadio.');
      return;
    }
    const items = itemList.map((g) => g.name).join(', ');
    await Share.share({
      message: `"${outfit.name}" su GetYourOutfit: ${items} 👕`,
    }).catch(() => undefined);
  };

  const confirmDelete = (outfit: Outfit) => {
    Alert.alert('Eliminare outfit', `Vuoi eliminare "${outfit.name}"?`, [
      { text: 'Annulla', style: 'cancel' },
      { text: 'Elimina', style: 'destructive', onPress: () => removeOutfit(outfit.id) },
    ]);
  };

  return (
    <Screen>
      <OutfitRouteHeader
        eyebrow="Lookbook"
        title="Look"
        subtitle={`${outfits.length} ${outfits.length === 1 ? 'look salvato' : 'look salvati'}`}
      />
      {outfits.length === 0 ? (
        <View style={styles.emptyWrap}>
          <EmptyState
            title="Nessun look salvato"
            subtitle="Componi un look nello Studio e salvalo per ritrovarlo qui."
            icon="bookmark-outline"
          />
          <View style={styles.emptyAction}>
            <Button
              label="Apri lo Studio"
              icon="cube-outline"
              onPress={() => router.navigate('/')}
            />
          </View>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Apri Agenda look"
            onPress={() => router.navigate('/agenda')}
            style={({ pressed }) => [
              styles.summary,
              {
                backgroundColor: theme.colors.surface,
                borderColor: theme.colors.line,
                opacity: pressed ? 0.72 : 1,
              },
            ]}
          >
            <View style={[styles.summaryIcon, { backgroundColor: theme.colors.accentSoft }]}>
              <Ionicons name="calendar-clear-outline" size={16} color={theme.colors.accent} />
            </View>
            <View style={styles.summaryCopy}>
              <Text style={[styles.summaryTitle, { color: theme.colors.text }]}>Agenda look</Text>
              <Text style={[styles.summaryText, { color: theme.colors.textMuted }]}>
                {plannedCount
                  ? `${plannedCount} ${plannedCount === 1 ? 'look pianificato' : 'look pianificati'}`
                  : 'Nessun look pianificato'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={17} color={theme.colors.textSubtle} />
          </Pressable>
          {outfits.map((o) => (
            <OutfitCard
              key={o.id}
              outfit={o}
              onWear={() => {
                setWorn(o.worn);
                void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
                router.navigate('/');
              }}
              onShare={() => share(o)}
              onPlan={() => setPlanTarget(o)}
              onDelete={() => confirmDelete(o)}
            />
          ))}
        </ScrollView>
      )}

      <OutfitFormModal
        key={planTarget?.id ?? 'plan-closed'}
        visible={planTarget != null}
        mode="plan"
        initialPlan={planTarget?.plan ?? null}
        onCancel={() => setPlanTarget(null)}
        onSubmitForm={({ plan }) => {
          if (planTarget) updateOutfitPlan(planTarget.id, plan);
          setPlanTarget(null);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 2, paddingBottom: 28 },
  emptyWrap: { flex: 1, paddingBottom: 28 },
  emptyAction: { paddingHorizontal: 20 },
  summary: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderRadius: 14,
    marginBottom: 10,
  },
  summaryIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  summaryCopy: { flex: 1, minWidth: 0 },
  summaryTitle: { fontSize: 12, fontWeight: '800' },
  summaryText: { fontSize: 9, marginTop: 1 },
});
