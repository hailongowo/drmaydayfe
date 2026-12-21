import { useNetworkState } from 'expo-network';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, type HostInstance, Keyboard, StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { colors, radius, space } from '@/design/tokens';
import { ChoiceGroup } from '@/shared/forms/ChoiceGroup';
import { Field } from '@/shared/forms/Field';
import { FormSheet } from '@/shared/forms/FormSheet';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { IconButton } from '@/shared/ui/IconButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { SourceValue } from '@/shared/ui/SourceValue';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';

import {
  decodeStimulationResult,
  decodeStimulationResultList,
  decodeStimulationSession,
  decodeTestTypes,
  type StimulationDraft,
  type StimulationResultDraft,
  type StimulationResultItem,
  type StimulationSession,
  type TestTypeItem,
  validateStimulationDraft,
  validateStimulationResultDraft,
} from './stimulation';

const YES_NO = [
  { id: 'true', label: 'Có' },
  { id: 'false', label: 'Không' },
];

const RESULT_OPTIONS = [
  { id: 'Duong_tinh', label: 'Dương tính' },
  { id: 'Am_tinh', label: 'Âm tính' },
  { id: 'Khong_xac_dinh', label: 'Không xác định' },
];

function emptyResultDraft(item?: StimulationResultItem | null): StimulationResultDraft {
  return {
    testTypeId: item ? String(item.testTypeId) : '',
    result: item?.result ?? '',
    otherTriggerName: item?.otherTriggerName ?? '',
    numericThreshold: item?.numericThreshold != null ? String(item.numericThreshold) : '',
    textThreshold: item?.textThreshold ?? '',
    unit: item?.unit ?? '',
    itchNrs: item?.itchNrsScore != null ? String(item.itchNrsScore) : '',
    painNrs: item?.painNrsScore != null ? String(item.painNrsScore) : '',
    burningNrs: item?.burningNrsScore != null ? String(item.burningNrsScore) : '',
  };
}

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
  const [session, setSession] = useState<StimulationSession | undefined>(existing);
  const [testTypes, setTestTypes] = useState<TestTypeItem[]>([]);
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
  const [banner, setBanner] = useState('');

  // P808 result row sheet & delete confirm
  const [resultSheetOpen, setResultSheetOpen] = useState(false);
  const [editingResult, setEditingResult] = useState<StimulationResultItem | null>(null);
  const [resultDraft, setResultDraft] = useState<StimulationResultDraft>(() => emptyResultDraft());
  const [savingResult, setSavingResult] = useState(false);
  const [resultError, setResultError] = useState('');
  const [confirmDeleteResult, setConfirmDeleteResult] = useState<StimulationResultItem | null>(null);
  const [deletingResult, setDeletingResult] = useState(false);
  const deleteTriggerRef = useRef<HostInstance>(null);

  const locked = useRef(false);
  const live = useRef(false);
  const network = useNetworkState();
  const offline = network.isConnected === false || network.isInternetReachable === false;

  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  useEffect(() => {
    if (!isResponsibleDoctor) return;
    let mounted = true;
    const q = client.get('A119', {}, decodeTestTypes);
    void q.promise
      .then(list => { if (mounted) setTestTypes(list); })
      .catch(() => { });
    return () => {
      mounted = false;
      q.release();
    };
  }, [client, isResponsibleDoctor]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (resultSheetOpen) return false;
      if (!saving && !savingResult) onBack();
      return true;
    });
    return () => sub.remove();
  }, [resultSheetOpen, saving, savingResult, onBack]);

  async function refreshSession() {
    client.invalidate('A124');
    const q = client.get(
      'A124',
      { path: { record_id: String(recordId), exam_id: String(examId) } },
      decodeStimulationSession(examId),
    );
    try {
      const fresh = await q.promise;
      if (live.current) setSession(fresh);
    } catch {
      // Keep current session snapshot if reload fails.
    } finally {
      q.release();
    }
  }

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
      const saved = await client.write(
        'A125',
        { path: { record_id: String(recordId), exam_id: String(examId) }, body: check.body },
        decodeStimulationSession(examId),
      );
      if (!live.current) return;
      client.invalidate('A124');
      setSession(saved);
      onSaved();
    } catch (err) {
      if (!live.current) return;
      if (err instanceof RequestError && err.status === 403) {
        setMessage('Chỉ bác sĩ phụ trách lượt khám này mới có quyền lưu thông tin phiên test.');
      } else if (err instanceof RequestError && (err.kind === 'network' || err.kind === 'timeout')) {
        setMessage('Lỗi kết nối. Vui lòng tải lại trang trước khi thử lại.');
      } else {
        setMessage('Không thể lưu thông tin phiên nghiệm pháp.');
      }
    } finally {
      locked.current = false;
      if (live.current) setSaving(false);
    }
  }

  async function saveResultRow() {
    if (!isResponsibleDoctor || !session || savingResult || offline) return;
    const resCheck = validateStimulationResultDraft(resultDraft);
    if (!resCheck.valid || !resCheck.body) {
      setResultError(resCheck.errors.join(' '));
      return;
    }
    setSavingResult(true);
    setResultError('');
    try {
      if (editingResult) {
        await client.write(
          'A123',
          { path: { stimulation_test_result_id: String(editingResult.resultId) }, body: resCheck.body },
          decodeStimulationResult,
        );
        setBanner('Đã cập nhật dòng kết quả nghiệm pháp.');
      } else {
        await client.write(
          'A121',
          { path: { record_id: String(recordId), exam_id: String(examId) }, body: { items: [resCheck.body] } },
          decodeStimulationResultList,
        );
        setBanner('Đã thêm dòng kết quả nghiệm pháp.');
      }
      setResultSheetOpen(false);
      await refreshSession();
    } catch {
      setResultError('Không lưu được dòng kết quả nghiệm pháp.');
    } finally {
      if (live.current) setSavingResult(false);
    }
  }

  async function deleteResultRow(item: StimulationResultItem) {
    if (!isResponsibleDoctor || deletingResult || offline) return;
    setDeletingResult(true);
    try {
      await client.write(
        'A122',
        { path: { stimulation_test_result_id: String(item.resultId) } },
        () => undefined,
      );
      setConfirmDeleteResult(null);
      setBanner('Đã xóa dòng kết quả nghiệm pháp.');
      await refreshSession();
    } catch {
      setConfirmDeleteResult(null);
      setMessage('Không xóa được dòng kết quả nghiệm pháp.');
    } finally {
      if (live.current) setDeletingResult(false);
    }
  }

  const main = (
    <ScreenFrame
      title="Thông tin phiên nghiệm pháp"
      safeInsets={{ top: 0, bottom: 0 }}
      onBack={saving || savingResult ? undefined : onBack}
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
      {!!banner && <StatusPanel state="success" message={banner} />}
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

      {isResponsibleDoctor && session && (
        <View style={styles.resultsCard}>
          <View style={styles.resultsHeader}>
            <TextBlock role="header" variant="action" tone="primary" text="Kết quả chi tiết nghiệm pháp" />
            <IconButton
              icon="plus"
              label="Thêm kết quả nghiệm pháp"
              variant="tinted"
              onPress={() => {
                setEditingResult(null);
                setResultDraft(emptyResultDraft());
                setResultError('');
                setResultSheetOpen(true);
              }}
            />
          </View>
          {session.results.length === 0 ? (
            <StatusPanel state="empty" message="Chưa có dòng kết quả nghiệm pháp nào." />
          ) : (
            session.results.map(r => (
              <View key={r.resultId} style={styles.rowCard}>
                <View style={styles.resultsHeader}>
                  <TextBlock variant="action" text={r.testTypeName} />
                  <View style={styles.rowActions}>
                    <IconButton
                      icon="edit"
                      label="Sửa kết quả"
                      variant="tinted"
                      size={18}
                      onPress={() => {
                        setEditingResult(r);
                        setResultDraft(emptyResultDraft(r));
                        setResultError('');
                        setResultSheetOpen(true);
                      }}
                    />
                    <IconButton
                      icon="trash"
                      label="Xóa kết quả"
                      variant="danger"
                      size={18}
                      onPress={() => setConfirmDeleteResult(r)}
                    />
                  </View>
                </View>
                <View style={styles.grid}>
                  <SourceValue compact label="Kết quả" value={r.result ?? undefined} />
                  <SourceValue
                    compact
                    label="Ngưỡng"
                    value={r.numericThreshold != null ? r.numericThreshold : r.textThreshold ?? undefined}
                    unit={r.unit ?? undefined}
                  />
                  <SourceValue compact label="Ngứa NRS" value={r.itchNrsScore} />
                  <SourceValue compact label="Đau NRS" value={r.painNrsScore} />
                  <SourceValue compact label="Bỏng rát NRS" value={r.burningNrsScore} />
                </View>
              </View>
            ))
          )}
        </View>
      )}
    </ScreenFrame>
  );

  return (
    <>
      <FormSheet
        heading={editingResult ? 'Sửa dòng kết quả nghiệm pháp' : 'Thêm dòng kết quả nghiệm pháp'}
        visible={resultSheetOpen}
        dirty
        submitting={savingResult}
        onCancel={() => setResultSheetOpen(false)}
        onSave={() => { void saveResultRow(); }}
        disabledReason={offline ? 'Kết nối mạng để lưu.' : undefined}
        background={main}
      >
        {testTypes.length > 0 ? (
          <ChoiceGroup
            label="Loại nghiệm pháp"
            required
            mode="single"
            items={testTypes.map(t => ({ id: String(t.testTypeId), label: t.testTypeName }))}
            value={resultDraft.testTypeId}
            disabled={savingResult}
            onChange={v => setResultDraft(c => ({ ...c, testTypeId: v }))}
          />
        ) : (
          <Field
            label="Mã loại nghiệm pháp"
            required
            keyboardType="number-pad"
            value={resultDraft.testTypeId}
            disabled={savingResult}
            onChange={v => setResultDraft(c => ({ ...c, testTypeId: v }))}
          />
        )}
        <ChoiceGroup
          label="Kết quả"
          mode="single"
          layout="row"
          items={RESULT_OPTIONS}
          value={resultDraft.result}
          disabled={savingResult}
          onChange={v => setResultDraft(c => ({ ...c, result: v }))}
        />
        <Field
          label="Ngưỡng số (chỉ nhập 1 trong 2 loại ngưỡng)"
          keyboardType="decimal-pad"
          value={resultDraft.numericThreshold}
          disabled={savingResult}
          onChange={v => setResultDraft(c => ({ ...c, numericThreshold: v, ...(v.trim() ? { textThreshold: '' } : {}) }))}
        />
        <Field
          label="Ngưỡng chữ (chỉ nhập 1 trong 2 loại ngưỡng)"
          value={resultDraft.textThreshold}
          disabled={savingResult}
          onChange={v => setResultDraft(c => ({ ...c, textThreshold: v, ...(v.trim() ? { numericThreshold: '' } : {}) }))}
        />
        <Field
          label="Đơn vị"
          value={resultDraft.unit}
          disabled={savingResult}
          onChange={v => setResultDraft(c => ({ ...c, unit: v }))}
        />
        <Field
          label="Ngứa NRS (0–10)"
          keyboardType="number-pad"
          value={resultDraft.itchNrs}
          disabled={savingResult}
          onChange={v => setResultDraft(c => ({ ...c, itchNrs: v }))}
        />
        <Field
          label="Đau NRS (0–10)"
          keyboardType="number-pad"
          value={resultDraft.painNrs}
          disabled={savingResult}
          onChange={v => setResultDraft(c => ({ ...c, painNrs: v }))}
        />
        <Field
          label="Bỏng rát NRS (0–10)"
          keyboardType="number-pad"
          value={resultDraft.burningNrs}
          disabled={savingResult}
          onChange={v => setResultDraft(c => ({ ...c, burningNrs: v }))}
        />
        {!!resultError && <TextBlock role="alert" tone="danger" text={resultError} />}
      </FormSheet>

      <ConfirmDialog
        visible={!!confirmDeleteResult}
        summary="Xóa dòng kết quả nghiệm pháp?"
        detail="Thao tác này không thể hoàn tác."
        confirmLabel="Xóa"
        danger
        busy={deletingResult}
        trigger={deleteTriggerRef}
        confirm={() => {
          if (confirmDeleteResult) void deleteResultRow(confirmDeleteResult);
        }}
        cancel={() => setConfirmDeleteResult(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  resultsCard: {
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: space.padding,
  },
  resultsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.gap,
  },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
  },
  rowCard: {
    padding: space.padding,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.selected,
    gap: space.gap,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.gap,
  },
});
