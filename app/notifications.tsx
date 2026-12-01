import { useCallback } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { z } from 'zod';
import { Button, Copy, Heading, Panel, Screen } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { requireRemoteSession } from '../src/lib/remote-session';
import { LoadState, Toggle } from '../src/features/management/ui';
import { useLocalData } from '../src/features/management/data';
import { useAction } from '../src/features/forms';
import { enableNativePush, supportsNativePush } from '../src/features/operations/native-push';
import { pushIsRegistered, removePush } from '../src/features/operations/push-registration';

const rows = z.array(z.object({
  id: z.uuid(), title: z.string(), message: z.string(), table_id: z.uuid(), read_at: z.string().nullable(),
}));
const categories = {
  ready: 'Food Ready', cancelled: 'Cancellations', extended: 'Extended service',
  delayed: 'Delayed preparation', attention: 'Ready food awaiting service',
};

async function preferences(restaurant: string, recipient: string, disabled?: string[]) {
  const session = await requireRemoteSession();
  const url = new URL(disabled ? '/rest/v1/rpc/save_service_notification_preferences' :
    '/rest/v1/service_notification_preferences', process.env.EXPO_PUBLIC_SUPABASE_URL);
  if (!disabled) {
    url.searchParams.set('restaurant_id', 'eq.' + restaurant);
    url.searchParams.set('recipient', 'eq.' + recipient);
  }
  const response = await fetch(url.toString(), {
    method: disabled ? 'POST' : 'GET',
    headers: {
      apikey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
      Authorization: 'Bearer ' + session.access_token,
      'Content-Type': 'application/json',
    },
    body: disabled ? JSON.stringify({ r: restaurant, disabled }) : undefined,
  });
  if (!response.ok) throw new Error('Could not access notification preferences.');
  return disabled ?? z.array(z.object({ disabled_categories: z.array(z.string()) }))
    .parse(await response.json())[0]?.disabled_categories ?? [];
}

async function request(restaurant: string, id?: string) {
  const session = await requireRemoteSession();
  const url = new URL('/rest/v1/service_notifications', process.env.EXPO_PUBLIC_SUPABASE_URL);
  url.searchParams.set('restaurant_id', 'eq.' + restaurant);
  if (id !== undefined) {
    url.searchParams.set('read_at', 'is.null');
    if (id) url.searchParams.set('id', 'eq.' + id);
  } else url.searchParams.set('order', 'created_at.desc');
  const result = await fetch(url.toString(), {
    method: id === undefined ? 'GET' : 'PATCH',
    headers: {
      apikey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
      Authorization: 'Bearer ' + session.access_token,
      'Content-Type': 'application/json',
    },
    body: id === undefined ? undefined : JSON.stringify({ read_at: new Date().toISOString() }),
  });
  if (!result.ok) throw new Error('Could not access notifications.');
  if (id === undefined) return rows.parse(await result.json());
  return [];
}

export default function Notifications() {
  const router = useRouter();
  const { notification } = useLocalSearchParams<{ notification?: string }>();
  const auth = useAuth();
  const restaurant = auth.workspace?.data?.membership?.restaurant.id;
  const recipient = auth.session?.userId;
  const action = useAction();
  const load = useCallback(() => restaurant ? request(restaurant) : Promise.resolve([]), [restaurant]);
  const { data, error, reload } = useLocalData(load);
  const loadPreferences = useCallback(() => restaurant && recipient
    ? preferences(restaurant, recipient) : Promise.resolve([]), [restaurant, recipient]);
  const preferenceData = useLocalData(loadPreferences);
  const push = useLocalData(pushIsRegistered);
  const unread = data?.filter((row) => !row.read_at).length ?? 0;
  function mark(id: string, table?: string) {
    if (!restaurant) return;
    void action.run(async () => {
      await request(restaurant, id);
      reload();
      if (table) router.push({ pathname: '/floor-table-details', params: { table } });
    });
  }
  return <Screen>
    <Heading title="Notifications" description={unread + ' unread'} />
    <Button title="Back" variant="quiet" onPress={() => router.back()} />
    {!data && <LoadState error={error} retry={reload} />}
    {!!action.error && <Copy kind="error">{action.error}</Copy>}
    {unread > 0 && <Button title="Mark all as read" disabled={action.busy} onPress={() => mark('')} />}
    {data?.length === 0 && <Copy kind="muted">No notifications yet.</Copy>}
    {notification && data && !data.some((row) => row.id === notification) && <Copy kind="muted">This alert is unavailable for this account.</Copy>}
    {data?.map((row) => <Panel key={row.id}>
      {notification === row.id && <Copy kind="label">Opened from push notification</Copy>}
      <Copy kind="heading">{row.title}</Copy>
      <Copy>{row.message}</Copy>
      <Copy kind="muted">{row.read_at ? 'Read' : 'Unread'}</Copy>
      {!row.read_at && <Button title="Mark as read" variant="quiet" disabled={action.busy} onPress={() => mark(row.id)} />}
      <Button title="Open table" variant="secondary" disabled={action.busy} onPress={() => mark(row.id, row.table_id)} />
    </Panel>)}
    <Panel>
      <Copy kind="heading">Alert preferences</Copy>
      {supportsNativePush() && push.data !== undefined && <Toggle label="Push notifications" value={push.data}
        disabled={action.busy} onChange={(enabled) => {
          if (!restaurant) return;
          void action.run(async () => {
            if (enabled) await enableNativePush(restaurant);
            else await removePush(restaurant);
            push.reload();
          });
        }} />}
      {!preferenceData.data && <LoadState error={preferenceData.error} retry={preferenceData.reload} />}
      {preferenceData.data && Object.entries(categories).map(([key, label]) => {
        const disabled = preferenceData.data ?? [];
        return <Toggle key={key} label={label} value={!disabled.includes(key)} disabled={action.busy}
          onChange={(enabled) => {
            if (!restaurant || !recipient) return;
            void action.run(async () => {
              await preferences(restaurant, recipient, enabled ? disabled.filter((category) => category !== key) : [...disabled, key]);
              preferenceData.reload();
            });
          }} />;
      })}
    </Panel>
  </Screen>;
}
