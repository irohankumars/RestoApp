import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_600SemiBold } from '@expo-google-fonts/dm-sans/600SemiBold';
import { Outfit_600SemiBold } from '@expo-google-fonts/outfit/600SemiBold';
import { useFonts } from 'expo-font';
import { Stack, type ErrorBoundaryProps } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { ErrorState, LoadingScreen, Screen } from '../src/components/ui';
import { safeErrorMessage } from '../src/lib/errors';
import { AuthProvider, useAuth } from '../src/lib/auth';
import { useWorkspaceSync } from '../src/features/operations/workspace-sync';
import { useNativePush } from '../src/features/operations/native-push';
import { permissions } from '../src/lib/workspace';
import { ThemeProvider, useTheme } from '../src/theme/theme';


function Routes() {
  useWorkspaceSync();
  useNativePush();
  const { colors, mode, ready } = useTheme();
  const auth = useAuth();
  const [fontsLoaded, fontError] = useFonts({ DMSans_400Regular, DMSans_600SemiBold, Outfit_600SemiBold });
  const membership = auth.workspace?.data?.membership;

  if (!ready || (!fontsLoaded && !fontError)) return <LoadingScreen />;
  if (auth.startupError) return <Screen>
    <ErrorState message={auth.startupError} retry={auth.retryStartup} />
  </Screen>;
  if (!auth.ready) return <LoadingScreen />;

  return <>
    <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Screen name="index" />
      <Stack.Protected guard={!auth.session} redirectTo="/">
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={!!auth.session && !!auth.workspace?.data && !auth.workspace.data.hasMembership}>
        <Stack.Screen name="setup" />
      </Stack.Protected>
      <Stack.Protected guard={!!membership && permissions[membership.role].manageRestaurant} redirectTo="/">
        <Stack.Screen name="(owner)" />
        <Stack.Screen name="floor-editor" options={{ gestureEnabled: false }} />
      </Stack.Protected>
      <Stack.Protected guard={!!membership} redirectTo="/">
        <Stack.Screen name="floor-table-details" options={{ presentation: 'fullScreenModal' }} />
        <Stack.Screen name="notifications" />
      </Stack.Protected>
      <Stack.Protected guard={membership?.role === 'server'} redirectTo="/">
        <Stack.Screen name="(server)" />
      </Stack.Protected>
    </Stack>
  </>;
}

export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return <ThemeProvider><Screen><ErrorState message={safeErrorMessage(error)} retry={() => void retry()} /></Screen></ThemeProvider>;
}

export default function RootLayout() {
  return <ThemeProvider><AuthProvider><Routes /></AuthProvider></ThemeProvider>;
}
