import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useMemo, useState, type ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { HAIR_COLORS, HAIR_LABEL, SKIN_TONES } from '@/domain/labels';
import type {
  Avatar,
  AvatarAccessory,
  AvatarFaceShape,
  HairStyle,
} from '@/domain/types';
import { useTheme } from '@/theme/ThemeProvider';

type CategoryId = 'face' | 'hair' | 'body' | 'skin' | 'details';
type IconName = keyof typeof Ionicons.glyphMap;

interface AvatarEditorControlsProps {
  avatar: Avatar;
  onChange: (patch: Partial<Avatar>) => void;
}

const CATEGORIES: readonly {
  id: CategoryId;
  label: string;
  icon: IconName;
}[] = [
  { id: 'face', label: 'Viso', icon: 'happy-outline' },
  { id: 'hair', label: 'Capelli', icon: 'cut-outline' },
  { id: 'body', label: 'Corpo', icon: 'body-outline' },
  { id: 'skin', label: 'Pelle', icon: 'color-palette-outline' },
  { id: 'details', label: 'Dettagli', icon: 'sparkles-outline' },
];

const FACE_SHAPES: readonly {
  value: AvatarFaceShape;
  label: string;
  radius: number;
  scaleX: number;
}[] = [
  { value: 'oval', label: 'Ovale', radius: 26, scaleX: 0.83 },
  { value: 'soft', label: 'Morbido', radius: 32, scaleX: 1 },
  { value: 'defined', label: 'Definito', radius: 19, scaleX: 0.9 },
  { value: 'angular', label: 'Angolare', radius: 12, scaleX: 0.94 },
];

/** Il GLB locale espone due stati reali: mesh capelli visibile o rasata. */
const HAIR_STYLES: readonly HairStyle[] = ['short', 'buzz'];

const EYE_COLORS = [
  '#30231D',
  '#4B3527',
  '#6B7A50',
  '#55748B',
  '#8294A3',
] as const;

const BODY_PRESETS = [
  { id: 'slim', label: 'Slanciato', weightKg: 60, icon: 'accessibility-outline' as IconName },
  { id: 'balanced', label: 'Bilanciato', weightKg: 70, icon: 'body-outline' as IconName },
  { id: 'athletic', label: 'Atletico', weightKg: 82, icon: 'fitness-outline' as IconName },
  { id: 'soft', label: 'Morbido', weightKg: 94, icon: 'ellipse-outline' as IconName },
] as const;

export function AvatarEditorControls({ avatar, onChange }: AvatarEditorControlsProps) {
  const theme = useTheme();
  const [category, setCategory] = useState<CategoryId>('face');

  const activeLabel = CATEGORIES.find((item) => item.id === category)?.label ?? 'Viso';
  const bodyPreset = useMemo(
    () => BODY_PRESETS.reduce((closest, item) =>
      Math.abs(item.weightKg - avatar.weightKg) < Math.abs(closest.weightKg - avatar.weightKg)
        ? item
        : closest,
    ),
    [avatar.weightKg],
  );

  const commit = (patch: Partial<Avatar>) => {
    onChange(patch);
    void Haptics.selectionAsync().catch(() => undefined);
  };

  return (
    <View
      style={[
        styles.panel,
        {
          backgroundColor: theme.colors.surfaceRaised,
          borderColor: theme.colors.line,
          shadowColor: theme.colors.shadow,
        },
      ]}
    >
      <View style={styles.panelHeader}>
        <View>
          <Text style={[styles.eyebrow, { color: theme.colors.accent }]}>EDITOR AVATAR</Text>
          <Text style={[styles.title, { color: theme.colors.text }]}>{activeLabel}</Text>
        </View>
        <View style={[styles.savedBadge, { backgroundColor: theme.colors.accentSoft }]}>
          <View style={[styles.savedDot, { backgroundColor: theme.colors.success }]} />
          <Text style={[styles.savedText, { color: theme.colors.accent }]}>SALVATO</Text>
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.categoryRail}
        accessibilityRole="tablist"
      >
        {CATEGORIES.map((item) => {
          const selected = category === item.id;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={`Modifica ${item.label}`}
              onPress={() => {
                setCategory(item.id);
                void Haptics.selectionAsync().catch(() => undefined);
              }}
              style={({ pressed }) => [
                styles.category,
                {
                  backgroundColor: selected ? theme.colors.accent : theme.colors.surfaceAlt,
                  borderColor: selected ? theme.colors.accent : theme.colors.line,
                  opacity: pressed ? 0.74 : 1,
                },
              ]}
            >
              <Ionicons
                name={item.icon}
                size={17}
                color={selected ? theme.colors.accentInk : theme.colors.textMuted}
              />
              <Text
                style={[
                  styles.categoryLabel,
                  { color: selected ? theme.colors.accentInk : theme.colors.textMuted },
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={[styles.divider, { backgroundColor: theme.colors.line }]} />

      {category === 'face' ? (
        <OptionRail>
          {FACE_SHAPES.map((shape) => (
            <OptionCard
              key={shape.value}
              label={shape.label}
              selected={avatar.faceShape === shape.value}
              onPress={() => commit({ faceShape: shape.value })}
            >
              <View
                style={[
                  styles.faceShape,
                  {
                    backgroundColor: avatar.skinTone,
                    borderRadius: shape.radius,
                    transform: [{ scaleX: shape.scaleX }],
                  },
                ]}
              >
                <View style={styles.faceEyes}>
                  <View style={styles.faceEye} />
                  <View style={styles.faceEye} />
                </View>
                <View style={styles.faceMouth} />
              </View>
            </OptionCard>
          ))}
        </OptionRail>
      ) : null}

      {category === 'hair' ? (
        <View style={styles.controlStack}>
          <OptionRail>
            {HAIR_STYLES.map((style) => (
              <OptionCard
                key={style}
                label={HAIR_LABEL[style]}
                selected={
                  style === 'short'
                    ? avatar.hairStyle !== 'buzz'
                    : avatar.hairStyle === style
                }
                onPress={() => commit({ hairStyle: style })}
              >
                <Ionicons name="person" size={28} color={avatar.hairColor} />
              </OptionCard>
            ))}
          </OptionRail>
          <ColorRail
            label="Colore"
            colors={HAIR_COLORS}
            value={avatar.hairColor}
            onChange={(hairColor) => commit({ hairColor })}
          />
        </View>
      ) : null}

      {category === 'body' ? (
        <View style={styles.controlStack}>
          <OptionRail>
            {BODY_PRESETS.map((preset) => (
              <OptionCard
                key={preset.id}
                label={preset.label}
                selected={bodyPreset.id === preset.id}
                onPress={() => commit({ weightKg: preset.weightKg })}
              >
                <Ionicons name={preset.icon} size={28} color={theme.colors.text} />
              </OptionCard>
            ))}
          </OptionRail>
          <View style={styles.measurements}>
            <Measurement
              label="Altezza"
              value={avatar.heightCm}
              unit="cm"
              min={150}
              max={205}
              onChange={(heightCm) => commit({ heightCm })}
            />
            <Measurement
              label="Struttura"
              value={avatar.weightKg}
              unit="kg"
              min={45}
              max={130}
              onChange={(weightKg) => commit({ weightKg })}
            />
          </View>
        </View>
      ) : null}

      {category === 'skin' ? (
        <View style={styles.controlStack}>
          <Text style={[styles.helper, { color: theme.colors.textMuted }]}>
            Scegli il tono che ti rappresenta. L’illuminazione 3D resta neutra per non alterarlo.
          </Text>
          <ColorRail
            label="Tono pelle"
            colors={SKIN_TONES}
            value={avatar.skinTone}
            large
            onChange={(skinTone) => commit({ skinTone })}
          />
        </View>
      ) : null}

      {category === 'details' ? (
        <View style={styles.controlStack}>
          <Text style={[styles.subheading, styles.sectionInset, { color: theme.colors.text }]}>Accessori viso</Text>
          <OptionRail>
            {([
              { value: 'none', label: 'Nessuno', icon: 'remove-circle-outline' },
              { value: 'glasses', label: 'Occhiali', icon: 'glasses-outline' },
            ] as const).map((item) => (
              <OptionCard
                key={item.value}
                label={item.label}
                selected={avatar.accessory === item.value}
                onPress={() => commit({ accessory: item.value as AvatarAccessory })}
              >
                <Ionicons name={item.icon} size={28} color={theme.colors.text} />
              </OptionCard>
            ))}
          </OptionRail>
          <ColorRail
            label="Colore occhi"
            colors={EYE_COLORS}
            value={avatar.eyeColor}
            onChange={(eyeColor) => commit({ eyeColor })}
          />
        </View>
      ) : null}
    </View>
  );
}

function OptionRail({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.optionRail}>
      {children}
    </ScrollView>
  );
}

function OptionCard({
  children,
  label,
  selected,
  onPress,
}: {
  children: ReactNode;
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.optionCard,
        {
          backgroundColor: selected ? theme.colors.accentSoft : theme.colors.surfaceAlt,
          borderColor: selected ? theme.colors.accent : 'transparent',
          opacity: pressed ? 0.76 : 1,
        },
      ]}
    >
      <View style={styles.optionVisual}>{children}</View>
      <Text style={[styles.optionLabel, { color: selected ? theme.colors.accent : theme.colors.textMuted }]}>
        {label}
      </Text>
      {selected ? (
        <View style={[styles.check, { backgroundColor: theme.colors.accent }]}>
          <Ionicons name="checkmark" size={11} color={theme.colors.accentInk} />
        </View>
      ) : null}
    </Pressable>
  );
}

function ColorRail({
  label,
  colors,
  value,
  large = false,
  onChange,
}: {
  label: string;
  colors: readonly string[];
  value: string;
  large?: boolean;
  onChange: (color: string) => void;
}) {
  const theme = useTheme();
  return (
    <View style={styles.colorSection}>
      <Text style={[styles.subheading, { color: theme.colors.text }]}>{label}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.colorRail}>
        {colors.map((color) => {
          const selected = value.toLowerCase() === color.toLowerCase();
          return (
            <Pressable
              key={color}
              accessibilityRole="radio"
              accessibilityLabel={`${label} ${color}`}
              accessibilityState={{ selected }}
              onPress={() => onChange(color)}
              style={({ pressed }) => [
                styles.colorOuter,
                large && styles.colorOuterLarge,
                {
                  borderColor: selected ? theme.colors.accent : theme.colors.line,
                  opacity: pressed ? 0.72 : 1,
                },
              ]}
            >
              <View style={[styles.colorInner, large && styles.colorInnerLarge, { backgroundColor: color }]} />
              {selected ? (
                <Ionicons
                  name="checkmark"
                  size={large ? 17 : 14}
                  color={isDarkColor(color) ? '#FFFFFF' : '#151715'}
                  style={styles.colorCheck}
                />
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

function Measurement({
  label,
  value,
  unit,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.measurement, { backgroundColor: theme.colors.surfaceAlt }]}>
      <View>
        <Text style={[styles.measureLabel, { color: theme.colors.textMuted }]}>{label}</Text>
        <Text style={[styles.measureValue, { color: theme.colors.text }]}>
          {value} <Text style={styles.measureUnit}>{unit}</Text>
        </Text>
      </View>
      <View style={styles.measureActions}>
        <MeasureButton
          icon="remove"
          disabled={value <= min}
          onPress={() => onChange(Math.max(min, value - 1))}
        />
        <MeasureButton
          icon="add"
          disabled={value >= max}
          onPress={() => onChange(Math.min(max, value + 1))}
        />
      </View>
    </View>
  );
}

function MeasureButton({ icon, disabled, onPress }: { icon: 'add' | 'remove'; disabled: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={icon === 'add' ? 'Aumenta' : 'Diminuisci'}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.measureButton,
        { backgroundColor: theme.colors.surfaceRaised, opacity: disabled ? 0.35 : pressed ? 0.65 : 1 },
      ]}
    >
      <Ionicons name={icon} size={18} color={theme.colors.text} />
    </Pressable>
  );
}

function isDarkColor(color: string) {
  const hex = color.replace('#', '');
  if (hex.length !== 6) return true;
  const r = Number.parseInt(hex.slice(0, 2), 16);
  const g = Number.parseInt(hex.slice(2, 4), 16);
  const b = Number.parseInt(hex.slice(4, 6), 16);
  return r * 0.299 + g * 0.587 + b * 0.114 < 145;
}

const styles = StyleSheet.create({
  panel: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    paddingVertical: 12,
    shadowOpacity: 0.05,
    shadowRadius: 9,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  panelHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    marginBottom: 10,
  },
  eyebrow: { fontSize: 8, fontWeight: '900', letterSpacing: 1.35, marginBottom: 1 },
  title: { fontSize: 18, lineHeight: 22, fontWeight: '800', letterSpacing: -0.35 },
  savedBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8 },
  savedDot: { width: 5, height: 5, borderRadius: 3 },
  savedText: { fontSize: 8, fontWeight: '900', letterSpacing: 0.85 },
  categoryRail: { paddingHorizontal: 10, gap: 4 },
  category: {
    minWidth: 64,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 11,
    borderWidth: 1,
  },
  categoryLabel: { fontSize: 9, fontWeight: '800' },
  divider: { height: StyleSheet.hairlineWidth, marginHorizontal: 14, marginVertical: 10 },
  controlStack: { gap: 13 },
  optionRail: { paddingHorizontal: 12, paddingBottom: 2, gap: 8 },
  optionCard: {
    width: 78,
    minHeight: 84,
    borderWidth: 1,
    borderRadius: 14,
    padding: 6,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  optionVisual: { height: 39, alignItems: 'center', justifyContent: 'center' },
  optionLabel: { fontSize: 10, fontWeight: '700', marginTop: 3, textAlign: 'center' },
  check: { position: 'absolute', right: 5, top: 5, width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  faceShape: { width: 34, height: 39, alignItems: 'center', justifyContent: 'center' },
  faceEyes: { flexDirection: 'row', gap: 9, marginTop: 6 },
  faceEye: { width: 3, height: 3, borderRadius: 2, backgroundColor: '#252525' },
  faceMouth: { width: 9, height: 2, borderRadius: 1, backgroundColor: 'rgba(60,25,25,0.5)', marginTop: 7 },
  colorSection: { gap: 8, paddingHorizontal: 14 },
  subheading: { fontSize: 11, fontWeight: '800', letterSpacing: -0.05 },
  sectionInset: { paddingHorizontal: 14 },
  colorRail: { gap: 8, paddingRight: 14 },
  colorOuter: { width: 44, height: 44, borderRadius: 22, borderWidth: 2, padding: 3, alignItems: 'center', justifyContent: 'center' },
  colorOuterLarge: { width: 48, height: 48, borderRadius: 24 },
  colorInner: { width: 34, height: 34, borderRadius: 17 },
  colorInnerLarge: { width: 38, height: 38, borderRadius: 19 },
  colorCheck: { position: 'absolute' },
  helper: { fontSize: 11, lineHeight: 16, paddingHorizontal: 14 },
  measurements: { flexDirection: 'row', paddingHorizontal: 12, gap: 8 },
  measurement: { flex: 1, minWidth: 0, borderRadius: 14, padding: 10, gap: 8 },
  measureLabel: { fontSize: 9, fontWeight: '800', letterSpacing: 0.55, textTransform: 'uppercase' },
  measureValue: { fontSize: 18, fontWeight: '800', marginTop: 1 },
  measureUnit: { fontSize: 10, fontWeight: '600' },
  measureActions: { flexDirection: 'row', gap: 6 },
  measureButton: { width: 44, height: 44, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
});
