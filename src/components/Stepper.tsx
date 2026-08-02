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

  const btn = (symbol: string, delta: number) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${symbol === '-' ? 'Diminuisci' : 'Aumenta'} ${label}`}
      accessibilityState={{ disabled: delta < 0 ? value <= min : value >= max }}
      disabled={delta < 0 ? value <= min : value >= max}
      onPress={() => set(value + delta)}
      style={[
        styles.btn,
        {
          borderColor: theme.colors.line,
          borderRadius: theme.radius.sm,
          opacity: delta < 0 ? (value <= min ? 0.4 : 1) : value >= max ? 0.4 : 1,
        },
      ]}
    >
      <Text style={[styles.btnText, { color: theme.colors.accent }]}>
        {symbol}
      </Text>
    </Pressable>
  );

  return (
    <View style={styles.row}>
      <Text style={[styles.label, { color: theme.colors.text }]}>{label}</Text>
      <View style={styles.controls}>
        {btn('-', -step)}
        <Text style={[styles.value, { color: theme.colors.text }]}>
          {value}
          <Text style={{ color: theme.colors.textMuted }}> {unit}</Text>
        </Text>
        {btn('+', step)}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  label: { fontSize: 15, fontWeight: '500' },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  btn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  btnText: { fontSize: 22, fontWeight: '600', lineHeight: 24 },
  value: {
    fontSize: 16,
    fontWeight: '700',
    minWidth: 78,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
});
