import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';

import { useTheme } from '@/theme/ThemeProvider';

type IoniconName = keyof typeof Ionicons.glyphMap;

const ICONS: Record<string, IoniconName> = {
  index: 'file-tray-stacked-outline',
  avatar: 'person-outline',
  outfits: 'shirt-outline',
  agenda: 'calendar-outline',
};

export default function TabsLayout() {
  const theme = useTheme();

  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: theme.colors.accent,
        tabBarInactiveTintColor: theme.colors.textMuted,
        tabBarStyle: {
          backgroundColor: theme.colors.surface,
          borderTopColor: theme.colors.line,
          minHeight: 62,
          paddingTop: 6,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600', paddingBottom: 4 },
        tabBarIcon: ({ color, size }) => (
          <Ionicons
            name={ICONS[route.name] ?? 'ellipse-outline'}
            size={size}
            color={color}
          />
        ),
      })}
    >
      <Tabs.Screen name="index" options={{ title: 'Armadio' }} />
      <Tabs.Screen name="avatar" options={{ title: 'Avatar' }} />
      <Tabs.Screen name="outfits" options={{ title: 'Outfit' }} />
      <Tabs.Screen name="agenda" options={{ title: 'Agenda' }} />
    </Tabs>
  );
}
