import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  /** Mantiene il layout montato ma rilascia il Canvas GL quando la tab non è attiva. */
  active?: boolean;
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
  active = true,
  modelForGarment,
  baseAvatarAsset,
  wardrobeGarments,
}: DressingRoomProps) {
  const theme = useTheme();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [sceneState, setSceneState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [reduceMotion, setReduceMotion] = useState(false);
  const previousWorn = useRef<WornGarments | null>(null);
  const [entrance] = useState(() => new Animated.Value(0));
  const [swapScale] = useState(() => new Animated.Value(1));
  const [feedbackOpacity] = useState(() => new Animated.Value(0));

  const compact = variant === 'compact';
  const roomHeight = height ?? (sceneMode === 'editor' ? 500 : compact ? 410 : 460);
  const overlayInk = theme.isDark ? theme.colors.text : theme.colors.surfaceRaised;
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

  const handleSceneReady = useCallback(() => setSceneState('ready'), []);
  const handleSceneError = useCallback(() => setSceneState('error'), []);
  const statusLabel =
    sceneState === 'error'
      ? 'Verifica 3D richiesta'
      : sceneState === 'loading'
        ? 'Caricamento avatar'
        : failedCount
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
          active={active}
          interactive={interactive}
          modelForGarment={modelForGarment}
          baseAvatarAsset={baseAvatarAsset}
          wardrobeGarments={wardrobeGarments}
          onReady={handleSceneReady}
          onError={handleSceneError}
        />
      </Animated.View>

      {sceneMode !== 'editor' ? (
        <View
          style={[styles.topBar, { backgroundColor: theme.colors.overlay }]}
          pointerEvents="none"
        >
          <View style={styles.lookStatus}>
            <Text style={[styles.lookText, { color: overlayInk }]}>LOOK {wornGarments.length}/5</Text>
          </View>
          <View style={styles.renderStatus}>
            <View
              style={[
                styles.statusDot,
                {
                  backgroundColor: sceneState === 'error' || failedCount
                    ? theme.colors.danger
                    : sceneState === 'loading' || processingCount
                      ? theme.colors.warning
                      : theme.colors.success,
                },
              ]}
            />
            <Text numberOfLines={1} style={[styles.statusText, { color: overlayInk }]}>
              {statusLabel}
            </Text>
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
    shadowOpacity: 0.07,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
  avatar3d: { ...StyleSheet.absoluteFillObject },
  topBar: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
  },
  lookStatus: { flexDirection: 'row', alignItems: 'center' },
  lookText: { fontSize: 8, fontWeight: '900', letterSpacing: 1 },
  renderStatus: {
    maxWidth: '72%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { flexShrink: 1, fontSize: 9, fontWeight: '700' },
  feedback: {
    position: 'absolute',
    alignSelf: 'center',
    top: 50,
    minHeight: 32,
    justifyContent: 'center',
    paddingHorizontal: 11,
    borderRadius: 10,
  },
  feedbackText: { fontSize: 11, fontWeight: '800' },
});
