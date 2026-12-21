import { ReactNode, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AccessibilityInfo, HostInstance, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { Icon } from '@/design/icons/Icon';
import { colors, radius, sizes, space } from '@/design/tokens';
import { openNearestHospital, shareEmergencyLocation } from '@/platform/location/location';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { TextBlock } from '@/shared/ui/TextBlock';
import { Pack } from './api/config';
import { Gate } from './gate';
import { ScreeningMode } from './ScreeningMode';
import stepZero from './step-zero.vi.json';

type Props = { gate: Gate; pack: Pack; online: boolean; message: string; children?: ReactNode };

export function Questionnaire({ gate, pack, online, message, children }: Props) {
  const state = useSyncExternalStore(gate.subscribe, gate.snapshot);
  const trigger = useRef<HostInstance | null>(null);
  const rows = useRef(new Map<string, HostInstance>());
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
  const phone = pack.default_emergency_phone;
  const feedback = write === 'unknown' && <TextBlock role="alert" text="Chưa xác minh được kết quả. Ứng dụng sẽ không tự gửi lại." />;

  return <>
    <View style={{ flex: 1 }} accessibilityElementsHidden={overlay} importantForAccessibility={overlay ? 'no-hide-descendants' : 'auto'}>
      <ScreenFrame footer={warning ?
        <ActionButton variant="danger" icon="phone" label={'Gọi ' + phone}
          busy={state.dialing} onPress={() => void gate.dial(online)} /> : undefined}>
        <ScreeningMode online={online} />
        <TextBlock text={stepZero.prompt} />
        {!online && !state.none && !!message && <TextBlock announce text={message} />}
        {warning && feedback}
        {pack.questions.map(({ field_key: key, description }) => {
          const checked = state.selected.includes(key);
          return <Pressable key={key} ref={node => { if (node) rows.current.set(key, node); else rows.current.delete(key); }}
            accessibilityRole="checkbox" accessibilityLabel={description}
            accessibilityState={{ checked, disabled: locked }} disabled={locked}
            style={({ pressed }) => [styles.row, (checked || pressed) && styles.active]}
            onPress={() => { trigger.current = rows.current.get(key) ?? null; gate.select(key); }}>
            <View style={[styles.box, checked && styles.boxChecked]}>
              {checked && <Icon name="check" color={colors.onStrong} size={16} />}
            </View>
            <View style={{ flex: 1 }}>
              <TextBlock text={description} />
            </View>
          </Pressable>;
        })}
        <Pressable accessibilityRole="button" accessibilityLabel="Không có dấu hiệu nào"
          accessibilityState={{ busy: write === 'sending' && !warning, disabled: !!write && !reviewing }}
          disabled={!!write && !reviewing}
          style={({ pressed }) => [styles.row, (state.none || pressed) && styles.active]}
          onPress={() => {
            if (!gate.snapshot().none) gate.select();
            if (online) void gate.send();
          }}>
          <Icon name={state.none ? 'check-circle' : 'shield-check'} color={colors.primary} size={22} />
          <View style={{ flex: 1 }}>
            <TextBlock variant="action" tone="primary" text="Không có dấu hiệu nào" />
          </View>
        </Pressable>
        {state.none && !write && <TextBlock announce text={online
          ? 'Nhấn lại “Không có dấu hiệu nào” để gửi.'
          : [message, 'Chưa gửi lựa chọn. Nhấn lại khi ở chế độ Online.'].filter(Boolean).join(' ')} />}
        {write === 'sending' && !warning && <TextBlock announce text="Đang gửi lựa chọn…" />}
        {!warning && feedback}
        {!overlay && state.unavailable && <TextBlock role="alert" text="Không mở được trình gọi trên thiết bị này." />}
        {gate.canEnterLogin() && children}
      </ScreenFrame>
    </View>
    <EmergencyPanel gate={gate} pack={pack} online={online} restore={restore}>{feedback}</EmergencyPanel>
  </>;
}

function EmergencyPanel({ gate, pack, online, restore, children }: Omit<Props, 'message'> & { restore: () => void }) {
  const heading = useRef<HostInstance>(null);
  const state = useSyncExternalStore(gate.subscribe, gate.snapshot);
  const [locBusy, setLocBusy] = useState<'none' | 'map' | 'share'>('none');
  const [locNote, setLocNote] = useState('');
  const { consent, overlay } = state;
  const close = () => {
    setLocNote('');
    gate.show(false);
  };
  const phone = pack.default_emergency_phone;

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

  const emergency = <>
    {consent !== true && <TextBlock variant="action" text={stepZero.confirmation} />}
    <TextBlock tone="danger" variant="question" text={phone} />
    <TextBlock
      variant="caption"
      text="Trong lúc chờ hỗ trợ: nằm đầu thấp, kê cao chân, không đứng dậy đột ngột. Nếu có bút Adrenalin, tiêm mặt ngoài giữa đùi."
    />
    <ActionButton icon="phone" variant="danger" label={consent === true ? 'Gọi ' + phone : 'Đồng ý gọi'}
      busy={state.dialing} onPress={() => void gate.dial(online)} />
    <ActionButton variant="secondary" icon="map-pin" label="Xem cơ sở y tế gần nhất"
      busy={locBusy === 'map'} busyLabel="Đang mở bản đồ…" onPress={() => void findHospital()} />
    <ActionButton variant="secondary" icon="info" label="Chia sẻ vị trí khẩn cấp"
      busy={locBusy === 'share'} busyLabel="Đang lấy vị trí…" onPress={() => void shareLocation()} />
    <ActionButton variant="secondary" label={consent === true ? 'Quay lại' : 'Từ chối gọi'}
      onPress={() => { if (consent === undefined) gate.decide(false, online); close(); }} />
    {!!locNote && <TextBlock role="alert" variant="caption" text={locNote} />}
    {state.unavailable && <TextBlock role="alert" text="Không mở được trình gọi trên thiết bị này." />}
  </>;

  return <Modal testID="emergency-panel" visible={overlay} animationType="none" onRequestClose={close} onDismiss={restore}
    onShow={() => { if (heading.current) AccessibilityInfo.sendAccessibilityEvent(heading.current, 'focus'); }}>
    <SafeAreaProvider>
      <View style={{ flex: 1 }} accessibilityViewIsModal onAccessibilityEscape={close}>
        <ScreenFrame centered overlay="none">
          <TextBlock ref={heading} variant="question" role="header" tone="danger" text={pack.emergency_warning_message} />
          {emergency}
          {children}
        </ScreenFrame>
      </View>
    </SafeAreaProvider>
  </Modal>;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row', alignItems: 'center', gap: space.padding, padding: space.padding,
    minHeight: sizes.target, borderRadius: radius.card, borderColor: colors.divider, borderWidth: sizes.focus
  },
  box: {
    minHeight: sizes.icon, minWidth: sizes.icon, alignItems: 'center', justifyContent: 'center',
    borderWidth: sizes.focus, borderColor: colors.disabled, borderRadius: space.gap, backgroundColor: colors.surface,
  },
  boxChecked: { backgroundColor: colors.primary, borderColor: colors.primary },
  active: { backgroundColor: colors.selected, borderColor: colors.primary },
});
