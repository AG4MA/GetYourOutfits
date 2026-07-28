import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { SLOT_LABEL } from '@/domain/labels';
import { WARDROBE_SLOTS, type Garment, type WardrobeSlot } from '@/domain/types';
import {
  GarmentReveal3D,
  type GarmentPreviewState,
} from '@/features/capture/GarmentReveal3D';
import type {
  DigitalGarment,
  GarmentAssetManifest,
  GarmentJobStage,
  GarmentProcessingJob,
  GarmentReconstructionArtifact,
} from '@/services/garment';
import {
  hasRealGarmentPresentation,
  inspectGarmentAsset,
  isRealGarmentModelUri,
  type GarmentAssetReadiness,
} from '@/services/garment/assetReadiness';
import { useTheme } from '@/theme/ThemeProvider';

interface AddGarmentModalProps {
  visible: boolean;
  photoUri: string | null;
  garment: GarmentWorkflowSnapshot | null;
  isMock: boolean;
  onCancel: () => void;
  onDiscard?: () => void;
  onRetake: () => void;
  onConfirm: (input: { name: string; slot: WardrobeSlot; tags: string[] }) => void;
  submitting?: boolean;
}

type GarmentWorkflowSnapshot = Garment & {
  job?: GarmentProcessingJob;
  asset?: GarmentAssetManifest | null;
  reconstructionArtifact?: GarmentReconstructionArtifact | null;
};

function reviewReadiness(
  garment: GarmentWorkflowSnapshot | null,
): GarmentAssetReadiness | null {
  if (!garment) return null;
  if (garment.job) return inspectGarmentAsset(garment as DigitalGarment);
  if (garment.status === 'ready' && hasRealGarmentPresentation(garment)) {
    return { ready: true, preview: garment.assetPreview };
  }
  return {
    ready: false,
    code: 'GARMENT-MANIFEST-MISSING',
    message: 'Il capo salvato non contiene una presentazione 3D pubblicabile.',
  };
}

const PIPELINE = [
  { label: 'Input e quality gate', icon: 'scan-outline' },
  { label: 'Segmentazione e classificazione', icon: 'sparkles-outline' },
  { label: 'Ricostruzione geometrica', icon: 'cube-outline' },
  { label: 'Materiali, rig e LOD', icon: 'layers-outline' },
  { label: 'Validazione GLB', icon: 'shield-checkmark-outline' },
] as const;

const STAGE_LABEL: Record<GarmentJobStage, string> = {
  queued: 'Job accodato',
  preprocessing: 'Analisi del materiale acquisito',
  reconstructing: 'Generazione della geometria',
  retopologizing: 'Retopologia della mesh',
  rigging: 'Preparazione per l’avatar',
  baking_textures: 'Baking texture PBR',
  optimizing: 'Ottimizzazione mobile',
  validating: 'Validazione dell’asset',
  review_ready: 'Ricostruzione pronta per la verifica',
  ready: 'Modello pronto',
  failed: 'Elaborazione non riuscita',
  cancelled: 'Elaborazione annullata',
};

function phaseFor(stage: GarmentJobStage): number {
  if (stage === 'queued') return 0;
  if (stage === 'preprocessing') return 1;
  if (stage === 'reconstructing') return 2;
  if (
    stage === 'retopologizing' ||
    stage === 'rigging' ||
    stage === 'baking_textures' ||
    stage === 'optimizing'
  ) return 3;
  return 4;
}

function parseTags(value: string): string[] {
  return [...new Set(
    value
      .split(/[,#]/)
      .map((tag) => tag.trim().toLocaleLowerCase('it'))
      .filter(Boolean),
  )].slice(0, 8);
}

export function AddGarmentModal({
  visible,
  photoUri,
  garment,
  isMock,
  onCancel,
  onDiscard,
  onRetake,
  onConfirm,
  submitting = false,
}: AddGarmentModalProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [slot, setSlot] = useState<WardrobeSlot>('top');
  const [tagText, setTagText] = useState('');
  const [previewState, setPreviewState] = useState<GarmentPreviewState>(
    isRealGarmentModelUri(garment?.modelUri) ? 'loading' : 'failed',
  );

  useEffect(() => {
    if (!visible || !garment || garment.status !== 'ready') return;
    setName(garment.name);
    setSlot(garment.slot);
    setTagText((garment.tags ?? []).filter((tag) => tag !== 'demo-offline').join(', '));
    setPreviewState(isRealGarmentModelUri(garment.modelUri) ? 'loading' : 'failed');
  }, [garment, isMock, visible]);

  const tags = useMemo(() => parseTags(tagText), [tagText]);
  const progress = garment?.job?.progress ?? 0;
  const activePhase = garment?.job ? phaseFor(garment.job.stage) : 0;
  const reconstructionReviewReady = garment?.job?.stage === 'review_ready';
  const assetReadiness = reviewReadiness(garment);
  const canPublish = Boolean(assetReadiness?.ready && previewState === 'ready');
  const remoteReadyLabel =
    assetReadiness && !assetReadiness.ready
      ? assetReadiness.code
      : previewState === 'failed'
      ? 'GLB NON CARICABILE'
      : previewState === 'ready'
        ? 'MODEL READY'
        : 'CARICAMENTO GLB';
  const readyColor = !assetReadiness?.ready || previewState === 'failed'
      ? theme.colors.danger
      : previewState === 'ready'
        ? theme.colors.success
        : theme.colors.warning;
  const headerStep = reconstructionReviewReady
    ? '02 / 02 · REVIEW 3D'
    : garment?.status === 'processing'
      ? '02 / 02 · PROCESSING'
      : '02 / 02 · REVIEW';
  const headerTitle =
    reconstructionReviewReady
      ? 'Verifica ricostruzione'
      : garment?.status === 'processing'
      ? 'Creazione asset'
      : garment?.status === 'ready'
        ? 'Revisione digital twin'
        : 'Digitalizzazione';

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onCancel}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.screen, { backgroundColor: theme.colors.bg }]}
      >
        <View
          style={[
            styles.header,
            {
              borderColor: theme.colors.line,
              paddingTop: Math.max(insets.top, 12) + 8,
            },
          ]}
        >
          <View style={styles.headerMeta}>
            <Text style={[styles.eyebrow, { color: theme.colors.accent }]}>DIGITAL TWIN LAB</Text>
            <Text style={[styles.headerStep, { color: theme.colors.textMuted }]}>{headerStep}</Text>
          </View>
          <View style={styles.headerMain}>
            <View style={styles.headerCopy}>
              <Text style={[styles.headerTitle, { color: theme.colors.text }]}>{headerTitle}</Text>
              <Text style={[styles.headerSubtitle, { color: theme.colors.textMuted }]}>
                {reconstructionReviewReady
                  ? 'Ruota il GLB ricostruito. Se forma o texture non coincidono col capo, rifai subito l’acquisizione.'
                  : garment?.status === 'processing'
                  ? 'Segui la ricostruzione reale mentre attraversa i quality gate.'
                  : 'Verifica l’asset, conferma i dati, poi salvalo nell’armadio.'}
              </Text>
            </View>
            <View style={styles.headerActions}>
              {onDiscard ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Scarta definitivamente la bozza"
                  onPress={onDiscard}
                  style={({ pressed }) => [
                    styles.close,
                    { backgroundColor: theme.colors.surfaceAlt, opacity: pressed ? 0.68 : 1 },
                  ]}
                >
                  <Ionicons name="trash-outline" size={19} color={theme.colors.danger} />
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Riduci il laboratorio; la bozza resta salvata"
                onPress={onCancel}
                style={({ pressed }) => [
                  styles.close,
                  { backgroundColor: theme.colors.surfaceAlt, opacity: pressed ? 0.68 : 1 },
                ]}
              >
                <Ionicons name="chevron-down" size={21} color={theme.colors.text} />
              </Pressable>
            </View>
          </View>
        </View>

        {garment?.status === 'processing' && garment.job ? (
          <ProcessingView
            garment={garment as DigitalGarment}
            photoUri={photoUri}
            isMock={isMock}
            progress={progress}
            activePhase={activePhase}
            bottomInset={insets.bottom}
            onRetake={onRetake}
          />
        ) : garment?.status === 'ready' ? (
          <ScrollView
            contentContainerStyle={[
              styles.revealContent,
              { paddingBottom: Math.max(insets.bottom, 16) + 22 },
            ]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.readyLine}>
              <View
                style={[
                  styles.liveDot,
                  { backgroundColor: readyColor },
                ]}
              />
              <Text
                style={[
                  styles.readyLabel,
                  { color: readyColor },
                ]}
              >
                {remoteReadyLabel}
              </Text>
              {assetReadiness?.ready && garment.asset && previewState === 'ready' ? (
                <Text style={[styles.quality, { color: theme.colors.textMuted }]}>
                  Qualità {Math.round(garment.asset.quality.geometryConfidence * 100)}%
                </Text>
              ) : null}
            </View>

            {assetReadiness && !assetReadiness.ready ? (
              <View
                accessibilityRole="alert"
                style={[
                  styles.technicalError,
                  { backgroundColor: theme.colors.surfaceRaised, borderColor: theme.colors.danger },
                ]}
              >
                <Ionicons name="warning-outline" size={20} color={theme.colors.danger} />
                <View style={styles.technicalErrorCopy}>
                  <Text style={[styles.technicalErrorCode, { color: theme.colors.danger }]}>
                    {assetReadiness.code}
                  </Text>
                  <Text style={[styles.technicalErrorText, { color: theme.colors.text }]}>
                    {assetReadiness.message} Continua e salva resta bloccato.
                  </Text>
                </View>
              </View>
            ) : null}

            <GarmentReveal3D
              modelUri={garment.modelUri}
              onPreviewStateChange={setPreviewState}
            />

            {photoUri ? (
              <View
                style={[
                  styles.sourceCard,
                  { backgroundColor: theme.colors.surfaceRaised, borderColor: theme.colors.line },
                ]}
              >
                <Image source={{ uri: photoUri }} style={styles.sourceThumb} contentFit="cover" />
                <View style={styles.sourceCopy}>
                  <Text style={[styles.sourceEyebrow, { color: theme.colors.textMuted }]}>INPUT ORIGINALE</Text>
                  <Text style={[styles.sourceText, { color: theme.colors.text }]}>
                    Acquisizione sorgente usata solo per la review e per la ricostruzione.
                  </Text>
                </View>
              </View>
            ) : null}

            <View
              style={[
                styles.inference,
                { backgroundColor: theme.colors.surface, borderColor: theme.colors.line },
              ]}
            >
              <Ionicons name="sparkles" size={18} color={theme.colors.accent} />
              <View style={styles.inferenceCopy}>
                <Text style={[styles.inferenceLabel, { color: theme.colors.textMuted }]}>
                  {isMock ? 'CLASSIFICAZIONE NON DISPONIBILE NEL TEST' : 'RICONOSCIMENTO AUTOMATICO'}
                </Text>
                <Text style={[styles.inferenceValue, { color: theme.colors.text }]}>
                  {isMock ? 'Conferma manualmente il tipo di capo' : `${garment.name} · ${SLOT_LABEL[garment.slot]}`}
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.detailsPanel,
                { backgroundColor: theme.colors.surfaceRaised, borderColor: theme.colors.line },
              ]}
            >
              <View style={styles.fieldFirst}>
                <Text style={[styles.fieldLabel, { color: theme.colors.textMuted }]}>NOME OGGETTO</Text>
                <TextInput
                  accessibilityLabel="Nome del capo"
                  value={name}
                  onChangeText={setName}
                  placeholder="Es. Giacca tecnica nera"
                  placeholderTextColor={theme.colors.textMuted}
                  maxLength={56}
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.colors.surface,
                      color: theme.colors.text,
                      borderColor: theme.colors.line,
                    },
                  ]}
                />
              </View>

              <View style={[styles.panelDivider, { backgroundColor: theme.colors.line }]} />

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: theme.colors.textMuted }]}>
                  {isMock ? 'CATEGORIA DA CONFERMARE' : 'CATEGORIA RILEVATA'}
                </Text>
                <View style={styles.chips}>
                  {WARDROBE_SLOTS.map((candidate) => (
                    <Chip
                      key={candidate}
                      label={SLOT_LABEL[candidate]}
                      selected={candidate === slot}
                      onPress={() => setSlot(candidate)}
                    />
                  ))}
                </View>
              </View>

              <View style={[styles.panelDivider, { backgroundColor: theme.colors.line }]} />

              <View style={styles.field}>
                <Text style={[styles.fieldLabel, { color: theme.colors.textMuted }]}>TAG DI RICERCA</Text>
                <TextInput
                  accessibilityLabel="Tag del capo separati da virgola"
                  value={tagText}
                  onChangeText={setTagText}
                  placeholder="tecnico, nero, inverno"
                  placeholderTextColor={theme.colors.textMuted}
                  maxLength={120}
                  autoCapitalize="none"
                  style={[
                    styles.input,
                    {
                      backgroundColor: theme.colors.surface,
                      color: theme.colors.text,
                      borderColor: theme.colors.line,
                    },
                  ]}
                />
                {tags.length ? (
                  <View style={styles.tagPreview}>
                    {tags.map((tag) => (
                      <Text
                        key={tag}
                        style={[styles.tag, { color: theme.colors.accent, backgroundColor: theme.colors.accentSoft }]}
                      >
                        #{tag}
                      </Text>
                    ))}
                  </View>
                ) : null}
              </View>
            </View>

            <View style={styles.actions}>
              <View style={styles.actionItem}>
                <Button
                  label="Rifai acquisizione"
                  variant="secondary"
                  disabled={submitting}
                  onPress={onRetake}
                />
              </View>
              <View style={styles.actionItem}>
                <Button
                  label="Continua e salva"
                  icon="arrow-forward"
                  loading={submitting}
                  disabled={!name.trim() || !canPublish}
                  onPress={() => onConfirm({ name: name.trim(), slot, tags })}
                />
              </View>
            </View>
          </ScrollView>
        ) : (
          <FailureView onRetake={onRetake} isMock={isMock} bottomInset={insets.bottom} />
        )}
      </KeyboardAvoidingView>
    </Modal>
  );
}

function ProcessingView({
  garment,
  photoUri,
  isMock,
  progress,
  activePhase,
  bottomInset,
  onRetake,
}: {
  garment: DigitalGarment;
  photoUri: string | null;
  isMock: boolean;
  progress: number;
  activePhase: number;
  bottomInset: number;
  onRetake: () => void;
}) {
  const theme = useTheme();
  const reviewReady = garment.job.stage === 'review_ready';
  const completePhases = reviewReady ? 3 : garment.job.stage === 'ready' ? PIPELINE.length : activePhase;
  return (
    <ScrollView
      contentContainerStyle={[
        styles.processingContent,
        { paddingBottom: Math.max(bottomInset, 16) + 22 },
      ]}
      showsVerticalScrollIndicator={false}
    >
      {isMock ? <MockBackendDisclosure /> : null}

      {garment.reconstructionArtifact ? (
        <ReconstructionReview artifact={garment.reconstructionArtifact} />
      ) : null}

      <View
        style={[
          styles.scanViewport,
          { backgroundColor: theme.colors.surface, borderColor: theme.colors.line },
        ]}
      >
        {photoUri ? <Image source={{ uri: photoUri }} style={styles.scanPhoto} contentFit="cover" /> : null}
        <View style={[styles.scanVeil, { backgroundColor: theme.colors.overlay }]} />
        <View style={[styles.scanLine, { backgroundColor: theme.colors.success }]} />
        <View style={styles.scanTopline}>
          <View style={styles.scanBadge}>
            <View style={styles.processingDot} />
            <Text style={styles.scanBadgeText}>{isMock ? 'TEST PIPELINE' : 'GPU PIPELINE'}</Text>
          </View>
          <View style={styles.scanBadge}>
            <Ionicons name="shield-checkmark-outline" size={13} color="#FFFFFF" />
            <Text style={styles.scanBadgeText}>QUALITY GATE</Text>
          </View>
        </View>
        <View style={styles.scanReadout}>
          <View style={styles.scanReadoutCopy}>
            <Text style={styles.scanStage}>{STAGE_LABEL[garment.job.stage]}</Text>
            <Text style={styles.scanMode}>
              {isMock
                ? 'Backend di test · nessun output 3D'
                : reviewReady
                  ? 'Quality gate concluso · review richiesta'
                  : 'Elaborazione server protetta'}
            </Text>
          </View>
          <Text style={styles.scanPercent}>{Math.round(progress * 100)}%</Text>
        </View>
        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              { backgroundColor: theme.colors.success, width: `${Math.round(progress * 100)}%` },
            ]}
          />
        </View>
      </View>

      <View
        style={[
          styles.pipeline,
          { backgroundColor: theme.colors.surfaceRaised, borderColor: theme.colors.line },
        ]}
      >
        <View style={styles.pipelineHeader}>
          <View>
            <Text style={[styles.pipelineEyebrow, { color: theme.colors.accent }]}>PIPELINE STATUS</Text>
            <Text style={[styles.pipelineTitle, { color: theme.colors.text }]}>Costruzione digital twin</Text>
          </View>
          <Text style={[styles.pipelineCount, { color: theme.colors.textMuted }]}>{completePhases}/{PIPELINE.length}</Text>
        </View>
        <View style={styles.pipelineGrid}>
          {PIPELINE.map((phase, index) => {
            const complete = index < completePhases || garment.job.stage === 'ready';
            const active = !reviewReady && index === activePhase && garment.job.stage !== 'ready';
            return (
              <View
                key={phase.label}
                style={[
                  styles.phaseTile,
                  {
                    backgroundColor: active ? theme.colors.accentSoft : theme.colors.surface,
                    borderColor: active ? theme.colors.accent : theme.colors.line,
                  },
                ]}
              >
                <View style={styles.phaseTopline}>
                  <Ionicons
                    name={complete ? 'checkmark-circle' : phase.icon}
                    size={17}
                    color={complete || active ? theme.colors.accent : theme.colors.textSubtle}
                  />
                  <Text style={[styles.phaseIndex, { color: theme.colors.textSubtle }]}>0{index + 1}</Text>
                </View>
                <Text
                  numberOfLines={2}
                  style={[styles.phaseLabel, { color: active ? theme.colors.text : theme.colors.textMuted }]}
                >
                  {phase.label}
                </Text>
              </View>
            );
          })}
        </View>
      </View>

      <View style={[styles.waitCard, { backgroundColor: theme.colors.surface }]}>
        <Ionicons name="time-outline" size={17} color={theme.colors.textMuted} />
        <Text style={[styles.waitHint, { color: theme.colors.textMuted }]}>
          {reviewReady
            ? 'Ricostruzione conclusa. Questo GLB è verificabile ma non ancora indossabile.'
            : isMock
            ? 'Puoi ridurre il laboratorio: la bozza resta salvata e recuperabile.'
            : 'Puoi ridurre il laboratorio: job e bozza restano salvati fino alla review.'}
        </Text>
      </View>

      {reviewReady ? (
        <View style={styles.actions}>
          <View style={styles.actionItem}>
            <Button
              label="Rifai acquisizione"
              variant="secondary"
              onPress={onRetake}
            />
          </View>
        </View>
      ) : null}
    </ScrollView>
  );
}

function ReconstructionReview({
  artifact,
}: {
  artifact: GarmentReconstructionArtifact;
}) {
  const theme = useTheme();
  const megabytes = artifact.byteLength / 1_000_000;
  return (
    <View style={styles.reconstructionSection}>
      <View
        style={[
          styles.reconstructionNotice,
          { backgroundColor: theme.colors.accentSoft, borderColor: theme.colors.accent },
        ]}
      >
        <View style={[styles.reconstructionIcon, { backgroundColor: theme.colors.accent }]}>
          <Ionicons name="cube-outline" size={19} color={theme.colors.accentInk} />
        </View>
        <View style={styles.reconstructionCopy}>
          <Text style={[styles.reconstructionEyebrow, { color: theme.colors.accent }]}>RICOSTRUZIONE REALE · QUALITY GATE SUPERATO</Text>
          <Text style={[styles.reconstructionTitle, { color: theme.colors.text }]}>GLB textured pronto per la verifica</Text>
          <Text style={[styles.reconstructionText, { color: theme.colors.textMuted }]}>È l’output reale, non un proxy. Ruotalo e confronta forma e texture col capo: resta un artifact di review non indossabile, senza rig e LOD inventati.</Text>
          <Text style={[styles.reconstructionMeta, { color: theme.colors.textSubtle }]}>RAW · {megabytes.toFixed(megabytes >= 10 ? 0 : 1)} MB · SHA {artifact.sha256.slice(0, 10).toUpperCase()} · {artifact.textureUris.length} TEXTURE</Text>
        </View>
      </View>
      <GarmentReveal3D
        mode="reconstruction-review"
        reconstructionArtifact={artifact}
      />
    </View>
  );
}

function MockBackendDisclosure() {
  const theme = useTheme();
  return (
    <View style={[styles.disclosure, { backgroundColor: theme.colors.surfaceRaised, borderColor: theme.colors.warning }]}>
      <Ionicons name="information-circle-outline" size={19} color={theme.colors.warning} />
      <View style={styles.disclosureCopy}>
        <Text style={[styles.disclosureTitle, { color: theme.colors.warning }]}>BACKEND DI TEST</Text>
        <Text style={[styles.disclosureText, { color: theme.colors.text }]}>Il job simula il contratto ma non produrrà un asset pubblicabile. Nessun proxy verrà mostrato o salvato.</Text>
      </View>
    </View>
  );
}

function FailureView({
  onRetake,
  isMock,
  bottomInset,
}: {
  onRetake: () => void;
  isMock: boolean;
  bottomInset: number;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.failure, { paddingBottom: Math.max(bottomInset, 28) }]}>
      <View style={[styles.failureIcon, { backgroundColor: theme.colors.surfaceAlt }]}>
        <Ionicons name="warning-outline" size={34} color={theme.colors.danger} />
      </View>
      <Text style={[styles.failureTitle, { color: theme.colors.text }]}>Digitalizzazione interrotta</Text>
      <Text style={[styles.failureCopy, { color: theme.colors.textMuted }]}>
        {isMock
          ? 'La simulazione locale si è interrotta. Nessun modello è stato creato.'
          : 'L’asset non è stato pubblicato. Rifai l’acquisizione con luce uniforme e il capo interamente visibile.'}
      </Text>
      <Button label="Rifai acquisizione" icon="camera-outline" onPress={onRetake} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    minHeight: 112,
    paddingHorizontal: 18,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  eyebrow: { fontSize: 8, fontWeight: '900', letterSpacing: 1.6 },
  headerStep: { fontSize: 8, fontWeight: '800', letterSpacing: 0.65 },
  headerMain: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  headerCopy: { flex: 1 },
  headerTitle: { fontSize: 23, fontWeight: '800', letterSpacing: -0.7 },
  headerSubtitle: { fontSize: 10, lineHeight: 15, marginTop: 3, maxWidth: 300 },
  close: { width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  processingContent: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 38 },
  revealContent: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 38 },
  disclosure: {
    borderWidth: 1,
    borderRadius: 15,
    padding: 11,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    marginBottom: 12,
  },
  disclosureCopy: { flex: 1 },
  disclosureTitle: { fontSize: 8, fontWeight: '900', letterSpacing: 1, marginBottom: 3 },
  disclosureText: { fontSize: 10, lineHeight: 15, fontWeight: '600' },
  reconstructionSection: { gap: 10, marginBottom: 14 },
  reconstructionNotice: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  reconstructionIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reconstructionCopy: { flex: 1 },
  reconstructionEyebrow: { fontSize: 8, fontWeight: '900', letterSpacing: 0.9 },
  reconstructionTitle: { fontSize: 14, fontWeight: '800', marginTop: 3 },
  reconstructionText: { fontSize: 10, lineHeight: 15, fontWeight: '600', marginTop: 4 },
  reconstructionMeta: { fontSize: 7, lineHeight: 11, fontWeight: '900', letterSpacing: 0.55, marginTop: 7 },
  technicalError: {
    borderWidth: 1,
    borderRadius: 15,
    padding: 11,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    marginBottom: 12,
  },
  technicalErrorCopy: { flex: 1 },
  technicalErrorCode: { fontSize: 8, fontWeight: '900', letterSpacing: 0.8 },
  technicalErrorText: { fontSize: 10, lineHeight: 15, fontWeight: '600', marginTop: 3 },
  scanViewport: {
    height: 238,
    borderRadius: 21,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  scanPhoto: { ...StyleSheet.absoluteFillObject },
  scanVeil: { ...StyleSheet.absoluteFillObject },
  scanLine: {
    position: 'absolute',
    left: 14,
    right: 14,
    top: '48%',
    height: 1,
    shadowOpacity: 0.8,
    shadowRadius: 8,
  },
  scanTopline: {
    position: 'absolute',
    top: 11,
    left: 11,
    right: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  scanBadge: {
    minHeight: 30,
    borderRadius: 999,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(8, 12, 20, 0.78)',
  },
  processingDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#56E0A1' },
  scanBadgeText: { color: '#FFFFFF', fontSize: 8, fontWeight: '900', letterSpacing: 0.8 },
  scanReadout: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 24,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
  },
  scanReadoutCopy: { flex: 1 },
  scanPercent: { color: '#FFFFFF', fontSize: 38, lineHeight: 40, fontWeight: '300', letterSpacing: -1.5 },
  scanStage: { color: '#FFFFFF', fontSize: 10, lineHeight: 15, fontWeight: '800', textTransform: 'uppercase' },
  scanMode: { color: 'rgba(255,255,255,0.72)', fontSize: 9, lineHeight: 14, fontWeight: '600', marginTop: 2 },
  progressTrack: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 12,
    height: 3,
    borderRadius: 2,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  progressFill: { height: 3, borderRadius: 2 },
  pipeline: {
    marginTop: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    padding: 12,
  },
  pipelineHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  pipelineEyebrow: { fontSize: 8, fontWeight: '900', letterSpacing: 1 },
  pipelineTitle: { fontSize: 15, fontWeight: '800', letterSpacing: -0.25, marginTop: 3 },
  pipelineCount: { fontSize: 10, fontWeight: '800', marginTop: 2 },
  pipelineGrid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8, rowGap: 8, marginTop: 12 },
  phaseTile: { width: '48%', minHeight: 67, borderWidth: StyleSheet.hairlineWidth, borderRadius: 13, padding: 10 },
  phaseTopline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  phaseIndex: { fontSize: 8, fontWeight: '900', letterSpacing: 0.5 },
  phaseLabel: { fontSize: 10, lineHeight: 14, fontWeight: '700', marginTop: 7 },
  waitCard: { marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 9, borderRadius: 14, padding: 11 },
  waitHint: { flex: 1, fontSize: 9, lineHeight: 14, fontWeight: '600' },
  readyLine: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  liveDot: { width: 7, height: 7, borderRadius: 4, marginRight: 7 },
  readyLabel: { fontSize: 9, fontWeight: '900', letterSpacing: 1.4 },
  quality: { marginLeft: 'auto', fontSize: 10, fontWeight: '600' },
  inference: {
    borderRadius: 17,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
  },
  sourceCard: {
    borderRadius: 17,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 12,
  },
  sourceThumb: { width: 64, height: 64, borderRadius: 12 },
  sourceCopy: { flex: 1 },
  sourceEyebrow: { fontSize: 8, fontWeight: '900', letterSpacing: 0.8 },
  sourceText: { fontSize: 10, lineHeight: 15, fontWeight: '600', marginTop: 3 },
  inferenceCopy: { flex: 1 },
  inferenceLabel: { fontSize: 8, fontWeight: '800', letterSpacing: 0.7 },
  inferenceValue: { fontSize: 12, fontWeight: '700', marginTop: 3 },
  detailsPanel: {
    marginTop: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    padding: 12,
  },
  fieldFirst: {},
  field: {},
  fieldLabel: { fontSize: 8, fontWeight: '900', letterSpacing: 0.85, marginBottom: 8 },
  panelDivider: { height: StyleSheet.hairlineWidth, marginVertical: 14 },
  input: { minHeight: 48, paddingHorizontal: 14, paddingVertical: 11, fontSize: 14, borderWidth: 1, borderRadius: 14 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  tagPreview: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 9 },
  tag: { fontSize: 10, fontWeight: '700', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 14 },
  actionItem: { flex: 1 },
  failure: { flex: 1, justifyContent: 'center', padding: 28, gap: 13 },
  failureIcon: { width: 68, height: 68, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  failureTitle: { fontSize: 24, fontWeight: '700', letterSpacing: -0.6 },
  failureCopy: { fontSize: 12, lineHeight: 19, marginBottom: 8 },
});
