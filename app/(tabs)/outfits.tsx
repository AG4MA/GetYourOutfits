import { useState } from 'react';
import { Alert, ScrollView, Share, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';

import { EmptyState } from '@/components/EmptyState';
import { Screen } from '@/components/Screen';
import type { Outfit } from '@/domain/types';
import { wornGarments } from '@/features/outfits/helpers';
import { OutfitCard } from '@/features/outfits/OutfitCard';
import { OutfitFormModal } from '@/features/outfits/OutfitFormModal';
import { useAppStore } from '@/store';

export default function OutfitsScreen() {
  const router = useRouter();
  const outfits = useAppStore((s) => s.outfits);
  const resolve = useAppStore((s) => s.garmentById);
  const setWorn = useAppStore((s) => s.setWorn);
  const updateOutfitPlan = useAppStore((s) => s.updateOutfitPlan);
  const removeOutfit = useAppStore((s) => s.removeOutfit);

  const [planTarget, setPlanTarget] = useState<Outfit | null>(null);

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
    <Screen
      title="Look"
      subtitle={`${outfits.length} ${outfits.length === 1 ? 'look salvato' : 'look salvati'}`}
    >
      {outfits.length === 0 ? (
        <EmptyState
          title="Nessun outfit salvato"
          subtitle="Componi un look nello Studio e salvalo per ritrovarlo qui."
          icon="bookmark-outline"
        />
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {outfits.map((o) => (
            <OutfitCard
              key={o.id}
              outfit={o}
              onWear={() => {
                setWorn(o.worn);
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
  content: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 38 },
});
