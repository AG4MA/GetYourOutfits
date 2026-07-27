import { Ionicons } from '@expo/vector-icons';
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EMPTY_WORN } from '@/domain/types';
import { Avatar3D } from '@/features/avatar/Avatar3D';
import { AvatarEditorControls } from '@/features/avatar/editor/AvatarEditorControls';
import { useAppStore } from '@/store';
import { useTheme } from '@/theme/ThemeProvider';

export default function AvatarScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const avatar = useAppStore((state) => state.avatar);
  const resolve = useAppStore((state) => state.garmentById);
  const updateAvatar = useAppStore((state) => state.updateAvatar);

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.bg, paddingTop: insets.top }]}>
      <View style={styles.header}>
        <View style={styles.headerCopy}>
          <View style={styles.brandRow}>
            <View style={[styles.brandMark, { backgroundColor: theme.colors.accent }]}>
              <View style={[styles.brandCore, { backgroundColor: theme.colors.bg }]} />
            </View>
            <Text style={[styles.eyebrow, { color: theme.colors.textMuted }]}>GYO · DIGITAL HUMAN</Text>
          </View>
          <Text style={[styles.screenTitle, { color: theme.colors.text }]}>Il tuo avatar</Text>
          <Text style={[styles.screenSubtitle, { color: theme.colors.textMuted }]}>Personalizza viso, capelli e corpo in tempo reale.</Text>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <View
          style={[
            styles.preview,
            {
              backgroundColor: theme.colors.surfaceAlt,
              borderColor: theme.colors.line,
              shadowColor: theme.colors.shadow,
            },
          ]}
        >
          <Avatar3D
            avatar={avatar}
            worn={EMPTY_WORN}
            resolve={resolve}
            sceneMode="editor"
            interactive
            style={styles.avatar3d}
          />
          <View style={styles.previewTop} pointerEvents="none">
            <View style={styles.liveBadge}>
              <View style={styles.liveDot} />
              <Text style={styles.liveText}>3D LIVE</Text>
            </View>
            <View style={styles.modelBadge}>
              <Ionicons name="cube-outline" size={14} color="#FFFFFF" />
              <Text style={styles.modelText}>FULL BODY GLB</Text>
            </View>
          </View>
        </View>

        <AvatarEditorControls avatar={avatar} onChange={updateAvatar} />

        <View style={styles.bottomNote}>
          <Ionicons name="cloud-done-outline" size={16} color={theme.colors.success} />
          <Text style={[styles.bottomNoteText, { color: theme.colors.textMuted }]}>Le modifiche vengono salvate automaticamente sul dispositivo.</Text>
        </View>
      </ScrollView>

    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 15 },
  headerCopy: { flex: 1, minWidth: 0 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  brandMark: { width: 18, height: 18, borderRadius: 6, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '9deg' }] },
  brandCore: { width: 6, height: 6, borderRadius: 2 },
  eyebrow: { fontSize: 9, fontWeight: '900', letterSpacing: 1.55 },
  screenTitle: { fontSize: 30, lineHeight: 34, fontWeight: '800', letterSpacing: -1.05 },
  screenSubtitle: { fontSize: 12, lineHeight: 17, marginTop: 4, maxWidth: 310 },
  content: { paddingHorizontal: 16, paddingBottom: 40, gap: 14 },
  preview: { height: 465, borderRadius: 30, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', shadowOpacity: 0.1, shadowRadius: 20, shadowOffset: { width: 0, height: 10 }, elevation: 5 },
  avatar3d: { ...StyleSheet.absoluteFillObject },
  previewTop: { position: 'absolute', top: 14, left: 14, right: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  liveBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 7, backgroundColor: 'rgba(17,20,18,0.78)' },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#68D897' },
  liveText: { color: '#FFFFFF', fontSize: 8, fontWeight: '900', letterSpacing: 1.15 },
  modelBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 7, backgroundColor: 'rgba(17,20,18,0.62)' },
  modelText: { color: '#FFFFFF', fontSize: 8, fontWeight: '900', letterSpacing: 0.8 },
  bottomNote: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingVertical: 4 },
  bottomNoteText: { fontSize: 11, fontWeight: '600' },
});
