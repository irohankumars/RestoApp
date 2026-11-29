import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { floorPlanService } from '../../services/floor-plan.service';
import { FloorScreen } from '../management/FloorScreen';
import { useLocalData } from '../management/data';
import { LoadState } from '../management/ui';
import { DesignScreen } from './DesignScreen';
import { LiveFloorScreen } from './LiveFloorScreen';

export function OwnerFloorScreen() {
  const [mode, setMode] = useState<'live' | 'design' | 'manage'>('live');
  const { add, edit } = useLocalSearchParams<{ add?: string; edit?: string }>();
  if (mode === 'manage' || add || edit) return <FloorScreen onExit={() => setMode('live')} />;
  if (mode === 'design') return <OwnerDesign leave={() => setMode('live')} />;
  return <LiveFloorScreen role="owner" design={() => setMode('design')} manage={() => setMode('manage')} />;
}

function OwnerDesign({ leave }: { leave: () => void }) {
  const { data, error, reload } = useLocalData(floorPlanService.sections);
  return data ? <DesignScreen sections={data} leave={leave} /> : <LoadState error={error} retry={reload} />;
}

export function ServerFloorScreen() {
  return <LiveFloorScreen role="server" />;
}

