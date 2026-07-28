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

import { CLOTHING_PHOTO_VIEWS } from './types';
import type {
  CaptureDiagnostics,
  CaptureQualityIssue,
  ClothingCaptureMethod,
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
  front: { title: 'Fronte', hint: 'Foto completa del lato frontale', icon: 'shirt-outline' },
  back: { title: 'Retro', hint: 'Foto completa del lato posteriore', icon: 'return-up-back-outline' },
  left: { title: 'Lato sinistro', hint: 'Opzionale', icon: 'arrow-back-outline' },
  right: { title: 'Lato destro', hint: 'Opzionale', icon: 'arrow-forward-outline' },
  detail: { title: 'Dettaglio', hint: 'Texture o tessuto', icon: 'search-outline' },
};

interface MultiViewCaptureModalProps {
  visible: boolean;
  captureMethod: ClothingCaptureMethod;
  session: ClothingCaptureSession;
  diagnostics: CaptureDiagnostics;
  acquiringView: ClothingCapturePhoto['view'] | null;
  submitting?: boolean;
  isMock?: boolean;
  onAcquireView: (view: ClothingCapturePhoto['view']) => void;
  onAcquireVideo: () => void;
  onChangeCaptureMethod: (method: ClothingCaptureMethod) => void;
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
  copyOverride?: { title: string; hint: string; icon: keyof typeof Ionicons.glyphMap };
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
  copyOverride,
  onAcquire,
  onRemove,
}: CaptureViewCardProps) {
  const theme = useTheme();
  const copy = copyOverride ?? VIEW_COPY[view];
  const mediaKind = copyOverride ? 'video' : 'foto';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${photo ? 'Sostituisci' : 'Aggiungi'} ${mediaKind} ${copy.title}`}
      accessibilityHint={copy.hint}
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
  captureMethod,
  session,
  diagnostics,
  acquiringView,
  submitting = false,
  isMock = false,
  onAcquireView,
  onAcquireVideo,
  onChangeCaptureMethod,
  onRemoveView,
  onCancel,
  onContinue,
}: MultiViewCaptureModalProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const frontPhoto = session.photos.find((item) => item.view === 'front');
  const photoViews = CLOTHING_PHOTO_VIEWS;
  const unavailable = acquiringView != null || submitting;
  const captureReady = captureMethod === 'video'
    ? diagnostics.valid && session.sourceVideo != null
    : diagnostics.valid && session.sourceVideo == null;
  const guideRows: { icon: keyof typeof Ionicons.glyphMap; text: string }[] = captureMethod === 'video'
    ? [
        { icon: 'move-outline', text: 'Muovi la camera in orbita attorno al capo, fermo su un supporto non visibile.' },
        { icon: 'contrast-outline', text: 'Usa uno sfondo uniforme e contrastante, senza oggetti nella scena.' },
        { icon: 'sunny-outline', text: 'Luce diffusa frontale; niente mani o appendiabiti visibili.' },
      ]
    : [
        { icon: 'shirt-outline', text: 'Capo immobile: steso oppure su un supporto non visibile nell’inquadratura.' },
        { icon: 'contrast-outline', text: 'Sfondo uniforme e contrastante, identico per fronte e retro.' },
        { icon: 'sunny-outline', text: 'Luce diffusa frontale; niente mani o appendiabiti visibili.' },
      ];
  const visibleIssues = [...diagnostics.errors, ...diagnostics.warnings].filter(
    (issue) => captureMethod !== 'video' || issue.code !== 'back_required',
  );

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
              <Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>Due foto, fronte e retro, oppure un unico video continuo.</Text>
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
          <View
            accessibilityRole="tablist"
            style={[styles.methodSwitch, { backgroundColor: theme.colors.surfaceAlt }]}
          >
            {([
              { key: 'photos', label: '2 FOTO', icon: 'images-outline' },
              { key: 'video', label: 'VIDEO', icon: 'videocam-outline' },
            ] as const).map((item) => {
              const selected = captureMethod === item.key;
              return (
                <Pressable
                  key={item.key}
                  accessibilityRole="tab"
                  accessibilityState={{ selected, disabled: unavailable }}
                  disabled={unavailable}
                  onPress={() => onChangeCaptureMethod(item.key)}
                  style={({ pressed }) => [
                    styles.methodOption,
                    {
                      backgroundColor: selected ? theme.colors.surface : 'transparent',
                      opacity: pressed ? 0.7 : 1,
                    },
                  ]}
                >
                  <Ionicons name={item.icon} size={16} color={selected ? theme.colors.accent : theme.colors.textMuted} />
                  <Text style={[styles.methodLabel, { color: selected ? theme.colors.text : theme.colors.textMuted }]}>{item.label}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={[styles.guide, { backgroundColor: theme.colors.surfaceRaised, borderColor: theme.colors.line }]}>
            <Text style={[styles.guideTitle, { color: theme.colors.text }]}>PRIMA DI ACQUISIRE</Text>
            {guideRows.map((row) => (
              <View key={row.text} style={styles.guideRow}>
                <Ionicons name={row.icon} size={15} color={theme.colors.accent} />
                <Text style={[styles.guideText, { color: theme.colors.textMuted }]}>{row.text}</Text>
              </View>
            ))}
          </View>

          <View style={styles.sectionLine}>
            <View>
              <Text style={[styles.sectionEyebrow, { color: theme.colors.accent }]}>{captureMethod === 'photos' ? 'COPERTURA RICHIESTA' : 'CLIP RICHIESTA'}</Text>
              <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>{captureMethod === 'photos' ? 'Fronte + retro' : 'Un giro continuo'}</Text>
            </View>
            <View style={[styles.countPill, { backgroundColor: theme.colors.surfaceAlt }]}>
              <Text style={[styles.countText, { color: theme.colors.textMuted }]}>
                {captureMethod === 'photos' ? `${Math.min(diagnostics.photoCount, 2)}/2` : session.sourceVideo ? 'PRONTO' : '0/1'}
              </Text>
            </View>
          </View>

          {captureMethod === 'photos' ? (
            <View style={styles.supportGrid}>
              {photoViews.map((view) => {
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
          ) : (
            <CaptureViewCard
              view="front"
              photo={frontPhoto}
              copyOverride={{ title: 'Video del capo', hint: 'Registra lentamente un giro completo', icon: 'videocam-outline' }}
              detail={detailFor('front', frontPhoto)}
              hasError={diagnostics.errors.some((issue) => issue.views.includes('front'))}
              loading={acquiringView === 'front'}
              disabled={unavailable}
              primary
              onAcquire={onAcquireVideo}
              onRemove={() => undefined}
            />
          )}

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
                backgroundColor: captureReady
                  ? theme.colors.accentSoft
                  : theme.colors.surfaceRaised,
                borderColor: captureReady ? theme.colors.success : theme.colors.line,
              },
            ]}
          >
            <Ionicons
              name={captureReady ? 'shield-checkmark-outline' : 'alert-circle-outline'}
              size={20}
              color={captureReady ? theme.colors.success : theme.colors.textMuted}
            />
            <View style={styles.diagnosticCopy}>
              <Text style={[styles.diagnosticTitle, { color: theme.colors.text }]}>
                {captureReady
                  ? captureMethod === 'video'
                    ? 'Video pronto per la digitalizzazione'
                    : 'Fronte e retro pronti per la digitalizzazione'
                  : captureMethod === 'video'
                    ? 'Registra o importa un video continuo del capo'
                    : 'Completa le due foto richieste: fronte e retro'}
              </Text>
              {visibleIssues.slice(0, 2).map((item) => (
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
                : captureMethod === 'video' && captureReady
                ? 'Digitalizza dal video'
                : captureMethod === 'photos' && captureReady
                  ? 'Digitalizza da fronte + retro'
                  : captureMethod === 'video'
                    ? 'Aggiungi il video'
                    : 'Completa fronte + retro'
            }
            icon="arrow-forward"
            disabled={!captureReady || acquiringView != null}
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
  methodSwitch: { flexDirection: 'row', borderRadius: 14, padding: 4, marginBottom: 12 },
  methodOption: { flex: 1, minHeight: 42, borderRadius: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  methodLabel: { fontSize: 10, fontWeight: '900', letterSpacing: 0.9 },
  guide: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 15, padding: 12, gap: 8, marginBottom: 18 },
  guideTitle: { fontSize: 8, fontWeight: '900', letterSpacing: 1.05, marginBottom: 1 },
  guideRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 9 },
  guideText: { flex: 1, fontSize: 10, lineHeight: 14 },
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
