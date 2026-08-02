import { useCallback, useState } from 'react';
import { useRouter } from 'expo-router';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { EmptyState } from '@/components/EmptyState';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Toast } from '@/components/Toast';
import type { Outfit } from '@/domain/types';
import { OutfitCard } from '@/features/outfits/OutfitCard';
import { OutfitFormModal } from '@/features/outfits/OutfitFormModal';
import { OutfitShareModal } from '@/features/outfits/OutfitShareModal';
import { useAppStore } from '@/store';

export default function OutfitsScreen() {
  const router = useRouter();
  const outfits = useAppStore((s) => s.outfits);
  const resolve = useAppStore((s) => s.garmentById);
  const avatar = useAppStore((s) => s.avatar);
  const setWorn = useAppStore((s) => s.setWorn);
  const updateOutfitPlan = useAppStore((s) => s.updateOutfitPlan);
  const removeOutfit = useAppStore((s) => s.removeOutfit);

  const [planTarget, setPlanTarget] = useState<Outfit | null>(null);
  const [shareTarget, setShareTarget] = useState<Outfit | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const dismissToast = useCallback(() => setToast(null), []);

  const confirmDelete = (outfit: Outfit) => {
    Alert.alert('Eliminare outfit', `Vuoi eliminare "${outfit.name}"?`, [
      { text: 'Annulla', style: 'cancel' },
      { text: 'Elimina', style: 'destructive', onPress: () => removeOutfit(outfit.id) },
    ]);
  };

  return (
    <Screen>
      <View style={styles.header}>
        <ScreenHeader
          title="I tuoi outfit"
          subtitle="Ritrova, indossa, condividi o pianifica i look che hai salvato."
        />
      </View>
      {outfits.length === 0 ? (
        <EmptyState
          title="Nessun outfit salvato"
          subtitle="Vesti l’omino nell’Armadio e premi “Salva outfit”."
          actionLabel="Crea il primo look"
          onAction={() => router.navigate('/')}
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
              onShare={() => setShareTarget(o)}
              onPlan={() => setPlanTarget(o)}
              onDelete={() => confirmDelete(o)}
            />
          ))}
        </ScrollView>
      )}

      <OutfitFormModal
        visible={planTarget != null}
        mode="plan"
        initialPlan={planTarget?.plan ?? null}
        onCancel={() => setPlanTarget(null)}
        onSubmitForm={({ plan }) => {
          if (planTarget) updateOutfitPlan(planTarget.id, plan);
          setPlanTarget(null);
          setToast(plan ? 'Outfit aggiunto alla tua agenda.' : 'Pianificazione rimossa.');
        }}
      />
      <OutfitShareModal
        visible={shareTarget != null}
        title={shareTarget?.name ?? 'Il mio look'}
        avatar={avatar}
        worn={shareTarget?.worn ?? useAppStore.getState().worn}
        resolve={resolve}
        onClose={() => setShareTarget(null)}
      />
      <Toast message={toast} onDismiss={dismissToast} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingTop: 16 },
  content: { padding: 16, paddingBottom: 32 },
});
