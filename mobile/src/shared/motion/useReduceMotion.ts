import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/**
 * Tracks the OS-level Reduce Motion accessibility preference.
 * When true, decorative transitions should complete immediately.
 */
export function useReduceMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    let active = true;
    const query = AccessibilityInfo.isReduceMotionEnabled?.();
    if (query && typeof query.then === 'function') {
      query
        .then(enabled => {
          if (active) setReduced(Boolean(enabled));
        })
        .catch(() => {
          // Ignore platform query errors and default to standard motion.
        });
    }

    const subscription = AccessibilityInfo.addEventListener?.('reduceMotionChanged', enabled => {
      setReduced(Boolean(enabled));
    });

    return () => {
      active = false;
      subscription?.remove?.();
    };
  }, []);

  return reduced;
}

/**
 * Tracks the OS-level Reduce Transparency accessibility preference (iOS).
 * When true, translucent chrome should fall back to solid, high-contrast surfaces.
 */
export function useReduceTransparency(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    let active = true;
    const query = AccessibilityInfo.isReduceTransparencyEnabled?.();
    if (query && typeof query.then === 'function') {
      query
        .then(enabled => {
          if (active) setReduced(Boolean(enabled));
        })
        .catch(() => {
          // Ignore platform query errors and default to standard transparency.
        });
    }

    const subscription = AccessibilityInfo.addEventListener?.('reduceTransparencyChanged', enabled => {
      setReduced(Boolean(enabled));
    });

    return () => {
      active = false;
      subscription?.remove?.();
    };
  }, []);

  return reduced;
}
