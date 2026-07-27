import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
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

import { AvatarView, type AvatarPose } from './AvatarView';

interface DressingRoomProps {
  avatar: Avatar;
  worn: WornGarments;
  resolve: (id: string | null) => Garment | undefined;
  idPrefix?: string;
  /** La variante compact lascia più spazio alla griglia dell'armadio. */
  variant?: 'full' | 'compact';
  interactive?: boolean;
}

const BULBS = [0, 1, 2, 3, 4, 5] as const;

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

/**
 * Dressing room leggera e compatibile con Expo Go. Tiene ambiente, feedback
 * e animazioni fuori dall'SVG, così AvatarView resta riutilizzabile.
 */
export function DressingRoom({
  avatar,
  worn,
  resolve,
  idPrefix = 'dressing-room',
  variant = 'full',
  interactive = true,
}: DressingRoomProps) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const [pose, setPose] = useState<AvatarPose>('relaxed');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [reduceMotion, setReduceMotion] = useState(false);
  const previousWorn = useRef<WornGarments | null>(null);
  const [idle] = useState(() => new Animated.Value(0));
  const [entrance] = useState(() => new Animated.Value(0));
  const [swapScale] = useState(() => new Animated.Value(1));
  const [feedbackOpacity] = useState(() => new Animated.Value(0));

  const compact = variant === 'compact';
  const roomHeight = compact ? 370 : 430;
  const avatarSize = clamp((width - 48) * (compact ? 0.5 : 0.55), 168, compact ? 190 : 210);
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
    if (reduceMotion) {
      idle.setValue(0);
      return undefined;
    }
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(idle, {
          toValue: 1,
          duration: 1900,
          useNativeDriver: true,
        }),
        Animated.timing(idle, {
          toValue: 0,
          duration: 1900,
          useNativeDriver: true,
        }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [idle, reduceMotion]);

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

  const cyclePose = () => {
    if (!interactive) return;
    setPose((current) => (current === 'relaxed' ? 'confident' : 'relaxed'));
    void Haptics.selectionAsync().catch(() => undefined);
  };

  const statusLabel = failedCount
    ? `${failedCount} ${failedCount === 1 ? 'capo da rivedere' : 'capi da rivedere'}`
    : processingCount
      ? `${processingCount} ${processingCount === 1 ? 'capo in rendering' : 'capi in rendering'}`
      : 'Anteprima aggiornata';

  const avatarTranslateY = Animated.add(
    entrance.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }),
    idle.interpolate({ inputRange: [0, 1], outputRange: [0, -3] }),
  );

  return (
    <Pressable
      accessibilityRole={interactive ? 'button' : undefined}
      accessibilityLabel="Dressing room con il tuo avatar"
      accessibilityHint={interactive ? 'Tocca due volte per cambiare posa' : undefined}
      onPress={cyclePose}
      disabled={!interactive}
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
      <View style={[styles.wall, { backgroundColor: theme.colors.surfaceAlt }]} />
      <View style={[styles.centerSeam, { backgroundColor: theme.colors.line }]} />
      <View style={[styles.floor, { backgroundColor: theme.colors.bg, borderColor: theme.colors.line }]}>
        <View style={[styles.floorLine, styles.floorLineLeft, { backgroundColor: theme.colors.line }]} />
        <View style={[styles.floorLine, styles.floorLineRight, { backgroundColor: theme.colors.line }]} />
      </View>

      <View
        style={[
          styles.mirror,
          {
            width: avatarSize + 72,
            height: Math.min(roomHeight - 44, avatarSize * (430 / 240) + 24),
            borderColor: theme.isDark ? '#55596A' : '#D1C9BD',
            backgroundColor: theme.isDark ? '#222630' : '#F7F8FA',
          },
        ]}
      >
        <View style={[styles.mirrorShine, { backgroundColor: theme.isDark ? '#343A48' : '#FFFFFF' }]} />
      </View>

      {BULBS.map((index) => (
        <View key={`left-${index}`} style={[styles.bulb, styles.bulbLeft, { top: 48 + index * 53 }]} />
      ))}
      {BULBS.map((index) => (
        <View key={`right-${index}`} style={[styles.bulb, styles.bulbRight, { top: 48 + index * 53 }]} />
      ))}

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

      <Animated.View
        pointerEvents="none"
        style={[
          styles.avatar,
          {
            opacity: entrance,
            transform: [{ translateY: avatarTranslateY }, { scale: swapScale }],
          },
        ]}
      >
        <AvatarView
          avatar={avatar}
          worn={worn}
          resolve={resolve}
          size={avatarSize}
          idPrefix={idPrefix}
          pose={pose}
        />
      </Animated.View>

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

      <View style={[styles.poseHint, { backgroundColor: theme.colors.surface }]} pointerEvents="none">
        <Text style={[styles.poseHintText, { color: theme.colors.textMuted }]}>
          {interactive
            ? `Tocca l'avatar · Posa ${pose === 'confident' ? 'sicura' : 'rilassata'}`
            : 'Anteprima del tuo look'}
        </Text>
      </View>
    </Pressable>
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
  wall: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 82 },
  centerSeam: { position: 'absolute', top: 0, bottom: 80, left: '50%', width: 1, opacity: 0.65 },
  floor: {
    position: 'absolute',
    height: 82,
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: 1,
    overflow: 'hidden',
  },
  floorLine: { position: 'absolute', top: 0, width: 1, height: 130, opacity: 0.8 },
  floorLineLeft: { left: '25%', transform: [{ rotate: '25deg' }] },
  floorLineRight: { right: '25%', transform: [{ rotate: '-25deg' }] },
  mirror: {
    position: 'absolute',
    alignSelf: 'center',
    bottom: 31,
    borderWidth: 5,
    borderRadius: 120,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOpacity: 0.08,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  mirrorShine: {
    position: 'absolute',
    width: 52,
    height: '120%',
    top: -24,
    left: 18,
    opacity: 0.22,
    transform: [{ rotate: '14deg' }],
  },
  bulb: {
    position: 'absolute',
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#FFE3A0',
    shadowColor: '#FFC44D',
    shadowOpacity: 0.9,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
    elevation: 2,
  },
  bulbLeft: { left: 13 },
  bulbRight: { right: 13 },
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
  avatar: { position: 'absolute', alignSelf: 'center', bottom: 26 },
  feedback: {
    position: 'absolute',
    alignSelf: 'center',
    top: 48,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  feedbackText: { fontSize: 11, fontWeight: '800' },
  poseHint: {
    position: 'absolute',
    alignSelf: 'center',
    bottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  poseHintText: { fontSize: 10, fontWeight: '700' },
});
