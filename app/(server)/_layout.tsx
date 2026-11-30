import { Stack } from 'expo-router';

import { useTabOptions } from '../../src/components/mobileTabs';

export const unstable_settings = { anchor: '(tabs)' };

export default function ServerLayout() {
  const options = useTabOptions();
  return <Stack screenOptions={{
    headerShadowVisible: options.headerShadowVisible,
    headerStyle: options.headerStyle,
    headerTitleStyle: options.headerTitleStyle,
    headerTintColor: options.headerTintColor,
    contentStyle: options.sceneStyle,
  }}>
    <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
    <Stack.Screen name="server-service" options={{ title: 'Table service' }} />
    <Stack.Screen name="server-order" options={{ title: 'Order details' }} />
  </Stack>;
}
