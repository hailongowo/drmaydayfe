import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { AuthError } from '../auth/issues.ts';

export async function notificationPermission(request = false) {
  if (Platform.OS === 'android' && request) {
    await Promise.all([
      Notifications.setNotificationChannelAsync('drmayday', {
        name: 'DrMayDay', importance: Notifications.AndroidImportance.DEFAULT, sound: 'default',
      }),
      Notifications.setNotificationChannelAsync('drmayday-silent', {
        name: 'DrMayDay (silent)', importance: Notifications.AndroidImportance.LOW, sound: null,
      }),
    ]);
  }
  const result = request ? await Notifications.requestPermissionsAsync() : await Notifications.getPermissionsAsync();
  if (result.granted || result.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL) return 'granted';
  return result.status === 'denied' ? 'denied' : 'undecided';
}

export async function nativePushToken(devicePushToken?: Notifications.DevicePushToken) {
  const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
  if (!projectId) throw new AuthError('validation', 400, '9101');
  const result = await Notifications.getExpoPushTokenAsync({ projectId, devicePushToken });
  return result.data;
}

export function subscribeToPush(received: (data: unknown) => void, opened: (data: unknown) => void,
  rotated: (token: Notifications.DevicePushToken) => void) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: false, shouldShowList: false, shouldPlaySound: false, shouldSetBadge: false,
    }),
  });
  const receive = Notifications.addNotificationReceivedListener(event => received(event.request.content.data));
  const respond = (response: Notifications.NotificationResponse) => {
    opened(response.notification.request.content.data);
    Notifications.clearLastNotificationResponse();
  };
  const response = Notifications.addNotificationResponseReceivedListener(respond);
  const token = Notifications.addPushTokenListener(rotated);
  const last = Notifications.getLastNotificationResponse();
  if (last) respond(last);
  return () => {
    receive.remove();
    response.remove();
    token.remove();
    Notifications.setNotificationHandler(null);
  };
}
