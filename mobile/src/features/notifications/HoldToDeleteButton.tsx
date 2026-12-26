import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { haptics } from '@/shared/motion/haptics';
import { SPRINGS } from '@/shared/motion/springs';
import { useReduceMotion } from '@/shared/motion/useReduceMotion';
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
  const reduced = useReduceMotion();
  const [buttonWidth, setButtonWidth] = useState(0);
  const [holding, setHolding] = useState(false);
  const [progress] = useState(() => new Animated.Value(0));
  const [scale] = useState(() => new Animated.Value(1));
  const animRef = useRef<Animated.CompositeAnimation | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const completedRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      animRef.current?.stop();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const locked = disabled || busy;

  function resetToInitial() {
    animRef.current?.stop();
    animRef.current = null;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    completedRef.current = false;
    setHolding(false);
    progress.setValue(0);
    scale.setValue(1);
  }

  function handlePressIn() {
    if (locked) return;
    animRef.current?.stop();
    if (timerRef.current) clearTimeout(timerRef.current);
    completedRef.current = false;
    setHolding(true);
    progress.setValue(0);
    haptics.impact('light');

    if (!reduced) {
      Animated.spring(scale, {
        toValue: 0.98,
        ...SPRINGS.press,
        useNativeDriver: true,
      }).start();
    }

    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: durationMs,
      easing: Easing.linear,
      useNativeDriver: true,
    });
    animRef.current = anim;
    anim.start();

    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      if (!mountedRef.current) return;
      completedRef.current = true;
      setHolding(false);
      haptics.notification('warning');
      if (!reduced) {
        Animated.spring(scale, {
          toValue: 1,
          ...SPRINGS.press,
          useNativeDriver: true,
        }).start();
      }
      void Promise.resolve(onDeleteAll()).finally(() => {
        if (mountedRef.current) {
          resetToInitial();
        }
      });
    }, durationMs);
  }

  function handlePressOut() {
    if (!reduced) {
      Animated.spring(scale, {
        toValue: 1,
        ...SPRINGS.press,
        useNativeDriver: true,
      }).start();
    }
    if (completedRef.current) return;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    animRef.current?.stop();
    setHolding(false);
    const reverse = reduced
      ? Animated.timing(progress, {
        toValue: 0,
        duration: 120,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      })
      : Animated.spring(progress, {
        toValue: 0,
        ...SPRINGS.press,
        useNativeDriver: true,
      });
    animRef.current = reverse;
    reverse.start();
  }

  const label = busy
    ? 'Đang xóa tất cả thông báo…'
    : holding
      ? 'Tiếp tục giữ để xóa tất cả…'
      : 'Giữ để xóa tất cả thông báo';

  const safeWidth = Math.max(buttonWidth, 1);
  const fillTranslateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [-safeWidth, 0],
  });
  const counterTranslateX = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [safeWidth, 0],
  });

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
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
          <Icon name="trash" color={colors.danger} size={18} />
          <TextBlock variant="action" tone="danger" text={label} numberOfLines={1} style={styles.labelText} />
        </View>

        <Animated.View
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          testID="hold-delete-fill"
          style={[
            styles.fillClip,
            buttonWidth > 0
              ? { width: buttonWidth, transform: [{ translateX: fillTranslateX }] }
              : { width: 0 },
          ]}
        >
          <Animated.View
            style={[
              styles.fillInner,
              {
                width: safeWidth,
                transform: [{ translateX: buttonWidth > 0 ? counterTranslateX : 0 }],
              },
            ]}
          >
            <Icon name="trash" color={colors.onStrong} size={18} />
            <TextBlock variant="action" tone="onStrong" text={label} numberOfLines={1} style={styles.labelText} />
          </Animated.View>
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 44,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: 'rgba(183, 41, 54, 0.35)',
    backgroundColor: '#FFF6F7',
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
  labelText: {
    fontSize: 15,
    lineHeight: 20,
  },
});
