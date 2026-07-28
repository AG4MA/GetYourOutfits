import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/ThemeProvider';

interface ScreenProps {
  children: ReactNode;
  title?: string;
  subtitle?: string;
}

/** Contenitore di schermata con safe-area e intestazione coerente. */
export function Screen({ children, title, subtitle }: ScreenProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.root,
        { backgroundColor: theme.colors.bg, paddingTop: insets.top },
      ]}
    >
      {title ? (
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <View style={[styles.brandMark, { backgroundColor: theme.colors.accent }]}>
              <View style={[styles.brandMarkCore, { backgroundColor: theme.colors.bg }]} />
            </View>
            <Text style={[styles.eyebrow, { color: theme.colors.textMuted }]}>GET YOUR OUTFIT</Text>
          </View>
          <Text style={[styles.title, theme.typography.display, { color: theme.colors.text }]}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={[styles.subtitle, { color: theme.colors.textMuted }]}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 14 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  brandMark: {
    width: 18,
    height: 18,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '9deg' }],
  },
  brandMarkCore: { width: 6, height: 6, borderRadius: 2 },
  eyebrow: { fontSize: 9, fontWeight: '800', letterSpacing: 1.7 },
  title: { maxWidth: 340 },
  subtitle: { fontSize: 13, lineHeight: 19, marginTop: 5, maxWidth: 340 },
});
