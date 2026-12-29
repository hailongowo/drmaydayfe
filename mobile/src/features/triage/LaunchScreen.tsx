import { type ReactNode, useContext, useEffect, useId, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { family, FontsReady } from '@/design/Fonts';
import { BrandMark } from '@/design/icons/LoginIcons';
import { colors, radius, shadows, space } from '@/design/tokens';
import { SPRINGS } from '@/shared/motion/springs';
import { useReduceMotion } from '@/shared/motion/useReduceMotion';
import { TextBlock } from '@/shared/ui/TextBlock';

export const LAUNCH_HOLD_MS = 350;
export const LAUNCH_EXIT_MS = 240;

type Props = {
  ready: boolean;
  children?: ReactNode;
  holdMs?: number;
  exitMs?: number;
  onFinish?: () => void;
  testID?: string;
  caption?: string | null;
  accessibilityLabel?: string;
  animateEnter?: boolean;
};

function LaunchBackground() {
  const idPrefix = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const canvasId = `launchCanvas_${idPrefix}`;
  const topWaveId = `launchTopWave_${idPrefix}`;
  const bottomWaveId = `launchBottomWave_${idPrefix}`;
  return (
    <Svg
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      width="100%"
      height="100%"
      viewBox="0 0 390 844"
      preserveAspectRatio="xMidYMid slice"
    >
      <Defs>
        <LinearGradient id={canvasId} x1="0%" y1="0%" x2="100%" y2="100%">
          <Stop offset="0%" stopColor={colors.selected} stopOpacity="1" />
          <Stop offset="48%" stopColor={colors.canvas} stopOpacity="1" />
          <Stop offset="100%" stopColor={colors.surface} stopOpacity="1" />
        </LinearGradient>
        <LinearGradient id={topWaveId} x1="0%" y1="0%" x2="100%" y2="100%">
          <Stop offset="0%" stopColor={colors.primary} stopOpacity="0.14" />
          <Stop offset="100%" stopColor={colors.selected} stopOpacity="0.65" />
        </LinearGradient>
        <LinearGradient id={bottomWaveId} x1="0%" y1="100%" x2="100%" y2="0%">
          <Stop offset="0%" stopColor={colors.primary} stopOpacity="0.16" />
          <Stop offset="100%" stopColor={colors.selected} stopOpacity="0.55" />
        </LinearGradient>
      </Defs>
      <Rect width="390" height="844" fill={`url(#${canvasId})`} />
      <Circle cx="348" cy="116" r="136" fill={colors.primary} opacity={0.06} />
      <Circle cx="46" cy="708" r="154" fill={colors.primary} opacity={0.05} />
      <Path
        fill={`url(#${topWaveId})`}
        d="M0 0h390v152C290 222 146 98 0 176Z"
      />
      <Path
        fill={`url(#${bottomWaveId})`}
        d="M0 698c124-66 254 44 390-42v188H0Z"
      />
      <G fill="none" stroke={colors.primary} strokeLinecap="round" strokeLinejoin="round">
        <Circle cx="195" cy="396" r="118" strokeWidth="1" opacity={0.1} />
        <Circle cx="195" cy="396" r="168" strokeWidth="1" opacity={0.06} />
        <Path
          opacity={0.14}
          strokeWidth="1.6"
          d="M0 194C138 118 274 236 390 166"
        />
        <Path
          opacity={0.18}
          strokeWidth="2"
          d="M0 618h120l14-26 18 52 16-36 12 10h210"
        />
      </G>
    </Svg>
  );
}

export function LaunchScreen({
  ready,
  children,
  holdMs,
  exitMs,
  onFinish,
  testID = 'launch-screen',
  caption = 'Đang chuẩn bị sàng lọc…',
  accessibilityLabel,
  animateEnter = true,
}: Props) {
  const reduced = useReduceMotion();
  const loaded = useContext(FontsReady);
  const insets = useSafeAreaInsets();
  const effectiveHoldMs = holdMs ?? (process.env.NODE_ENV === 'test' ? 0 : LAUNCH_HOLD_MS);
  const effectiveExitMs = exitMs ?? (process.env.NODE_ENV === 'test' ? 0 : LAUNCH_EXIT_MS);
  const instant = effectiveHoldMs <= 0 && effectiveExitMs <= 0;

  const [everReady, setEverReady] = useState(ready);
  if (ready && !everReady) {
    setEverReady(true);
  }

  const [minElapsed, setMinElapsed] = useState(effectiveHoldMs <= 0);
  const [done, setDone] = useState(() => instant && ready);
  const onFinishRef = useRef(onFinish);
  const notifiedRef = useRef(instant && ready);

  const [enterAnim] = useState(() => new Animated.Value(!animateEnter || reduced || instant ? 1 : 0));
  const [exitAnim] = useState(() => new Animated.Value(instant && ready ? 1 : 0));
  const [pulseAnim] = useState(() => new Animated.Value(0));

  const finished = done || (instant && everReady);
  const exiting = !finished && everReady && minElapsed;
  const holding = !finished && !exiting;
  const resolvedAccessibilityLabel =
    accessibilityLabel ?? (caption ? `DrMayDay. ${caption.replace(/…$/, '.')}` : 'DrMayDay');

  useEffect(() => {
    onFinishRef.current = onFinish;
  }, [onFinish]);

  useEffect(() => {
    if (finished && !notifiedRef.current) {
      notifiedRef.current = true;
      onFinishRef.current?.();
    }
  }, [finished]);

  useEffect(() => {
    if (instant || effectiveHoldMs <= 0) return;
    const timer = setTimeout(() => setMinElapsed(true), effectiveHoldMs);
    return () => clearTimeout(timer);
  }, [effectiveHoldMs, instant]);

  useEffect(() => {
    if (finished) return;
    if (!animateEnter || reduced || instant) {
      enterAnim.setValue(1);
      return;
    }
    const spring = Animated.spring(enterAnim, {
      toValue: 1,
      ...SPRINGS.ui,
      useNativeDriver: true,
    });
    spring.start();
    return () => spring.stop();
  }, [animateEnter, enterAnim, finished, instant, reduced]);

  useEffect(() => {
    if (!holding || reduced || instant) {
      pulseAnim.setValue(0.5);
      return;
    }
    pulseAnim.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 0,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [holding, instant, pulseAnim, reduced]);

  useEffect(() => {
    if (!exiting) return;
    const duration = reduced ? Math.min(effectiveExitMs, 160) : effectiveExitMs;
    const anim = Animated.timing(exitAnim, {
      toValue: 1,
      duration: Math.max(1, duration),
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    anim.start(({ finished: completed }) => {
      if (completed) setDone(true);
    });
    return () => anim.stop();
  }, [effectiveExitMs, exitAnim, exiting, reduced]);

  const showOverlay = !finished;

  const brandTranslateY = enterAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [10, 0],
  });
  const brandScale = enterAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.95, 1],
  });

  const overlayOpacity = exitAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0],
  });
  const overlayScale = exitAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.04],
  });
  const overlayTranslateY = exitAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -10],
  });

  const contentOpacity = exitAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.35, 1],
  });
  const contentScale = exitAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.985, 1],
  });

  const barTranslateX = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 84],
  });

  return (
    <View style={styles.root}>
      <Animated.View
        style={[
          styles.content,
          showOverlay && {
            opacity: contentOpacity,
            transform: reduced ? undefined : [{ scale: contentScale }],
          },
        ]}
        accessibilityElementsHidden={holding}
        importantForAccessibility={holding ? 'no-hide-descendants' : 'auto'}
      >
        {children}
      </Animated.View>

      {showOverlay && (
        <Animated.View
          testID={testID}
          pointerEvents={exiting ? 'none' : 'auto'}
          accessibilityLabel={resolvedAccessibilityLabel}
          style={[
            StyleSheet.absoluteFill,
            styles.overlay,
            {
              opacity: overlayOpacity,
              transform: reduced
                ? undefined
                : [{ scale: overlayScale }, { translateY: overlayTranslateY }],
            },
          ]}
        >
          <View
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={StyleSheet.absoluteFill}
          >
            <LaunchBackground />
          </View>

          <View
            style={[
              styles.inner,
              {
                paddingTop: insets.top + space.group,
                paddingBottom: insets.bottom + space.section,
                paddingLeft: insets.left + space.group,
                paddingRight: insets.right + space.group,
              },
            ]}
          >
            <View style={styles.spacer} />

            <Animated.View
              style={[
                styles.brandBlock,
                {
                  transform: reduced
                    ? undefined
                    : [{ translateY: brandTranslateY }, { scale: brandScale }],
                },
              ]}
            >
              <View style={styles.logoHalo}>
                <View style={styles.logoBadge}>
                  <BrandMark size={80} />
                </View>
              </View>
              <Text
                accessible
                allowFontScaling
                accessibilityRole="header"
                style={[
                  styles.appName,
                  loaded ? { fontFamily: family[700] } : { fontWeight: '700' },
                ]}
              >
                DrMayDay
              </Text>
              <TextBlock
                variant="body"
                tone="inkMuted"
                text="Sàng lọc an toàn & theo dõi mày đay"
                style={styles.tagline}
              />
            </Animated.View>

            <View style={styles.footer}>
              <View style={styles.progressTrack} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <Animated.View
                  style={[
                    styles.progressThumb,
                    { transform: [{ translateX: reduced ? 42 : barTranslateX }] },
                  ]}
                />
              </View>
              {caption ? (
                <TextBlock
                  variant="caption"
                  tone="inkMuted"
                  text={caption}
                  style={styles.caption}
                />
              ) : null}
            </View>
          </View>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  content: {
    flex: 1,
  },
  overlay: {
    zIndex: 20,
    backgroundColor: colors.canvas,
  },
  inner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  spacer: {
    height: space.section,
  },
  brandBlock: {
    alignItems: 'center',
    gap: 12,
  },
  logoHalo: {
    width: 122,
    height: 122,
    borderRadius: 38,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(225, 247, 242, 0.85)',
    borderWidth: 1,
    borderColor: colors.divider,
    marginBottom: 4,
  },
  logoBadge: {
    width: 100,
    height: 100,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    ...shadows.overlay,
  },
  appName: {
    fontSize: 32,
    lineHeight: 42,
    letterSpacing: -0.6,
    color: colors.primary,
    textAlign: 'center',
  },
  tagline: {
    textAlign: 'center',
  },
  footer: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 36,
    gap: 12,
  },
  progressTrack: {
    width: 132,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.divider,
    overflow: 'hidden',
  },
  progressThumb: {
    width: 48,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  caption: {
    textAlign: 'center',
  },
});
