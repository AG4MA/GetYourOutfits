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
    return 'Vista singola acquisita. In demo non verrà generata alcuna geometria.';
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

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onCancel}>
      <View style={[styles.screen, { backgroundColor: theme.colors.bg }]}>
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Annulla acquisizione"
            onPress={onCancel}
            disabled={submitting}
            style={[styles.close, { backgroundColor: theme.colors.surfaceAlt }]}
          >
            <Ionicons name="close" size={22} color={theme.colors.text} />
          </Pressable>
          <View style={styles.headerCopy}>
            <Text style={[styles.title, { color: theme.colors.text }]}>Acquisizione del capo</Text>
            <Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>
              Foto multi-vista o un video orbitale. Nessuna categoria da scegliere ora.
            </Text>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.list}>
            {CLOTHING_CAPTURE_VIEWS.map((view) => {
              const photo = session.photos.find((item) => item.view === view);
              const copy = VIEW_COPY[view];
              const hasError = diagnostics.errors.some((issue) => issue.views.includes(view));
              const loading = acquiringView === view;
              return (
                <Pressable
                  key={view}
                  accessibilityRole="button"
                  accessibilityLabel={`${photo ? 'Sostituisci' : 'Aggiungi'} foto ${copy.title}`}
                  onPress={() => onAcquireView(view)}
                  disabled={acquiringView != null || submitting}
                  style={({ pressed }) => [
                    styles.row,
                    {
                      backgroundColor: theme.colors.surface,
                      borderColor: hasError
                        ? theme.colors.danger
                        : photo
                          ? theme.colors.success
                          : theme.colors.line,
                      opacity: pressed ? 0.82 : 1,
                    },
                  ]}
                >
                  {photo ? (
                    <Image source={{ uri: photo.uri }} style={styles.thumb} contentFit="cover" />
                  ) : (
                    <View style={[styles.placeholder, { backgroundColor: theme.colors.surfaceAlt }]}>
                      <Ionicons name={copy.icon} size={22} color={theme.colors.textMuted} />
                    </View>
                  )}
                  <View style={styles.rowCopy}>
                    <View style={styles.rowTitleLine}>
                      <Text style={[styles.rowTitle, { color: theme.colors.text }]}>{copy.title}</Text>
                      {view === 'front' ? (
                        <Text style={[styles.required, { color: theme.colors.danger }]}>OBBLIGATORIA</Text>
                      ) : null}
                    </View>
                    <Text style={[styles.rowHint, { color: hasError ? theme.colors.danger : theme.colors.textMuted }]}>
                      {loading
                        ? 'Preparo la foto…'
                        : hasError
                          ? 'Foto da sostituire'
                          : view === 'front' && session.sourceVideo
                            ? `Video orbitale · ${(session.sourceVideo.durationMs / 1000).toFixed(0)} s · poster verificato`
                          : photo
                            ? `${photo.width}×${photo.height}px · tocca per cambiare`
                            : copy.hint}
                    </Text>
                  </View>
                  {photo ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Rimuovi foto ${copy.title}`}
                      hitSlop={8}
                      disabled={view === 'front' || submitting}
                      onPress={(event) => {
                        event.stopPropagation();
                        onRemoveView(view);
                      }}
                      style={styles.rowAction}
                    >
                      <Ionicons
                        name={view === 'front' ? 'checkmark-circle' : 'trash-outline'}
                        size={20}
                        color={view === 'front' ? theme.colors.success : theme.colors.textMuted}
                      />
                    </Pressable>
                  ) : (
                    <Ionicons name="add-circle-outline" size={22} color={theme.colors.accent} />
                  )}
                </Pressable>
              );
            })}
          </View>

          {isMock ? (
            <View style={[styles.demoNotice, { borderColor: theme.colors.warning }]}>
              <Ionicons name="information-circle-outline" size={18} color={theme.colors.warning} />
              <Text style={[styles.issue, { color: theme.colors.text }]}>
                Demo offline: foto e video vengono acquisiti davvero, ma senza backend GPU non viene ricostruito un modello.
              </Text>
            </View>
          ) : null}

          <View
            style={[
              styles.diagnostics,
              {
                backgroundColor: diagnostics.valid
                  ? theme.colors.accentSoft
                  : theme.colors.surfaceRaised,
                borderColor: diagnostics.valid ? theme.colors.success : theme.colors.danger,
              },
            ]}
          >
            <Ionicons
              name={diagnostics.valid ? 'sparkles-outline' : 'alert-circle-outline'}
              size={20}
              color={diagnostics.valid ? theme.colors.success : theme.colors.danger}
            />
            <View style={styles.diagnosticCopy}>
              <Text style={[styles.diagnosticTitle, { color: theme.colors.text }]}>
                {isMock
                  ? 'Input verificato · pipeline demo offline'
                  : diagnostics.captureMode === 'video_orbit'
                  ? 'Video originale pronto per la ricostruzione orbitale'
                  : diagnostics.captureMode === 'multi_view'
                  ? `${diagnostics.photoCount} viste · ricostruzione multi-view`
                  : 'Acquisizione a vista singola'}
              </Text>
              {[...diagnostics.errors, ...diagnostics.warnings].slice(0, 2).map((item) => (
                <Text key={item.code} style={[styles.issue, { color: theme.colors.textMuted }]}>
                  {issueMessage(item, isMock)}
                </Text>
              ))}
            </View>
          </View>
        </ScrollView>

        <View style={[styles.footer, { backgroundColor: theme.colors.bg, borderColor: theme.colors.line }]}>
          <Button
            label={
              isMock
                ? 'Apri pipeline demo'
                : diagnostics.captureMode === 'video_orbit'
                ? 'Digitalizza dal video'
                : diagnostics.captureMode === 'multi_view'
                  ? 'Digitalizza queste viste'
                  : 'Digitalizza questa foto'
            }
            icon="arrow-forward"
            disabled={!diagnostics.valid || acquiringView != null}
            loading={submitting}
            onPress={onContinue}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingTop: 56 },
  header: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 20, gap: 14 },
  close: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  headerCopy: { flex: 1 },
  title: { fontSize: 25, fontWeight: '700', letterSpacing: -0.7 },
  subtitle: { fontSize: 12, lineHeight: 18, marginTop: 4 },
  content: { paddingHorizontal: 20, paddingTop: 22, paddingBottom: 24 },
  list: { gap: 10 },
  row: { minHeight: 78, borderWidth: 1, borderRadius: 18, padding: 9, flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 58, height: 58, borderRadius: 13 },
  placeholder: { width: 58, height: 58, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  rowCopy: { flex: 1 },
  rowTitleLine: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  rowTitle: { fontSize: 14, fontWeight: '700' },
  required: { fontSize: 8, fontWeight: '800', letterSpacing: 0.7 },
  rowHint: { fontSize: 10, lineHeight: 15, marginTop: 3 },
  rowAction: { padding: 5 },
  diagnostics: { marginTop: 16, borderWidth: 1, borderRadius: 17, padding: 14, flexDirection: 'row', gap: 11 },
  demoNotice: { marginTop: 16, borderWidth: 1, borderRadius: 17, padding: 13, flexDirection: 'row', gap: 9, alignItems: 'center' },
  diagnosticCopy: { flex: 1 },
  diagnosticTitle: { fontSize: 12, fontWeight: '700', marginBottom: 3 },
  issue: { fontSize: 10, lineHeight: 15 },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 30 },
});
