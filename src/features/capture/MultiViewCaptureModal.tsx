import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/Button';
import { useTheme } from '@/theme/ThemeProvider';

import { CLOTHING_CAPTURE_VIEWS } from './types';
import type {
  CaptureDiagnostics,
  CaptureQualityIssue,
  ClothingCapturePhoto,
  ClothingCaptureSession,
} from './types';

function issueMessage(issue: CaptureQualityIssue, isMock: boolean): string {
  if (isMock && issue.code === 'single_view_only') {
    return 'Vista singola acquisita. Il backend di test non genera asset pubblicabili.';
  }
  return issue.message;
}

const VIEW_COPY: Record<
  ClothingCapturePhoto['view'],
  { title: string; hint: string; icon: keyof typeof Ionicons.glyphMap }
> = {
  front: { title: 'Fronte', hint: 'Obbligatoria', icon: 'shirt-outline' },
  back: { title: 'Retro', hint: 'Consigliata', icon: 'return-up-back-outline' },
  left: { title: 'Lato sinistro', hint: 'Opzionale', icon: 'arrow-back-outline' },
  right: { title: 'Lato destro', hint: 'Opzionale', icon: 'arrow-forward-outline' },
  detail: { title: 'Dettaglio', hint: 'Texture o tessuto', icon: 'search-outline' },
};

interface MultiViewCaptureModalProps {
  visible: boolean;
  session: ClothingCaptureSession;
  diagnostics: CaptureDiagnostics;
  acquiringView: ClothingCapturePhoto['view'] | null;
  submitting?: boolean;
  isMock?: boolean;
  onAcquireView: (view: ClothingCapturePhoto['view']) => void;
  onRemoveView: (view: ClothingCapturePhoto['view']) => void;
  onCancel: () => void;
  onContinue: () => void;
}

interface CaptureViewCardProps {
  view: ClothingCapturePhoto['view'];
  photo?: ClothingCapturePhoto;
  detail: string;
  hasError: boolean;
  loading: boolean;
  disabled: boolean;
  primary?: boolean;
  onAcquire: () => void;
  onRemove: () => void;
}

function CaptureViewCard({
  view,
  photo,
  detail,
  hasError,
  loading,
  disabled,
  primary = false,
  onAcquire,
  onRemove,
}: CaptureViewCardProps) {
  const theme = useTheme();
  const copy = VIEW_COPY[view];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${photo ? 'Sostituisci' : 'Aggiungi'} foto ${copy.title}`}
      accessibilityHint={primary ? 'Apre fotocamera o galleria; puoi scegliere foto o video' : copy.hint}
      accessibilityState={{ disabled }}
      onPress={onAcquire}
      disabled={disabled}
      style={({ pressed }) => [
        styles.captureCard,
        primary ? styles.primaryCard : styles.supportCard,
        {
          backgroundColor: theme.colors.surface,
          borderColor: hasError
            ? theme.colors.danger
            : photo
              ? theme.colors.success
              : theme.colors.line,
          opacity: disabled ? 0.62 : pressed ? 0.82 : 1,
          transform: [{ scale: pressed ? 0.992 : 1 }],
        },
      ]}
    >
      <View style={primary ? styles.primaryMedia : styles.supportTop}>
        {photo ? (
          <Image
            source={{ uri: photo.uri }}
            style={primary ? styles.primaryThumb : styles.supportThumb}
            contentFit="cover"
            transition={140}
          />
        ) : (
          <View
            style={[
              primary ? styles.primaryPlaceholder : styles.supportPlaceholder,
              { backgroundColor: theme.colors.surfaceAlt },
            ]}
          >
            <Ionicons name={copy.icon} size={primary ? 25 : 20} color={theme.colors.textMuted} />
          </View>
        )}

        {!primary ? (
          photo ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Rimuovi foto ${copy.title}`}
              accessibilityState={{ disabled }}
              disabled={disabled}
              onPress={(event) => {
                event.stopPropagation();
                onRemove();
              }}
              style={({ pressed }) => [
                styles.cardAction,
                { backgroundColor: theme.colors.surfaceAlt, opacity: pressed ? 0.64 : 1 },
              ]}
            >
              <Ionicons name="trash-outline" size={17} color={theme.colors.textMuted} />
            </Pressable>
          ) : (
            <View style={[styles.cardAction, { backgroundColor: theme.colors.accentSoft }]}>
              <Ionicons name="add" size={19} color={theme.colors.accent} />
            </View>
          )
        ) : null}
      </View>

      <View style={primary ? styles.primaryCopy : styles.supportCopy}>
        <View style={styles.cardTitleLine}>
          <Text style={[styles.cardTitle, { color: theme.colors.text }]}>{copy.title}</Text>
          {primary ? (
            <Text style={[styles.required, { color: theme.colors.danger }]}>RICHIESTA</Text>
          ) : null}
        </View>
        <Text
          numberOfLines={primary ? 2 : 3}
          style={[styles.cardHint, { color: hasError ? theme.colors.danger : theme.colors.textMuted }]}
        >
          {loading ? 'Preparazione in corso…' : hasError ? 'Acquisizione da sostituire' : detail}
        </Text>
      </View>

      {primary ? (
        <View
          style={[
            styles.primaryAction,
            { backgroundColor: photo ? theme.colors.accentSoft : theme.colors.surfaceAlt },
          ]}
        >
          <Ionicons
            name={photo ? 'checkmark' : 'camera-outline'}
            size={19}
            color={photo ? theme.colors.success : theme.colors.text}
          />
        </View>
      ) : null}
    </Pressable>
  );
}

export function MultiViewCaptureModal({
  visible,
  session,
  diagnostics,
  acquiringView,
  submitting = false,
  isMock = false,
  onAcquireView,
  onRemoveView,
  onCancel,
  onContinue,
}: MultiViewCaptureModalProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const frontPhoto = session.photos.find((item) => item.view === 'front');
  const supportViews = CLOTHING_CAPTURE_VIEWS.filter((view) => view !== 'front');
  const unavailable = acquiringView != null || submitting;
  const faithfulCaptureReady = isMock || diagnostics.captureMode === 'video_orbit';

  const detailFor = (view: ClothingCapturePhoto['view'], photo?: ClothingCapturePhoto) => {
    if (view === 'front' && session.sourceVideo) {
      return `Video orbitale · ${(session.sourceVideo.durationMs / 1000).toFixed(0)} s · poster verificato`;
    }
    return photo ? `${photo.width}×${photo.height}px · tocca per sostituire` : VIEW_COPY[view].hint;
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onCancel}>
      <View style={[styles.screen, { backgroundColor: theme.colors.bg }]}>
        <View style={[styles.header, { paddingTop: Math.max(insets.top, 12) + 8 }]}>
          <View style={styles.headerMeta}>
            <Text style={[styles.eyebrow, { color: theme.colors.accent }]}>CAPTURE LAB</Text>
            <Text style={[styles.step, { color: theme.colors.textMuted }]}>01 / 02 · ACQUISIZIONE</Text>
          </View>
          <View style={styles.headerTitleLine}>
            <View style={styles.headerCopy}>
              <Text style={[styles.title, { color: theme.colors.text }]}>Crea il digital twin</Text>
              <Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>Video orbitale per la mesh fedele; le foto aggiuntive migliorano i dettagli.</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Annulla acquisizione"
              onPress={onCancel}
              disabled={submitting}
              style={({ pressed }) => [
                styles.close,
                { backgroundColor: theme.colors.surfaceAlt, opacity: pressed ? 0.68 : 1 },
              ]}
            >
              <Ionicons name="close" size={22} color={theme.colors.text} />
            </Pressable>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.sectionLine}>
            <View>
              <Text style={[styles.sectionEyebrow, { color: theme.colors.accent }]}>VISTA PRIMARIA</Text>
              <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Input principale</Text>
            </View>
            <View style={[styles.countPill, { backgroundColor: theme.colors.surfaceAlt }]}>
              <Text style={[styles.countText, { color: theme.colors.textMuted }]}>{diagnostics.photoCount}/5</Text>
            </View>
          </View>

          <CaptureViewCard
            view="front"
            photo={frontPhoto}
            detail={detailFor('front', frontPhoto)}
            hasError={diagnostics.errors.some((issue) => issue.views.includes('front'))}
            loading={acquiringView === 'front'}
            disabled={unavailable}
            primary
            onAcquire={() => onAcquireView('front')}
            onRemove={() => undefined}
          />

          <View style={styles.supportHeader}>
            <Text style={[styles.sectionEyebrow, { color: theme.colors.textMuted }]}>COPERTURA AGGIUNTIVA</Text>
            <Text style={[styles.supportHint, { color: theme.colors.textSubtle }]}>Più viste, maggiore fedeltà</Text>
          </View>

          <View style={styles.supportGrid}>
            {supportViews.map((view) => {
              const photo = session.photos.find((item) => item.view === view);
              return (
                <CaptureViewCard
                  key={view}
                  view={view}
                  photo={photo}
                  detail={detailFor(view, photo)}
                  hasError={diagnostics.errors.some((issue) => issue.views.includes(view))}
                  loading={acquiringView === view}
                  disabled={unavailable}
                  onAcquire={() => onAcquireView(view)}
                  onRemove={() => onRemoveView(view)}
                />
              );
            })}
          </View>

          {isMock ? (
            <View
              style={[
                styles.demoNotice,
                { backgroundColor: theme.colors.surfaceRaised, borderColor: theme.colors.warning },
              ]}
            >
              <Ionicons name="information-circle-outline" size={18} color={theme.colors.warning} />
              <View style={styles.noticeCopy}>
                <Text style={[styles.noticeTitle, { color: theme.colors.warning }]}>BACKEND DI TEST</Text>
                <Text style={[styles.issue, { color: theme.colors.text }]}>Foto e video restano input reali, ma questo backend non genera né mostra un modello 3D pubblicabile.</Text>
              </View>
            </View>
          ) : null}

          <View
            style={[
              styles.diagnostics,
              {
                backgroundColor: diagnostics.valid && faithfulCaptureReady
                  ? theme.colors.accentSoft
                  : theme.colors.surfaceRaised,
                borderColor: diagnostics.valid && faithfulCaptureReady ? theme.colors.success : theme.colors.danger,
              },
            ]}
          >
            <Ionicons
              name={diagnostics.valid && faithfulCaptureReady ? 'shield-checkmark-outline' : 'alert-circle-outline'}
              size={20}
              color={diagnostics.valid && faithfulCaptureReady ? theme.colors.success : theme.colors.danger}
            />
            <View style={styles.diagnosticCopy}>
              <Text style={[styles.diagnosticTitle, { color: theme.colors.text }]}>
                {isMock
                  ? 'Input verificato · pipeline di test non pubblicabile'
                  : diagnostics.captureMode === 'video_orbit'
                  ? 'Video originale pronto per la ricostruzione orbitale'
                  : 'Aggiungi un video orbitale: le sole foto non ricostruiscono fedelmente il volume'}
              </Text>
              {[...diagnostics.errors, ...diagnostics.warnings].slice(0, 2).map((item) => (
                <Text key={item.code} style={[styles.issue, { color: theme.colors.textMuted }]}>
                  {issueMessage(item, isMock)}
                </Text>
              ))}
            </View>
          </View>
        </ScrollView>

        <View
          style={[
            styles.footer,
            {
              backgroundColor: theme.colors.bg,
              borderColor: theme.colors.line,
              paddingBottom: Math.max(insets.bottom, 12),
            },
          ]}
        >
          <Button
            label={
              isMock
                ? 'Esegui test pipeline'
                : diagnostics.captureMode === 'video_orbit'
                ? 'Digitalizza dal video'
                : 'Aggiungi video orbitale'
            }
            icon="arrow-forward"
            disabled={!diagnostics.valid || !faithfulCaptureReady || acquiringView != null}
            loading={submitting}
            onPress={onContinue}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { paddingHorizontal: 18 },
  headerMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 9 },
  eyebrow: { fontSize: 8, fontWeight: '900', letterSpacing: 1.45 },
  step: { fontSize: 8, fontWeight: '800', letterSpacing: 0.65 },
  headerTitleLine: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  close: { width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  headerCopy: { flex: 1 },
  title: { fontSize: 25, fontWeight: '800', letterSpacing: -0.8 },
  subtitle: { fontSize: 11, lineHeight: 16, marginTop: 3, maxWidth: 285 },
  content: { paddingHorizontal: 18, paddingTop: 20, paddingBottom: 24 },
  sectionLine: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: 9 },
  sectionEyebrow: { fontSize: 8, fontWeight: '900', letterSpacing: 1.15 },
  sectionTitle: { fontSize: 16, fontWeight: '800', letterSpacing: -0.25, marginTop: 2 },
  countPill: { minHeight: 30, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 999 },
  countText: { fontSize: 9, fontWeight: '900', letterSpacing: 0.5 },
  captureCard: { borderWidth: 1, overflow: 'hidden' },
  primaryCard: { minHeight: 98, borderRadius: 18, padding: 9, flexDirection: 'row', alignItems: 'center', gap: 11 },
  primaryMedia: { width: 78, height: 78 },
  primaryThumb: { width: 78, height: 78, borderRadius: 13 },
  primaryPlaceholder: { width: 78, height: 78, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  primaryCopy: { flex: 1, minWidth: 0 },
  primaryAction: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  supportHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 18, marginBottom: 9 },
  supportHint: { fontSize: 9, fontWeight: '600' },
  supportGrid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 10, rowGap: 10 },
  supportCard: { width: '48%', minHeight: 126, borderRadius: 16, padding: 9 },
  supportTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  supportThumb: { width: 50, height: 50, borderRadius: 11 },
  supportPlaceholder: { width: 50, height: 50, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  cardAction: { width: 44, height: 44, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  supportCopy: { marginTop: 8 },
  cardTitleLine: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  cardTitle: { flexShrink: 1, fontSize: 12, fontWeight: '800', letterSpacing: -0.1 },
  required: { fontSize: 8, fontWeight: '800', letterSpacing: 0.7 },
  cardHint: { fontSize: 9, lineHeight: 13, marginTop: 3 },
  diagnostics: { marginTop: 10, borderWidth: 1, borderRadius: 15, padding: 12, flexDirection: 'row', gap: 10 },
  demoNotice: { marginTop: 14, borderWidth: 1, borderRadius: 15, padding: 11, flexDirection: 'row', gap: 9, alignItems: 'flex-start' },
  noticeCopy: { flex: 1 },
  noticeTitle: { fontSize: 8, fontWeight: '900', letterSpacing: 1, marginBottom: 3 },
  diagnosticCopy: { flex: 1 },
  diagnosticTitle: { fontSize: 11, fontWeight: '800', marginBottom: 3 },
  issue: { fontSize: 10, lineHeight: 15 },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 18, paddingTop: 11 },
});
