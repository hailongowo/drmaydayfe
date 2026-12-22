import { Animated, Keyboard, PanResponder, type PanResponderInstance } from 'react-native';

export type SpringConfig = {
  stiffness: number;
  damping: number;
  mass: number;
  overshootClamping?: boolean;
};

/**
 * Converts Apple's designer-friendly (dampingRatio, response) parameters
 * into React Native Animated.spring (stiffness, damping, mass) physics.
 */
export function appleSpring(
  dampingRatio: number,
  response: number,
  options?: { overshootClamping?: boolean },
): SpringConfig {
  const safeResponse = Math.max(0.05, response);
  const omega = (2 * Math.PI) / safeResponse;
  return {
    stiffness: Math.round(omega * omega),
    damping: Math.round(2 * dampingRatio * omega * 10) / 10,
    mass: 1,
    ...(options?.overshootClamping ? { overshootClamping: true } : null),
  };
}

/**
 * Shared spring presets aligned with Apple's Fluid Interfaces guidelines:
 * - Default UI transitions are critically damped (dampingRatio = 1.0, no overshoot).
 * - Momentum/flick interactions allow subtle physical settle (dampingRatio ~ 0.85).
 */
export const SPRINGS = {
  /** Instant tactile press-in / release feedback (no bounce). */
  press: appleSpring(1.0, 0.2, { overshootClamping: true }),
  /** Default critically damped UI motion (tabs, segments, cards, panels). */
  ui: appleSpring(1.0, 0.34, { overshootClamping: true }),
  /** Modal / dialog scale and fade settle (graceful, non-distracting). */
  dialog: appleSpring(1.0, 0.28, { overshootClamping: true }),
  /** Bottom sheet presentation & snap-back (subtle momentum settle). */
  sheet: appleSpring(0.86, 0.32),
  /** Gesture release / flick with carried velocity. */
  momentum: appleSpring(0.84, 0.34),
} as const;

/**
 * Projects a gesture's resting distance from its release velocity (px/s),
 * using Apple's exponential-decay deceleration model (Designing Fluid Interfaces).
 */
export function projectMomentum(velocityPxPerSec: number, decelerationRate = 0.992): number {
  return (velocityPxPerSec / 1000) * decelerationRate / (1 - decelerationRate);
}

/**
 * Progressive soft-boundary resistance when dragging past an edge.
 */
export function rubberband(overshoot: number, dimension: number, constant = 0.55): number {
  if (dimension <= 0 || overshoot === 0) return 0;
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

export type SheetPanOptions = {
  dragY: Animated.Value;
  dismissDistance: number;
  reduced: boolean;
  disabled?: boolean;
  dirty?: boolean;
  onDirtyAttempt?: () => void;
  onDismiss: () => void;
};

/**
 * Interruptible bottom-sheet PanResponder with rubber-banding on upward drag,
 * Apple momentum projection on release, and velocity handoff to spring physics.
 */
export function createSheetPanResponder({
  dragY,
  dismissDistance,
  reduced,
  disabled = false,
  dirty = false,
  onDirtyAttempt,
  onDismiss,
}: SheetPanOptions): PanResponderInstance {
  let dismissing = false;
  let dragOffset = 0;

  return PanResponder.create({
    onStartShouldSetPanResponder: () => dismissing && !disabled,
    onMoveShouldSetPanResponder: (_, gesture) =>
      !disabled && Math.abs(gesture.dy) > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
    onPanResponderGrant: () => {
      dismissing = false;
      dragY.stopAnimation(value => {
        dragOffset = value;
      });
    },
    onPanResponderMove: (_, gesture) => {
      if (disabled) return;
      const raw = dragOffset + gesture.dy;
      const nextY = raw < 0 ? rubberband(raw, dismissDistance * 0.35, 0.45) : raw;
      dragY.setValue(nextY);
    },
    onPanResponderRelease: (_, gesture) => {
      const currentY = Math.max(0, dragOffset + gesture.dy);
      const velocityPxPerSec = gesture.vy * 1000;
      const projectedY = currentY + projectMomentum(velocityPxPerSec, 0.992);
      const dismissThreshold = Math.min(dismissDistance * 0.25, 160);
      const shouldDismiss = !disabled && projectedY > dismissThreshold;

      if (!shouldDismiss) {
        dragOffset = 0;
        Animated.spring(dragY, {
          toValue: 0,
          velocity: velocityPxPerSec,
          ...SPRINGS.sheet,
          useNativeDriver: true,
        }).start();
        return;
      }
      if (dirty) {
        dragOffset = 0;
        Animated.spring(dragY, {
          toValue: 0,
          velocity: velocityPxPerSec,
          ...SPRINGS.sheet,
          useNativeDriver: true,
        }).start();
        Keyboard.dismiss();
        onDirtyAttempt?.();
        return;
      }
      dismissing = true;
      Keyboard.dismiss();
      if (reduced) {
        onDismiss();
        return;
      }
      Animated.spring(dragY, {
        toValue: dismissDistance,
        velocity: Math.max(velocityPxPerSec, 600),
        ...SPRINGS.ui,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished && dismissing) onDismiss();
      });
    },
    onPanResponderTerminate: () => {
      if (dismissing) return;
      dragOffset = 0;
      Animated.spring(dragY, {
        toValue: 0,
        ...SPRINGS.sheet,
        useNativeDriver: true,
      }).start();
    },
  });
}
