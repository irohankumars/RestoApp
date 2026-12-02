import { Stack } from 'expo-router';

import { useTabOptions } from '../../src/components/mobileTabs';

export const unstable_settings = { anchor: '(tabs)' };

export default function OwnerLayout() {
  const options = useTabOptions();
  return <Stack screenOptions={{
    headerShadowVisible: options.headerShadowVisible,
    headerStyle: options.headerStyle,
    headerTitleStyle: options.headerTitleStyle,
    headerTintColor: options.headerTintColor,
    contentStyle: options.sceneStyle,
  }}>
    <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
    <Stack.Screen name="employees" options={{ title: 'Employees' }} />
    <Stack.Screen name="restaurant-settings" options={{ title: 'Restaurant Settings' }} />
    <Stack.Screen name="modules/[module]" options={{ title: 'Restaurant tools' }} />
    <Stack.Screen name="owner-service" options={{ title: 'Table service' }} />
    <Stack.Screen name="owner-order" options={{ title: 'Order details' }} />
    <Stack.Screen name="qr-menu" options={{ title: 'QR Menu' }} />
    <Stack.Screen name="local-menu" options={{ title: 'Customer preview' }} />
    <Stack.Screen name="offers" options={{ title: 'Offers & Promotions' }} />
    <Stack.Screen name="reports" options={{ title: 'Reports' }} />
  </Stack>;
}
