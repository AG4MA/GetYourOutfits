import { StyleSheet, Text, View, useColorScheme } from 'react-native';

export default function Home() {
  const dark = useColorScheme() === 'dark';
  const c = dark
    ? { bg: '#131419', ink: '#EEEEF3', muted: '#9A9CAC', accent: '#7C8BFF' }
    : { bg: '#F2F1EC', ink: '#1C1D26', muted: '#6A6B78', accent: '#2742E3' };

  return (
    <View style={[styles.container, { backgroundColor: c.bg }]}>
      <Text style={[styles.logo, { color: c.ink }]}>
        GetYour<Text style={{ color: c.accent }}>Outfit</Text>
      </Text>
      <Text style={[styles.subtitle, { color: c.muted }]}>
        Preview attiva — la pipeline funziona 🎉
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  logo: { fontSize: 32, fontWeight: '800', letterSpacing: -0.5 },
  subtitle: { fontSize: 14 },
});
