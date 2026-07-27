import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { StyleSheet, View } from 'react-native';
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

function TabIcon({
  color,
  focused,
  active,
  idle,
}: {
  color: string;
  focused: boolean;
  active: IoniconName;
  idle: IoniconName;
}) {
  return (
    <View style={styles.iconFrame}>
      <View
        style={[
          styles.activeMarker,
          { backgroundColor: focused ? color : 'transparent' },
        ]}
      />
      <Ionicons name={focused ? active : idle} size={20} color={color} />
    </View>
  );
}

export default function TabsLayout() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      backBehavior="history"
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarAllowFontScaling: true,
        tabBarActiveTintColor: theme.colors.accent,
        tabBarInactiveTintColor: theme.colors.textSubtle,
        tabBarActiveBackgroundColor: 'transparent',
        tabBarStyle: {
          height: 60 + insets.bottom,
          paddingTop: 6,
          paddingBottom: Math.max(insets.bottom, 6),
          paddingHorizontal: 4,
          backgroundColor: theme.colors.surfaceRaised,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: theme.colors.line,
          shadowColor: theme.colors.shadow,
          shadowOpacity: theme.isDark ? 0.24 : 0.05,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: -4 },
          elevation: 8,
        },
        tabBarItemStyle: { minHeight: 48, paddingVertical: 2 },
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: '700',
          letterSpacing: 0.1,
          marginTop: -1,
        },
        tabBarIconStyle: { marginTop: 0 },
        tabBarIcon: ({ color, focused }) => {
          const icons = ICONS[route.name] ?? { active: 'ellipse', idle: 'ellipse-outline' };
          return <TabIcon color={color} focused={focused} active={icons.active} idle={icons.idle} />;
        },
      })}
    >
      <Tabs.Screen name="index" options={{ title: 'Studio' }} />
      <Tabs.Screen name="wardrobe" options={{ title: 'Armadio' }} />
      <Tabs.Screen name="avatar" options={{ title: 'Avatar' }} />
      <Tabs.Screen name="outfits" options={{ title: 'Look', href: null }} />
      <Tabs.Screen name="agenda" options={{ title: 'Agenda', href: null }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  iconFrame: {
    width: 32,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeMarker: {
    position: 'absolute',
    top: -7,
    width: 20,
    height: 2,
    borderRadius: 999,
  },
});
