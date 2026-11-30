import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { createStagingAuth, SupabaseRequestError, type StagingSession } from '../services/staging-auth.service';

const key = 'restoapp.supabase.refresh';
const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
let session: StagingSession | null = null;
let expiresAt = 0;
let refreshing: Promise<StagingSession | null> | undefined;

export function remoteAuth() {
  return createStagingAuth(process.env.EXPO_PUBLIC_SUPABASE_URL ?? '', process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '');
}

export async function saveRemoteSession(value: StagingSession) {
  if (Platform.OS !== 'web') await SecureStore.setItemAsync(key, value.refresh_token, options);
  session = value;
  expiresAt = Date.now() + value.expires_in * 1000;
  return value;
}

export function currentRemoteSession() {
  if (session && expiresAt > Date.now() + 60_000) return Promise.resolve(session);
  refreshing ??= (async () => {
    const token = session?.refresh_token ?? (Platform.OS === 'web' ? null : await SecureStore.getItemAsync(key, options));
    if (!token) return null;
    try {
      return await saveRemoteSession(await remoteAuth().refresh(token));
    } catch (error) {
      if (!(error instanceof SupabaseRequestError) || ![400, 401, 403].includes(error.status)) throw error;
      await clearRemoteSession();
      return null;
    }
  })().finally(() => { refreshing = undefined; });
  return refreshing;
}

export async function requireRemoteSession() {
  const active = await currentRemoteSession();
  if (!active) throw new Error('Please sign in again.');
  return active;
}

async function clearRemoteSession() {
  if (Platform.OS !== 'web') await SecureStore.deleteItemAsync(key, options);
  session = null;
  expiresAt = 0;
}

export async function signOutRemote() {
  if (refreshing) await refreshing.catch(() => null);
  const active = session;
  await clearRemoteSession();
  if (active) await remoteAuth().signOut(active);
}
