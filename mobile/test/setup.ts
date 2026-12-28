import mockSafeAreaContext from 'react-native-safe-area-context/jest/mock';

jest.mock('react-native-safe-area-context', () => mockSafeAreaContext);
jest.mock('expo-network', () => ({ __esModule: true, useNetworkState: () => ({ isConnected: true }) }));
jest.mock('expo-notifications', () => ({
  __esModule: true,
  SchedulableTriggerInputTypes: { DAILY: 'daily', DATE: 'date' },
  AndroidImportance: { DEFAULT: 3, HIGH: 4 },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
  requestPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
  scheduleNotificationAsync: jest.fn(async () => 'mock-notif-id'),
  cancelScheduledNotificationAsync: jest.fn(async () => { }),
  cancelAllScheduledNotificationsAsync: jest.fn(async () => { }),
  getLastNotificationResponseAsync: jest.fn(async () => null),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
}));
jest.mock('expo-location', () => ({
  __esModule: true,
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
  requestForegroundPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
  getCurrentPositionAsync: jest.fn(async () => ({ coords: { latitude: 21.0285, longitude: 105.8542 } })),
}));
jest.mock('expo-haptics', () => ({
  __esModule: true,
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
  selectionAsync: jest.fn(async () => { }),
  impactAsync: jest.fn(async () => { }),
  notificationAsync: jest.fn(async () => { }),
}));
jest.mock('expo-blur', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    BlurView: View,
  };
});
jest.mock('expo-glass-effect', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return {
    __esModule: true,
    GlassView: View,
    GlassContainer: View,
    isLiquidGlassAvailable: () => false,
    isGlassEffectAPIAvailable: () => false,
  };
});
jest.mock('react-native-gesture-handler', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const makeGesture = () => {
    const g: Record<string, unknown> = {};
    for (const method of [
      'enabled', 'hitSlop', 'manualActivation', 'activeOffsetX', 'activeOffsetY', 'failOffsetX', 'failOffsetY',
      'onTouchesDown', 'onTouchesMove', 'onTouchesUp', 'onTouchesCancelled',
      'onBegin', 'onStart', 'onUpdate', 'onEnd', 'onFinalize',
    ]) {
      g[method] = () => g;
    }
    return g;
  };
  return {
    __esModule: true,
    GestureHandlerRootView: View,
    GestureDetector: ({ children }: { children?: unknown }) => children,
    Gesture: {
      Pan: makeGesture,
      Native: makeGesture,
      Simultaneous: (...gestures: unknown[]) => gestures,
    },
  };
});
jest.mock('react-native-worklets', () => ({
  __esModule: true,
  scheduleOnRN: (fn: (...args: unknown[]) => unknown, ...args: unknown[]) => fn(...args),
}));
jest.mock('react-native-reanimated', () => require('./reanimatedMock'));
