import { useNetworkState } from 'expo-network';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, Keyboard } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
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
      onBack={saving ? undefined : onBack}
      footer={
        <ActionButton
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
      <Field
        label="Mạch (lần/phút)"
        value={draft.heartRate}
        error={errors.heartRate}
        disabled={saving}
        keyboardType="number-pad"
        onChange={v => edit('heartRate', v)}
      />
      <Field
        label="Huyết áp tâm thu (mmHg)"
        value={draft.systolicBp}
        error={errors.systolicBp}
        disabled={saving}
        keyboardType="number-pad"
        onChange={v => edit('systolicBp', v)}
      />
      <Field
        label="Huyết áp tâm trương (mmHg)"
        value={draft.diastolicBp}
        error={errors.diastolicBp}
        disabled={saving}
        keyboardType="number-pad"
        onChange={v => edit('diastolicBp', v)}
      />
      <Field
        label="Nhịp thở (lần/phút)"
        value={draft.respiratoryRate}
        error={errors.respiratoryRate}
        disabled={saving}
        keyboardType="number-pad"
        onChange={v => edit('respiratoryRate', v)}
      />
      <Field
        label="SpO₂ (%)"
        value={draft.oxygenSaturation}
        error={errors.oxygenSaturation}
        disabled={saving}
        keyboardType="decimal-pad"
        onChange={v => edit('oxygenSaturation', v)}
      />
      <Field
        label="Nhiệt độ (°C)"
        value={draft.temperature}
        error={errors.temperature}
        disabled={saving}
        keyboardType="decimal-pad"
        onChange={v => edit('temperature', v)}
      />
      <Field
        label="Mức độ ý thức"
        value={draft.consciousnessLevel}
        disabled={saving}
        onChange={v => edit('consciousnessLevel', v)}
      />
      {!!message && <TextBlock role="alert" tone="danger" text={message} />}
    </ScreenFrame>
  );
}
