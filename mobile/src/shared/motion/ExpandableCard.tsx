import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { colors, radius, space } from '@/design/tokens';
import { ChevronMorphIcon } from './MorphingIcons';
import { PressableScale } from './PressableScale';
import { useReduceMotion } from './useReduceMotion';

export type ExpandableCardProps = {
  expanded: boolean;
  onToggle: () => void;
  accessibilityLabel: string;
  header: ReactNode;
  children: ReactNode;
};

/**
 * Card that smoothly grows from its header origin when expanded,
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
  const [progress] = useState(() => new Animated.Value(expanded ? 1 : 0));
  const [heightAnim] = useState(() => new Animated.Value(0));

  if (expanded && !mounted) {
    setMounted(true);
  } else if (reduced && !expanded && mounted) {
    setMounted(false);
  }

  useEffect(() => {
    if (!mounted) return;
    const targetProgress = expanded ? 1 : 0;
    const targetHeight = expanded ? contentHeight : 0;

    if (reduced) {
      progress.setValue(targetProgress);
      heightAnim.setValue(targetHeight);
      return;
    }

    const anim = Animated.parallel([
      Animated.timing(progress, {
        toValue: targetProgress,
        duration: expanded ? 260 : 200,
        easing: expanded ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(heightAnim, {
        toValue: targetHeight,
        duration: expanded ? 260 : 200,
        easing: expanded ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
        useNativeDriver: false,
      }),
    ]);

    anim.start(({ finished }) => {
      if (finished && !expanded) {
        setMounted(false);
      }
    });

    return () => anim.stop();
  }, [contentHeight, expanded, heightAnim, mounted, progress, reduced]);

  function handleMeasure(event: LayoutChangeEvent) {
    const nextHeight = Math.ceil(event.nativeEvent.layout.height);
    if (nextHeight > 0 && Math.abs(nextHeight - contentHeight) > 1) {
      setContentHeight(nextHeight);
    }
  }

  const contentOpacity = progress.interpolate({
    inputRange: [0, 0.2, 1],
    outputRange: [0, 0, 1],
  });

  const contentTranslateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-10, 0],
  });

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
          style={[
            styles.bodyClip,
            contentHeight > 0 ? { height: heightAnim } : undefined,
          ]}
          accessibilityElementsHidden={!expanded}
          importantForAccessibility={expanded ? 'auto' : 'no-hide-descendants'}
        >
          <Animated.View
            onLayout={handleMeasure}
            style={[
              styles.bodyInner,
              contentHeight > 0 && styles.bodyMeasured,
              {
                opacity: contentOpacity,
                transform: [{ translateY: contentTranslateY }],
              },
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
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  cardExpanded: {
    borderColor: colors.primary,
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
    paddingTop: 0,
  },
  bodyMeasured: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
  },
});
