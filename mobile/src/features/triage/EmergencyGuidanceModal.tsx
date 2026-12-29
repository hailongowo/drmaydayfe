import { ReactNode, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, type HostInstance, Modal, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import {
  getOfflinePopupSnapshot,
  hideOfflinePopup,
  registerOfflineModalHost,
} from '@/core/network/offline';
import { Icon, type IconName } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { openNearestHospital, shareEmergencyLocation } from '@/platform/location/location';
import { ActionButton } from '@/shared/ui/ActionButton';
import { OfflinePopupOverlay } from '@/shared/ui/OfflinePopup';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { TextBlock } from '@/shared/ui/TextBlock';

export const FIRST_AID_STEPS: readonly string[] = [
  'Gọi cấp cứu hoặc nhờ người xung quanh hỗ trợ ngay, nêu rõ triệu chứng (khó thở, sưng môi/lưỡi, nổi mày đay).',
  'Nằm phẳng, kê cao chân; nếu đang khó thở nhiều hoặc nôn, ngồi tựa lưng hoặc nằm nghiêng an toàn, không đứng dậy đột ngột.',
  'Nếu có bút tiêm Adrenalin, tiêm ngay vào mặt ngoài giữa đùi theo hướng dẫn của bác sĩ.',
  'Nới lỏng quần áo vùng cổ ngực, giữ ấm và theo dõi sát nhịp thở, ý thức trong lúc chờ nhân viên y tế.',
];

export function formatElapsedSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

type Props = {
  visible: boolean;
  testID?: string;
  heading: string;
  prompt?: string;
  phone: string;
  dialLabel: string;
  dialing?: boolean;
  unavailable?: boolean;
  closeLabel: string;
  closeVariant?: 'primary' | 'secondary' | 'text';
  closeTrailingIcon?: IconName;
  closeBusy?: boolean;
  closeBusyLabel?: string;
  closeDisabled?: boolean;
  onDial: () => void | Promise<void>;
  onClose: () => void;
  onRequestClose?: () => void;
  onDismiss?: () => void;
  footerExtra?: ReactNode;
};

export function EmergencyGuidanceModal({
  visible,
  testID = 'emergency-panel',
  heading,
  prompt,
  phone,
  dialLabel,
  dialing = false,
  unavailable = false,
  closeLabel,
  closeVariant = 'text',
  closeTrailingIcon,
  closeBusy = false,
  closeBusyLabel,
  closeDisabled = false,
  onDial,
  onClose,
  onRequestClose,
  onDismiss,
  footerExtra,
}: Props) {
  const headingRef = useRef<HostInstance>(null);
  const [locBusy, setLocBusy] = useState<'none' | 'map' | 'share'>('none');
  const [locNote, setLocNote] = useState('');
  const [callStartedAt, setCallStartedAt] = useState<number | null>(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!visible || callStartedAt === null) return;
    const timer = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - callStartedAt) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [visible, callStartedAt]);

  const [prevVisible, setPrevVisible] = useState(visible);
  if (prevVisible !== visible) {
    setPrevVisible(visible);
    if (!visible) {
      setLocNote('');
      setLocBusy('none');
      setCallStartedAt(null);
      setElapsedSec(0);
    }
  }

  useEffect(() => {
    if (!visible) return;
    return registerOfflineModalHost();
  }, [visible]);

  function handleClose() {
    onClose();
  }

  function handleRequestClose() {
    if (getOfflinePopupSnapshot().visible) {
      hideOfflinePopup();
      return;
    }
    (onRequestClose ?? onClose)();
  }

  async function handleDial() {
    if (callStartedAt === null) {
      setCallStartedAt(Date.now());
      setElapsedSec(0);
    }
    await onDial();
  }

  async function findHospital() {
    if (locBusy !== 'none') return;
    setLocBusy('map');
    setLocNote('');
    const res = await openNearestHospital();
    setLocBusy('none');
    if (!res.opened) {
      setLocNote('Không mở được ứng dụng bản đồ trên thiết bị này.');
    } else if (res.usedFallback) {
      setLocNote('Đã mở bản đồ tìm cơ sở y tế (chưa lấy được tọa độ GPS chính xác).');
    }
  }

  async function shareLocation() {
    if (locBusy !== 'none') return;
    setLocBusy('share');
    setLocNote('');
    const res = await shareEmergencyLocation();
    setLocBusy('none');
    if (!res.shared) {
      setLocNote(
        res.reason === 'denied'
          ? 'Chưa có quyền truy cập vị trí. Hãy bật quyền vị trí trong cài đặt thiết bị.'
          : 'Chưa lấy được tọa độ GPS lúc này.',
      );
    }
  }

  return (
    <Modal
      testID={testID}
      visible={visible}
      animationType="none"
      onRequestClose={handleRequestClose}
      onDismiss={onDismiss}
      onShow={() => {
        if (headingRef.current) AccessibilityInfo.sendAccessibilityEvent(headingRef.current, 'focus');
      }}
    >
      <SafeAreaProvider>
        <View style={{ flex: 1 }} accessibilityViewIsModal onAccessibilityEscape={handleRequestClose}>
          <ScreenFrame
            surface="white"
            overlay="none"
            footer={
              <View style={styles.pinnedFooter}>
                <ActionButton
                  icon="phone"
                  variant="danger"
                  label={dialLabel}
                  busy={dialing}
                  onPress={() => { void handleDial(); }}
                />
                <ActionButton
                  variant={closeVariant}
                  trailingIcon={closeTrailingIcon}
                  label={closeLabel}
                  busy={closeBusy}
                  busyLabel={closeBusyLabel}
                  disabled={closeDisabled}
                  hideDisabledReason
                  onPress={handleClose}
                />
                {unavailable && <TextBlock role="alert" tone="danger" text="Không mở được trình gọi trên thiết bị này." />}
                {footerExtra}
              </View>
            }
          >
            <View style={styles.modalBody}>
              <View style={styles.heroHeader}>
                <View style={styles.headingRow}>
                  <View style={{ flex: 1 }}>
                    <TextBlock
                      ref={headingRef}
                      variant="heading"
                      role="header"
                      tone="danger"
                      text={heading}
                      style={styles.headingText}
                    />
                  </View>
                  <View style={styles.phoneBadge}>
                    <Icon name="phone" color={colors.danger} size={18} />
                    <TextBlock tone="danger" variant="action" tabular text={phone} style={styles.phoneText} />
                  </View>
                </View>
                {!!prompt && <TextBlock variant="caption" text={prompt} />}
                {callStartedAt !== null && (
                  <View style={styles.timerRow}>
                    <View style={styles.timerPill}>
                      <Icon name="clock" color={colors.danger} size={14} />
                      <TextBlock variant="caption" tone="danger" tabular text={formatElapsedSeconds(elapsedSec)} />
                    </View>
                  </View>
                )}
              </View>

              <View style={styles.stepsCard}>
                <View style={styles.stepsHeader}>
                  <Icon name="shield-check" color={colors.danger} size={18} />
                  <TextBlock variant="action" tone="danger" text="4 bước sơ cứu trong lúc chờ hỗ trợ" />
                </View>
                {FIRST_AID_STEPS.map((step, index) => (
                  <View key={String(index)} style={styles.stepRow}>
                    <View style={styles.stepBadge}>
                      <TextBlock variant="caption" tone="onStrong" text={String(index + 1)} style={styles.stepNum} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <TextBlock variant="caption" text={step} style={styles.stepText} />
                    </View>
                  </View>
                ))}
              </View>

              <View style={styles.supportSection}>
                <TextBlock variant="caption" tone="inkMuted" text="Hỗ trợ định vị khẩn cấp" />
                <ActionButton
                  variant="secondary"
                  icon="map-pin"
                  label="Xem cơ sở y tế gần nhất"
                  busy={locBusy === 'map'}
                  busyLabel="Đang mở bản đồ…"
                  onPress={() => { void findHospital(); }}
                />
                <ActionButton
                  variant="secondary"
                  icon="info"
                  label="Chia sẻ vị trí khẩn cấp"
                  busy={locBusy === 'share'}
                  busyLabel="Đang lấy vị trí…"
                  onPress={() => { void shareLocation(); }}
                />
                {!!locNote && <TextBlock role="alert" variant="caption" tone="danger" text={locNote} />}
              </View>
            </View>
          </ScreenFrame>
          <OfflinePopupOverlay />
        </View>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalBody: {
    gap: 12,
  },
  heroHeader: {
    gap: 8,
  },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.gap,
  },
  headingText: {
    fontSize: 20,
    lineHeight: 26,
  },
  phoneBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.control,
    backgroundColor: colors.offlineSurface,
  },
  phoneText: {
    fontSize: 18,
    lineHeight: 22,
  },
  timerRow: {
    flexDirection: 'row',
  },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.offlineSurface,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  stepsCard: {
    gap: 8,
    padding: 12,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: 'rgba(183, 41, 54, 0.35)',
    backgroundColor: colors.offlineSurface,
  },
  stepsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  stepBadge: {
    width: 20,
    height: 20,
    borderRadius: radius.pill,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  stepNum: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
  },
  stepText: {
    fontSize: 14,
    lineHeight: 20,
  },
  supportSection: {
    gap: 8,
  },
  pinnedFooter: {
    gap: space.gap,
  },
});
