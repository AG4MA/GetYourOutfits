import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

interface ScreenHeaderProps {
  eyebrow?: string;
  title: string;
  subtitle: string;
}

export function ScreenHeader({ eyebrow = 'GET YOUR OUTFIT', title, subtitle }: ScreenHeaderProps) {
  const theme = useTheme();

  return (
    <View style={styles.root} accessibilityRole="header">
      <Text style={[styles.eyebrow, { color: theme.colors.accent }]}>{eyebrow}</Text>
      <Text style={[styles.title, { color: theme.colors.text }]}>{title}</Text>
      <Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>{subtitle}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignSelf: 'stretch', gap: 3, marginBottom: 16 },
  eyebrow: { fontSize: 10, fontWeight: '800', letterSpacing: 1.5 },
  title: { fontSize: 28, lineHeight: 32, fontWeight: '800', letterSpacing: -0.7 },
  subtitle: { fontSize: 14, lineHeight: 20, maxWidth: 360 },
});
