import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  type LayoutChangeEvent,
  PanResponder,
  StyleSheet,
  View,
} from 'react-native';

import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { projectMomentum, rubberband, SPRINGS } from '@/shared/motion/springs';
import { useReduceMotion } from '@/shared/motion/useReduceMotion';

type Props = {
  children: ReactNode;
  onDelete: () => Promise<boolean> | boolean | void;
  disabled?: boolean;
  itemGap?: number;
  testID?: string;
};

type SwipeBridge = {
  rowWidth: number;
  deleting: boolean;
  disabled: boolean;
  reduced: boolean;
  onDelete: () => Promise<boolean> | boolean | void;
};

export function SwipeableNotificationRow({
  children,
  onDelete,
  disabled = false,
  itemGap = space.gap,
  testID,
}: Props) {
  const reduced = useReduceMotion();
  const [measuredHeight, setMeasuredHeight] = useState(0);
  const [translateX] = useState(() => new Animated.Value(0));
  const [collapse] = useState(() => new Animated.Value(1));

  const [bridge] = useState<SwipeBridge>(() => ({
    rowWidth: 0,
    deleting: false,
    disabled,
    reduced,
    onDelete,
  }));

  const bridgeRef = useRef(bridge);
  useEffect(() => {
    bridgeRef.current.disabled = disabled;
    bridgeRef.current.reduced = reduced;
    bridgeRef.current.onDelete = onDelete;
  }, [disabled, onDelete, reduced]);

  const [panResponder] = useState(() => {
    function snapBack(velocityPxPerSec = 0) {
      if (bridge.reduced) {
        translateX.setValue(0);
        return;
      }
      Animated.spring(translateX, {
        toValue: 0,
        velocity: velocityPxPerSec,
        ...SPRINGS.momentum,
        useNativeDriver: true,
      }).start();
    }

    function restoreRow() {
      bridge.deleting = false;
      if (bridge.reduced) {
        collapse.setValue(1);
        translateX.setValue(0);
        return;
      }
      Animated.timing(collapse, {
        toValue: 1,
        duration: 200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start();
      Animated.spring(translateX, {
        toValue: 0,
        ...SPRINGS.ui,
        useNativeDriver: true,
      }).start();
    }

    function triggerDelete(velocityPxPerSec = 0) {
      if (bridge.deleting) return;
      bridge.deleting = true;
      const offscreenX = -Math.max(bridge.rowWidth, 360);

      const finish = () => {
        void Promise.resolve(bridge.onDelete()).then(result => {
          if (result === false) {
            restoreRow();
          }
        });
      };

      if (bridge.reduced) {
        translateX.setValue(offscreenX);
        collapse.setValue(0);
        finish();
        return;
      }

      Animated.spring(translateX, {
        toValue: offscreenX,
        velocity: Math.min(velocityPxPerSec, -500),
        ...SPRINGS.ui,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!finished) return;
        Animated.timing(collapse, {
          toValue: 0,
          duration: 220,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }).start(({ finished: collapsed }) => {
          if (collapsed) {
            finish();
          }
        });
      });
    }

    return PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gesture) => {
        if (bridge.disabled || bridge.deleting) return false;
        return Math.abs(gesture.dx) > 8 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.4;
      },
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, gesture) => {
        if (bridge.deleting) return;
        const width = Math.max(bridge.rowWidth, 280);
        const nextX = gesture.dx > 0
          ? rubberband(gesture.dx, width * 0.25, 0.35)
          : gesture.dx;
        translateX.setValue(nextX);
      },
      onPanResponderRelease: (_, gesture) => {
        if (bridge.deleting) return;
        const width = Math.max(bridge.rowWidth, 280);
        const velocityPxPerSec = gesture.vx * 1000;
        const projectedX = gesture.dx + projectMomentum(velocityPxPerSec, 0.99);
        const releaseThreshold = -Math.max(120, width * 0.4);

        if (gesture.dx < -36 && projectedX <= releaseThreshold) {
          triggerDelete(velocityPxPerSec);
        } else {
          snapBack(velocityPxPerSec);
        }
      },
      onPanResponderTerminate: () => {
        if (!bridge.deleting) {
          snapBack();
        }
      },
    });
  });

  function handleLayout(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    if (width > 0) bridgeRef.current.rowWidth = width;
    if (!bridgeRef.current.deleting && height > 0 && Math.abs(height - measuredHeight) > 1) {
      setMeasuredHeight(Math.ceil(height));
    }
  }

  const backdropOpacity = translateX.interpolate({
    inputRange: [-40, -6, 0],
    outputRange: [1, 0.75, 0],
    extrapolate: 'clamp',
  });

  const iconScale = translateX.interpolate({
    inputRange: [-140, -64, 0],
    outputRange: [1.18, 1, 0.72],
    extrapolate: 'clamp',
  });

  const containerStyle = measuredHeight > 0
    ? {
        height: collapse.interpolate({
          inputRange: [0, 1],
          outputRange: [0, measuredHeight],
        }),
        marginBottom: collapse.interpolate({
          inputRange: [0, 1],
          outputRange: [0, itemGap],
        }),
        opacity: collapse,
      }
    : { marginBottom: itemGap };

  return (
    <Animated.View testID={testID} style={[styles.outer, containerStyle]}>
      <View onLayout={handleLayout} style={styles.inner}>
        <Animated.View
          pointerEvents="none"
          style={[styles.deleteBackdrop, { opacity: backdropOpacity }]}
        >
          <Animated.View style={{ transform: [{ scale: iconScale }] }}>
            <Icon name="trash" color={colors.onStrong} size={24} />
          </Animated.View>
        </Animated.View>

        <Animated.View
          style={{ transform: [{ translateX }] }}
          {...panResponder.panHandlers}
        >
          {children}
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  outer: {
    overflow: 'hidden',
  },
  inner: {
    position: 'relative',
  },
  deleteBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: radius.card,
    backgroundColor: colors.danger,
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingRight: space.group,
  },
});
