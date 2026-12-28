import {
  GlassView,
  isGlassEffectAPIAvailable,
  isLiquidGlassAvailable,
  type GlassColorScheme,
  type GlassStyle,
} from 'expo-glass-effect';
import type { ReactNode } from 'react';
import { Platform, type ColorValue, type StyleProp, type ViewStyle } from 'react-native';

import { useReduceTransparency } from '@/shared/motion/useReduceMotion';

export function isNativeLiquidGlassSupported(): boolean {
  if (Platform.OS !== 'ios') return false;
  try {
    return isLiquidGlassAvailable() && isGlassEffectAPIAvailable();
  } catch {
    return false;
  }
}

export function useLiquidGlassEnabled(): boolean {
  const reduceTransparency = useReduceTransparency();
  return !reduceTransparency && isNativeLiquidGlassSupported();
}

export type LiquidGlassSurfaceProps = {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  glassEffectStyle?: GlassStyle;
  colorScheme?: GlassColorScheme;
  tintColor?: ColorValue;
  isInteractive?: boolean;
  testID?: string;
};

export function LiquidGlassSurface({
  children,
  style,
  glassEffectStyle = 'regular',
  colorScheme = 'light',
  tintColor,
  isInteractive = false,
  testID,
}: LiquidGlassSurfaceProps) {
  return (
    <GlassView
      testID={testID}
      glassEffectStyle={glassEffectStyle}
      colorScheme={colorScheme}
      tintColor={tintColor}
      isInteractive={isInteractive}
      style={style}
    >
      {children}
    </GlassView>
  );
}
