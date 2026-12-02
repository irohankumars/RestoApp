import { RealtimeClient } from '@supabase/realtime-js';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '../../lib/auth';
import { safeErrorMessage } from '../../lib/errors';
import { requireRemoteSession } from '../../lib/remote-session';
import { refreshManagement } from '../management/data';

export function useWorkspaceSync() {
  const { session, workspace } = useAuth();
  const restaurant = workspace?.data?.membership?.restaurant.id;
  const recipient = session?.userId;
  useEffect(() => {
    const origin = process.env.EXPO_PUBLIC_SUPABASE_URL;
    const apikey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!restaurant || !recipient || !origin || !apikey) return;
    let active = true;
    let connected = false;
    let pending: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      if (!active || pending) return;
      pending = setTimeout(() => { pending = undefined; refreshManagement(); }, 150);
    };
    const client = new RealtimeClient(origin.replace(/^http/, 'ws').replace(/\/$/, '') + '/realtime/v1', {
      params: { apikey },
      accessToken: async () => {
        const current = await requireRemoteSession();
        return active && current.user.id === recipient ? current.access_token : null;
      },
    });
    const channel = client.channel('workspace:' + restaurant + ':' + recipient)
      .on('postgres_changes', { schema: 'public', table: 'restaurant_floor_signals', event: '*', filter: 'restaurant_id=eq.' + restaurant }, refresh)
      .on('postgres_changes', { schema: 'public', table: 'restaurant_floor_documents', event: 'INSERT', filter: 'restaurant_id=eq.' + restaurant },
        (change) => { if (change.new.status === 'published') refresh(); })
      .on('postgres_changes', { schema: 'public', table: 'service_notifications', event: '*', filter: 'recipient=eq.' + recipient }, refresh);
    void client.setAuth().catch((error: unknown) => { safeErrorMessage(error, 'load'); }).then(() => {
      if (active) channel.subscribe((status) => {
        connected = status === 'SUBSCRIBED';
        if (connected) refresh();
      });
    });
    const foreground = AppState.addEventListener('change', (state) => { if (state === 'active') refresh(); });
    const fallback = setInterval(() => {
      if (!connected && AppState.currentState === 'active') refresh();
    }, 30_000);
    return () => {
      active = false;
      foreground.remove();
      clearInterval(fallback);
      clearTimeout(pending);
      client.disconnect();
      void client.removeChannel(channel);
    };
  }, [restaurant, recipient]);
}
