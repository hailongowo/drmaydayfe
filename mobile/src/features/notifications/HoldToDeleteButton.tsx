import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/design/icons/Icon';
import { colors, radius, sizes, space } from '@/design/tokens';
import { TextBlock } from '@/shared/ui/TextBlock';

type Props = {
  onDeleteAll: () => Promise<void> | void;
  disabled?: boolean;
  busy?: boolean;
  durationMs?: number;
};

export function HoldToDeleteButton({
  onDeleteAll,
  disabled = false,
  busy = false,
  durationMs = 2000,
}: Props) {
  const [buttonWidth, setButtonWidth] = useState(0);
  const [holding, setHolding] = useState(false);
  const [progress] = useState(() => new Animated.Value(0));
  const animRef = useRef<Animated.CompositeAnimation | null>(null);
  const completedRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      animRef.current?.stop();
    };
  }, []);

  const locked = disabled || busy;

  function resetToInitial() {
    animRef.current?.stop();
    animRef.current = null;
    completedRef.current = false;
    setHolding(false);
    progress.setValue(0);
  }

  function handlePressIn() {
    if (locked) return;
    animRef.current?.stop();
    completedRef.current = false;
    setHolding(true);
    progress.setValue(0);

    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: durationMs,
      easing: Easing.linear,
      useNativeDriver: false,
    });
    animRef.current = anim;

    anim.start(({ finished }) => {
      if (!finished || !mountedRef.current) return;
      completedRef.current = true;
      setHolding(false);
      void Promise.resolve(onDeleteAll()).finally(() => {
        if (mountedRef.current) {
          resetToInitial();
        }
      });
    });
  }

  function handlePressOut() {
    if (completedRef.current) return;
    animRef.current?.stop();
    setHolding(false);
    const reverse = Animated.timing(progress, {
      toValue: 0,
      duration: 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    });
    animRef.current = reverse;
    reverse.start();
  }

  const label = busy
    ? 'Đang xóa tất cả thông báo…'
    : holding
      ? 'Tiếp tục giữ để xóa tất cả…'
      : 'Giữ để xóa tất cả thông báo';

  const fillWidth = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, Math.max(buttonWidth, 1)],
  });

  return (
    <Pressable
      testID="hold-delete-all-button"
      accessibilityRole="button"
      accessibilityLabel="Giữ 2 giây để xóa tất cả thông báo"
      accessibilityState={{ disabled: locked, busy }}
      disabled={locked}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onLayout={event => {
        const next = event.nativeEvent.layout.width;
        if (next > 0 && Math.abs(next - buttonWidth) > 1) {
          setButtonWidth(next);
        }
      }}
      style={[styles.button, locked && !busy && styles.disabled]}
    >
      <View style={styles.contentRow}>
        <Icon name="trash" color={colors.danger} size={20} />
        <TextBlock variant="action" tone="danger" text={label} />
      </View>

      <Animated.View
        pointerEvents="none"
        testID="hold-delete-fill"
        style={[
          styles.fillClip,
          { width: buttonWidth > 0 ? fillWidth : 0 },
        ]}
      >
        <View style={[styles.fillInner, { width: Math.max(buttonWidth, 1) }]}>
          <Icon name="trash" color={colors.onStrong} size={20} />
          <TextBlock variant="action" tone="onStrong" text={label} />
        </View>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: sizes.target,
    borderRadius: radius.control,
    borderWidth: 1.5,
    borderColor: colors.danger,
    backgroundColor: colors.surface,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  disabled: {
    opacity: 0.5,
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.gap,
    paddingHorizontal: space.padding,
    paddingVertical: space.gap,
  },
  fillClip: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    backgroundColor: colors.danger,
    overflow: 'hidden',
  },
  fillInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.gap,
    paddingHorizontal: space.padding,
    paddingVertical: space.gap,
  },
});
