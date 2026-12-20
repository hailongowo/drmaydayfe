import { useEffect, useState } from 'react';
import { Animated, Easing } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { colors, sizes } from '@/design/tokens';
import { useReduceMotion } from './useReduceMotion';

const AnimatedLine = Animated.createAnimatedComponent(Line);
const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const SLASH_LENGTH = 26;
const CHECK_LENGTH = 22;

/**
 * Eye icon that smoothly morphs between visible (eye) and hidden (eye-off)
 * by drawing/retracting a diagonal cutout slash and subtly adjusting the pupil.
 */
export function EyeMorphIcon({
  slashed,
  color = colors.primary,
  surfaceColor = colors.surface,
  size = sizes.icon,
}: {
  slashed: boolean;
  color?: string;
  surfaceColor?: string;
  size?: number;
}) {
  const reduced = useReduceMotion();
  const [progress] = useState(() => new Animated.Value(slashed ? 1 : 0));

  useEffect(() => {
    if (reduced) {
      progress.setValue(slashed ? 1 : 0);
      return;
    }
    Animated.timing(progress, {
      toValue: slashed ? 1 : 0,
      duration: 210,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [progress, reduced, slashed]);

  const dashOffset = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [SLASH_LENGTH, 0],
  });

  const pupilRadius = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [3.25, 2.5],
  });

  const slashOpacity = progress.interpolate({
    inputRange: [0, 0.08, 1],
    outputRange: [0, 1, 1],
  });

  return (
    <Svg
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
    >
      <Path
        d="M2 12Q6 5 12 5t10 7q-4 7-10 7T2 12Z"
        stroke={color}
        strokeWidth={sizes.stroke}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <AnimatedCircle
        cx="12"
        cy="12"
        r={pupilRadius}
        stroke={color}
        strokeWidth={sizes.stroke}
      />
      <AnimatedLine
        x1="3"
        y1="3"
        x2="21"
        y2="21"
        stroke={surfaceColor}
        strokeWidth={sizes.stroke + 2.4}
        strokeLinecap="round"
        strokeDasharray={SLASH_LENGTH}
        strokeDashoffset={dashOffset}
        opacity={slashOpacity}
      />
      <AnimatedLine
        x1="3"
        y1="3"
        x2="21"
        y2="21"
        stroke={color}
        strokeWidth={sizes.stroke}
        strokeLinecap="round"
        strokeDasharray={SLASH_LENGTH}
        strokeDashoffset={dashOffset}
        opacity={slashOpacity}
      />
    </Svg>
  );
}

/**
 * Chevron icon that smoothly rotates 180 degrees between collapsed (down) and expanded (up).
 */
export function ChevronMorphIcon({
  expanded,
  color = colors.primary,
  size = 20,
}: {
  expanded: boolean;
  color?: string;
  size?: number;
}) {
  const reduced = useReduceMotion();
  const [progress] = useState(() => new Animated.Value(expanded ? 1 : 0));

  useEffect(() => {
    if (reduced) {
      progress.setValue(expanded ? 1 : 0);
      return;
    }
    Animated.timing(progress, {
      toValue: expanded ? 1 : 0,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [expanded, progress, reduced]);

  const rotate = progress.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '180deg'],
  });

  return (
    <Animated.View style={{ transform: [{ rotate }] }}>
      <Svg
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={sizes.stroke}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <Path d="M6 9l6 6 6-6" />
      </Svg>
    </Animated.View>
  );
}

/**
 * Checkmark icon that draws its stroke when checked.
 */
export function CheckMorphIcon({
  checked,
  color = colors.onStrong,
  size = 14,
}: {
  checked: boolean;
  color?: string;
  size?: number;
}) {
  const reduced = useReduceMotion();
  const [progress] = useState(() => new Animated.Value(checked ? 1 : 0));

  useEffect(() => {
    if (reduced) {
      progress.setValue(checked ? 1 : 0);
      return;
    }
    Animated.timing(progress, {
      toValue: checked ? 1 : 0,
      duration: 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [checked, progress, reduced]);

  const dashOffset = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [CHECK_LENGTH, 0],
  });

  const opacity = progress.interpolate({
    inputRange: [0, 0.1, 1],
    outputRange: [0, 1, 1],
  });

  return (
    <Svg
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
    >
      <AnimatedPath
        d="M5 13l4 4L19 7"
        stroke={color}
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={CHECK_LENGTH}
        strokeDashoffset={dashOffset}
        opacity={opacity}
      />
    </Svg>
  );
}
