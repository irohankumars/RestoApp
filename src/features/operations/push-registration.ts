import { randomUUID } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { requireRemoteSession } from '../../lib/remote-session';

const key = 'restoapp.push.device';
let operations: Promise<unknown> = Promise.resolve();

function serialize(action: () => Promise<void>) {
  const next = operations.catch(() => {}).then(action);
  operations = next;
  return next;
}

async function update(restaurant: string, device: string, token: string | null) {
  const session = await requireRemoteSession();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  const result = await fetch(process.env.EXPO_PUBLIC_SUPABASE_URL + '/rest/v1/rpc/set_service_push_device', {
    method: 'POST',
    headers: {
      apikey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
      Authorization: 'Bearer ' + session.access_token,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ r: restaurant, device, expo_token: token }),
    signal: controller.signal,
  }).finally(() => clearTimeout(timer));
  if (!result.ok) throw new Error('Could not update push registration.');
}

export function registerPush(restaurant: string, token: string, prompt = false) {
  return serialize(async () => {
    if (!prompt && !await pushIsRegistered()) return;
    const device = await SecureStore.getItemAsync(key) ?? randomUUID();
    await SecureStore.setItemAsync(key, device);
    await update(restaurant, device, token);
    if (prompt) await SecureStore.setItemAsync(key + '.enabled', '1');
  });
}

export function removePush(restaurant: string) {
  return serialize(async () => {
    if (!await SecureStore.isAvailableAsync()) return;
    const device = await SecureStore.getItemAsync(key);
    if (device) await update(restaurant, device, null);
    await SecureStore.deleteItemAsync(key + '.enabled');
  });
}

export async function pushIsRegistered() {
  if (!await SecureStore.isAvailableAsync()) return false;
  return !!await SecureStore.getItemAsync(key + '.enabled');
}
