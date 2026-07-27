import { Pressable, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

interface ColorSwatchProps {
  color: string;
  selected?: boolean;
  onPress?: () => void;
}

/** Pastiglia colore selezionabile (capelli, incarnato). */
export function ColorSwatch({ color, selected = false, onPress }: ColorSwatchProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`Colore ${color}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.swatch,
        {
          borderColor: selected ? theme.colors.accent : theme.colors.line,
          backgroundColor: theme.colors.surfaceRaised,
          opacity: pressed ? 0.72 : 1,
        },
      ]}
    >
      <View style={[styles.color, { backgroundColor: color }]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  swatch: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  color: { width: 34, height: 34, borderRadius: 17 },
});
