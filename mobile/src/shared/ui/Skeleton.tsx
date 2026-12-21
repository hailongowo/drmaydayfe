import { useEffect, useState } from 'react';
import { Animated, type DimensionValue, Easing, StyleSheet, View } from 'react-native';

import { colors, radius, space } from '@/design/tokens';
import { useReduceMotion } from '@/shared/motion/useReduceMotion';

export type SkeletonVariant = 'card' | 'list' | 'detail' | 'inline';

type BarProps = {
  width: DimensionValue;
  height: number;
  rounded?: number;
  shimmer: Animated.Value;
};

function SkeletonBar({ width, height, rounded = radius.control / 2, shimmer }: BarProps) {
  const pulse = shimmer.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0.45, 1, 0.45],
  });
  const sweep = shimmer.interpolate({
    inputRange: [0, 1],
    outputRange: [-120, 260],
  });

  return (
    <Animated.View style={[styles.bar, { width, height, borderRadius: rounded, opacity: pulse }]}>
      <Animated.View
        pointerEvents="none"
        style={[styles.glint, { transform: [{ translateX: sweep }] }]}
      />
    </Animated.View>
  );
}

function ListRowSkeleton({ shimmer }: { shimmer: Animated.Value }) {
  return (
    <View style={styles.itemCard}>
      <View style={styles.itemHeader}>
        <SkeletonBar width={40} height={40} rounded={radius.pill} shimmer={shimmer} />
        <View style={styles.itemHeaderLines}>
          <SkeletonBar width="62%" height={16} shimmer={shimmer} />
          <SkeletonBar width="40%" height={12} shimmer={shimmer} />
        </View>
        <SkeletonBar width={52} height={22} rounded={radius.pill} shimmer={shimmer} />
      </View>
      <SkeletonBar width="92%" height={12} shimmer={shimmer} />
      <SkeletonBar width="68%" height={12} shimmer={shimmer} />
    </View>
  );
}

function CardSkeleton({ shimmer }: { shimmer: Animated.Value }) {
  return (
    <View style={styles.cardBody}>
      <SkeletonBar width="55%" height={18} shimmer={shimmer} />
      <SkeletonBar width="100%" height={13} shimmer={shimmer} />
      <SkeletonBar width="84%" height={13} shimmer={shimmer} />
      <SkeletonBar width="46%" height={13} shimmer={shimmer} />
    </View>
  );
}

function DetailSkeleton({ shimmer }: { shimmer: Animated.Value }) {
  return (
    <View style={styles.stack}>
      <View style={styles.itemCard}>
        <SkeletonBar width="48%" height={20} shimmer={shimmer} />
        <SkeletonBar width="88%" height={14} shimmer={shimmer} />
        <View style={styles.chipRow}>
          <SkeletonBar width={88} height={26} rounded={radius.pill} shimmer={shimmer} />
          <SkeletonBar width={104} height={26} rounded={radius.pill} shimmer={shimmer} />
        </View>
      </View>
      <View style={styles.itemCard}>
        <SkeletonBar width="40%" height={16} shimmer={shimmer} />
        <SkeletonBar width="100%" height={13} shimmer={shimmer} />
        <SkeletonBar width="90%" height={13} shimmer={shimmer} />
        <SkeletonBar width="72%" height={13} shimmer={shimmer} />
      </View>
    </View>
  );
}

function InlineSkeleton({ shimmer }: { shimmer: Animated.Value }) {
  return (
    <View style={styles.inlineBody}>
      <SkeletonBar width="72%" height={14} shimmer={shimmer} />
      <SkeletonBar width="44%" height={12} shimmer={shimmer} />
    </View>
  );
}

export function SkeletonPlaceholder({ variant = 'card' }: { variant?: SkeletonVariant }) {
  const reduced = useReduceMotion();
  const [shimmer] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduced) {
      shimmer.setValue(0.25);
      return;
    }
    shimmer.setValue(0);
    const loop = Animated.loop(
      Animated.timing(shimmer, {
        toValue: 1,
        duration: 1350,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [reduced, shimmer]);

  return (
    <View testID={`skeleton-${variant}`} importantForAccessibility="no-hide-descendants">
      {variant === 'list' ? (
        <View style={styles.stack}>
          <ListRowSkeleton shimmer={shimmer} />
          <ListRowSkeleton shimmer={shimmer} />
          <ListRowSkeleton shimmer={shimmer} />
        </View>
      ) : variant === 'detail' ? (
        <DetailSkeleton shimmer={shimmer} />
      ) : variant === 'inline' ? (
        <InlineSkeleton shimmer={shimmer} />
      ) : (
        <CardSkeleton shimmer={shimmer} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.disabledSurface,
    overflow: 'hidden',
  },
  glint: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 96,
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
  },
  stack: {
    gap: space.padding,
  },
  itemCard: {
    padding: space.padding,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: space.gap,
  },
  itemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.padding,
  },
  itemHeaderLines: {
    flex: 1,
    gap: space.gap,
  },
  chipRow: {
    flexDirection: 'row',
    gap: space.gap,
    paddingTop: space.gap,
  },
  cardBody: {
    gap: space.gap,
  },
  inlineBody: {
    gap: space.gap,
  },
});
