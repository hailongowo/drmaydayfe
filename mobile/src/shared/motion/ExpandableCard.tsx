import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { colors, radius, shadows, space } from '@/design/tokens';
import { ChevronMorphIcon } from './MorphingIcons';
import { PressableScale } from './PressableScale';
import { SPRINGS } from './springs';
import { useReduceMotion } from './useReduceMotion';

export type ExpandableCardProps = {
  expanded: boolean;
  onToggle: () => void;
  accessibilityLabel: string;
  header: ReactNode;
  children: ReactNode;
};

/**
 * Card that smoothly grows from its header origin on the native UI thread via Reanimated,
 * progressively fading and sliding its details into view while rotating the chevron.
 */
export function ExpandableCard({
  expanded,
  onToggle,
  accessibilityLabel,
  header,
  children,
}: ExpandableCardProps) {
  const reduced = useReduceMotion();
  const [mounted, setMounted] = useState(expanded);
  const [contentHeight, setContentHeight] = useState(0);
  const progress = useSharedValue(expanded ? 1 : 0);
  const heightAnim = useSharedValue(0);

  if (expanded && !mounted) {
    setMounted(true);
  } else if (reduced && !expanded && mounted) {
    setMounted(false);
  }

  const unmountIfCollapsed = useCallback(() => {
    setMounted(false);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    const targetProgress = expanded ? 1 : 0;
    const targetHeight = expanded ? contentHeight : 0;

    if (reduced) {
      progress.set(targetProgress);
      heightAnim.set(targetHeight);
      return;
    }

    progress.set(withSpring(targetProgress, SPRINGS.ui));
    heightAnim.set(
      withSpring(targetHeight, SPRINGS.ui, finished => {
        if (finished && !expanded) {
          scheduleOnRN(unmountIfCollapsed);
        }
      }),
    );
  }, [contentHeight, expanded, heightAnim, mounted, progress, reduced, unmountIfCollapsed]);

  function handleMeasure(event: LayoutChangeEvent) {
    const nextHeight = Math.ceil(event.nativeEvent.layout.height);
    if (nextHeight > 0 && Math.abs(nextHeight - contentHeight) > 1) {
      setContentHeight(nextHeight);
    }
  }

  const clipStyle = useAnimatedStyle(() => ({
    height: contentHeight > 0 ? heightAnim.value : undefined,
  }));

  const innerStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 0.2, 1], [0, 0, 1]),
    transform: [{ translateY: interpolate(progress.value, [0, 1], [-10, 0]) }],
  }));

  return (
    <View style={[styles.card, expanded && styles.cardExpanded]}>
      <PressableScale
        scaleTo={0.985}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ expanded }}
        onPress={onToggle}
        style={({ pressed }) => [styles.cardHeader, pressed && styles.cardPressed]}
      >
        <View style={styles.headerContent}>{header}</View>
        <ChevronMorphIcon expanded={expanded} color={colors.primary} size={20} />
      </PressableScale>

      {mounted && (
        <Animated.View
          style={[styles.bodyClip, clipStyle]}
          accessibilityElementsHidden={!expanded}
          importantForAccessibility={expanded ? 'auto' : 'no-hide-descendants'}
        >
          <Animated.View
            onLayout={handleMeasure}
            style={[
              styles.bodyInner,
              contentHeight > 0 && styles.bodyMeasured,
              innerStyle,
            ]}
          >
            {children}
          </Animated.View>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    ...shadows.card,
  },
  cardExpanded: {
    borderColor: 'rgba(0, 110, 105, 0.4)',
  },
  cardHeader: {
    padding: space.padding,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.padding,
  },
  headerContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
  },
  cardPressed: {
    backgroundColor: colors.selected,
  },
  bodyClip: {
    overflow: 'hidden',
  },
  bodyInner: {
    padding: space.padding,
    paddingTop: space.gap,
  },
  bodyMeasured: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
});
