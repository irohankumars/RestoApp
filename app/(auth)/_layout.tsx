import { Stack } from 'expo-router';

import { useTheme } from '../../src/theme/theme';

export const unstable_settings = { initialRouteName: 'welcome' };

export default function AuthLayout() {
  const { colors } = useTheme();
  return <Stack screenOptions={{
    title: '', headerBackButtonDisplayMode: 'minimal', headerShadowVisible: false,
    headerStyle: { backgroundColor: colors.background }, headerTintColor: colors.text,
    contentStyle: { backgroundColor: colors.background },
  }}>
    <Stack.Screen name="welcome" options={{ headerShown: false }} />
  </Stack>;
}

