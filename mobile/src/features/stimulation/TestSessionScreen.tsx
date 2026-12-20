import { useNetworkState } from 'expo-network';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, Keyboard } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { ChoiceGroup } from '@/shared/forms/ChoiceGroup';
import { Field } from '@/shared/forms/Field';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';

import {
  decodeStimulationSession,
  type StimulationDraft,
  type StimulationSession,
  validateStimulationDraft,
} from './stimulation';

const YES_NO = [
  { id: 'true', label: 'Có' },
  { id: 'false', label: 'Không' },
];

type Props = {
  client: ReturnType<typeof createClient>;
  recordId: number;
  examId: number;
  isResponsibleDoctor: boolean;
  existing?: StimulationSession;
  onBack: () => void;
  onSaved: () => void;
};

export function TestSessionScreen({
  client,
  recordId,
  examId,
  isResponsibleDoctor,
  existing,
  onBack,
  onSaved,
}: Props) {
  const [draft, setDraft] = useState<StimulationDraft>(() => ({
    antihistamineDiscontinued:
      existing?.antihistamineDiscontinued == null ? '' : (String(existing.antihistamineDiscontinued) as 'true' | 'false'),
    antihistamineDays:
      existing?.antihistamineDiscontinuationDays != null ? String(existing.antihistamineDiscontinuationDays) : '',
    corticosteroidDiscontinued:
      existing?.corticosteroidDiscontinued == null ? '' : (String(existing.corticosteroidDiscontinued) as 'true' | 'false'),
    corticosteroidDays:
      existing?.corticosteroidDiscontinuationDays != null ? String(existing.corticosteroidDiscontinuationDays) : '',
  }));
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

  const check = validateStimulationDraft(draft);
  const errors = submitted ? check.errors : {};

  async function save() {
    if (!isResponsibleDoctor || locked.current || saving || offline) return;
    setSubmitted(true);
    if (!check.valid) {
      setMessage('Vui lòng kiểm tra lại thông tin phiên nghiệm pháp.');
      return;
    }

    locked.current = true;
    Keyboard.dismiss();
    setSaving(true);
    setMessage('');

    try {
      await client.write(
        'A125',
        { path: { record_id: String(recordId), exam_id: String(examId) }, body: check.body },
        decodeStimulationSession(examId),
      );
      if (!live.current) return;
      client.invalidate('A124');
      onSaved();
    } catch (err) {
      if (!live.current) return;
      if (err instanceof RequestError && err.status === 403) {
        setMessage('Chỉ bác sĩ phụ trách lượt khám này mới có quyền lưu thông tin phiên test.');
      } else if (err instanceof RequestError && (err.kind === 'network' || err.kind === 'timeout')) {
        setMessage('Lỗi kết nối. Vui lòng tải lại V trước khi thử lại.');
      } else {
        setMessage('Không thể lưu thông tin phiên nghiệm pháp.');
      }
    } finally {
      locked.current = false;
      if (live.current) setSaving(false);
    }
  }

  return (
    <ScreenFrame
      title="Thông tin phiên nghiệm pháp"
      safeInsets={{ top: 0, bottom: 0 }}
      onBack={saving ? undefined : onBack}
      footer={
        isResponsibleDoctor ? (
          <ActionButton
            icon="save"
            label="Lưu thông tin phiên"
            busyLabel="Đang lưu…"
            busy={saving}
            disabled={offline}
            disabledReason={offline ? 'Kết nối mạng để lưu.' : undefined}
            onPress={() => { void save(); }}
          />
        ) : undefined
      }
    >
      {!isResponsibleDoctor && (
        <StatusPanel
          state="error"
          message="Bạn không phải bác sĩ phụ trách lượt khám này nên không thể chỉnh sửa phiên nghiệm pháp."
        />
      )}

      <ChoiceGroup
        label="Đã ngừng thuốc kháng histamine"
        required
        mode="single"
        layout="row"
        items={YES_NO}
        value={draft.antihistamineDiscontinued}
        error={errors.antihistamineDiscontinued}
        disabled={saving || !isResponsibleDoctor}
        onChange={v => setDraft(cur => ({ ...cur, antihistamineDiscontinued: v as StimulationDraft['antihistamineDiscontinued'] }))}
      />
      {draft.antihistamineDiscontinued === 'true' && (
        <Field
          label="Số ngày ngừng kháng histamine"
          required
          icon="calendar"
          value={draft.antihistamineDays}
          error={errors.antihistamineDays}
          disabled={saving || !isResponsibleDoctor}
          keyboardType="number-pad"
          onChange={v => setDraft(cur => ({ ...cur, antihistamineDays: v }))}
        />
      )}

      <ChoiceGroup
        label="Đã ngừng thuốc corticosteroid"
        required
        mode="single"
        layout="row"
        items={YES_NO}
        value={draft.corticosteroidDiscontinued}
        error={errors.corticosteroidDiscontinued}
        disabled={saving || !isResponsibleDoctor}
        onChange={v => setDraft(cur => ({ ...cur, corticosteroidDiscontinued: v as StimulationDraft['corticosteroidDiscontinued'] }))}
      />
      {draft.corticosteroidDiscontinued === 'true' && (
        <Field
          label="Số ngày ngừng corticosteroid"
          required
          icon="calendar"
          value={draft.corticosteroidDays}
          error={errors.corticosteroidDays}
          disabled={saving || !isResponsibleDoctor}
          keyboardType="number-pad"
          onChange={v => setDraft(cur => ({ ...cur, corticosteroidDays: v }))}
        />
      )}

      {!!message && <TextBlock role="alert" tone="danger" text={message} />}
    </ScreenFrame>
  );
}
