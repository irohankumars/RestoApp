import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/theme';

import { FloorScreen } from '../management/FloorScreen';
import { RestaurantPlanEditor } from '../openplan3d/RestaurantPlanEditor';
import { LiveFloorScreen } from './LiveFloorScreen';

export function OwnerFloorScreen() {
  const [mode, setMode] = useState<'live' | 'manage'>('live');
  const { add, edit } = useLocalSearchParams<{ add?: string; edit?: string }>();
  const router = useRouter();
  if (mode === 'manage' || add || edit) return <FloorScreen onExit={() => {
    if (add || edit) router.setParams({ add: '', edit: '' });
    setMode('live');
  }} />;
  return <LiveFloorScreen role="owner" design={() => router.push('/floor-editor')} manage={() => setMode('manage')} />;
}

export function OwnerDesign() {
  const router = useRouter();
  const leave = () => router.canGoBack() ? router.back() : router.replace('/floor-plan');
  const { colors } = useTheme();
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
    <RestaurantPlanEditor leave={leave} />
  </SafeAreaView>;
}

export function ServerFloorScreen() {
  return <LiveFloorScreen role="server" />;
}

