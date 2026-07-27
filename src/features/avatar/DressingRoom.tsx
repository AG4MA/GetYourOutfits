import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { SLOT_LABEL } from '@/domain/labels';
import {
  WARDROBE_SLOTS,
  type Avatar,
  type Garment,
  type WornGarments,
} from '@/domain/types';
import { useTheme } from '@/theme/ThemeProvider';

import {
  Avatar3D,
  type Avatar3DAsset,
  type AvatarEnvironment,
  type AvatarSceneMode,
} from './Avatar3D';

interface DressingRoomProps {
  avatar: Avatar;
  worn: WornGarments;
  resolve: (id: string | null) => Garment | undefined;
  idPrefix?: string;
  /** La variante compact lascia più spazio alla griglia dell'armadio. */
  variant?: 'full' | 'compact';
  interactive?: boolean;
  /** Location 3D sostituibile senza muovere l'avatar dal centro. */
  environment?: AvatarEnvironment;
  /** Studio completo, armadio 3D oppure set neutro dedicato all'editor avatar. */
  sceneMode?: AvatarSceneMode;
  /** Altezza esplicita del viewport, utile per editor immersivi. */
  height?: number;
  modelForGarment?: (garment: Garment) => Avatar3DAsset | undefined;
  baseAvatarAsset?: Avatar3DAsset | false;
  wardrobeGarments?: Garment[];
}

/**
 * Dressing room GL: la stanza resta ferma mentre l'avatar ruota a 360°.
 */
export function DressingRoom({
  avatar,
  worn,
  resolve,
  variant = 'full',
  interactive = true,
  environment = 'atelier',
  sceneMode = 'studio',
  height,
  modelForGarment,
  baseAvatarAsset,
  wardrobeGarments,
}: DressingRoomProps) {
  const theme = useTheme();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [reduceMotion, setReduceMotion] = useState(false);
  const previousWorn = useRef<WornGarments | null>(null);
  const [entrance] = useState(() => new Animated.Value(0));
  const [swapScale] = useState(() => new Animated.Value(1));
  const [feedbackOpacity] = useState(() => new Animated.Value(0));

  const compact = variant === 'compact';
  const roomHeight = height ?? (sceneMode === 'editor' ? 500 : compact ? 410 : 460);
  const wornKey = WARDROBE_SLOTS.map((slot) => worn[slot] ?? '-').join('|');

  const wornGarments = useMemo(
    () =>
      WARDROBE_SLOTS.map((slot) => resolve(worn[slot]))
        .filter((garment): garment is Garment => Boolean(garment)),
    [resolve, worn],
  );
  const processingCount = wornGarments.filter((garment) => garment.status === 'processing').length;
  const failedCount = wornGarments.filter((garment) => garment.status === 'failed').length;

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (mounted) setReduceMotion(enabled);
    });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (reduceMotion) {
      entrance.setValue(1);
      return undefined;
    }
    const animation = Animated.spring(entrance, {
      toValue: 1,
      damping: 18,
      stiffness: 115,
      mass: 0.8,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [entrance, reduceMotion]);

  useEffect(() => {
    const previous = previousWorn.current;
    previousWorn.current = { ...worn };
    if (!previous) return undefined;

    const changedSlot = WARDROBE_SLOTS.find((slot) => previous[slot] !== worn[slot]);
    if (!changedSlot) return undefined;

    const added = resolve(worn[changedSlot]);
    setFeedback(added ? `${added.name} indossato` : `${SLOT_LABEL[changedSlot]} rimosso`);
    void (added
      ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
      : Haptics.selectionAsync()
    ).catch(() => undefined);

    if (reduceMotion) {
      feedbackOpacity.setValue(1);
      const timer = setTimeout(() => {
        feedbackOpacity.setValue(0);
        setFeedback(null);
      }, 1400);
      return () => clearTimeout(timer);
    }

    swapScale.setValue(0.94);
    Animated.spring(swapScale, {
      toValue: 1,
      damping: 9,
      stiffness: 210,
      useNativeDriver: true,
    }).start();
    const animation = Animated.sequence([
      Animated.timing(feedbackOpacity, {
        toValue: 1,
        duration: 140,
        useNativeDriver: true,
      }),
      Animated.delay(1100),
      Animated.timing(feedbackOpacity, {
        toValue: 0,
        duration: 220,
        useNativeDriver: true,
      }),
    ]);
    animation.start(({ finished }) => {
      if (finished) setFeedback(null);
    });
    return () => animation.stop();
  }, [feedbackOpacity, reduceMotion, resolve, swapScale, worn, wornKey]);

  const statusLabel = failedCount
    ? `${failedCount} ${failedCount === 1 ? 'capo da rivedere' : 'capi da rivedere'}`
    : processingCount
      ? `${processingCount} ${processingCount === 1 ? 'capo in rendering' : 'capi in rendering'}`
      : 'Anteprima aggiornata';

  return (
    <View
      accessibilityLabel={
        sceneMode === 'editor'
          ? 'Editor 3D con il tuo avatar su sfondo neutro'
          : 'Dressing room 3D con il tuo avatar'
      }
      style={[
        styles.room,
        {
          height: roomHeight,
          backgroundColor: theme.colors.surface,
          borderColor: theme.colors.line,
          borderRadius: theme.radius.lg,
        },
      ]}
    >
      <Animated.View
        style={[
          styles.avatar3d,
          {
            opacity: entrance,
            transform: [{ scale: swapScale }],
          },
        ]}
      >
        <Avatar3D
          avatar={avatar}
          worn={worn}
          resolve={resolve}
          environment={environment}
          sceneMode={sceneMode}
          interactive={interactive}
          modelForGarment={modelForGarment}
          baseAvatarAsset={baseAvatarAsset}
          wardrobeGarments={wardrobeGarments}
        />
      </Animated.View>

      {sceneMode !== 'editor' ? (
        <View style={styles.topBar} pointerEvents="none">
          <View style={[styles.pill, { backgroundColor: theme.colors.text }]}>
            <Text style={[styles.pillText, { color: theme.colors.bg }]}>LOOK · {wornGarments.length}/5</Text>
          </View>
          <View style={[styles.statusPill, { backgroundColor: theme.colors.surface }]}>
            <View
              style={[
                styles.statusDot,
                {
                  backgroundColor: failedCount
                    ? theme.colors.danger
                    : processingCount
                      ? theme.colors.warning
                      : theme.colors.success,
                },
              ]}
            />
            <Text style={[styles.statusText, { color: theme.colors.text }]}>{statusLabel}</Text>
          </View>
        </View>
      ) : null}

      {feedback ? (
        <Animated.View
          accessibilityLiveRegion="polite"
          style={[
            styles.feedback,
            { backgroundColor: theme.colors.accent, opacity: feedbackOpacity },
          ]}
        >
          <Text style={[styles.feedbackText, { color: theme.colors.accentInk }]}>✓ {feedback}</Text>
        </Animated.View>
      ) : null}

    </View>
  );
}

const styles = StyleSheet.create({
  room: {
    width: '100%',
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#000000',
    shadowOpacity: 0.1,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 3,
  },
  avatar3d: { ...StyleSheet.absoluteFillObject },
  topBar: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  pill: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  pillText: { fontSize: 9, fontWeight: '800', letterSpacing: 0.8 },
  statusPill: {
    maxWidth: '68%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 999,
  },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { flexShrink: 1, fontSize: 10, fontWeight: '700' },
  feedback: {
    position: 'absolute',
    alignSelf: 'center',
    top: 48,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  feedbackText: { fontSize: 11, fontWeight: '800' },
});
