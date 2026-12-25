import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, useWindowDimensions, View } from 'react-native';

import { colors, shadows } from '@/design/tokens';
import { SPRINGS } from '@/shared/motion/springs';
import { useReduceMotion } from '@/shared/motion/useReduceMotion';

export type SlideLayer = {
  key: string;
  content: ReactNode;
};

export type SlideStackProps = {
  base: ReactNode;
  layers: readonly SlideLayer[];
};

type RenderEntry = SlideLayer & {
  exiting: boolean;
};

const PARALLAX_RATIO = 0.22;

function SlidePane({
  children,
  covered,
  exiting,
  width,
  instant,
  onExited,
}: {
  children: ReactNode;
  covered: boolean;
  exiting: boolean;
  width: number;
  instant: boolean;
  onExited?: () => void;
}) {
  const safeWidth = Math.max(width, 320);
  const [translateX] = useState(() => new Animated.Value(instant ? 0 : safeWidth));
  const onExitedRef = useRef(onExited);

  useEffect(() => {
    onExitedRef.current = onExited;
  }, [onExited]);

  useEffect(() => {
    const target = exiting ? safeWidth : covered ? -safeWidth * PARALLAX_RATIO : 0;

    if (instant) {
      translateX.setValue(target);
      if (exiting) onExitedRef.current?.();
      return;
    }

    const anim = Animated.spring(translateX, {
      toValue: target,
      ...SPRINGS.ui,
      useNativeDriver: true,
    });
    anim.start(({ finished }) => {
      if (finished && exiting) {
        onExitedRef.current?.();
      }
    });
    return () => {
      anim.stop();
    };
  }, [covered, exiting, instant, safeWidth, translateX]);

  return (
    <Animated.View
      pointerEvents={covered || exiting ? 'none' : 'auto'}
      accessibilityElementsHidden={covered || exiting}
      importantForAccessibility={covered || exiting ? 'no-hide-descendants' : 'auto'}
      style={[styles.layer, shadows.overlay, { transform: [{ translateX }] }]}
    >
      {children}
    </Animated.View>
  );
}

/**
 * In-tab slide stack that keeps the base screen and any lower pushed screens mounted
 * while animating pushed screens in from the right and popped screens back to the right.
 * Returning to a previous screen preserves its state without triggering a reload.
 */
export function SlideStack({ base, layers }: SlideStackProps) {
  const reduced = useReduceMotion();
  const instant = reduced || process.env.NODE_ENV === 'test';
  const { width } = useWindowDimensions();
  const safeWidth = Math.max(width, 320);

  const [baseX] = useState(() => new Animated.Value(0));
  const [tracked, setTracked] = useState<{
    prevLayers: readonly SlideLayer[];
    exitingLayers: SlideLayer[];
  }>({ prevLayers: layers, exitingLayers: [] });

  if (tracked.prevLayers !== layers) {
    const prev = tracked.prevLayers;
    if (instant) {
      setTracked({ prevLayers: layers, exitingLayers: [] });
    } else {
      const currentKeys = new Set(layers.map(item => item.key));
      const removed = prev.filter(item => !currentKeys.has(item.key));
      const nextExiting = tracked.exitingLayers.filter(item => !currentKeys.has(item.key));
      for (const item of removed) {
        if (!nextExiting.some(existing => existing.key === item.key)) {
          nextExiting.push(item);
        }
      }
      setTracked({ prevLayers: layers, exitingLayers: nextExiting });
    }
  }

  const exitingLayers = instant ? [] : tracked.exitingLayers;

  const baseCovered = layers.length > 0;

  useEffect(() => {
    const target = baseCovered ? -safeWidth * PARALLAX_RATIO : 0;
    if (instant) {
      baseX.setValue(target);
      return;
    }
    const anim = Animated.spring(baseX, {
      toValue: target,
      ...SPRINGS.ui,
      useNativeDriver: true,
    });
    anim.start();
    return () => {
      anim.stop();
    };
  }, [baseCovered, baseX, instant, safeWidth]);

  const entries: RenderEntry[] = [
    ...layers.map(item => ({ ...item, exiting: false })),
    ...exitingLayers
      .filter(item => !layers.some(active => active.key === item.key))
      .map(item => ({ ...item, exiting: true })),
  ];

  const activeCount = layers.length;

  return (
    <View style={styles.root}>
      <Animated.View
        pointerEvents={baseCovered ? 'none' : 'auto'}
        accessibilityElementsHidden={baseCovered}
        importantForAccessibility={baseCovered ? 'no-hide-descendants' : 'auto'}
        style={[styles.base, { transform: [{ translateX: baseX }] }]}
      >
        {base}
      </Animated.View>

      {entries.map((entry, idx) => {
        const covered = !entry.exiting && idx < activeCount - 1;
        return (
          <SlidePane
            key={entry.key}
            covered={covered}
            exiting={entry.exiting}
            width={safeWidth}
            instant={instant}
            onExited={
              entry.exiting
                ? () => {
                    setTracked(cur => ({
                      ...cur,
                      exitingLayers: cur.exitingLayers.filter(item => item.key !== entry.key),
                    }));
                  }
                : undefined
            }
          >
            {entry.content}
          </SlidePane>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  base: {
    flex: 1,
  },
  layer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.surface,
  },
});
