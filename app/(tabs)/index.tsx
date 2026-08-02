import { useCallback, useMemo, useState } from 'react';
import { Ionicons } from '@expo/vector-icons';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';

import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Screen } from '@/components/Screen';
import { ScreenHeader } from '@/components/ScreenHeader';
import { Toast } from '@/components/Toast';
import { SLOT_LABEL } from '@/domain/labels';
import { WARDROBE_SLOTS, type WardrobeSlot } from '@/domain/types';
import { AvatarView } from '@/features/avatar/AvatarView';
import { hasAnyWorn, wornGarments } from '@/features/outfits/helpers';
import { OutfitFormModal } from '@/features/outfits/OutfitFormModal';
import { OutfitShareModal } from '@/features/outfits/OutfitShareModal';
import { AddGarmentModal } from '@/features/wardrobe/AddGarmentModal';
import { GarmentCard } from '@/features/wardrobe/GarmentCard';
import { useGarmentScanner } from '@/features/wardrobe/useGarmentScanner';
import { useImagePicker } from '@/features/wardrobe/useImagePicker';
import { useAppStore } from '@/store';
import { useTheme } from '@/theme/ThemeProvider';

type Filter = 'all' | WardrobeSlot;

export default function WardrobeScreen() {
  const theme = useTheme();
  const { width: screenWidth } = useWindowDimensions();
  const contentWidth = Math.min(screenWidth - 32, 720);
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
  const [query, setQuery] = useState('');
  const [pendingPhoto, setPendingPhoto] = useState<string | null>(null);
  const [saveVisible, setSaveVisible] = useState(false);
  const [shareVisible, setShareVisible] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const dismissToast = useCallback(() => setToast(null), []);

  const visibleGarments = useMemo(
    () => {
      const normalizedQuery = query.trim().toLocaleLowerCase('it-IT');
      return garments.filter((garment) => {
        const matchesSlot = filter === 'all' || garment.slot === filter;
        const matchesQuery =
          normalizedQuery === '' ||
          garment.name.toLocaleLowerCase('it-IT').includes(normalizedQuery) ||
          SLOT_LABEL[garment.slot].toLocaleLowerCase('it-IT').includes(normalizedQuery);
        return matchesSlot && matchesQuery;
      });
    },
    [filter, garments, query],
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

  const share = () => {
    if (!hasAnyWorn(worn)) {
      Alert.alert('Prima vesti l’omino', 'Tocca qualche capo per comporre un look.');
      return;
    }
    setShareVisible(true);
  };

  const openSave = () => {
    if (!hasAnyWorn(worn)) {
      Alert.alert('Componi prima un look', 'Tocca almeno un capo del tuo armadio per indossarlo.');
      return;
    }
    setSaveVisible(true);
  };

  const filters: { key: Filter; label: string }[] = [
    { key: 'all', label: 'Tutti' },
    ...WARDROBE_SLOTS.map((s) => ({ key: s, label: SLOT_LABEL[s] })),
  ];

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={[styles.content, { width: screenWidth }]}
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader
          title="Il tuo armadio"
          subtitle="Scegli i capi, componi il look e vestilo sul tuo avatar."
        />
        <View style={styles.stage}>
          <AvatarView avatar={avatar} worn={worn} resolve={resolve} size={200} idPrefix="stage" />
        </View>

        <ScrollView
          horizontal
          style={[styles.horizontalScroll, { width: contentWidth }]}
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
                accessibilityRole="button"
                accessibilityLabel={`Togli ${g.name}`}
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

        <View style={[styles.actions, { width: contentWidth }]}>
          <View style={styles.actionItem}>
            <Button label="Salva outfit" onPress={openSave} />
          </View>
          <View style={styles.actionItem}>
            <Button label="Condividi" variant="secondary" onPress={share} />
          </View>
        </View>

        <View
          style={[
            styles.search,
            {
              width: contentWidth,
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.line,
            },
          ]}
        >
          <Ionicons name="search-outline" size={19} color={theme.colors.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            accessibilityLabel="Cerca nel tuo armadio"
            placeholder="Cerca un capo o una categoria"
            placeholderTextColor={theme.colors.textMuted}
            returnKeyType="search"
            style={[styles.searchInput, { color: theme.colors.text }]}
          />
          {query ? (
            <Pressable
              onPress={() => setQuery('')}
              accessibilityRole="button"
              accessibilityLabel="Cancella ricerca"
              hitSlop={8}
            >
              <Ionicons name="close-circle" size={20} color={theme.colors.textMuted} />
            </Pressable>
          ) : null}
        </View>

        <ScrollView
          horizontal
          style={[styles.horizontalScroll, { width: contentWidth }]}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filters}
        >
          {filters.map((f) => (
            <Chip key={f.key} label={f.label} selected={filter === f.key} onPress={() => setFilter(f.key)} />
          ))}
        </ScrollView>

        <View style={[styles.grid, { width: contentWidth }]}>
          <Pressable
            onPress={startAdd}
            accessibilityRole="button"
            accessibilityLabel="Scansiona un nuovo capo"
            accessibilityHint="Scegli se usare la fotocamera o la galleria"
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
          {visibleGarments.length === 0 ? (
            <View style={styles.noResults}>
              <Text style={[styles.noResultsTitle, { color: theme.colors.text }]}>Nessun capo trovato</Text>
              <Text style={[styles.noResultsText, { color: theme.colors.textMuted }]}>Prova a cambiare ricerca o categoria.</Text>
            </View>
          ) : null}
        </View>
      </ScrollView>

      <AddGarmentModal
        visible={pendingPhoto != null}
        photoUri={pendingPhoto}
        onCancel={() => setPendingPhoto(null)}
        onConfirm={async ({ name, slot }) => {
          const photoUri = pendingPhoto;
          setPendingPhoto(null);
          if (!photoUri) return;
          try {
            await scan({ photoUri, name, slot });
            setToast('Scansione avviata: il capo apparirà pronto tra pochi secondi.');
          } catch {
            Alert.alert(
              'Scansione non riuscita',
              'Non siamo riusciti a caricare la foto. Controlla la connessione e riprova.',
            );
          }
        }}
      />

      <OutfitFormModal
        visible={saveVisible}
        mode="save"
        onCancel={() => setSaveVisible(false)}
        onSubmitForm={({ name, plan }) => {
          saveCurrentOutfit({ name: name || 'Nuovo outfit', plan });
          setSaveVisible(false);
          setToast('Outfit salvato nel tuo guardaroba.');
        }}
      />
      <OutfitShareModal
        visible={shareVisible}
        title="Il mio look"
        avatar={avatar}
        worn={worn}
        resolve={resolve}
        onClose={() => setShareVisible(false)}
      />
      <Toast message={toast} onDismiss={dismissToast} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { alignItems: 'center', padding: 16, paddingBottom: 32 },
  horizontalScroll: { flexGrow: 0 },
  stage: { alignItems: 'center' },
  wornRow: { gap: 6, paddingVertical: 8, alignItems: 'center' },
  wornEmpty: { fontSize: 12, paddingVertical: 6 },
  wornChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  wornChipText: { fontSize: 12, fontWeight: '600' },
  actions: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  actionItem: { flex: 1 },
  search: {
    minHeight: 46,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 13,
    marginBottom: 12,
  },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: 10 },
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
  noResults: { width: '100%', alignItems: 'center', paddingVertical: 30, gap: 4 },
  noResultsTitle: { fontSize: 15, fontWeight: '700' },
  noResultsText: { fontSize: 13 },
});
