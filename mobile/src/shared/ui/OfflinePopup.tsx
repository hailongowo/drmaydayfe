import { useEffect, useState, useSyncExternalStore } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import {
  DEFAULT_OFFLINE_MESSAGE,
  getOfflinePopupSnapshot,
  hideOfflinePopup,
  subscribeOfflinePopup,
  useHasOfflineModalHost,
} from '@/core/network/offline';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, shadows, sizes, space } from '@/design/tokens';
import { haptics } from '@/shared/motion/haptics';
import { SPRINGS } from '@/shared/motion/springs';
import { useReduceMotion } from '@/shared/motion/useReduceMotion';
import { ActionButton } from './ActionButton';
import { TextBlock } from './TextBlock';

function useOfflinePopupPresentation(inline: boolean) {
  const { visible, seq, detail, afterModalClose } = useSyncExternalStore(
    subscribeOfflinePopup,
    getOfflinePopupSnapshot,
  );
  const hostedInline = useHasOfflineModalHost();
  const reduced = useReduceMotion();
  const [enter] = useState(() => new Animated.Value(0));
  const [readySeq, setReadySeq] = useState(0);
  const active = inline ? visible : visible && !hostedInline;
  const needsIosDelay = Boolean(
    !inline && active && afterModalClose && Platform.OS === 'ios' && process.env.NODE_ENV !== 'test',
  );
  const presented = active && (!needsIosDelay || readySeq === seq);

  useEffect(() => {
    if (!needsIosDelay) return;
    const timer = setTimeout(() => setReadySeq(seq), 220);
    return () => clearTimeout(timer);
  }, [needsIosDelay, seq]);

  useEffect(() => {
    if (!presented) return;
    haptics.notification('warning');
    enter.setValue(0);
    if (reduced) {
      Animated.timing(enter, {
        toValue: 1,
        duration: 150,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start();
    } else {
      Animated.spring(enter, {
        toValue: 1,
        ...SPRINGS.dialog,
        useNativeDriver: true,
      }).start();
    }
  }, [enter, presented, reduced]);

  const dialogScale = enter.interpolate({
    inputRange: [0, 1],
    outputRange: [reduced ? 1 : 0.96, 1],
  });
  const dialogOpacity = enter.interpolate({
    inputRange: [0, 1],
    outputRange: [0.01, 1],
  });

  return { presented, detail, enter, dialogScale, dialogOpacity };
}

function OfflinePopupBody({
  detail,
  enter,
  dialogScale,
  dialogOpacity,
}: {
  detail?: string;
  enter: Animated.Value;
  dialogScale: Animated.AnimatedInterpolation<number>;
  dialogOpacity: Animated.AnimatedInterpolation<number>;
}) {
  return (
    <SafeAreaView
      style={styles.scrimHost}
      accessibilityViewIsModal
      onAccessibilityEscape={hideOfflinePopup}
    >
      <Animated.View pointerEvents="none" style={[styles.scrimBackdrop, { opacity: enter }]} />
      <Pressable
        style={StyleSheet.absoluteFill}
        accessible={false}
        onPress={hideOfflinePopup}
      />
      <Animated.View
        style={[
          styles.dialogWrap,
          { opacity: dialogOpacity, transform: [{ scale: dialogScale }] },
        ]}
      >
        <View style={styles.card}>
          <View style={styles.iconWrap}>
            <Icon name="alert-circle" color={colors.danger} size={26} />
          </View>
          <TextBlock
            role="header"
            variant="question"
            text="Đang ngoại tuyến"
            style={styles.centered}
          />
          <TextBlock
            tone="inkMuted"
            text={detail ?? DEFAULT_OFFLINE_MESSAGE}
            style={styles.centered}
          />
          <View style={styles.action}>
            <ActionButton label="Đã hiểu" onPress={hideOfflinePopup} />
          </View>
        </View>
      </Animated.View>
    </SafeAreaView>
  );
}

/**
 * Renders the offline dialog directly inside an already-open React Native Modal
 * (e.g. EmergencyGuidanceModal) so Android/iOS never hit nested/sibling Modal conflicts.
 */
export function OfflinePopupOverlay() {
  const { presented, detail, enter, dialogScale, dialogOpacity } = useOfflinePopupPresentation(true);
  if (!presented) return null;
  return (
    <View testID="offline-popup-inline" style={styles.inlineOverlay}>
      <OfflinePopupBody
        detail={detail}
        enter={enter}
        dialogScale={dialogScale}
        dialogOpacity={dialogOpacity}
      />
    </View>
  );
}

export function OfflinePopup() {
  const { presented, detail, enter, dialogScale, dialogOpacity } = useOfflinePopupPresentation(false);

  return (
    <Modal
      testID="offline-popup"
      visible={presented}
      transparent
      statusBarTranslucent
      animationType="none"
      onRequestClose={hideOfflinePopup}
    >
      <SafeAreaProvider>
        <OfflinePopupBody
          detail={detail}
          enter={enter}
          dialogScale={dialogScale}
          dialogOpacity={dialogOpacity}
        />
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  inlineOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 50,
  },
  scrimHost: {
    flex: 1,
    padding: space.group,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrimBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.scrim,
  },
  dialogWrap: {
    width: '100%',
    maxWidth: Math.min(360, sizes.column),
    alignSelf: 'center',
  },
  card: {
    ...shadows.overlay,
    width: '100%',
    backgroundColor: colors.surface,
    borderRadius: radius.sheet,
    padding: space.group,
    alignItems: 'center',
    gap: space.padding,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.offlineSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centered: {
    textAlign: 'center',
  },
  action: {
    width: '100%',
    marginTop: space.gap,
  },
});
