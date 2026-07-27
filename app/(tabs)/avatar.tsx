import { Ionicons } from '@expo/vector-icons';
import { useIsFocused } from '@react-navigation/native';
import { useCallback, useState } from 'react';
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
  const isFocused = useIsFocused();
  const avatar = useAppStore((state) => state.avatar);
  const resolve = useAppStore((state) => state.garmentById);
  const updateAvatar = useAppStore((state) => state.updateAvatar);
  const [sceneStatus, setSceneStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const handleSceneReady = useCallback(() => setSceneStatus('ready'), []);
  const handleSceneError = useCallback(() => setSceneStatus('error'), []);
  const sceneStatusLabel =
    sceneStatus === 'ready' ? '3D LIVE' : sceneStatus === 'error' ? '3D CHECK' : 'CARICO';
  const sceneStatusColor =
    sceneStatus === 'ready'
      ? theme.colors.success
      : sceneStatus === 'error'
        ? theme.colors.warning
        : theme.colors.textSubtle;

  return (
    <View style={[styles.root, { backgroundColor: theme.colors.bg, paddingTop: insets.top }]}>
      <View style={[styles.appBar, { borderBottomColor: theme.colors.line }]}>
        <View style={styles.brandLockup}>
          <View style={[styles.brandMark, { backgroundColor: theme.colors.accent }]}>
            <View style={[styles.brandCore, { backgroundColor: theme.colors.bg }]} />
          </View>
          <View>
            <Text style={[styles.eyebrow, { color: theme.colors.textMuted }]}>DIGITAL HUMAN</Text>
            <Text style={[styles.screenTitle, { color: theme.colors.text }]}>Avatar</Text>
          </View>
        </View>
        <View
          accessibilityLabel={`Stato avatar: ${sceneStatusLabel}`}
          style={[
            styles.runtimeStatus,
            { backgroundColor: theme.colors.surface, borderColor: theme.colors.line },
          ]}
        >
          <View style={[styles.runtimeDot, { backgroundColor: sceneStatusColor }]} />
          <Text style={[styles.runtimeText, { color: theme.colors.textMuted }]}>
            {sceneStatusLabel}
          </Text>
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
            active={isFocused}
            interactive
            style={styles.avatar3d}
            onReady={handleSceneReady}
            onError={handleSceneError}
          />
          <View style={styles.previewTop} pointerEvents="none">
            <View style={styles.liveBadge}>
              <Ionicons name="person-outline" size={13} color="#FFFFFF" />
              <Text style={styles.liveText}>AVATAR 01</Text>
            </View>
            <View style={styles.modelBadge}>
              <Ionicons name="sunny-outline" size={13} color="#FFFFFF" />
              <Text style={styles.modelText}>LUCE NEUTRA</Text>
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
  appBar: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  brandLockup: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandMark: {
    width: 22,
    height: 22,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '9deg' }],
  },
  brandCore: { width: 7, height: 7, borderRadius: 2 },
  eyebrow: { fontSize: 7, lineHeight: 9, fontWeight: '900', letterSpacing: 1.35 },
  screenTitle: { fontSize: 20, lineHeight: 24, fontWeight: '700', letterSpacing: -0.45 },
  runtimeStatus: {
    height: 32,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderRadius: 10,
  },
  runtimeDot: { width: 6, height: 6, borderRadius: 3 },
  runtimeText: { fontSize: 8, fontWeight: '900', letterSpacing: 0.8 },
  content: { paddingHorizontal: 14, paddingTop: 10, paddingBottom: 32, gap: 10 },
  preview: {
    height: 360,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  avatar3d: { ...StyleSheet.absoluteFillObject },
  previewTop: { position: 'absolute', top: 10, left: 10, right: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  liveBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6, backgroundColor: 'rgba(17,20,18,0.76)' },
  liveText: { color: '#FFFFFF', fontSize: 8, fontWeight: '900', letterSpacing: 1.15 },
  modelBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6, backgroundColor: 'rgba(17,20,18,0.62)' },
  modelText: { color: '#FFFFFF', fontSize: 8, fontWeight: '900', letterSpacing: 0.8 },
  bottomNote: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  bottomNoteText: { fontSize: 10, fontWeight: '600' },
});
