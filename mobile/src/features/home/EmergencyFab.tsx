import { useCallback, useEffect, useState } from 'react';
import {
  BackHandler,
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { haptics } from '@/shared/motion/haptics';
import { SPRINGS } from '@/shared/motion/springs';
import { useReduceMotion } from '@/shared/motion/useReduceMotion';
import { useFloatingTabBarInset } from '@/shared/ui/tabBarInset';
import { TextBlock } from '@/shared/ui/TextBlock';

const FAB_SIZE = 56;
const ICON_SIZE = 22;
const ICON_LEADING_PAD = (FAB_SIZE - ICON_SIZE) / 2;
const LABEL_GAP = 8;
const LABEL_LEFT = ICON_LEADING_PAD + ICON_SIZE + LABEL_GAP;
const LABEL_TRAILING_PAD = 20;
const DEFAULT_EXPANDED_WIDTH = 132;
const PULSE_DURATION_MS = 1600;

export type EmergencyFabProps = {
  label?: string;
  onTrigger: () => void;
  disabled?: boolean;
};

/**
 * Sticky floating circular red emergency button positioned above the bottom tab bar.
 * Pulses softly in its resting circular state; first tap smoothly expands leftward into
 * a labeled pill, second tap triggers the emergency guidance warning modal.
 */
export function EmergencyFab({
  label = 'Cấp cứu',
  onTrigger,
  disabled = false,
}: EmergencyFabProps) {
  const insets = useSafeAreaInsets();
  const tabBarInset = useFloatingTabBarInset();
  const reduced = useReduceMotion();

  const [expanded, setExpanded] = useState(false);
  const [labelMounted, setLabelMounted] = useState(false);
  const [measuredLabelWidth, setMeasuredLabelWidth] = useState(0);

  const expandProgress = useSharedValue(0);
  const widthAnim = useSharedValue(FAB_SIZE);
  const pressScale = useSharedValue(1);
  const pulse = useSharedValue(0);

  const expandedWidth = measuredLabelWidth > 0
    ? Math.max(FAB_SIZE, LABEL_LEFT + measuredLabelWidth + LABEL_TRAILING_PAD)
    : DEFAULT_EXPANDED_WIDTH;

  if (expanded && !labelMounted) {
    setLabelMounted(true);
  } else if (reduced && !expanded && labelMounted) {
    setLabelMounted(false);
  }

  const unmountLabelIfCollapsed = useCallback(() => {
    setLabelMounted(false);
  }, []);

  useEffect(() => {
    const targetProgress = expanded ? 1 : 0;
    const targetWidth = expanded ? expandedWidth : FAB_SIZE;

    if (reduced) {
      expandProgress.set(targetProgress);
      widthAnim.set(targetWidth);
      return;
    }

    if (!expanded && !labelMounted) {
      expandProgress.set(0);
      widthAnim.set(FAB_SIZE);
      return;
    }

    expandProgress.set(withSpring(targetProgress, SPRINGS.ui));
    widthAnim.set(
      withSpring(targetWidth, SPRINGS.ui, finished => {
        if (finished && !expanded) {
          scheduleOnRN(unmountLabelIfCollapsed);
        }
      }),
    );
  }, [expanded, expandedWidth, expandProgress, labelMounted, reduced, unmountLabelIfCollapsed, widthAnim]);

  useEffect(() => {
    if (reduced || expanded || disabled) {
      cancelAnimation(pulse);
      pulse.set(0);
      return;
    }

    pulse.set(0);
    pulse.set(
      withRepeat(
        withTiming(1, {
          duration: PULSE_DURATION_MS,
          easing: Easing.out(Easing.cubic),
        }),
        -1,
        false,
      ),
    );

    return () => {
      cancelAnimation(pulse);
    };
  }, [disabled, expanded, pulse, reduced]);

  useEffect(() => {
    if (!expanded) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setExpanded(false);
      return true;
    });
    return () => sub.remove();
  }, [expanded]);

  const handleLabelLayout = useCallback((event: LayoutChangeEvent) => {
    const nextWidth = Math.ceil(event.nativeEvent.layout.width);
    if (nextWidth > 0 && Math.abs(nextWidth - measuredLabelWidth) > 1) {
      setMeasuredLabelWidth(nextWidth);
    }
  }, [measuredLabelWidth]);

  function handlePressIn() {
    if (!disabled && !reduced) {
      pressScale.set(withSpring(0.94, SPRINGS.press));
    }
  }

  function handlePressOut() {
    if (!reduced) {
      pressScale.set(withSpring(1, SPRINGS.press));
    } else {
      pressScale.set(1);
    }
  }

  function handlePress() {
    if (disabled) return;
    if (!expanded) {
      haptics.selection();
      setLabelMounted(true);
      setExpanded(true);
      return;
    }
    haptics.impact('medium');
    setExpanded(false);
    onTrigger();
  }

  const shellAnimStyle = useAnimatedStyle(() => ({
    width: widthAnim.value,
    transform: [{ scale: pressScale.value }],
  }));

  const labelAnimStyle = useAnimatedStyle(() => ({
    opacity: interpolate(expandProgress.value, [0.2, 1], [0, 1], Extrapolation.CLAMP),
    transform: [
      { translateX: interpolate(expandProgress.value, [0, 1], [10, 0], Extrapolation.CLAMP) },
    ],
  }));

  const outerPulseStyle = useAnimatedStyle(() => ({
    opacity:
      interpolate(pulse.value, [0, 0.15, 1], [0, 0.42, 0], Extrapolation.CLAMP) *
      (1 - expandProgress.value),
    transform: [
      { scale: interpolate(pulse.value, [0, 1], [1, 1.56], Extrapolation.CLAMP) },
    ],
  }));

  const innerPulseStyle = useAnimatedStyle(() => ({
    opacity:
      interpolate(pulse.value, [0, 0.25, 0.72, 1], [0, 0.24, 0, 0], Extrapolation.CLAMP) *
      (1 - expandProgress.value),
    transform: [
      { scale: interpolate(pulse.value, [0, 0.72, 1], [1, 1.32, 1.32], Extrapolation.CLAMP) },
    ],
  }));

  const bottomOffset = (tabBarInset > 0 ? tabBarInset : insets.bottom) + space.padding;
  const rightOffset = Math.max(insets.right, 0) + space.padding;

  return (
    <View pointerEvents="box-none" style={styles.overlayHost}>
      {expanded && (
        <Pressable
          testID="emergency-fab-backdrop"
          accessible={false}
          style={styles.backdrop}
          onPress={() => setExpanded(false)}
        />
      )}

      <View
        testID="emergency-fab-anchor"
        pointerEvents="box-none"
        style={[styles.anchor, { bottom: bottomOffset, right: rightOffset }]}
      >
        <Animated.View
          testID="emergency-fab-pulse-outer"
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[styles.pulseRing, outerPulseStyle]}
        />
        <Animated.View
          testID="emergency-fab-pulse-inner"
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[styles.pulseRing, innerPulseStyle]}
        />

        <Animated.View style={[styles.fabShadowShell, shellAnimStyle]}>
          <Pressable
            testID="emergency-fab"
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityHint={
              expanded
                ? 'Nhấn để mở hướng dẫn sơ cứu và gọi cấp cứu'
                : 'Nhấn để mở rộng nút cấp cứu'
            }
            accessibilityState={{ expanded, disabled }}
            onPressIn={handlePressIn}
            onPressOut={handlePressOut}
            onPress={handlePress}
            style={({ pressed }) => [styles.fabSurface, pressed && styles.fabPressed]}
          >
            <View style={styles.iconSlot}>
              <Icon name="phone" color={colors.onStrong} size={ICON_SIZE} />
            </View>
            {labelMounted && (
              <Animated.View
                pointerEvents="none"
                accessibilityElementsHidden={!expanded}
                importantForAccessibility={expanded ? 'auto' : 'no-hide-descendants'}
                style={[styles.labelClip, labelAnimStyle]}
              >
                <View onLayout={handleLabelLayout} style={styles.labelMeasure}>
                  <TextBlock
                    variant="action"
                    tone="onStrong"
                    text={label}
                    numberOfLines={1}
                    style={styles.labelText}
                  />
                </View>
              </Animated.View>
            )}
          </Pressable>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlayHost: {
    ...StyleSheet.absoluteFill,
    zIndex: 10,
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
  },
  anchor: {
    position: 'absolute',
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  pulseRing: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: radius.pill,
    backgroundColor: colors.danger,
  },
  fabShadowShell: {
    height: FAB_SIZE,
    borderRadius: radius.pill,
    backgroundColor: colors.danger,
    elevation: 6,
    shadowColor: colors.dangerPressed,
    shadowOpacity: 0.34,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
  },
  fabSurface: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    backgroundColor: colors.danger,
    overflow: 'hidden',
  },
  fabPressed: {
    backgroundColor: colors.dangerPressed,
  },
  iconSlot: {
    marginLeft: ICON_LEADING_PAD,
    width: ICON_SIZE,
    height: ICON_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  labelClip: {
    position: 'absolute',
    left: LABEL_LEFT,
    top: 0,
    bottom: 0,
    width: 220,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  labelMeasure: {
    alignSelf: 'flex-start',
  },
  labelText: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
});
