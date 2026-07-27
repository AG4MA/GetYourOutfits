import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Chip } from '@/components/Chip';
import { Screen } from '@/components/Screen';
import { SLOT_LABEL } from '@/domain/labels';
import { WARDROBE_SLOTS, type WardrobeSlot } from '@/domain/types';
import {
  MultiViewCaptureModal,
  resolveCapturePhoto,
  useClothingCaptureSession,
  type ClothingCapturePhoto,
} from '@/features/capture';
import { Avatar3D } from '@/features/avatar/Avatar3D';
import { AddGarmentModal } from '@/features/wardrobe/AddGarmentModal';
import { GarmentCard } from '@/features/wardrobe/GarmentCard';
import { useGarmentScanner } from '@/features/wardrobe/useGarmentScanner';
import { useImagePicker } from '@/features/wardrobe/useImagePicker';
import { useAppStore } from '@/store';
import { useTheme } from '@/theme/ThemeProvider';
import { persistGarmentPhoto, removePersistedPhoto } from '@/utils/photo';

type Filter = 'all' | WardrobeSlot;

export default function WardrobeScreen() {
  const theme = useTheme();
  const garments = useAppStore((state) => state.garments);
  const avatar = useAppStore((state) => state.avatar);
  const worn = useAppStore((state) => state.worn);
  const resolve = useAppStore((state) => state.garmentById);
  const toggleWear = useAppStore((state) => state.toggleWear);
  const removeGarment = useAppStore((state) => state.removeGarment);
  const { pickFromLibrary, captureFromCamera } = useImagePicker();
  const { scan } = useGarmentScanner();
  const capture = useClothingCaptureSession();

  const [filter, setFilter] = useState<Filter>('all');
  const [captureVisible, setCaptureVisible] = useState(false);
  const [detailsVisible, setDetailsVisible] = useState(false);
  const [acquiringView, setAcquiringView] = useState<ClothingCapturePhoto['view'] | null>(null);
  const [adding, setAdding] = useState(false);

  const visibleGarments = useMemo(
    () => (filter === 'all' ? garments : garments.filter((garment) => garment.slot === filter)),
    [filter, garments],
  );

  const acquirePhoto = async (
    view: ClothingCapturePhoto['view'],
    getPhoto: () => Promise<string | null>,
  ) => {
    setAcquiringView(view);
    try {
      const uri = await getPhoto();
      if (uri) {
        capture.setPhoto(await resolveCapturePhoto(view, uri));
        setCaptureVisible(true);
      }
    } catch {
      Alert.alert('Foto non disponibile', 'Non sono riuscito a preparare la foto. Riprova.');
    } finally {
      setAcquiringView(null);
    }
  };

  const choosePhotoSource = (view: ClothingCapturePhoto['view']) => {
    const label = view === 'front' ? 'frontale' : view;
    Alert.alert(`Foto ${label}`, 'Scegli la sorgente', [
      { text: 'Fotocamera', onPress: () => acquirePhoto(view, captureFromCamera) },
      { text: 'Galleria', onPress: () => acquirePhoto(view, pickFromLibrary) },
      { text: 'Annulla', style: 'cancel' },
    ]);
  };

  const startAdd = () => {
    capture.reset();
    setDetailsVisible(false);
    setCaptureVisible(false);
    choosePhotoSource('front');
  };

  const cancelCapture = () => {
    setCaptureVisible(false);
    setDetailsVisible(false);
    capture.reset();
  };

  const addGarment = async (input: { name: string; slot: WardrobeSlot }) => {
    if (adding) return;
    setAdding(true);
    let storedPhoto: string | null = null;
    try {
      const request = capture.toScanRequest(input);
      storedPhoto = await persistGarmentPhoto(request.photoUri);
      await scan({ ...request, photoUri: storedPhoto });
      setDetailsVisible(false);
      capture.reset();
    } catch {
      if (storedPhoto) removePersistedPhoto(storedPhoto);
      Alert.alert('Scansione non avviata', 'Controlla la connessione e riprova.');
    } finally {
      setAdding(false);
    }
  };

  const retryGarment = async (garment: (typeof garments)[number]) => {
    try {
      await scan({ photoUri: garment.photoUri, name: garment.name, slot: garment.slot });
      removeGarment(garment.id);
    } catch {
      Alert.alert('Riprova più tardi', 'Non sono riuscito a riavviare la scansione.');
    }
  };

  const confirmDelete = (id: string, name: string) => {
    Alert.alert('Eliminare capo', `Vuoi eliminare “${name}” dall’armadio?`, [
      { text: 'Annulla', style: 'cancel' },
      {
        text: 'Elimina',
        style: 'destructive',
        onPress: () => {
          const garment = garments.find((item) => item.id === id);
          if (garment) removePersistedPhoto(garment.photoUri);
          removeGarment(id);
        },
      },
    ]);
  };

  const filters: { key: Filter; label: string }[] = [
    { key: 'all', label: 'Tutto' },
    ...WARDROBE_SLOTS.map((slot) => ({ key: slot, label: SLOT_LABEL[slot] })),
  ];

  return (
    <Screen
      title="Armadio"
      subtitle={`${garments.length} ${garments.length === 1 ? 'capo digitalizzato' : 'capi digitalizzati'}`}
    >
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.showcase, { borderRadius: theme.radius.lg }]}>
          <Avatar3D
            avatar={avatar}
            worn={worn}
            resolve={resolve}
            wardrobeGarments={garments}
            sceneMode="wardrobe"
            interactive={false}
          />
        </View>

        <Pressable
          onPress={startAdd}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.scanCard,
            {
              backgroundColor: theme.colors.accent,
              borderRadius: theme.radius.lg,
              opacity: pressed ? 0.9 : 1,
              shadowColor: theme.colors.shadow,
            },
          ]}
        >
          <View style={[styles.scanIcon, { backgroundColor: 'rgba(255,255,255,0.14)' }]}>
            <Ionicons name="scan-outline" size={24} color={theme.colors.accentInk} />
          </View>
          <View style={styles.scanCopy}>
            <Text style={[styles.scanTitle, { color: theme.colors.accentInk }]}>Digitalizza un capo</Text>
            <Text style={[styles.scanSubtitle, { color: theme.colors.accentInk }]}>
              Foto, ritaglio e modello pronti per il tuo avatar
            </Text>
          </View>
          <Ionicons name="arrow-forward" size={20} color={theme.colors.accentInk} />
        </Pressable>

        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>La tua collezione</Text>
          <Text style={[styles.sectionCount, { color: theme.colors.textSubtle }]}>
            {visibleGarments.length} elementi
          </Text>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filters}
        >
          {filters.map((item) => (
            <Chip
              key={item.key}
              label={item.label}
              selected={filter === item.key}
              onPress={() => setFilter(item.key)}
            />
          ))}
        </ScrollView>

        {visibleGarments.length ? (
          <View style={styles.grid}>
            {visibleGarments.map((garment) => (
              <View key={garment.id} style={styles.gridItem}>
                <GarmentCard
                  garment={garment}
                  worn={worn[garment.slot] === garment.id}
                  onToggle={() => toggleWear(garment.slot, garment.id)}
                  onDelete={() => confirmDelete(garment.id, garment.name)}
                  onRetry={() => retryGarment(garment)}
                />
              </View>
            ))}
          </View>
        ) : (
          <View style={[styles.empty, { backgroundColor: theme.colors.surface }]}>
            <Ionicons name="shirt-outline" size={28} color={theme.colors.textSubtle} />
            <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>Nessun capo qui</Text>
            <Text style={[styles.emptyText, { color: theme.colors.textMuted }]}>
              Digitalizza il primo elemento di questa categoria.
            </Text>
          </View>
        )}
      </ScrollView>

      <MultiViewCaptureModal
        visible={captureVisible}
        session={capture.session}
        diagnostics={capture.diagnostics}
        acquiringView={acquiringView}
        submitting={adding}
        onAcquireView={choosePhotoSource}
        onRemoveView={capture.removePhoto}
        onCancel={cancelCapture}
        onContinue={() => {
          setCaptureVisible(false);
          setDetailsVisible(true);
        }}
      />

      <AddGarmentModal
        key={detailsVisible ? capture.session.id : 'closed'}
        visible={detailsVisible}
        photoUri={capture.session.photos.find((photo) => photo.view === 'front')?.uri ?? null}
        onCancel={() => {
          setDetailsVisible(false);
          setCaptureVisible(true);
        }}
        submitting={adding}
        onConfirm={addGarment}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 36 },
  showcase: { height: 260, overflow: 'hidden', marginBottom: 14 },
  scanCard: {
    minHeight: 108,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 18,
    shadowOpacity: 0.16,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  scanIcon: {
    width: 50,
    height: 50,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanCopy: { flex: 1 },
  scanTitle: { fontSize: 16, fontWeight: '700', letterSpacing: -0.25 },
  scanSubtitle: { fontSize: 11, lineHeight: 16, opacity: 0.72, marginTop: 3 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: 28,
    marginBottom: 13,
  },
  sectionTitle: { fontSize: 20, fontWeight: '700', letterSpacing: -0.45 },
  sectionCount: { fontSize: 11, fontWeight: '600' },
  filters: { gap: 8, paddingBottom: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  gridItem: { width: '48.2%' },
  empty: { alignItems: 'center', borderRadius: 22, padding: 34, marginTop: 2 },
  emptyTitle: { fontSize: 15, fontWeight: '700', marginTop: 12 },
  emptyText: { fontSize: 12, lineHeight: 18, textAlign: 'center', marginTop: 4 },
});
