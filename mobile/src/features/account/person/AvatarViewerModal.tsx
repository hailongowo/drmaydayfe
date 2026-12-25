import { Image, Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/design/icons/Icon';
import { colors, radius, sizes, space } from '@/design/tokens';
import { PressableScale } from '@/shared/motion/PressableScale';
import { ActionButton } from '@/shared/ui/ActionButton';
import { StatusPanel } from '@/shared/ui/StatusPanel';

type Props = {
  visible: boolean;
  avatarUrl: string | null | undefined;
  readOnly?: boolean;
  offline: boolean;
  busy: boolean;
  errorMessage?: string;
  onClose: () => void;
  onChangeAvatar: () => void;
  onTakeAvatarPhoto?: () => void;
  onDeleteAvatar: () => void;
};

export function AvatarViewerModal({
  visible,
  avatarUrl,
  readOnly = false,
  offline,
  busy,
  errorMessage,
  onClose,
  onChangeAvatar,
  onTakeAvatarPhoto,
  onDeleteAvatar,
}: Props) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const diameter = Math.min(Math.round(width * 0.72), 280);

  return (
    <Modal
      testID="avatar-viewer-modal"
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        if (!busy) onClose();
      }}
    >
      <View style={styles.backdrop}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Đóng xem ảnh đại diện"
          style={StyleSheet.absoluteFill}
          disabled={busy}
          onPress={onClose}
        />

        <View
          pointerEvents="box-none"
          style={[
            styles.overlay,
            {
              paddingTop: Math.max(insets.top, space.padding) + space.gap,
              paddingBottom: Math.max(insets.bottom, space.padding) + space.padding,
              paddingLeft: Math.max(insets.left, space.padding),
              paddingRight: Math.max(insets.right, space.padding),
            },
          ]}
        >
          <View style={styles.topBar}>
            {!readOnly && avatarUrl ? (
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel="Xóa ảnh đại diện"
                disabled={offline || busy}
                onPress={onDeleteAvatar}
                style={({ pressed }) => [
                  styles.topIconBtn,
                  styles.deleteBtn,
                  (offline || busy) && styles.disabledBtn,
                  pressed && styles.pressedBtn,
                ]}
              >
                <Icon name="trash" color={colors.onStrong} size={20} />
              </PressableScale>
            ) : (
              <View style={styles.topSpacer} />
            )}

            <PressableScale
              accessibilityRole="button"
              accessibilityLabel="Đóng"
              disabled={busy}
              onPress={onClose}
              style={({ pressed }) => [
                styles.topIconBtn,
                busy && styles.disabledBtn,
                pressed && styles.pressedBtn,
              ]}
            >
              <Icon name="close" color={colors.onStrong} size={22} />
            </PressableScale>
          </View>

          <View pointerEvents="none" style={styles.centerArea}>
            <View
              style={[
                styles.avatarFrame,
                {
                  width: diameter,
                  height: diameter,
                  borderRadius: diameter / 2,
                },
              ]}
            >
              {avatarUrl ? (
                <Image
                  source={{ uri: avatarUrl, cache: 'reload' }}
                  style={{ width: diameter, height: diameter, borderRadius: diameter / 2 }}
                  resizeMode="cover"
                />
              ) : (
                <Icon name="person" color={colors.primary} size={Math.round(diameter * 0.42)} />
              )}
            </View>
          </View>

          <View style={styles.bottomArea}>
            {!!errorMessage && (
              <View style={styles.errorWrap}>
                <StatusPanel state="error" message={errorMessage} />
              </View>
            )}
            {!readOnly && (
              <View style={styles.bottomButtonWrap}>
                {onTakeAvatarPhoto && (
                  <ActionButton
                    variant="secondary"
                    icon="camera"
                    label="Chụp ảnh đại diện"
                    busy={busy}
                    busyLabel="Đang tải ảnh lên…"
                    disabled={offline || busy}
                    disabledReason="Kết nối mạng để thay đổi ảnh đại diện."
                    onPress={onTakeAvatarPhoto}
                  />
                )}
                <ActionButton
                  variant="primary"
                  icon="image"
                  label="Thay đổi ảnh đại diện"
                  busy={busy}
                  busyLabel="Đang tải ảnh lên…"
                  disabled={offline || busy}
                  disabledReason="Kết nối mạng để thay đổi ảnh đại diện."
                  onPress={onChangeAvatar}
                />
              </View>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(13, 30, 29, 0.88)',
  },
  overlay: {
    flex: 1,
    justifyContent: 'space-between',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topSpacer: {
    width: sizes.target,
    height: sizes.target,
  },
  topIconBtn: {
    width: sizes.target,
    height: sizes.target,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteBtn: {
    backgroundColor: 'rgba(183, 41, 54, 0.85)',
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  disabledBtn: {
    opacity: 0.45,
  },
  pressedBtn: {
    opacity: 0.78,
  },
  centerArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFrame: {
    backgroundColor: colors.selected,
    borderWidth: 3,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  bottomArea: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: sizes.target,
    gap: space.gap,
  },
  errorWrap: {
    width: '100%',
    maxWidth: 360,
  },
  bottomButtonWrap: {
    minWidth: 240,
    maxWidth: 320,
    width: '100%',
    gap: space.gap,
  },
});
