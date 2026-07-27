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

import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { SectionHeader } from '@/components/SectionHeader';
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
} from '@/services/garment';
import { useTheme } from '@/theme/ThemeProvider';

interface AddGarmentModalProps {
  visible: boolean;
  photoUri: string | null;
  garment: GarmentWorkflowSnapshot | null;
  isMock: boolean;
  onCancel: () => void;
  onRetake: () => void;
  onConfirm: (input: { name: string; slot: WardrobeSlot; tags: string[] }) => void;
  submitting?: boolean;
}

type GarmentWorkflowSnapshot = Garment & {
  job?: GarmentProcessingJob;
  asset?: GarmentAssetManifest | null;
};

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
  onRetake,
  onConfirm,
  submitting = false,
}: AddGarmentModalProps) {
  const theme = useTheme();
  const [name, setName] = useState('');
  const [slot, setSlot] = useState<WardrobeSlot>('top');
  const [tagText, setTagText] = useState('');
  const [previewState, setPreviewState] = useState<GarmentPreviewState>(
    isMock ? 'demo' : 'loading',
  );

  useEffect(() => {
    if (!garment || garment.status !== 'ready') return;
    setName(isMock ? '' : garment.name);
    setSlot(garment.slot);
    setTagText((garment.tags ?? []).filter((tag) => tag !== 'demo-offline').join(', '));
    setPreviewState(isMock ? 'demo' : 'loading');
  }, [garment, isMock]);

  const tags = useMemo(() => parseTags(tagText), [tagText]);
  const progress = garment?.job?.progress ?? 0;
  const activePhase = garment?.job ? phaseFor(garment.job.stage) : 0;
  const remoteReadyLabel =
    previewState === 'failed'
      ? 'GLB NON CARICABILE'
      : previewState === 'ready'
        ? 'MODEL READY'
        : 'CARICAMENTO GLB';
  const readyColor = isMock
    ? theme.colors.warning
    : previewState === 'failed'
      ? theme.colors.danger
      : previewState === 'ready'
        ? theme.colors.success
        : theme.colors.warning;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onCancel}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[styles.screen, { backgroundColor: theme.colors.bg }]}
      >
        <View style={[styles.header, { borderColor: theme.colors.line }]}>
          <View>
            <Text style={[styles.eyebrow, { color: theme.colors.accent }]}>DIGITAL TWIN LAB</Text>
            <Text style={[styles.headerTitle, { color: theme.colors.text }]}>Digitalizzazione</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Chiudi digitalizzazione"
            onPress={onCancel}
            style={[styles.close, { backgroundColor: theme.colors.surfaceAlt }]}
          >
            <Ionicons name="close" size={21} color={theme.colors.text} />
          </Pressable>
        </View>

        {garment?.status === 'processing' && garment.job ? (
          <ProcessingView
            garment={garment as DigitalGarment}
            photoUri={photoUri}
            isMock={isMock}
            progress={progress}
            activePhase={activePhase}
          />
        ) : garment?.status === 'ready' ? (
          <ScrollView
            contentContainerStyle={styles.revealContent}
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
                {isMock ? 'PROXY DEMO · NESSUN MODELLO GENERATO' : remoteReadyLabel}
              </Text>
              {!isMock && garment.asset && previewState === 'ready' ? (
                <Text style={[styles.quality, { color: theme.colors.textMuted }]}>
                  Qualità {Math.round(garment.asset.quality.geometryConfidence * 100)}%
                </Text>
              ) : null}
            </View>

            {isMock ? <DemoDisclosure /> : null}

            <GarmentReveal3D
              modelUri={garment.modelUri}
              slot={slot}
              color={garment.colors[0]}
              demoProxy={isMock}
              onPreviewStateChange={setPreviewState}
            />

            {isMock && photoUri ? (
              <View style={[styles.sourceCard, { backgroundColor: theme.colors.surfaceRaised }]}>
                <Image source={{ uri: photoUri }} style={styles.sourceThumb} contentFit="cover" />
                <View style={styles.sourceCopy}>
                  <Text style={[styles.sourceEyebrow, { color: theme.colors.textMuted }]}>INPUT ORIGINALE</Text>
                  <Text style={[styles.sourceText, { color: theme.colors.text }]}>
                    Questa è la foto acquisita. Il proxy sopra non è derivato dall’immagine.
                  </Text>
                </View>
              </View>
            ) : null}

            <View style={[styles.inference, { backgroundColor: theme.colors.surface }]}>
              <Ionicons name="sparkles" size={18} color={theme.colors.accent} />
              <View style={styles.inferenceCopy}>
                <Text style={[styles.inferenceLabel, { color: theme.colors.textMuted }]}>
                  {isMock ? 'CLASSIFICAZIONE NON DISPONIBILE IN DEMO' : 'RICONOSCIMENTO AUTOMATICO'}
                </Text>
                <Text style={[styles.inferenceValue, { color: theme.colors.text }]}>
                  {isMock ? 'Conferma manualmente il tipo di capo' : `${garment.name} · ${SLOT_LABEL[garment.slot]}`}
                </Text>
              </View>
            </View>

            <View style={styles.field}>
              <SectionHeader title="Nome oggetto" />
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Es. Giacca tecnica nera"
                placeholderTextColor={theme.colors.textMuted}
                maxLength={56}
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.colors.surfaceRaised,
                    color: theme.colors.text,
                    borderColor: theme.colors.line,
                  },
                ]}
              />
            </View>

            <View style={styles.field}>
              <SectionHeader title="Categoria rilevata" />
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

            <View style={styles.field}>
              <SectionHeader title="Tag" />
              <TextInput
                value={tagText}
                onChangeText={setTagText}
                placeholder="tecnico, nero, inverno"
                placeholderTextColor={theme.colors.textMuted}
                maxLength={120}
                autoCapitalize="none"
                style={[
                  styles.input,
                  {
                    backgroundColor: theme.colors.surfaceRaised,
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
                  disabled={!name.trim() || (!isMock && previewState !== 'ready')}
                  onPress={() => onConfirm({ name: name.trim(), slot, tags })}
                />
              </View>
            </View>
          </ScrollView>
        ) : (
          <FailureView onRetake={onRetake} isMock={isMock} />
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
}: {
  garment: DigitalGarment;
  photoUri: string | null;
  isMock: boolean;
  progress: number;
  activePhase: number;
}) {
  const theme = useTheme();
  return (
    <ScrollView contentContainerStyle={styles.processingContent} showsVerticalScrollIndicator={false}>
      {isMock ? <DemoDisclosure /> : null}

      <View style={[styles.scanViewport, { backgroundColor: theme.colors.surface }]}>
        {photoUri ? <Image source={{ uri: photoUri }} style={styles.scanPhoto} contentFit="cover" /> : null}
        <View style={[styles.scanVeil, { backgroundColor: theme.colors.overlay }]} />
        <View style={[styles.scanLine, { backgroundColor: theme.colors.success }]} />
        <View style={styles.scanReadout}>
          <Text style={styles.scanPercent}>{Math.round(progress * 100)}%</Text>
          <Text style={styles.scanStage}>
            {isMock ? `DEMO · ${STAGE_LABEL[garment.job.stage]}` : STAGE_LABEL[garment.job.stage]}
          </Text>
        </View>
      </View>

      <View style={styles.pipeline}>
        {PIPELINE.map((phase, index) => {
          const complete = index < activePhase || garment.job.stage === 'ready';
          const active = index === activePhase;
          return (
            <View key={phase.label} style={styles.phaseRow}>
              <View
                style={[
                  styles.phaseIcon,
                  {
                    backgroundColor: complete || active ? theme.colors.accentSoft : theme.colors.surfaceAlt,
                    borderColor: active ? theme.colors.accent : 'transparent',
                  },
                ]}
              >
                <Ionicons
                  name={complete ? 'checkmark' : phase.icon}
                  size={17}
                  color={complete || active ? theme.colors.accent : theme.colors.textSubtle}
                />
              </View>
              <View style={styles.phaseCopy}>
                <Text style={[styles.phaseLabel, { color: active ? theme.colors.text : theme.colors.textMuted }]}>
                  {phase.label}
                </Text>
                {active ? (
                  <Text style={[styles.phaseStatus, { color: theme.colors.accent }]}>
                    {isMock ? 'Simulazione locale in corso' : 'Elaborazione server in corso'}
                  </Text>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>
      <Text style={[styles.waitHint, { color: theme.colors.textMuted }]}>
        {isMock
          ? 'La demo mostrerà soltanto un proxy locale, mai un modello ricostruito dalla foto.'
          : 'Il modello reale apparirà qui dopo la validazione dell’asset GLB.'}
      </Text>
    </ScrollView>
  );
}

function DemoDisclosure() {
  const theme = useTheme();
  return (
    <View style={[styles.disclosure, { backgroundColor: theme.colors.surfaceRaised, borderColor: theme.colors.warning }]}>
      <Ionicons name="information-circle-outline" size={19} color={theme.colors.warning} />
      <Text style={[styles.disclosureText, { color: theme.colors.text }]}>
        Demo offline: nessuna AI/GPU è attiva. La pipeline è simulata e il reveal usa un proxy 3D,
        non una ricostruzione del capo fotografato.
      </Text>
    </View>
  );
}

function FailureView({ onRetake, isMock }: { onRetake: () => void; isMock: boolean }) {
  const theme = useTheme();
  return (
    <View style={styles.failure}>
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
    minHeight: 92,
    paddingTop: 48,
    paddingHorizontal: 20,
    paddingBottom: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  eyebrow: { fontSize: 8, fontWeight: '900', letterSpacing: 1.6 },
  headerTitle: { fontSize: 22, fontWeight: '700', letterSpacing: -0.6, marginTop: 2 },
  close: { width: 39, height: 39, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  processingContent: { padding: 20, paddingBottom: 38 },
  revealContent: { padding: 20, paddingBottom: 38 },
  disclosure: { borderWidth: 1, borderRadius: 16, padding: 12, flexDirection: 'row', gap: 9, marginBottom: 14 },
  disclosureText: { flex: 1, fontSize: 10, lineHeight: 15, fontWeight: '600' },
  scanViewport: { height: 280, borderRadius: 27, overflow: 'hidden' },
  scanPhoto: { ...StyleSheet.absoluteFillObject },
  scanVeil: { ...StyleSheet.absoluteFillObject },
  scanLine: { position: 'absolute', left: 18, right: 18, top: '48%', height: 2, shadowOpacity: 0.8, shadowRadius: 8 },
  scanReadout: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  scanPercent: { color: '#FFFFFF', fontSize: 42, fontWeight: '300', letterSpacing: -1.5 },
  scanStage: { color: '#FFFFFF', fontSize: 10, fontWeight: '800', letterSpacing: 1, marginTop: 5, textTransform: 'uppercase' },
  pipeline: { marginTop: 22, gap: 13 },
  phaseRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  phaseIcon: { width: 39, height: 39, borderRadius: 13, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  phaseCopy: { flex: 1 },
  phaseLabel: { fontSize: 12, fontWeight: '700' },
  phaseStatus: { fontSize: 9, fontWeight: '700', marginTop: 2 },
  waitHint: { marginTop: 22, fontSize: 10, lineHeight: 16, textAlign: 'center' },
  readyLine: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  liveDot: { width: 7, height: 7, borderRadius: 4, marginRight: 7 },
  readyLabel: { fontSize: 9, fontWeight: '900', letterSpacing: 1.4 },
  quality: { marginLeft: 'auto', fontSize: 10, fontWeight: '600' },
  inference: { borderRadius: 17, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 },
  sourceCard: { borderRadius: 17, padding: 10, flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 12 },
  sourceThumb: { width: 64, height: 64, borderRadius: 12 },
  sourceCopy: { flex: 1 },
  sourceEyebrow: { fontSize: 8, fontWeight: '900', letterSpacing: 0.8 },
  sourceText: { fontSize: 10, lineHeight: 15, fontWeight: '600', marginTop: 3 },
  inferenceCopy: { flex: 1 },
  inferenceLabel: { fontSize: 8, fontWeight: '800', letterSpacing: 0.7 },
  inferenceValue: { fontSize: 12, fontWeight: '700', marginTop: 3 },
  field: { marginTop: 18 },
  input: { minHeight: 52, paddingHorizontal: 15, paddingVertical: 12, fontSize: 14, borderWidth: 1, borderRadius: 15 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tagPreview: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 9 },
  tag: { fontSize: 10, fontWeight: '700', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 5 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 24 },
  actionItem: { flex: 1 },
  failure: { flex: 1, justifyContent: 'center', padding: 28, gap: 13 },
  failureIcon: { width: 68, height: 68, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  failureTitle: { fontSize: 24, fontWeight: '700', letterSpacing: -0.6 },
  failureCopy: { fontSize: 12, lineHeight: 19, marginBottom: 8 },
});
