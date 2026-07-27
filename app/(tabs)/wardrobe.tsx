import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Chip } from '@/components/Chip';
import { Screen } from '@/components/Screen';
import { env } from '@/config/env';
import { SLOT_LABEL } from '@/domain/labels';
import { WARDROBE_SLOTS, type Garment, type WardrobeSlot } from '@/domain/types';
import {
  MultiViewCaptureModal,
  resolveCapturePhoto,
  useClothingCaptureSession,
  type ClothingCapturePhoto,
  type ClothingCaptureVideo,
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
  const patchGarment = useAppStore((state) => state.patchGarment);
  const removeGarment = useAppStore((state) => state.removeGarment);
  const {
    pickFromLibrary,
    captureFromCamera,
    pickVideoFromLibrary,
    captureVideoFromCamera,
  } = useImagePicker();
  const { scan, jobs, dismissJob } = useGarmentScanner();
  const capture = useClothingCaptureSession();

  const [filter, setFilter] = useState<Filter>('all');
  const [captureVisible, setCaptureVisible] = useState(false);
  const [detailsVisible, setDetailsVisible] = useState(false);
  const [activeGarmentId, setActiveGarmentId] = useState<string | null>(null);
  const [reopenedGarment, setReopenedGarment] = useState<Garment | null>(null);
  const [acquiringView, setAcquiringView] = useState<ClothingCapturePhoto['view'] | null>(null);
  const [adding, setAdding] = useState(false);

  const visibleGarments = useMemo(
    () => (filter === 'all' ? garments : garments.filter((garment) => garment.slot === filter)),
    [filter, garments],
  );
  const activeJob = activeGarmentId
    ? jobs[activeGarmentId] ??
      (reopenedGarment?.id === activeGarmentId ? reopenedGarment : null)
    : null;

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

  const acquireVideo = async (getVideo: () => Promise<ClothingCaptureVideo | null>) => {
    setAcquiringView('front');
    try {
      const video = await getVideo();
      if (video) {
        capture.setPhoto(await resolveCapturePhoto('front', video.posterUri));
        capture.setVideo(video);
        setCaptureVisible(true);
      }
    } catch {
      Alert.alert(
        'Video non disponibile',
        'Non sono riuscito a estrarre il fotogramma di controllo. Riprova.',
      );
    } finally {
      setAcquiringView(null);
    }
  };

  const choosePhotoSource = (view: ClothingCapturePhoto['view']) => {
    const label = view === 'front' ? 'frontale' : view;
    Alert.alert(`Acquisizione ${label}`, 'Scegli la sorgente', [
      {
        text: 'Fotocamera',
        onPress: () => {
          if (view !== 'front') {
            void acquirePhoto(view, captureFromCamera);
            return;
          }
          Alert.alert('Modalità fotocamera', 'Usa una foto o gira lentamente intorno al capo.', [
            { text: 'Foto', onPress: () => void acquirePhoto('front', captureFromCamera) },
            { text: 'Video', onPress: () => void acquireVideo(captureVideoFromCamera) },
            { text: 'Indietro', style: 'cancel' },
          ]);
        },
      },
      {
        text: 'Galleria',
        onPress: () => {
          if (view !== 'front') {
            void acquirePhoto(view, pickFromLibrary);
            return;
          }
          Alert.alert('Importa file', 'Scegli il formato già acquisito.', [
            { text: 'Foto', onPress: () => void acquirePhoto('front', pickFromLibrary) },
            { text: 'Video', onPress: () => void acquireVideo(pickVideoFromLibrary) },
            { text: 'Indietro', style: 'cancel' },
          ]);
        },
      },
      { text: 'Annulla', style: 'cancel' },
    ]);
  };

  const startAdd = () => {
    capture.reset();
    setActiveGarmentId(null);
    setReopenedGarment(null);
    setDetailsVisible(false);
    setCaptureVisible(false);
    choosePhotoSource('front');
  };

  const cancelCapture = () => {
    setCaptureVisible(false);
    setDetailsVisible(false);
    capture.reset();
  };

  const startDigitization = async () => {
    if (adding) return;
    setAdding(true);
    let storedPhoto: string | null = null;
    try {
      const request = capture.toScanRequest();
      storedPhoto = await persistGarmentPhoto(request.photoUri);
      const pending = await scan({ ...request, photoUri: storedPhoto });
      setActiveGarmentId(pending.id);
      setCaptureVisible(false);
      setDetailsVisible(true);
    } catch {
      if (storedPhoto) removePersistedPhoto(storedPhoto);
      Alert.alert('Scansione non avviata', 'Controlla la connessione e riprova.');
    } finally {
      setAdding(false);
    }
  };

  const saveRevealedGarment = (input: {
    name: string;
    slot: WardrobeSlot;
    tags: string[];
  }) => {
    if (!activeGarmentId) return;
    patchGarment(activeGarmentId, input);
    dismissJob(activeGarmentId);
    setActiveGarmentId(null);
    setReopenedGarment(null);
    setDetailsVisible(false);
    capture.reset();
  };

  const retakeAcquisition = () => {
    if (activeGarmentId) {
      const garment = garments.find((item) => item.id === activeGarmentId);
      if (garment) removePersistedPhoto(garment.photoUri);
      removeGarment(activeGarmentId);
      dismissJob(activeGarmentId);
    }
    setActiveGarmentId(null);
    setReopenedGarment(null);
    setDetailsVisible(false);
    capture.reset();
    setTimeout(() => choosePhotoSource('front'), 250);
  };

  const requestGarmentRetake = (garment: Garment) => {
    Alert.alert(
      'Serve una nuova acquisizione',
      'Il retry automatico è disattivato: video e viste originali non sono persistiti. Rifai foto o video per non degradare il risultato.',
      [
        { text: 'Annulla', style: 'cancel' },
        {
          text: 'Rifai acquisizione',
          onPress: () => {
            removePersistedPhoto(garment.photoUri);
            removeGarment(garment.id);
            dismissJob(garment.id);
            setActiveGarmentId(null);
            setReopenedGarment(null);
            capture.reset();
            setTimeout(() => choosePhotoSource('front'), 250);
          },
        },
      ],
    );
  };

  const inspectGarment = (garment: Garment) => {
    setReopenedGarment(garment);
    setActiveGarmentId(garment.id);
    setCaptureVisible(false);
    setDetailsVisible(true);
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
              {env.useMockBackend
                ? 'Acquisizione reale · ricostruzione GPU non collegata in questa demo'
                : 'Foto o video, classificazione automatica e modello 3D'}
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
                  onRetry={() => requestGarmentRetake(garment)}
                  onInspect={() => inspectGarment(garment)}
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
        isMock={env.useMockBackend}
        onAcquireView={choosePhotoSource}
        onRemoveView={capture.removePhoto}
        onCancel={cancelCapture}
        onContinue={() => void startDigitization()}
      />

      <AddGarmentModal
        key={activeGarmentId ?? 'closed'}
        visible={detailsVisible}
        photoUri={
          activeJob?.photoUri ??
          capture.session.photos.find((photo) => photo.view === 'front')?.uri ??
          null
        }
        garment={activeJob}
        isMock={env.useMockBackend}
        onCancel={() => setDetailsVisible(false)}
        onRetake={retakeAcquisition}
        submitting={adding}
        onConfirm={saveRevealedGarment}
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
