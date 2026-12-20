import { useNetworkState } from 'expo-network';
import { type ComponentRef, useEffect, useRef, useState } from 'react';
import { BackHandler, Keyboard, StyleSheet, type TextInput, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { space } from '@/design/tokens';
import { DateField } from '@/shared/forms/DateField';
import { Field } from '@/shared/forms/Field';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { TextBlock } from '@/shared/ui/TextBlock';

import { decodeVitalSign, emptyVitalsDraft, validateVitalsDraft, type VitalsDraft } from './vitals';

type Props = {
  client: ReturnType<typeof createClient>;
  examId: number;
  onBack: () => void;
  onSaved: () => void;
};

export function VitalsFormScreen({ client, examId, onBack, onSaved }: Props) {
  const [draft, setDraft] = useState<VitalsDraft>(emptyVitalsDraft);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const locked = useRef(false);
  const live = useRef(false);
  const respRef = useRef<ComponentRef<typeof TextInput>>(null);
  const sysRef = useRef<ComponentRef<typeof TextInput>>(null);
  const diaRef = useRef<ComponentRef<typeof TextInput>>(null);
  const spo2Ref = useRef<ComponentRef<typeof TextInput>>(null);
  const tempRef = useRef<ComponentRef<typeof TextInput>>(null);
  const consRef = useRef<ComponentRef<typeof TextInput>>(null);

  const network = useNetworkState();
  const offline = network.isConnected === false || network.isInternetReachable === false;

  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!saving) onBack();
      return true;
    });
    return () => sub.remove();
  }, [saving, onBack]);

  const check = validateVitalsDraft(examId, draft);
  const errors = submitted ? check.errors : {};

  function edit<K extends keyof VitalsDraft>(key: K, value: VitalsDraft[K]) {
    if (saving) return;
    setDraft(cur => ({ ...cur, [key]: value }));
    if (message) setMessage('');
  }

  async function save() {
    if (locked.current || saving || offline) return;
    setSubmitted(true);
    if (!check.valid) {
      setMessage(
        check.emptyValues
          ? 'Nhập ít nhất một chỉ số sinh hiệu trước khi lưu.'
          : 'Vui lòng kiểm tra lại các chỉ số sinh hiệu.',
      );
      return;
    }

    locked.current = true;
    Keyboard.dismiss();
    setSaving(true);
    setMessage('');

    try {
      await client.write('A59', { body: check.body }, decodeVitalSign(examId));
      if (!live.current) return;
      client.invalidate('A68');
      onSaved();
    } catch (err) {
      if (!live.current) return;
      if (err instanceof RequestError && (err.kind === 'network' || err.kind === 'timeout')) {
        setMessage('Lỗi kết nối. Hãy kiểm tra lại lịch đo sinh hiệu trước khi ghi lại.');
      } else if (err instanceof RequestError && err.status === 403) {
        setMessage('Bạn không có quyền thêm lần đo cho lượt khám này.');
      } else {
        setMessage('Không thể lưu lần đo sinh hiệu. Vui lòng thử lại.');
      }
    } finally {
      locked.current = false;
      if (live.current) setSaving(false);
    }
  }

  return (
    <ScreenFrame
      title="Thêm lần đo sinh hiệu"
      safeInsets={{ top: 0, bottom: 0 }}
      onBack={saving ? undefined : onBack}
      footer={
        <ActionButton
          icon="save"
          label="Lưu lần đo"
          busyLabel="Đang lưu…"
          busy={saving}
          disabled={offline}
          disabledReason={offline ? 'Kết nối mạng để lưu.' : undefined}
          onPress={() => { void save(); }}
        />
      }
    >
      <DateField
        label="Thời điểm đo"
        mode="datetime"
        value={draft.measuredAt || null}
        disabled={saving}
        onChange={v => edit('measuredAt', v)}
      />

      <View style={styles.row}>
        <View style={styles.col}>
          <Field
            label="Mạch (lần/phút)"
            icon="heart-pulse"
            value={draft.heartRate}
            error={errors.heartRate}
            disabled={saving}
            keyboardType="number-pad"
            returnKeyType="next"
            onChange={v => edit('heartRate', v)}
            onSubmitEditing={() => respRef.current?.focus()}
          />
        </View>
        <View style={styles.col}>
          <Field
            ref={respRef}
            label="Nhịp thở (l/p)"
            icon="activity"
            value={draft.respiratoryRate}
            error={errors.respiratoryRate}
            disabled={saving}
            keyboardType="number-pad"
            returnKeyType="next"
            onChange={v => edit('respiratoryRate', v)}
            onSubmitEditing={() => sysRef.current?.focus()}
          />
        </View>
      </View>

      <View style={styles.row}>
        <View style={styles.col}>
          <Field
            ref={sysRef}
            label="HA tâm thu (mmHg)"
            value={draft.systolicBp}
            error={errors.systolicBp}
            disabled={saving}
            keyboardType="number-pad"
            returnKeyType="next"
            onChange={v => edit('systolicBp', v)}
            onSubmitEditing={() => diaRef.current?.focus()}
          />
        </View>
        <View style={styles.col}>
          <Field
            ref={diaRef}
            label="HA tâm trương (mmHg)"
            value={draft.diastolicBp}
            error={errors.diastolicBp}
            disabled={saving}
            keyboardType="number-pad"
            returnKeyType="next"
            onChange={v => edit('diastolicBp', v)}
            onSubmitEditing={() => spo2Ref.current?.focus()}
          />
        </View>
      </View>

      <View style={styles.row}>
        <View style={styles.col}>
          <Field
            ref={spo2Ref}
            label="SpO₂ (%)"
            value={draft.oxygenSaturation}
            error={errors.oxygenSaturation}
            disabled={saving}
            keyboardType="decimal-pad"
            returnKeyType="next"
            onChange={v => edit('oxygenSaturation', v)}
            onSubmitEditing={() => tempRef.current?.focus()}
          />
        </View>
        <View style={styles.col}>
          <Field
            ref={tempRef}
            label="Nhiệt độ (°C)"
            icon="thermometer"
            value={draft.temperature}
            error={errors.temperature}
            disabled={saving}
            keyboardType="decimal-pad"
            returnKeyType="next"
            onChange={v => edit('temperature', v)}
            onSubmitEditing={() => consRef.current?.focus()}
          />
        </View>
      </View>

      <Field
        ref={consRef}
        label="Mức độ ý thức"
        icon="info"
        value={draft.consciousnessLevel}
        disabled={saving}
        returnKeyType="done"
        onChange={v => edit('consciousnessLevel', v)}
      />
      {!!message && <TextBlock role="alert" tone="danger" text={message} />}
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: space.gap,
  },
  col: {
    flex: 1,
  },
});
