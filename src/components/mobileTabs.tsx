import { Tabs } from 'expo-router';
import * as Haptics from 'expo-haptics';
import type { LucideIcon } from 'lucide-react-native';
import { Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fonts, useTheme } from '../theme/theme';

export function useTabOptions() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return {
    headerShown: true,
    headerShadowVisible: false,
    headerStyle: { backgroundColor: colors.background },
    headerTitleStyle: { fontFamily: fonts.heading, color: colors.text, fontSize: 21 },
    headerTintColor: colors.text,
    sceneStyle: { backgroundColor: colors.background },
    tabBarHideOnKeyboard: true,
    tabBarActiveTintColor: colors.accent,
    tabBarInactiveTintColor: colors.muted,
    tabBarLabelStyle: { fontFamily: fonts.label, fontSize: 10 },
    tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border, height: 57 + insets.bottom },
  } satisfies NonNullable<React.ComponentProps<typeof Tabs>['screenOptions']>;
}

export function tabIcon(Icon: LucideIcon) {
  return function RenderTabIcon({ focused }: { focused: boolean }) {
    return <TabIcon icon={Icon} focused={focused} />;
  };
}

function TabIcon({ icon: Icon, focused }: { icon: LucideIcon; focused: boolean }) {
  const { colors } = useTheme();
  return <View style={[styles.icon, focused && { backgroundColor: colors.surface }]}>
    <Icon color={focused ? colors.accent : colors.muted} size={20} strokeWidth={focused ? 2.3 : 1.7} />
  </View>;
}

export function tabFeedback() {
  const feedback = Platform.OS === 'android'
    ? Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Segment_Tick)
    : Haptics.selectionAsync();
  void feedback.catch(() => {});
}

const styles = StyleSheet.create({
  icon: { width: 44, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});




