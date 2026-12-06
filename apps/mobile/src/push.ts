import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { registerPushToken } from './api';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowAlert: true, shouldPlaySound: true, shouldSetBadge: false }),
});

/**
 * Asks permission and sends the Expo push token to the CMS so super admins can message this device.
 * Needs a real device. Returns the token, or null when it is not possible (simulator, permission denied, no project id).
 * Set EXPO_PUBLIC_EAS_PROJECT_ID (or extra.eas.projectId in app.json) to your Expo project id.
 */
export async function registerForPush(lang?: string): Promise<string | null> {
  try {
    if (!Device.isDevice) return null;
    if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('default', { name: 'Default', importance: Notifications.AndroidImportance.DEFAULT });
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return null;
    const projectId = (Constants.expoConfig?.extra as any)?.eas?.projectId ?? process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
    if (!projectId) return null;
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    await registerPushToken(data, Platform.OS, lang);
    return data;
  } catch {
    return null; // push is optional: the app works without it
  }
}

/** Calls back with the screen key a tapped notification wants to open (also for the notification that launched the app). */
export function onNotificationOpen(open: (screenKey: string) => void): () => void {
  const handle = (r: Notifications.NotificationResponse | null) => {
    const key = (r?.notification.request.content.data as any)?.screenKey;
    if (typeof key === 'string' && key) open(key);
  };
  Notifications.getLastNotificationResponseAsync().then(handle).catch(() => undefined);
  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  return () => sub.remove();
}
