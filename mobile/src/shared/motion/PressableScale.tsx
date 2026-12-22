import { useState, type ReactNode, type Ref } from 'react';
import {
  Animated,
  Pressable,
  type GestureResponderEvent,
  type HostInstance,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { SPRINGS } from './springs';
import { useReduceMotion } from './useReduceMotion';

export type PressableScaleProps = Omit<PressableProps, 'children'> & {
  children: ReactNode;
  scaleTo?: number;
  containerStyle?: StyleProp<ViewStyle>;
  ref?: Ref<HostInstance>;
};

/**
 * Pressable wrapper that responds immediately on press-in and settles back
 * with a critically damped spring (no overshoot) on release.
 * Runs entirely on the native UI thread and respects Reduce Motion.
 */
export function PressableScale({
  children,
  scaleTo = 0.965,
  containerStyle,
  disabled,
  onPressIn,
  onPressOut,
  ref,
  ...rest
}: PressableScaleProps) {
  const reduced = useReduceMotion();
  const [scale] = useState(() => new Animated.Value(1));

  function handlePressIn(event: GestureResponderEvent) {
    if (!disabled && !reduced) {
      Animated.spring(scale, {
        toValue: scaleTo,
        ...SPRINGS.press,
        useNativeDriver: true,
      }).start();
    }
    onPressIn?.(event);
  }

  function handlePressOut(event: GestureResponderEvent) {
    if (!reduced) {
      Animated.spring(scale, {
        toValue: 1,
        ...SPRINGS.press,
        useNativeDriver: true,
      }).start();
    } else {
      scale.setValue(1);
    }
    onPressOut?.(event);
  }

  return (
    <Animated.View style={[containerStyle, { transform: [{ scale }] }]}>
      <Pressable
        ref={ref}
        disabled={disabled}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        {...rest}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}
