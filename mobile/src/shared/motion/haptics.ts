import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const supported = Platform.OS === 'ios' || Platform.OS === 'android';

function safeRun(task: () => Promise<void>) {
  if (!supported) return;
  try {
    void task().catch(() => {
      // Ignore hardware/simulator haptics unavailability.
    });
  } catch {
    // Ignore synchronous mock/platform errors.
  }
}

/**
 * Multimodal haptic feedback aligned with Apple's Audio-Haptic principles:
 * fire on the exact causal frame, and reserve haptics for meaningful moments.
 */
export const haptics = {
  selection() {
    safeRun(() => Haptics.selectionAsync());
  },
  impact(style: 'light' | 'medium' | 'heavy' = 'medium') {
    const map = {
      light: Haptics.ImpactFeedbackStyle.Light,
      medium: Haptics.ImpactFeedbackStyle.Medium,
      heavy: Haptics.ImpactFeedbackStyle.Heavy,
    } as const;
    safeRun(() => Haptics.impactAsync(map[style]));
  },
  notification(type: 'success' | 'warning' | 'error') {
    const map = {
      success: Haptics.NotificationFeedbackType.Success,
      warning: Haptics.NotificationFeedbackType.Warning,
      error: Haptics.NotificationFeedbackType.Error,
    } as const;
    safeRun(() => Haptics.notificationAsync(map[type]));
  },
} as const;
