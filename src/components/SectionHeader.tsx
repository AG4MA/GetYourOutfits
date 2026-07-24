import { StyleSheet, Text } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

/** Etichetta di sezione in maiuscoletto. */
export function SectionHeader({ title }: { title: string }) {
  const theme = useTheme();
  return (
    <Text style={[styles.text, theme.typography.label, { color: theme.colors.textMuted }]}>
      {title}
    </Text>
  );
}

const styles = StyleSheet.create({
  text: { marginBottom: 12 },
});
