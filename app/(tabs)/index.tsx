import { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Screen } from '@/components/Screen';
import { SLOT_LABEL } from '@/domain/labels';
import { WARDROBE_SLOTS, type WardrobeSlot } from '@/domain/types';
import { Mannequin3D } from '@/features/avatar/Mannequin3D';
import { hasAnyWorn, wornGarments } from '@/features/outfits/helpers';
import { OutfitFormModal } from '@/features/outfits/OutfitFormModal';
import { AddGarmentModal } from '@/features/wardrobe/AddGarmentModal';
import { GarmentCard } from '@/features/wardrobe/GarmentCard';
import { useGarmentScanner } from '@/features/wardrobe/useGarmentScanner';
import { useImagePicker } from '@/features/wardrobe/useImagePicker';
import { useAppStore } from '@/store';
import { useTheme } from '@/theme/ThemeProvider';

type Filter = 'all' | WardrobeSlot;

export default function WardrobeScreen() {
  const theme = useTheme();
  const garments = useAppStore((s) => s.garments);
  const avatar = useAppStore((s) => s.avatar);
  const worn = useAppStore((s) => s.worn);
  const resolve = useAppStore((s) => s.garmentById);
  const toggleWear = useAppStore((s) => s.toggleWear);
  const clearSlot = useAppStore((s) => s.clearSlot);
  const removeGarment = useAppStore((s) => s.removeGarment);
  const saveCurrentOutfit = useAppStore((s) => s.saveCurrentOutfit);

  const { pickFromLibrary, captureFromCamera } = useImagePicker();
  const { scan } = useGarmentScanner();

  const [filter, setFilter] = useState<Filter>('all');
  const [pendingPhoto, setPendingPhoto] = useState<string | null>(null);
  const [saveVisible, setSaveVisible] = useState(false);

  const visibleGarments = useMemo(
    () => (filter === 'all' ? garments : garments.filter((g) => g.slot === filter)),
    [garments, filter],
  );

  const wornList = wornGarments(worn, resolve);

  const startAdd = () => {
    Alert.alert('Aggiungi capo', 'Da dove prendo la foto?', [
      {
        text: 'Fotocamera',
        onPress: async () => {
          const uri = await captureFromCamera();
          if (uri) setPendingPhoto(uri);
        },
      },
      {
        text: 'Galleria',
        onPress: async () => {
          const uri = await pickFromLibrary();
          if (uri) setPendingPhoto(uri);
        },
      },
      { text: 'Annulla', style: 'cancel' },
    ]);
  };

  const confirmDelete = (id: string, name: string) => {
    Alert.alert('Eliminare capo', `Vuoi eliminare "${name}" dall'armadio?`, [
      { text: 'Annulla', style: 'cancel' },
      { text: 'Elimina', style: 'destructive', onPress: () => removeGarment(id) },
    ]);
  };

  const share = async () => {
    if (!hasAnyWorn(worn)) {
      Alert.alert('Prima vesti l’omino', 'Tocca qualche capo per comporre un look.');
      return;
    }
    const items = wornList.map((g) => g.name).join(', ');
    await Share.share({
      message: `Il mio look su GetYourOutfit: ${items} 👕`,
    }).catch(() => undefined);
  };

  const filters: { key: Filter; label: string }[] = [
    { key: 'all', label: 'Tutti' },
    ...WARDROBE_SLOTS.map((s) => ({ key: s, label: SLOT_LABEL[s] })),
  ];

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.stage}>
          <Mannequin3D
            skinTone={avatar.skinTone}
            heightCm={avatar.heightCm}
            weightKg={avatar.weightKg}
            worn={worn}
            resolve={resolve}
            size={230}
          />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.wornRow}
        >
          {wornList.length === 0 ? (
            <Text style={[styles.wornEmpty, { color: theme.colors.textMuted }]}>
              Tocca un capo per vestire l’omino
            </Text>
          ) : (
            wornList.map((g) => (
              <Pressable
                key={g.id}
                onPress={() => clearSlot(g.slot)}
                style={[
                  styles.wornChip,
                  { backgroundColor: theme.colors.surfaceAlt, borderColor: theme.colors.line },
                ]}
              >
                <Text style={[styles.wornChipText, { color: theme.colors.text }]}>{g.name}  ✕</Text>
              </Pressable>
            ))
          )}
        </ScrollView>

        <View style={styles.actions}>
          <View style={styles.actionItem}>
            <Button label="Salva outfit" onPress={() => (hasAnyWorn(worn) ? setSaveVisible(true) : share())} />
          </View>
          <View style={styles.actionItem}>
            <Button label="Condividi" variant="secondary" onPress={share} />
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filters}
        >
          {filters.map((f) => (
            <Chip key={f.key} label={f.label} selected={filter === f.key} onPress={() => setFilter(f.key)} />
          ))}
        </ScrollView>

        <View style={styles.grid}>
          <Pressable
            onPress={startAdd}
            style={[styles.addCard, { borderColor: theme.colors.line }]}
          >
            <View style={[styles.plus, { backgroundColor: theme.colors.accentSoft }]}>
              <Text style={[styles.plusText, { color: theme.colors.accent }]}>+</Text>
            </View>
            <Text style={[styles.addText, { color: theme.colors.textMuted }]}>Scansiona capo</Text>
          </Pressable>

          {visibleGarments.map((g) => (
            <View key={g.id} style={styles.gridItem}>
              <GarmentCard
                garment={g}
                worn={worn[g.slot] === g.id}
                onToggle={() => toggleWear(g.slot, g.id)}
                onDelete={() => confirmDelete(g.id, g.name)}
              />
            </View>
          ))}
        </View>
      </ScrollView>

      <AddGarmentModal
        visible={pendingPhoto != null}
        photoUri={pendingPhoto}
        onCancel={() => setPendingPhoto(null)}
        onConfirm={({ name, slot }) => {
          if (pendingPhoto) scan({ photoUri: pendingPhoto, name, slot });
          setPendingPhoto(null);
        }}
      />

      <OutfitFormModal
        visible={saveVisible}
        mode="save"
        onCancel={() => setSaveVisible(false)}
        onSubmitForm={({ name, plan }) => {
          saveCurrentOutfit({ name: name || 'Nuovo outfit', plan });
          setSaveVisible(false);
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 32 },
  stage: { alignItems: 'center' },
  wornRow: { gap: 6, paddingVertical: 8, alignItems: 'center' },
  wornEmpty: { fontSize: 12, paddingVertical: 6 },
  wornChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  wornChipText: { fontSize: 12, fontWeight: '600' },
  actions: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  actionItem: { flex: 1 },
  filters: { gap: 6, paddingBottom: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  gridItem: { width: '31.5%' },
  addCard: {
    width: '31.5%',
    minHeight: 150,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  plus: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  plusText: { fontSize: 22, fontWeight: '400', lineHeight: 24 },
  addText: { fontSize: 11, fontWeight: '600', textAlign: 'center' },
});
