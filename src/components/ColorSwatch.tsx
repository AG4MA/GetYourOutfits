import { Pressable, StyleSheet } from 'react-native';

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
      style={[
        styles.swatch,
        {
          backgroundColor: color,
          borderColor: selected ? theme.colors.accent : theme.colors.line,
          borderWidth: selected ? 3 : 2,
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  swatch: { width: 36, height: 36, borderRadius: 18 },
});
