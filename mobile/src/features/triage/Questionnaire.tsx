import { ReactNode, useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { AccessibilityInfo, HostInstance, Platform, StyleSheet, View } from 'react-native';

import { showOfflinePopup, useOffline } from '@/core/network/offline';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, shadows, sizes, space } from '@/design/tokens';
import { haptics } from '@/shared/motion/haptics';
import { PressableScale } from '@/shared/motion/PressableScale';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { TextBlock } from '@/shared/ui/TextBlock';
import { Pack } from './api/config';
import { EmergencyGuidanceModal } from './EmergencyGuidanceModal';
import { Gate } from './gate';
import { ScreeningMode } from './ScreeningMode';
import stepZero from './step-zero.vi.json';

type Props = { gate: Gate; pack: Pack; online: boolean; message: string; children?: ReactNode };

export function Questionnaire({ gate, pack, online, message, children }: Props) {
  const state = useSyncExternalStore(gate.subscribe, gate.snapshot);
  const offline = useOffline();
  const canReachServer = online && !offline;
  const trigger = useRef<HostInstance | null>(null);
  const confirmRef = useRef<HostInstance>(null);
  const { overlay, warning, write } = state;
  const reviewing = gate.reviewingRefusal();
  const locked = !!write && !reviewing && (write === 'saved' || warning);
  const restore = useCallback(() => {
    if (trigger.current && !gate.snapshot().overlay) {
      AccessibilityInfo.sendAccessibilityEvent(trigger.current, 'focus');
      trigger.current = null;
    }
  }, [gate]);
  useEffect(() => {
    if (!overlay && Platform.OS === 'android') {
      const frame = requestAnimationFrame(restore);
      return () => cancelAnimationFrame(frame);
    }
  }, [overlay, restore]);
  const handleProceedToLogin = useCallback(() => {
    if (!canReachServer) {
      showOfflinePopup(
        'Bạn đang ngoại tuyến. Vui lòng kết nối mạng để gửi kết quả sàng lọc và tiếp tục đăng nhập.',
      );
      return;
    }
    if (state.write === 'unknown') return;
    gate.proceedToLogin(canReachServer);
  }, [canReachServer, gate, state.write]);
  const phone = pack.default_emergency_phone;
  const feedback = write === 'unknown' && <TextBlock role="alert" text="Chưa xác minh được kết quả. Ứng dụng sẽ không tự gửi lại." />;

  return <>
    <View style={{ flex: 1 }} accessibilityElementsHidden={overlay} importantForAccessibility={overlay ? 'no-hide-descendants' : 'auto'}>
      <ScreenFrame overlay="ambient" footer={warning && !overlay ? (
        <View style={styles.warningFooter}>
          <ActionButton variant="danger" icon="phone" label={'Gọi ' + phone}
            busy={state.dialing} onPress={() => void gate.dial(canReachServer)} />
          <ActionButton
            variant="secondary"
            trailingIcon="arrow-right"
            label="Đến đăng nhập"
            busy={!!state.proceedToLogin && write === 'sending'}
            busyLabel="Đang chuyển sang đăng nhập…"
            disabled={canReachServer && write === 'unknown'}
            hideDisabledReason
            onPress={handleProceedToLogin}
          />
        </View>
      ) : undefined}>
        <ScreeningMode online={canReachServer} />
        <TextBlock tone="inkMuted" text={stepZero.prompt} />
        {!canReachServer && !state.none && !!message && <TextBlock announce text={message} />}
        {warning && feedback}
        <View style={styles.list}>
          {pack.questions.map(({ field_key: key, description }) => {
            const checked = state.selected.includes(key);
            return <PressableScale key={key}
              scaleTo={0.985}
              accessibilityRole="checkbox" accessibilityLabel={description}
              accessibilityState={{ checked, disabled: locked }} disabled={locked}
              style={({ pressed }) => [styles.row, (checked || pressed) && styles.active]}
              onPress={() => {
                haptics.impact('medium');
                gate.select(key);
              }}>
              <View style={[styles.box, checked && styles.boxChecked]}>
                {checked && <Icon name="check" color={colors.onStrong} size={16} />}
              </View>
              <View style={{ flex: 1 }}>
                <TextBlock text={description} />
              </View>
            </PressableScale>;
          })}
          <View style={styles.confirmBlock}>
            <ActionButton
              ref={confirmRef}
              label="Xác nhận"
              trailingIcon="arrow-right"
              disabled={state.selected.length === 0 || (locked && !warning)}
              hideDisabledReason
              onPress={() => {
                haptics.impact('medium');
                trigger.current = confirmRef.current;
                gate.confirm();
              }}
            />
          </View>
          <View style={styles.orRow} accessible={false}>
            <View style={styles.orLine} />
            <TextBlock variant="caption" tone="inkMuted" text="Hoặc" style={styles.orLabel} />
            <View style={styles.orLine} />
          </View>
          <PressableScale
            scaleTo={0.985}
            accessibilityRole="button" accessibilityLabel="Không có dấu hiệu nào"
            accessibilityState={{ busy: write === 'sending' && !warning, disabled: !!write && !reviewing }}
            disabled={!!write && !reviewing}
            style={({ pressed }) => [styles.row, styles.safeRow, (state.none || pressed) && styles.active]}
            onPress={() => {
              haptics.selection();
              if (!gate.snapshot().none) gate.select();
              if (canReachServer) {
                void gate.send();
              } else {
                showOfflinePopup(
                  'Bạn đang ngoại tuyến. Vui lòng kết nối mạng để gửi kết quả sàng lọc và tiếp tục đăng nhập.',
                );
              }
            }}>
            <Icon name={state.none ? 'check-circle' : 'shield-check'} color={colors.primary} size={22} />
            <View style={{ flex: 1 }}>
              <TextBlock variant="action" tone="primary" text="Không có dấu hiệu nào" />
            </View>
          </PressableScale>
        </View>
        {state.none && !write && <TextBlock announce text={canReachServer
          ? 'Nhấn lại “Không có dấu hiệu nào” để gửi.'
          : [message, 'Chưa gửi lựa chọn. Nhấn lại khi ở chế độ Online.'].filter(Boolean).join(' ')} />}
        {write === 'sending' && !warning && <TextBlock announce text="Đang gửi lựa chọn…" />}
        {!warning && feedback}
        {!overlay && state.unavailable && <TextBlock role="alert" text="Không mở được trình gọi trên thiết bị này." />}
        {!overlay && children}
      </ScreenFrame>
    </View>
    <EmergencyPanel gate={gate} pack={pack} online={canReachServer} restore={restore} onProceedToLogin={handleProceedToLogin}>
      {feedback}
    </EmergencyPanel>
  </>;
}

function EmergencyPanel({
  gate,
  pack,
  online,
  restore,
  onProceedToLogin,
  children,
}: Omit<Props, 'message'> & { restore: () => void; onProceedToLogin: () => void }) {
  const state = useSyncExternalStore(gate.subscribe, gate.snapshot);
  const { consent, overlay, write } = state;
  const phone = pack.default_emergency_phone;
  const dismiss = () => gate.show(false);

  return (
    <EmergencyGuidanceModal
      visible={overlay}
      testID="emergency-panel"
      heading={pack.emergency_warning_message}
      prompt={consent !== true ? stepZero.confirmation : undefined}
      phone={phone}
      dialLabel={consent === true ? 'Gọi ' + phone : 'Đồng ý gọi'}
      dialing={state.dialing}
      unavailable={state.unavailable}
      closeLabel="Đến đăng nhập"
      closeVariant="secondary"
      closeTrailingIcon="arrow-right"
      closeBusy={!!state.proceedToLogin && write === 'sending'}
      closeBusyLabel="Đang chuyển sang đăng nhập…"
      closeDisabled={online && write === 'unknown'}
      onDial={() => gate.dial(online)}
      onClose={onProceedToLogin}
      onRequestClose={dismiss}
      onDismiss={restore}
      footerExtra={children}
    />
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 10,
  },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: space.padding, padding: space.padding,
    minHeight: sizes.target, borderRadius: radius.card,
    backgroundColor: colors.surface,
    borderColor: colors.divider, borderWidth: 1,
    ...shadows.card,
  },
  confirmBlock: {
    marginTop: 4,
  },
  orRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
    paddingVertical: 2,
  },
  orLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.divider,
  },
  orLabel: {
    textAlign: 'center',
  },
  safeRow: {
    borderColor: colors.primary,
    borderWidth: 1.5,
  },
  warningFooter: {
    gap: space.gap,
  },
  box: {
    minHeight: sizes.icon, minWidth: sizes.icon, alignItems: 'center', justifyContent: 'center',
    borderWidth: sizes.focus, borderColor: colors.disabled, borderRadius: space.gap, backgroundColor: colors.surface,
  },
  boxChecked: { backgroundColor: colors.primary, borderColor: colors.primary },
  active: { backgroundColor: colors.selected, borderColor: colors.primary },
});
