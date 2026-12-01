import Constants, { ExecutionEnvironment } from 'expo-constants';
import { AppState, Platform } from 'react-native';
import { useEffect } from 'react';
import { useRouter } from 'expo-router';
import { useAuth } from '../../lib/auth';
import { pushIsRegistered, registerPush, removePush } from './push-registration';

export function supportsNativePush() {
  return Platform.OS !== 'web' && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;
}

export async function enableNativePush(restaurant: string, prompt = true) {
  if (!supportsNativePush()) throw new Error('Remote push requires a native RestoApp build.');
  const notifications = await import('expo-notifications');
  if (Platform.OS === 'android') {
    await notifications.setNotificationChannelAsync('service', { name: 'Restaurant service', importance: notifications.AndroidImportance.DEFAULT });
  }
  const status = prompt ? await notifications.requestPermissionsAsync() : await notifications.getPermissionsAsync();
  if (!status.granted) {
    if (!prompt) { await removePush(restaurant); return; }
    throw new Error('Allow notifications in device settings to enable push.');
  }
  const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
  if (typeof projectId !== 'string') throw new Error('The EAS project ID is missing.');
  const { data } = await notifications.getExpoPushTokenAsync({ projectId });
  await registerPush(restaurant, data, prompt);
}

export function useNativePush() {
  const router = useRouter();
  const { session, workspace } = useAuth();
  const restaurant = workspace?.data?.membership?.restaurant.id;
  const recipient = session?.userId;
  useEffect(() => {
    if (!supportsNativePush() || !restaurant || !recipient) return;
    let active = true;
    let cleanup: (() => void) | undefined;
    void import('expo-notifications').then(async (notifications) => {
      if (!active) return;
      let refreshing = false;
      const refresh = () => {
        if (!active || refreshing) return;
        refreshing = true;
        void pushIsRegistered().then((enabled) =>
          active && enabled ? enableNativePush(restaurant, false) : undefined)
          .catch(() => {}).finally(() => { refreshing = false; });
      };
      const handle = (response: import('expo-notifications').NotificationResponse) => {
        if (!active) return;
        const id: unknown = response.notification.request.content.data?.notificationId;
        if (typeof id !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return;
        notifications.clearLastNotificationResponse();
        router.push({ pathname: '/notifications', params: { notification: id } });
      };
      const rotate = notifications.addPushTokenListener(refresh);
      const taps = notifications.addNotificationResponseReceivedListener(handle);
      const foreground = AppState.addEventListener('change', (state) => { if (state === 'active') refresh(); });
      cleanup = () => { rotate.remove(); taps.remove(); foreground.remove(); };
      const last = notifications.getLastNotificationResponse();
      if (last) handle(last);
      refresh();
    }).catch(() => {});
    return () => { active = false; cleanup?.(); };
  }, [restaurant, recipient, router]);
}
