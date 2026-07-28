import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from '@react-navigation/native';
import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Chip } from '@/components/Chip';
import { Screen } from '@/components/Screen';
import { env } from '@/config/env';
import { SLOT_LABEL } from '@/domain/labels';
import {
  WARDROBE_SLOTS,
  type Garment,
  type GarmentReviewInput,
  type WardrobeSlot,
} from '@/domain/types';
import {
  MultiViewCaptureModal,
  resolveCapturePhoto,
  useClothingCaptureSession,
  type ClothingCaptureMethod,
  type ClothingCapturePhoto,
  type ClothingCaptureVideo,
} from '@/features/capture';
import { acquireThenCommitReplacement } from '@/features/capture/deferredReplacement';
import { Avatar3D } from '@/features/avatar/Avatar3D';
import { AddGarmentModal } from '@/features/wardrobe/AddGarmentModal';
import { GarmentCard } from '@/features/wardrobe/GarmentCard';
import { isDemoGarment } from '@/features/wardrobe/seed';
import { useGarmentScanner } from '@/features/wardrobe/useGarmentScanner';
import { useImagePicker } from '@/features/wardrobe/useImagePicker';
import { hasRealGarmentPresentation } from '@/services/garment/assetReadiness';
import { ApiError } from '@/services/http';
import { useAppStore } from '@/store';
import { useTheme } from '@/theme/ThemeProvider';
import { persistGarmentPhoto, removePersistedPhoto } from '@/utils/photo';

type Filter = 'all' | WardrobeSlot;

export default function WardrobeScreen() {
  const theme = useTheme();
  const isFocused = useIsFocused();
  const garments = useAppStore((state) => state.garments);
  const garmentDrafts = useAppStore((state) => state.garmentDrafts);
  const avatar = useAppStore((state) => state.avatar);
  const worn = useAppStore((state) => state.worn);
  const resolve = useAppStore((state) => state.garmentById);
  const toggleWear = useAppStore((state) => state.toggleWear);
  const patchGarment = useAppStore((state) => state.patchGarment);
  const removeGarment = useAppStore((state) => state.removeGarment);
  const publishGarmentDraft = useAppStore((state) => state.publishGarmentDraft);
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
  const [captureMethod, setCaptureMethod] = useState<ClothingCaptureMethod>('photos');
  const [detailsVisible, setDetailsVisible] = useState(false);
  const [activeGarmentId, setActiveGarmentId] = useState<string | null>(null);
  const [reopenedGarment, setReopenedGarment] = useState<Garment | null>(null);
  const [acquiringView, setAcquiringView] = useState<ClothingCapturePhoto['view'] | null>(null);
  const [adding, setAdding] = useState(false);
  const [replacementTargetId, setReplacementTargetId] = useState<string | null>(null);

  const visibleGarments = useMemo(
    () => (filter === 'all' ? garments : garments.filter((garment) => garment.slot === filter)),
    [filter, garments],
  );
  const realAssetCount = garments.filter(hasRealGarmentPresentation).length;
  const demoCount = garments.filter(isDemoGarment).length;
  const activeDraft = activeGarmentId
    ? garmentDrafts.find((draft) => draft.garment.id === activeGarmentId)
    : undefined;
  const activeJob = activeGarmentId
    ? activeDraft?.garment ?? jobs[activeGarmentId] ??
      (reopenedGarment?.id === activeGarmentId ? reopenedGarment : null)
    : null;
  const recoverableDraft = garmentDrafts[0];

  const acquirePhoto = async (
    view: ClothingCapturePhoto['view'],
    getPhoto: () => Promise<string | null>,
    commitReplacement?: () => void,
  ) => {
    setAcquiringView(view);
    try {
      const photo = await acquireThenCommitReplacement(
        getPhoto,
        (uri) => resolveCapturePhoto(view, uri),
        commitReplacement,
      );
      if (photo) {
        capture.setPhoto(photo);
        setCaptureVisible(true);
      }
    } catch {
      Alert.alert('Foto non disponibile', 'Non sono riuscito a preparare la foto. Riprova.');
    } finally {
      setAcquiringView(null);
    }
  };

  const acquireVideo = async (
    getVideo: () => Promise<ClothingCaptureVideo | null>,
    commitReplacement?: () => void,
  ) => {
    setAcquiringView('front');
    try {
      const prepared = await acquireThenCommitReplacement(
        getVideo,
        async (video) => ({
          video,
          photo: await resolveCapturePhoto('front', video.posterUri),
        }),
        commitReplacement,
      );
      if (prepared) {
        capture.setPhoto(prepared.photo);
        capture.setVideo(prepared.video);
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

  const choosePhotoSource = (
    view: ClothingCapturePhoto['view'],
    commitReplacement?: () => void,
  ) => {
    const label = view === 'front' ? 'fronte' : view === 'back' ? 'retro' : view;
    Alert.alert(`Foto ${label}`, 'Scatta ora oppure importa dalla galleria.', [
      {
        text: 'Scatta foto',
        onPress: () => void acquirePhoto(view, captureFromCamera, commitReplacement),
      },
      {
        text: 'Importa foto',
        onPress: () => void acquirePhoto(view, pickFromLibrary, commitReplacement),
      },
      { text: 'Annulla', style: 'cancel' },
    ]);
  };

  const chooseVideoSource = (commitReplacement?: () => void) => {
    Alert.alert('Video del capo', 'Registra ora oppure importa un video già acquisito.', [
      {
        text: 'Registra video',
        onPress: () => void acquireVideo(captureVideoFromCamera, commitReplacement),
      },
      {
        text: 'Importa video',
        onPress: () => void acquireVideo(pickVideoFromLibrary, commitReplacement),
      },
      { text: 'Annulla', style: 'cancel' },
    ]);
  };

  const changeCaptureMethod = (method: ClothingCaptureMethod) => {
    if (method === captureMethod) return;
    capture.reset();
    setCaptureMethod(method);
  };

  const startAdd = () => {
    capture.reset();
    setReplacementTargetId(null);
    setActiveGarmentId(null);
    setReopenedGarment(null);
    setDetailsVisible(false);
    setCaptureMethod('photos');
    setCaptureVisible(true);
  };

  const cancelCapture = () => {
    setCaptureVisible(false);
    setDetailsVisible(false);
    capture.reset();
    setReplacementTargetId(null);
  };

  const startDigitization = async () => {
    if (adding) return;
    setAdding(true);
    let storedPhoto: string | null = null;
    try {
      const request = capture.toScanRequest();
      storedPhoto = await persistGarmentPhoto(request.photoUri);
      const pending = await scan(
        { ...request, photoUri: storedPhoto },
        replacementTargetId,
      );
      setReplacementTargetId(null);
      setActiveGarmentId(pending.id);
      setCaptureVisible(false);
      setDetailsVisible(true);
    } catch (error) {
      if (storedPhoto) removePersistedPhoto(storedPhoto);
      const backendMessage =
        error instanceof ApiError &&
        error.body &&
        typeof error.body === 'object' &&
        'error' in error.body &&
        error.body.error &&
        typeof error.body.error === 'object' &&
        'message' in error.body.error &&
        typeof error.body.error.message === 'string'
          ? error.body.error.message
          : null;
      Alert.alert(
        'Scansione non avviata',
        backendMessage ??
          (error instanceof ApiError && error.code === 'network'
            ? 'Il servizio di digitalizzazione non è raggiungibile.'
            : 'La pipeline ha rifiutato l’acquisizione. Controlla fronte e retro oppure rifai il video.'),
      );
    } finally {
      setAdding(false);
    }
  };

  const saveRevealedGarment = (input: GarmentReviewInput) => {
    if (!activeGarmentId || !activeJob || activeJob.status !== 'ready') return;
    if (activeDraft) {
      const replacedGarment = activeDraft.replacementTargetId
        ? garments.find((item) => item.id === activeDraft.replacementTargetId)
        : undefined;
      const published = publishGarmentDraft(activeGarmentId, input);
      if (!published) return;
      dismissJob(activeGarmentId);
      if (replacedGarment) removePersistedPhoto(replacedGarment.photoUri);
    } else {
      patchGarment(activeGarmentId, input);
    }
    setActiveGarmentId(null);
    setReopenedGarment(null);
    setDetailsVisible(false);
    capture.reset();
  };

  const minimizeReview = () => {
    setActiveGarmentId(null);
    setReopenedGarment(null);
    setDetailsVisible(false);
    capture.reset();
  };

  const discardReviewDraft = () => {
    if (!activeDraft) return;
    Alert.alert(
      'Scartare definitivamente la bozza?',
      'Il digital twin e la sua foto verranno eliminati. Il capo originale, se presente, resterà invariato.',
      [
        { text: 'Annulla', style: 'cancel' },
        {
          text: 'Scarta bozza',
          style: 'destructive',
          onPress: () => {
            removePersistedPhoto(activeDraft.garment.photoUri);
            dismissJob(activeDraft.garment.id);
            setActiveGarmentId(null);
            setReopenedGarment(null);
            setDetailsVisible(false);
            capture.reset();
          },
        },
      ],
    );
  };

  const retakeAcquisition = () => {
    const draftId = activeDraft?.garment.id ?? null;
    const draftPhotoUri = activeDraft?.garment.photoUri ?? null;
    const targetId =
      activeDraft?.replacementTargetId ??
      (reopenedGarment && garments.some((item) => item.id === reopenedGarment.id)
        ? reopenedGarment.id
        : null);
    setCaptureMethod('photos');
    choosePhotoSource('front', () => {
      if (draftPhotoUri) removePersistedPhoto(draftPhotoUri);
      if (draftId) dismissJob(draftId);
      setReplacementTargetId(targetId);
      setActiveGarmentId(null);
      setReopenedGarment(null);
      setDetailsVisible(false);
      capture.reset();
    });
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
            setCaptureMethod('photos');
            choosePhotoSource('front', () => {
              setReplacementTargetId(garment.id);
              setActiveGarmentId(null);
              setReopenedGarment(null);
              setDetailsVisible(false);
              capture.reset();
            });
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

  const resumeDraft = () => {
    if (!recoverableDraft) return;
    setReopenedGarment(null);
    setActiveGarmentId(recoverableDraft.garment.id);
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
      subtitle="La libreria digitale dei tuoi capi, pronta per lo Studio."
    >
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View
          style={[
            styles.showcase,
            {
              backgroundColor: theme.colors.surface,
              borderColor: theme.colors.line,
              borderRadius: theme.radius.lg,
              shadowColor: theme.colors.shadow,
            },
          ]}
        >
          <Avatar3D
            avatar={avatar}
            worn={worn}
            resolve={resolve}
            wardrobeGarments={garments}
            sceneMode="wardrobe"
            active={isFocused && !captureVisible && !detailsVisible}
            interactive={false}
          />
          <View pointerEvents="none" style={styles.showcaseTop}>
            <View style={styles.darkBadge}>
              <View style={styles.liveDot} />
              <Text style={styles.darkBadgeText}>3D INVENTORY</Text>
            </View>
            <View style={styles.darkBadge}>
              <Ionicons name="layers-outline" size={13} color="#FFFFFF" />
              <Text style={styles.darkBadgeText}>{realAssetCount} ASSET 3D</Text>
            </View>
          </View>
          <View pointerEvents="none" style={styles.showcaseBottom}>
            <Text style={styles.showcaseLabel}>VISTA ARMADIO</Text>
            <Text style={styles.showcaseHint}>
              {realAssetCount
                ? 'Solo i GLB reali fluttuano nello spazio 3D'
                : demoCount
                  ? `${demoCount} preset colorano le mesh outfit incluse nell’avatar`
                  : 'Digitalizza un capo per vederlo nello spazio 3D'}
            </Text>
          </View>
        </View>

        <Pressable
          onPress={startAdd}
          accessibilityRole="button"
          accessibilityLabel="Digitalizza un nuovo capo"
          accessibilityHint="Scegli tra due foto, fronte e retro, oppure un video"
          style={({ pressed }) => [
            styles.scanCard,
            {
              backgroundColor: theme.colors.surfaceRaised,
              borderColor: theme.colors.line,
              borderRadius: theme.radius.md,
              opacity: pressed ? 0.9 : 1,
              shadowColor: theme.colors.shadow,
              transform: [{ scale: pressed ? 0.992 : 1 }],
            },
          ]}
        >
          <View style={[styles.scanIcon, { backgroundColor: theme.colors.accent }]}>
            <Ionicons name="scan-outline" size={21} color={theme.colors.accentInk} />
          </View>
          <View style={styles.scanCopy}>
            <View style={styles.scanTitleLine}>
              <Text style={[styles.scanEyebrow, { color: theme.colors.accent }]}>NUOVO ASSET</Text>
              {env.useMockBackend ? (
                <Text style={[styles.demoPill, { color: theme.colors.warning }]}>TEST</Text>
              ) : null}
            </View>
            <Text style={[styles.scanTitle, { color: theme.colors.text }]}>Digitalizza un capo</Text>
            <Text numberOfLines={2} style={[styles.scanSubtitle, { color: theme.colors.textMuted }]}>
              {env.useMockBackend
                ? 'Pipeline di test · nessun asset 3D pubblicabile'
                : 'Fronte + retro oppure video, poi classificazione automatica'}
            </Text>
          </View>
          <View style={[styles.scanArrow, { backgroundColor: theme.colors.surfaceAlt }]}>
            <Ionicons name="arrow-forward" size={18} color={theme.colors.text} />
          </View>
        </Pressable>

        {recoverableDraft ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Riprendi la bozza di digitalizzazione"
            onPress={resumeDraft}
            style={({ pressed }) => [
              styles.draftBar,
              {
                backgroundColor: theme.colors.accentSoft,
                borderColor: theme.colors.accent,
                opacity: pressed ? 0.72 : 1,
              },
            ]}
          >
            <View style={[styles.draftIcon, { backgroundColor: theme.colors.surface }]}>
              <Ionicons
                name={
                  recoverableDraft.garment.status === 'ready'
                    ? 'checkmark-circle-outline'
                    : recoverableDraft.garment.status === 'failed'
                      ? 'alert-circle-outline'
                      : 'sync-outline'
                }
                size={18}
                color={theme.colors.accent}
              />
            </View>
            <View style={styles.draftCopy}>
              <Text style={[styles.draftEyebrow, { color: theme.colors.accent }]}>BOZZA SALVATA</Text>
              <Text style={[styles.draftTitle, { color: theme.colors.text }]}>
                {recoverableDraft.garment.status === 'ready'
                  ? 'Digital twin pronto per la review'
                  : recoverableDraft.garment.status === 'failed'
                    ? 'Digitalizzazione da verificare'
                    : `Elaborazione ${Math.round(recoverableDraft.garment.job.progress * 100)}%`}
              </Text>
            </View>
            {garmentDrafts.length > 1 ? (
              <Text style={[styles.draftCount, { color: theme.colors.textMuted }]}>+{garmentDrafts.length - 1}</Text>
            ) : null}
            <Ionicons name="arrow-forward" size={17} color={theme.colors.accent} />
          </Pressable>
        ) : null}

        <View style={styles.sectionHeader}>
          <View>
            <Text style={[styles.sectionEyebrow, { color: theme.colors.accent }]}>DIGITAL LIBRARY</Text>
            <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Collezione</Text>
          </View>
          <View style={[styles.sectionCountPill, { backgroundColor: theme.colors.surfaceAlt }]}>
            <Text style={[styles.sectionCount, { color: theme.colors.textMuted }]}>
              {visibleGarments.length} / {garments.length}
            </Text>
          </View>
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
            <View style={[styles.emptyIcon, { backgroundColor: theme.colors.accentSoft }]}>
              <Ionicons name="shirt-outline" size={22} color={theme.colors.accent} />
            </View>
            <View style={styles.emptyCopy}>
              <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>Nessun capo in questa vista</Text>
              <Text style={[styles.emptyText, { color: theme.colors.textMuted }]}>Cambia filtro o crea un nuovo asset.</Text>
            </View>
            <Ionicons name="arrow-up-outline" size={18} color={theme.colors.textSubtle} />
          </View>
        )}
      </ScrollView>

      <MultiViewCaptureModal
        visible={captureVisible}
        captureMethod={captureMethod}
        session={capture.session}
        diagnostics={capture.diagnostics}
        acquiringView={acquiringView}
        submitting={adding}
        isMock={env.useMockBackend}
        onAcquireView={choosePhotoSource}
        onAcquireVideo={chooseVideoSource}
        onChangeCaptureMethod={changeCaptureMethod}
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
        onCancel={minimizeReview}
        onDiscard={activeDraft ? discardReviewDraft : undefined}
        onRetake={retakeAcquisition}
        submitting={adding}
        onConfirm={saveRevealedGarment}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingTop: 2, paddingBottom: 36 },
  showcase: {
    height: 190,
    overflow: 'hidden',
    marginBottom: 10,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  showcaseTop: {
    position: 'absolute',
    top: 11,
    left: 11,
    right: 11,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  darkBadge: {
    minHeight: 30,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 9,
    borderRadius: 999,
    backgroundColor: 'rgba(15,18,16,0.72)',
  },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#6DD99A' },
  darkBadgeText: { color: '#FFFFFF', fontSize: 7, fontWeight: '900', letterSpacing: 1 },
  showcaseBottom: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 11,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 11,
    backgroundColor: 'rgba(15,18,16,0.68)',
  },
  showcaseLabel: { color: '#FFFFFF', fontSize: 8, fontWeight: '900', letterSpacing: 1.1 },
  showcaseHint: { color: 'rgba(255,255,255,0.72)', fontSize: 9, fontWeight: '600', marginTop: 2 },
  scanCard: {
    minHeight: 82,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  scanIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanCopy: { flex: 1 },
  scanTitleLine: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 2 },
  scanEyebrow: { fontSize: 7, fontWeight: '900', letterSpacing: 1.1 },
  demoPill: { fontSize: 7, fontWeight: '900', letterSpacing: 0.8 },
  scanTitle: { fontSize: 15, fontWeight: '800', letterSpacing: -0.25 },
  scanSubtitle: { fontSize: 9, lineHeight: 13, marginTop: 2 },
  scanArrow: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  draftBar: {
    minHeight: 64,
    marginTop: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  draftIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  draftCopy: { flex: 1 },
  draftEyebrow: { fontSize: 7, fontWeight: '900', letterSpacing: 1 },
  draftTitle: { fontSize: 11, lineHeight: 15, fontWeight: '800', marginTop: 2 },
  draftCount: { fontSize: 9, fontWeight: '800' },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: 24,
    marginBottom: 10,
  },
  sectionEyebrow: { fontSize: 8, fontWeight: '900', letterSpacing: 1.35, marginBottom: 3 },
  sectionTitle: { fontSize: 21, fontWeight: '800', letterSpacing: -0.55 },
  sectionCountPill: { minHeight: 30, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 999 },
  sectionCount: { fontSize: 9, fontWeight: '800', letterSpacing: 0.4 },
  filters: { gap: 7, paddingBottom: 13, paddingRight: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: 12 },
  gridItem: { width: '48%' },
  empty: {
    minHeight: 86,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 18,
    padding: 13,
    marginTop: 2,
  },
  emptyIcon: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  emptyCopy: { flex: 1 },
  emptyTitle: { fontSize: 13, fontWeight: '800' },
  emptyText: { fontSize: 10, lineHeight: 15, marginTop: 2 },
});
