import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/ThemeProvider';

interface OutfitRouteHeaderProps {
  eyebrow: string;
  title: string;
  subtitle: string;
}

/** Header compatto per le viste operative secondarie, fuori dalla navigazione primaria. */
export function OutfitRouteHeader({ eyebrow, title, subtitle }: OutfitRouteHeaderProps) {
  const router = useRouter();
  const theme = useTheme();

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  return (
    <View style={[styles.root, { borderBottomColor: theme.colors.line }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Torna indietro"
        onPress={goBack}
        style={({ pressed }) => [
          styles.back,
          {
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.line,
            opacity: pressed ? 0.64 : 1,
          },
        ]}
      >
        <Ionicons name="arrow-back" size={19} color={theme.colors.text} />
      </Pressable>

      <View style={styles.copy}>
        <Text style={[styles.eyebrow, { color: theme.colors.accent }]}>{eyebrow}</Text>
        <Text numberOfLines={1} style={[styles.title, { color: theme.colors.text }]}>
          {title}
        </Text>
        <Text numberOfLines={1} style={[styles.subtitle, { color: theme.colors.textMuted }]}>
          {subtitle}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  back: {
    width: 44,
    height: 44,
    borderWidth: 1,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { flex: 1, minWidth: 0 },
  eyebrow: {
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 1.25,
    textTransform: 'uppercase',
    marginBottom: 1,
  },
  title: { fontSize: 21, fontWeight: '800', letterSpacing: -0.5 },
  subtitle: { fontSize: 10, marginTop: 1 },
});
