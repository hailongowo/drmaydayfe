import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { useReduceMotion } from '@/shared/motion/useReduceMotion';
import { ActionButton } from './ActionButton';
import { SkeletonPlaceholder, type SkeletonVariant } from './Skeleton';
import { TextBlock } from './TextBlock';

export type StatusPanelProps = { message: string } & (
  | { state: 'loading'; skeleton?: SkeletonVariant }
  | { state: 'empty' | 'success' }
  | { state: 'saved'; updatedAt: string }
  | { state: 'error'; retry?: () => void }
);

export function StatusPanel(props: StatusPanelProps) {
  const reduced = useReduceMotion();
  const [enter] = useState(() => new Animated.Value(reduced ? 1 : 0));
  const error = props.state === 'error';
  const success = props.state === 'success' || props.state === 'saved';
  const loading = props.state === 'loading';
  const text = props.state === 'saved'
    ? `${props.message}\nBản lưu lúc ${props.updatedAt}`
    : props.message;

  useEffect(() => {
    if (reduced) {
      enter.setValue(1);
      return;
    }
    Animated.timing(enter, {
      toValue: 1,
      duration: 200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [enter, reduced]);

  const translateY = enter.interpolate({
    inputRange: [0, 1],
    outputRange: [-6, 0],
  });

  if (loading) {
    const variant = props.skeleton ?? 'card';
    const isStacked = variant === 'list' || variant === 'detail';
    return (
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityState={{ busy: true }}
        style={[isStacked ? styles.loadingStack : styles.loadingCard]}
      >
        <TextBlock announce variant="caption" tone="ink" text={text} />
        <SkeletonPlaceholder variant={variant} />
      </View>
    );
  }

  return (
    <Animated.View
      style={[
        styles.card,
        error && styles.errorCard,
        success && styles.successCard,
        !error && !success && styles.neutralCard,
        { transform: [{ translateY }] },
      ]}
    >
      <View style={styles.row}>
        <View style={styles.iconWrap}>
          {error ? (
            <Icon name="alert-circle" color={colors.danger} size={22} />
          ) : success ? (
            <Icon name="check-circle" color={colors.online} size={22} />
          ) : (
            <Icon name="info" color={colors.primary} size={22} />
          )}
        </View>
        <View style={{ flex: 1 }}>
          <TextBlock
            announce
            role={error ? 'alert' : 'text'}
            tone={error ? 'danger' : success ? 'online' : 'ink'}
            text={text}
          />
        </View>
      </View>
      {error && props.retry && (
        <ActionButton variant="secondary" icon="refresh" label="Thử lại" onPress={props.retry} />
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: space.padding,
    borderRadius: radius.control,
    borderWidth: 1,
    gap: space.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
  },
  iconWrap: {
    paddingTop: 1,
  },
  errorCard: {
    backgroundColor: colors.offlineSurface,
    borderColor: colors.danger,
  },
  successCard: {
    backgroundColor: colors.onlineSurface,
    borderColor: colors.online,
  },
  neutralCard: {
    backgroundColor: colors.selected,
    borderColor: colors.divider,
  },
  loadingCard: {
    padding: space.padding,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: space.md,
  },
  loadingStack: {
    gap: space.md,
  },
});
