import { useNetworkState } from 'expo-network';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, Keyboard, StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { space } from '@/design/tokens';
import { ChoiceGroup } from '@/shared/forms/ChoiceGroup';
import { DateField } from '@/shared/forms/DateField';
import { Field } from '@/shared/forms/Field';
import { calendarDay } from '@/shared/forms/values';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { TextBlock } from '@/shared/ui/TextBlock';

import {
  decodeExamDetail,
  type ExamDetail,
  validateVisitCreate,
  validateVisitUpdate,
  type VisitFormDraft,
} from '../visits';

const YES_NO = [
  { id: 'true', label: 'Có' },
  { id: 'false', label: 'Không' },
];

type Props = {
  client: ReturnType<typeof createClient>;
  recordId: number;
  existing?: ExamDetail;
  onBack: () => void;
  onSaved: (detail: ExamDetail) => void;
};

export function VisitFormScreen({ client, recordId, existing, onBack, onSaved }: Props) {
  const mode = existing ? 'edit' : 'create';
  const [draft, setDraft] = useState<VisitFormDraft>(() =>
    existing
      ? {
        examDate: existing.examDate.slice(0, 10),
        serumSampleCollected: existing.serumSampleCollected === null ? '' : String(existing.serumSampleCollected) as 'true' | 'false',
        hasFever: existing.hasFever === null ? '' : String(existing.hasFever) as 'true' | 'false',
        feverTemperatureC: existing.feverTemperatureC !== null ? String(existing.feverTemperatureC) : '',
        followUpDate: existing.followUpDate ? existing.followUpDate.slice(0, 10) : '',
        visitSummary: existing.visitSummary ?? '',
        nextVisitPlan: existing.nextVisitPlan ?? '',
        instructions: existing.instructions ?? '',
      }
      : {
        examDate: calendarDay(new Date()),
        serumSampleCollected: '',
        hasFever: '',
        feverTemperatureC: '',
        followUpDate: '',
        visitSummary: '',
        nextVisitPlan: '',
        instructions: '',
      },
  );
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

  const check = existing ? validateVisitUpdate(existing, draft) : validateVisitCreate(recordId, draft);
  const errors = submitted ? check.errors : {};

  function edit<K extends keyof VisitFormDraft>(key: K, value: VisitFormDraft[K]) {
    if (saving) return;
    setDraft(cur => ({ ...cur, [key]: value }));
    if (message) setMessage('');
  }

  async function save() {
    if (locked.current || saving || offline) return;
    setSubmitted(true);
    if (!check.valid || !check.body) {
      setMessage('Vui lòng kiểm tra lại thông tin lần khám.');
      return;
    }

    locked.current = true;
    Keyboard.dismiss();
    setSaving(true);
    setMessage('');

    try {
      const saved = existing
        ? await client.write(
          'A72',
          { path: { exam_id: String(existing.examId) }, body: check.body },
          decodeExamDetail(recordId),
        )
        : await client.write('A60', { body: check.body }, decodeExamDetail(recordId));
      if (!live.current) return;
      client.invalidate('A70');
      client.invalidate('A65');
      onSaved(saved);
    } catch (err) {
      if (!live.current) return;
      if (err instanceof RequestError && (err.kind === 'network' || err.kind === 'timeout')) {
        setMessage('Quá thời gian chờ hoặc lỗi mạng. Hãy đối chiếu lịch sử khám trước khi tạo lại.');
      } else if (err instanceof RequestError && err.status === 403) {
        setMessage('Bạn không có quyền ghi lần khám cho hồ sơ này.');
      } else {
        setMessage('Không thể lưu lần khám. Vui lòng kiểm tra lại dữ liệu.');
      }
    } finally {
      locked.current = false;
      if (live.current) setSaving(false);
    }
  }

  return (
    <ScreenFrame
      title={mode === 'create' ? 'Tạo lượt khám mới' : `Sửa lần khám #${existing?.visitNumber}`}
      safeInsets={{ top: 0, bottom: 0 }}
      onBack={saving ? undefined : onBack}
      footer={
        <ActionButton
          icon="save"
          label={mode === 'create' ? 'Lưu lượt khám' : 'Cập nhật lần khám'}
          busyLabel="Đang lưu…"
          busy={saving}
          disabled={offline}
          disabledReason={offline ? 'Kết nối mạng để lưu.' : undefined}
          onPress={() => { void save(); }}
        />
      }
    >
      {mode === 'create' && (
        <DateField
          label="Ngày khám"
          required
          mode="date"
          value={draft.examDate || null}
          disabled={saving}
          error={errors.examDate}
          onChange={v => edit('examDate', v)}
        />
      )}

      <ChoiceGroup
        label="Lấy mẫu huyết thanh"
        mode="single"
        layout="row"
        items={YES_NO}
        value={draft.serumSampleCollected}
        disabled={saving}
        onChange={v => edit('serumSampleCollected', v as VisitFormDraft['serumSampleCollected'])}
      />

      <ChoiceGroup
        label="Có sốt"
        mode="single"
        layout="row"
        items={YES_NO}
        value={draft.hasFever}
        error={errors.hasFever}
        disabled={saving}
        onChange={v => edit('hasFever', v as VisitFormDraft['hasFever'])}
      />

      {draft.hasFever === 'true' && (
        <Field
          label="Nhiệt độ sốt (°C)"
          required
          icon="thermometer"
          value={draft.feverTemperatureC}
          error={errors.feverTemperatureC}
          disabled={saving}
          keyboardType="decimal-pad"
          onChange={v => edit('feverTemperatureC', v)}
        />
      )}

      <View style={styles.group}>
        <DateField
          label="Ngày hẹn tái khám"
          mode="date"
          value={draft.followUpDate || null}
          disabled={saving}
          error={errors.followUpDate}
          onChange={v => edit('followUpDate', v)}
        />
        {!!draft.followUpDate && mode === 'create' && (
          <ActionButton variant="text" icon="trash" label="Bỏ ngày hẹn" disabled={saving} onPress={() => edit('followUpDate', '')} />
        )}
      </View>

      <Field
        label="Tóm tắt lần khám"
        value={draft.visitSummary}
        disabled={saving}
        multiline
        onChange={v => edit('visitSummary', v)}
      />
      <Field
        label="Kế hoạch lần khám tới"
        value={draft.nextVisitPlan}
        disabled={saving}
        multiline
        onChange={v => edit('nextVisitPlan', v)}
      />
      <Field
        label="Lời dặn bệnh nhân"
        value={draft.instructions}
        disabled={saving}
        multiline
        onChange={v => edit('instructions', v)}
      />

      {!!message && <TextBlock role="alert" tone="danger" text={message} />}
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.gap },
});
