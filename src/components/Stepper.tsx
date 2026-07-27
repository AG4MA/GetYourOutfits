import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

interface StepperProps {
  label: string;
  value: number;
  unit: string;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
}

/** Controllo +/- per valori numerici (altezza, peso). Zero dipendenze native. */
export function Stepper({
  label,
  value,
  unit,
  min,
  max,
  step = 1,
  onChange,
}: StepperProps) {
  const theme = useTheme();

  const set = (next: number) => onChange(Math.min(max, Math.max(min, next)));

  const btn = (symbol: 'remove' | 'add', delta: number) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${symbol === 'remove' ? 'Diminuisci' : 'Aumenta'} ${label}`}
      onPress={() => set(value + delta)}
      style={({ pressed }) => [
        styles.btn,
        {
          backgroundColor: theme.colors.surfaceRaised,
          borderRadius: theme.radius.sm,
          opacity: pressed ? 0.65 : 1,
        },
      ]}
    >
      <Ionicons name={symbol} size={18} color={theme.colors.accent} />
    </Pressable>
  );

  return (
    <View style={[styles.row, { backgroundColor: theme.colors.surfaceAlt }]}>
      <View>
        <Text style={[styles.label, { color: theme.colors.text }]}>{label}</Text>
        <Text style={[styles.range, { color: theme.colors.textSubtle }]}>
          {min}–{max} {unit}
        </Text>
      </View>
      <View style={styles.controls}>
        {btn('remove', -step)}
        <Text style={[styles.value, { color: theme.colors.text }]}>
          {value}
          <Text style={{ color: theme.colors.textMuted }}> {unit}</Text>
        </Text>
        {btn('add', step)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 16,
    padding: 8,
    paddingLeft: 14,
    marginBottom: 8,
  },
  label: { fontSize: 14, fontWeight: '700' },
  range: { fontSize: 10, fontWeight: '500', marginTop: 2 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  btn: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: {
    fontSize: 15,
    fontWeight: '700',
    minWidth: 70,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
});
