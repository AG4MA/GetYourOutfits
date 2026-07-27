import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme/ThemeProvider';

type IoniconName = keyof typeof Ionicons.glyphMap;

const ICONS: Record<string, { active: IoniconName; idle: IoniconName }> = {
  index: { active: 'home', idle: 'home-outline' },
  wardrobe: { active: 'grid', idle: 'grid-outline' },
  avatar: { active: 'person', idle: 'person-outline' },
  outfits: { active: 'shirt', idle: 'shirt-outline' },
  agenda: { active: 'calendar-clear', idle: 'calendar-clear-outline' },
};

export default function TabsLayout() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarAllowFontScaling: false,
        tabBarActiveTintColor: theme.colors.accent,
        tabBarInactiveTintColor: theme.colors.textSubtle,
        tabBarActiveBackgroundColor: theme.colors.accentSoft,
        tabBarStyle: {
          height: 66 + insets.bottom,
          paddingTop: 7,
          paddingBottom: Math.max(insets.bottom, 7),
          paddingHorizontal: 10,
          backgroundColor: theme.colors.surfaceRaised,
          borderTopWidth: 0,
          shadowColor: theme.colors.shadow,
          shadowOpacity: theme.isDark ? 0.28 : 0.08,
          shadowRadius: 18,
          shadowOffset: { width: 0, height: -5 },
          elevation: 12,
        },
        tabBarItemStyle: { borderRadius: 18, marginHorizontal: 3, overflow: 'hidden' },
        tabBarLabelStyle: { fontSize: 10, fontWeight: '700', marginTop: 1 },
        tabBarIconStyle: { marginTop: 1 },
        tabBarIcon: ({ color, focused }) => (
          <Ionicons
            name={
              focused
                ? (ICONS[route.name]?.active ?? 'ellipse')
                : (ICONS[route.name]?.idle ?? 'ellipse-outline')
            }
            size={21}
            color={color}
          />
        ),
      })}
    >
      <Tabs.Screen name="index" options={{ title: 'Studio' }} />
      <Tabs.Screen name="wardrobe" options={{ title: 'Armadio' }} />
      <Tabs.Screen name="avatar" options={{ title: 'Avatar' }} />
      <Tabs.Screen name="outfits" options={{ title: 'Look' }} />
      <Tabs.Screen name="agenda" options={{ title: 'Agenda' }} />
    </Tabs>
  );
}
