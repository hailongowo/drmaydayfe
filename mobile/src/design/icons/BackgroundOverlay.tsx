import {
  Canvas,
  Circle,
  Fill,
  Group,
  LinearGradient,
  Path,
  RadialGradient,
  vec,
} from '@shopify/react-native-skia';
import { useEffect, useMemo } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import {
  cancelAnimation,
  Easing,
  useDerivedValue,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { useReduceMotion } from '@/shared/motion/useReduceMotion';

export type BackgroundVariant = 'ambient' | 'soft' | 'none';

const AMBIENT_BASE_COLORS = ['#BCECE3', '#DEF5F1', '#F2FAF8', '#D7F1EC'];
const AMBIENT_BASE_POSITIONS = [0, 0.28, 0.68, 1];

const SOFT_BASE_COLORS = ['#B8E9E0', '#DCF4EF', '#EFF8F6', '#E5F5F1'];
const SOFT_BASE_POSITIONS = [0, 0.24, 0.65, 1];

const DOT_ROWS = [0, 1, 2, 3];
const DOT_COLS = [0, 1, 2, 3];

function buildUpperRibbonPath(w: number, h: number): string {
  const y0 = h * 0.15;
  const y1 = h * 0.08;
  const y2 = h * 0.22;
  const y3 = h * 0.13;
  return `M 0 ${y0} C ${w * 0.28} ${y1}, ${w * 0.66} ${y2}, ${w} ${y3} L ${w} 0 L 0 0 Z`;
}

function buildUpperWaveStroke(w: number, h: number): string {
  const y0 = h * 0.165;
  const y1 = h * 0.095;
  const y2 = h * 0.235;
  const y3 = h * 0.145;
  return `M -8 ${y0} C ${w * 0.28} ${y1}, ${w * 0.66} ${y2}, ${w + 8} ${y3}`;
}

function buildLowerRibbonPath(w: number, h: number): string {
  const y0 = h * 0.89;
  const y1 = h * 0.83;
  const y2 = h * 0.94;
  const y3 = h * 0.86;
  return `M 0 ${y0} C ${w * 0.34} ${y1}, ${w * 0.7} ${y2}, ${w} ${y3} L ${w} ${h} L 0 ${h} Z`;
}

function AmbientSkiaBackground({ width, height }: { width: number; height: number }) {
  const reduced = useReduceMotion();
  const phase = useSharedValue(0);

  useEffect(() => {
    if (reduced || process.env.NODE_ENV === 'test') {
      cancelAnimation(phase);
      phase.set(0);
      return;
    }
    phase.set(0);
    phase.set(
      withRepeat(
        withTiming(1, { duration: 9000, easing: Easing.inOut(Easing.sin) }),
        -1,
        true,
      ),
    );
    return () => cancelAnimation(phase);
  }, [phase, reduced]);

  const minDim = Math.min(width, height);
  const orb1R = minDim * 0.62;
  const orb2R = minDim * 0.58;
  const orb3R = minDim * 0.66;

  const orb1Center = useDerivedValue(() => {
    const t = phase.value - 0.5;
    return vec(width * 0.14 + t * 28, height * 0.1 + t * 18);
  }, [height, phase, width]);

  const orb2Center = useDerivedValue(() => {
    const t = 0.5 - phase.value;
    return vec(width * 0.88 + t * 24, height * 0.27 - t * 22);
  }, [height, phase, width]);

  const orb3Center = useDerivedValue(() => {
    const t = phase.value - 0.5;
    return vec(width * 0.76 - t * 26, height * 0.87 + t * 16);
  }, [height, phase, width]);

  const upperRibbon = useMemo(() => buildUpperRibbonPath(width, height), [height, width]);
  const upperStroke = useMemo(() => buildUpperWaveStroke(width, height), [height, width]);
  const lowerRibbon = useMemo(() => buildLowerRibbonPath(width, height), [height, width]);

  const dotOriginX = width - 78;
  const dotOriginY = Math.max(58, height * 0.085);

  return (
    <Canvas
      testID="screen-bg-ambient-skia"
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.fill}
    >
      {/* Base gradient canvas */}
      <Fill>
        <LinearGradient
          start={vec(width * 0.1, 0)}
          end={vec(width * 0.9, height)}
          colors={AMBIENT_BASE_COLORS}
          positions={AMBIENT_BASE_POSITIONS}
        />
      </Fill>

      {/* Luminous drifting aurora orbs (GPU RadialGradient) */}
      <Circle c={orb1Center} r={orb1R}>
        <RadialGradient
          c={orb1Center}
          r={orb1R}
          colors={['rgba(72, 198, 178, 0.36)', 'rgba(116, 218, 202, 0.15)', 'rgba(116, 218, 202, 0)']}
          positions={[0, 0.5, 1]}
        />
      </Circle>
      <Circle c={orb2Center} r={orb2R}>
        <RadialGradient
          c={orb2Center}
          r={orb2R}
          colors={['rgba(122, 208, 238, 0.34)', 'rgba(164, 226, 245, 0.14)', 'rgba(164, 226, 245, 0)']}
          positions={[0, 0.52, 1]}
        />
      </Circle>
      <Circle c={orb3Center} r={orb3R}>
        <RadialGradient
          c={orb3Center}
          r={orb3R}
          colors={['rgba(58, 186, 168, 0.30)', 'rgba(130, 220, 204, 0.12)', 'rgba(130, 220, 204, 0)']}
          positions={[0, 0.52, 1]}
        />
      </Circle>

      {/* Sculpted translucent ribbons & organic orbital rings */}
      <Path path={upperRibbon} color="rgba(255, 255, 255, 0.24)" />
      <Path
        path={upperStroke}
        style="stroke"
        strokeWidth={1.25}
        color="rgba(0, 110, 105, 0.11)"
      />
      <Path path={lowerRibbon} color="rgba(255, 255, 255, 0.22)" />

      <Group>
        <Circle cx={width * 0.93} cy={height * 0.08} r={minDim * 0.34} color="rgba(255, 255, 255, 0.26)" />
        <Circle
          cx={width * 0.93}
          cy={height * 0.08}
          r={minDim * 0.34}
          style="stroke"
          strokeWidth={1.2}
          color="rgba(255, 255, 255, 0.58)"
        />
        <Circle
          cx={width * 0.93}
          cy={height * 0.08}
          r={minDim * 0.44}
          style="stroke"
          strokeWidth={1}
          color="rgba(0, 110, 105, 0.13)"
        />
      </Group>

      <Group>
        <Circle cx={width * 0.06} cy={height * 0.86} r={minDim * 0.28} color="rgba(255, 255, 255, 0.22)" />
        <Circle
          cx={width * 0.06}
          cy={height * 0.86}
          r={minDim * 0.37}
          style="stroke"
          strokeWidth={1}
          color="rgba(0, 110, 105, 0.10)"
        />
      </Group>

      {/* Editorial dot-matrix graphic accent */}
      <Group color="rgba(0, 110, 105, 0.14)">
        {DOT_ROWS.map(row =>
          DOT_COLS.map(col => (
            <Circle
              key={`${row}-${col}`}
              cx={dotOriginX + col * 14}
              cy={dotOriginY + row * 14}
              r={1.7}
            />
          )),
        )}
      </Group>
    </Canvas>
  );
}

function SoftSkiaBackground({ width, height }: { width: number; height: number }) {
  const minDim = Math.min(width, height);
  const topGlowCenter = useMemo(() => vec(width * 0.86, height * 0.08), [height, width]);
  const bottomGlowCenter = useMemo(() => vec(width * 0.12, height * 0.92), [height, width]);
  const upperRibbon = useMemo(() => buildUpperRibbonPath(width, height), [height, width]);

  return (
    <Canvas
      testID="screen-bg-soft-skia"
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.fill}
    >
      <Fill>
        <LinearGradient
          start={vec(width * 0.2, 0)}
          end={vec(width * 0.8, height)}
          colors={SOFT_BASE_COLORS}
          positions={SOFT_BASE_POSITIONS}
        />
      </Fill>

      {/* Soft static ambient glow orbs */}
      <Circle c={topGlowCenter} r={minDim * 0.56}>
        <RadialGradient
          c={topGlowCenter}
          r={minDim * 0.56}
          colors={['rgba(92, 206, 192, 0.26)', 'rgba(138, 224, 212, 0.10)', 'rgba(138, 224, 212, 0)']}
          positions={[0, 0.5, 1]}
        />
      </Circle>
      <Circle c={bottomGlowCenter} r={minDim * 0.52}>
        <RadialGradient
          c={bottomGlowCenter}
          r={minDim * 0.52}
          colors={['rgba(98, 202, 188, 0.20)', 'rgba(146, 224, 214, 0.08)', 'rgba(146, 224, 214, 0)']}
          positions={[0, 0.55, 1]}
        />
      </Circle>

      {/* Calm architectural graphic accents */}
      <Path path={upperRibbon} color="rgba(255, 255, 255, 0.18)" />
      <Circle cx={width * 0.94} cy={height * 0.06} r={minDim * 0.28} color="rgba(255, 255, 255, 0.22)" />
      <Circle
        cx={width * 0.94}
        cy={height * 0.06}
        r={minDim * 0.28}
        style="stroke"
        strokeWidth={1.1}
        color="rgba(255, 255, 255, 0.48)"
      />
      <Circle
        cx={width * 0.94}
        cy={height * 0.06}
        r={minDim * 0.38}
        style="stroke"
        strokeWidth={1}
        color="rgba(0, 110, 105, 0.10)"
      />
      <Circle
        cx={width * 0.06}
        cy={height * 0.91}
        r={minDim * 0.26}
        style="stroke"
        strokeWidth={1}
        color="rgba(0, 110, 105, 0.08)"
      />
    </Canvas>
  );
}

export function ScreenBackgroundOverlay({ variant = 'soft' }: { variant?: BackgroundVariant }) {
  const { width, height } = useWindowDimensions();
  if (variant === 'none' || width <= 0 || height <= 0) return null;

  if (variant === 'ambient') {
    return <AmbientSkiaBackground width={width} height={height} />;
  }

  return <SoftSkiaBackground width={width} height={height} />;
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
});
