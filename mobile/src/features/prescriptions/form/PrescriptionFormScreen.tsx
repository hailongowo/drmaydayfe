import { useNetworkState } from 'expo-network';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, type HostInstance, Keyboard, StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { ChoiceGroup } from '@/shared/forms/ChoiceGroup';
import { DateField } from '@/shared/forms/DateField';
import { Field } from '@/shared/forms/Field';
import { SelectField } from '@/shared/forms/SelectField';
import { calendarDay } from '@/shared/forms/values';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { IconButton } from '@/shared/ui/IconButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';

import { decodeExamHistoryList, type ExamHistoryItem } from '@/features/visits/visits';
import { formatDateVn } from '@/shared/utils/dates';

import {
  decodeMedicineList,
  decodePrescription,
  decodeStopMedication,
  type DrugDraftRow,
  type MedicineItem,
  PRESCRIPTION_STATUSES,
  type PrescriptionItem,
  STOP_PURPOSES,
  type StopDraftRow,
  type StopMedicationData,
  validatePrescriptionForm,
  validateStopInstructions,
} from '../prescriptions';

type Props = {
  client: ReturnType<typeof createClient>;
  recordId: number;
  patientId?: number;
  initialExamId?: number;
  patientName?: string;
  existing?: PrescriptionItem;
  existingStop?: StopMedicationData;
  onBack: () => void;
  onSaved: (message: string) => void;
};

let rowCounter = 0;
const nextKey = () => `row-${++rowCounter}`;

function emptyDrugRow(): DrugDraftRow {
  return {
    key: nextKey(),
    mode: 'custom',
    medicineId: '',
    customMedicineName: '',
    dosage: '',
    duration: '',
    treatmentPlanId: '',
  };
}

function emptyStopRow(): StopDraftRow {
  return {
    key: nextKey(),
    medicationToStop: '',
    stopFromDate: '',
    durationOffDays: '',
    purpose: 'Test kich thich',
    otherPurposeDetails: '',
  };
}

export function PrescriptionFormScreen({
  client,
  recordId,
  patientId,
  initialExamId,
  patientName,
  existing,
  existingStop,
  onBack,
  onSaved,
}: Props) {
  const mode = existing ? 'edit' : 'create';
  const [medicines, setMedicines] = useState<MedicineItem[]>([]);
  const [visits, setVisits] = useState<ExamHistoryItem[]>([]);
  const [selectedExamId, setSelectedExamId] = useState(
    existing?.examId ?? (initialExamId ? String(initialExamId) : ''),
  );
  const [prescribedDate, setPrescribedDate] = useState(
    existing ? existing.prescribedDate.slice(0, 10) : calendarDay(new Date()),
  );
  const [status, setStatus] = useState(existing?.prescriptionStatus ?? 'DANG_DIEU_TRI');
  const [treatmentNotes, setTreatmentNotes] = useState(existing?.treatmentNotes ?? '');
  const [stopNextTime, setStopNextTime] = useState(existing?.stopMedicationNextTime ? 'true' : 'false');
  const [medicationsToStop, setMedicationsToStop] = useState(existing?.medicationsToStopBeforeFollowUp ?? '');
  const [rows, setRows] = useState<DrugDraftRow[]>(() =>
    existing && existing.items.length > 0
      ? existing.items.map(it => ({
        key: nextKey(),
        mode: it.medicineId ? 'catalog' : 'custom',
        medicineId: it.medicineId ?? '',
        customMedicineName: it.customMedicineName ?? '',
        dosage: it.dosage,
        duration: it.duration,
        treatmentPlanId: it.treatmentPlanId ?? '',
      }))
      : [emptyDrugRow()],
  );
  const [stopRows, setStopRows] = useState<StopDraftRow[]>(() =>
    existingStop && existingStop.instructions.length > 0
      ? existingStop.instructions.map(s => ({
        key: nextKey(),
        medicationToStop: s.medicationToStop,
        stopFromDate: s.stopFromDate ? s.stopFromDate.slice(0, 10) : '',
        durationOffDays: s.durationOffDays != null ? String(s.durationOffDays) : '',
        purpose: s.purpose,
        otherPurposeDetails: s.otherPurposeDetails ?? '',
      }))
      : [],
  );

  const [saving, setSaving] = useState(false);
  const [savingStop, setSavingStop] = useState(false);
  const [confirmStopOpen, setConfirmStopOpen] = useState(false);
  const [error, setError] = useState('');
  const [stopError, setStopError] = useState('');
  const [stopBanner, setStopBanner] = useState('');
  const [savedPrescriptionId, setSavedPrescriptionId] = useState<string | undefined>(existing?.prescriptionId);

  const locked = useRef(false);
  const live = useRef(false);
  const stopTriggerRef = useRef<HostInstance>(null);
  const network = useNetworkState();
  const offline = network.isConnected === false || network.isInternetReachable === false;

  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!saving && !savingStop) onBack();
      return true;
    });
    return () => sub.remove();
  }, [saving, savingStop, onBack]);

  useEffect(() => {
    let active = true;
    const q = client.get('A129', {}, decodeMedicineList);
    void q.promise
      .then(list => { if (active) setMedicines(list); })
      .catch(() => { });
    return () => {
      active = false;
      q.release();
    };
  }, [client]);

  useEffect(() => {
    if (mode !== 'create' || !patientId) return;
    let active = true;
    const q = client.get('A70', { path: { patient_id: String(patientId) } }, decodeExamHistoryList(recordId));
    void q.promise
      .then(forRecord => {
        if (!active) return;
        setVisits(forRecord);
        if (!selectedExamId && forRecord.length > 0) {
          setSelectedExamId(String(forRecord[0].examId));
        }
      })
      .catch(() => { });
    return () => {
      active = false;
      q.release();
    };
  }, [client, mode, patientId, recordId, selectedExamId]);

  function updateRow(key: string, patch: Partial<DrugDraftRow>) {
    setRows(cur => cur.map(r => (r.key === key ? { ...r, ...patch } : r)));
    if (error) setError('');
  }

  function updateStopRow(key: string, patch: Partial<StopDraftRow>) {
    setStopRows(cur => cur.map(r => (r.key === key ? { ...r, ...patch } : r)));
    if (stopError) setStopError('');
  }

  async function savePrescription() {
    if (locked.current || saving || offline) return;
    const parsedExamId = /^\d+$/.test(selectedExamId.trim()) ? Number(selectedExamId.trim()) : undefined;
    const check = validatePrescriptionForm({
      mode: savedPrescriptionId ? 'edit' : 'create',
      recordId,
      examId: parsedExamId,
      prescribedDate,
      status,
      treatmentNotes,
      stopNextTime: stopNextTime === 'true',
      medicationsToStop,
      rows,
    });
    if (!check.valid || !check.body) {
      setError(check.errors.join(' '));
      return;
    }

    locked.current = true;
    Keyboard.dismiss();
    setSaving(true);
    setError('');

    try {
      const saved = savedPrescriptionId
        ? await client.write(
          'A97',
          { path: { prescription_id: savedPrescriptionId }, body: check.body },
          decodePrescription(recordId),
        )
        : await client.write('A94', { body: check.body }, decodePrescription(recordId));
      if (!live.current) return;
      setSavedPrescriptionId(saved.prescriptionId);
      client.invalidate('A95');
      onSaved(mode === 'create' ? `Đã lập đơn thuốc #${saved.prescriptionId}.` : `Đã cập nhật đơn thuốc #${saved.prescriptionId}.`);
    } catch (err) {
      if (!live.current) return;
      if (err instanceof RequestError && (err.status === 409 || err.code === '1005')) {
        setError('Đơn thuốc vừa được cập nhật ở nơi khác. Vui lòng quay lại và tải mới.');
      } else if (err instanceof RequestError && (err.kind === 'network' || err.kind === 'timeout')) {
        setError('Lỗi kết nối. Chưa xác nhận lưu đơn thuốc.');
      } else {
        setError('Không thể lưu đơn thuốc. Vui lòng kiểm tra lại các dòng thuốc.');
      }
    } finally {
      locked.current = false;
      if (live.current) setSaving(false);
    }
  }

  async function confirmReplaceStopInstructions() {
    if (!savedPrescriptionId || locked.current || savingStop || offline) return;
    const check = validateStopInstructions(savedPrescriptionId, stopRows);
    if (!check.valid || !check.body) {
      setConfirmStopOpen(false);
      setStopError(check.errors.join(' '));
      return;
    }

    locked.current = true;
    setSavingStop(true);
    setStopError('');

    try {
      await client.write('A98', { body: check.body }, decodeStopMedication(savedPrescriptionId));
      if (!live.current) return;
      setConfirmStopOpen(false);
      client.invalidate('A96');
      setStopBanner('Đã cập nhật bảng chỉ dẫn ngừng thuốc.');
    } catch (err) {
      if (!live.current) return;
      setConfirmStopOpen(false);
      setStopError(
        err instanceof RequestError && (err.kind === 'network' || err.kind === 'timeout')
          ? 'Lỗi kết nối khi lưu chỉ dẫn ngừng thuốc. Đơn thuốc chính không bị tạo lại; hãy đối chiếu lại chỉ dẫn.'
          : 'Không thể lưu bảng chỉ dẫn ngừng thuốc.',
      );
    } finally {
      locked.current = false;
      if (live.current) setSavingStop(false);
    }
  }

  return (
    <ScreenFrame
      title={mode === 'create' ? 'Lập đơn thuốc' : `Sửa đơn #${existing?.prescriptionId}`}
      safeInsets={{ top: 0, bottom: 0 }}
      onBack={saving || savingStop ? undefined : onBack}
      footer={
        <ActionButton
          icon="save"
          label={savedPrescriptionId ? 'Lưu cập nhật đơn thuốc' : 'Lưu đơn thuốc mới'}
          busyLabel="Đang lưu đơn…"
          busy={saving}
          disabled={offline}
          disabledReason={offline ? 'Kết nối mạng để lưu.' : undefined}
          onPress={() => { void savePrescription(); }}
        />
      }
    >
      <View style={styles.recordBanner}>
        <Icon name="folder" color={colors.primary} size={18} />
        <TextBlock
          variant="caption"
          tone="primary"
          text={`Hồ sơ #${recordId}${patientName ? ` · ${patientName}` : ''}`}
        />
      </View>

      {mode === 'create' && (
        <>
          {visits.length > 0 ? (
            <SelectField
              label="Phiên khám gắn đơn thuốc"
              required
              placeholder="Chọn phiên khám"
              items={visits.map(v => ({
                id: String(v.examId),
                label: `Lần khám #${v.visitNumber} · ${formatDateVn(v.examDate)}`,
              }))}
              value={selectedExamId}
              disabled={saving}
              onChange={setSelectedExamId}
            />
          ) : (
            <Field
              label="Mã phiên khám (exam_id)"
              required
              keyboardType="number-pad"
              value={selectedExamId}
              disabled={saving}
              onChange={setSelectedExamId}
            />
          )}
          <DateField
            label="Ngày kê đơn"
            required
            mode="date"
            value={prescribedDate || null}
            disabled={saving}
            onChange={setPrescribedDate}
          />
        </>
      )}

      <SelectField
        label="Trạng thái đơn"
        required
        items={[...PRESCRIPTION_STATUSES]}
        value={status}
        disabled={saving}
        onChange={setStatus}
      />

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Icon name="pill" color={colors.primary} size={20} />
          <TextBlock role="header" variant="action" tone="primary" text={`Danh sách thuốc (${rows.length} dòng)`} />
        </View>
        {rows.map((row, index) => (
          <View key={row.key} style={styles.rowCard}>
            <View style={styles.rowHeader}>
              <TextBlock variant="action" text={`Thuốc #${index + 1}`} />
              {rows.length > 1 && (
                <IconButton
                  icon="trash"
                  label={`Xóa thuốc #${index + 1}`}
                  variant="danger"
                  disabled={saving}
                  onPress={() => setRows(cur => cur.filter(r => r.key !== row.key))}
                />
              )}
            </View>
            <ChoiceGroup
              label="Nguồn thuốc"
              required
              mode="single"
              layout="row"
              items={[
                { id: 'catalog', label: 'Danh mục' },
                { id: 'custom', label: 'Nhập riêng' },
              ]}
              value={row.mode}
              disabled={saving}
              onChange={v =>
                updateRow(row.key, {
                  mode: v as 'catalog' | 'custom',
                  medicineId: v === 'catalog' ? row.medicineId : '',
                  customMedicineName: v === 'custom' ? row.customMedicineName : '',
                })
              }
            />
            {row.mode === 'catalog' ? (
              medicines.length > 0 ? (
                <SelectField
                  label="Thuốc trong danh mục"
                  required
                  placeholder="Chọn thuốc từ danh mục"
                  icon="pill"
                  searchable
                  items={medicines.map(m => ({ id: m.medicineId, label: m.medicineName }))}
                  value={row.medicineId}
                  disabled={saving}
                  onChange={v => updateRow(row.key, { medicineId: v })}
                />
              ) : (
                <Field
                  label="Mã thuốc trong danh mục"
                  required
                  icon="pill"
                  value={row.medicineId}
                  disabled={saving}
                  onChange={v => updateRow(row.key, { medicineId: v })}
                />
              )
            ) : (
              <Field
                label="Tên thuốc riêng"
                required
                icon="pill"
                value={row.customMedicineName}
                disabled={saving}
                onChange={v => updateRow(row.key, { customMedicineName: v })}
              />
            )}
            <View style={styles.twoCol}>
              <View style={styles.col}>
                <Field
                  label="Liều dùng"
                  required
                  value={row.dosage}
                  disabled={saving}
                  onChange={v => updateRow(row.key, { dosage: v })}
                />
              </View>
              <View style={styles.col}>
                <Field
                  label="Thời gian dùng"
                  required
                  value={row.duration}
                  disabled={saving}
                  onChange={v => updateRow(row.key, { duration: v })}
                />
              </View>
            </View>
          </View>
        ))}
        <ActionButton
          variant="secondary"
          icon="plus"
          label="Thêm dòng thuốc"
          disabled={saving}
          onPress={() => setRows(cur => [...cur, emptyDrugRow()])}
        />
      </View>

      <Field
        label="Ghi chú điều trị"
        value={treatmentNotes}
        disabled={saving}
        multiline
        onChange={setTreatmentNotes}
      />

      <ChoiceGroup
        label="Ngừng thuốc trước lần khám tới"
        required
        mode="single"
        layout="row"
        items={[
          { id: 'false', label: 'Không' },
          { id: 'true', label: 'Có' },
        ]}
        value={stopNextTime}
        disabled={saving}
        onChange={setStopNextTime}
      />
      {stopNextTime === 'true' && (
        <Field
          label="Mô tả thuốc cần ngừng trước tái khám"
          required
          value={medicationsToStop}
          disabled={saving}
          multiline
          onChange={setMedicationsToStop}
        />
      )}

      {!!error && <TextBlock role="alert" tone="danger" text={error} />}

      {savedPrescriptionId && (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Icon name="alert-circle" color={colors.primary} size={20} />
            <View style={{ flex: 1 }}>
              <TextBlock
                role="header"
                variant="action"
                tone="primary"
                text="Bảng chỉ dẫn ngừng thuốc (giao dịch riêng)"
              />
            </View>
          </View>
          {!!stopBanner && <StatusPanel state="success" message={stopBanner} />}
          {stopRows.map((row, idx) => (
            <View key={row.key} style={styles.rowCard}>
              <View style={styles.rowHeader}>
                <TextBlock variant="action" text={`Chỉ dẫn #${idx + 1}`} />
                <IconButton
                  icon="trash"
                  label={`Xóa chỉ dẫn #${idx + 1}`}
                  variant="danger"
                  disabled={savingStop}
                  onPress={() => setStopRows(cur => cur.filter(r => r.key !== row.key))}
                />
              </View>
              <Field
                label="Thuốc cần ngừng"
                required
                icon="pill"
                value={row.medicationToStop}
                disabled={savingStop}
                onChange={v => updateStopRow(row.key, { medicationToStop: v })}
              />
              <DateField
                label="Ngừng từ ngày"
                mode="date"
                value={row.stopFromDate || null}
                disabled={savingStop}
                onChange={v => updateStopRow(row.key, { stopFromDate: v })}
              />
              <Field
                label="Số ngày ngừng"
                icon="calendar"
                value={row.durationOffDays}
                disabled={savingStop}
                keyboardType="number-pad"
                onChange={v => updateStopRow(row.key, { durationOffDays: v })}
              />
              <SelectField
                label="Mục đích ngừng thuốc"
                required
                items={[...STOP_PURPOSES]}
                value={row.purpose}
                disabled={savingStop}
                onChange={v => updateStopRow(row.key, { purpose: v })}
              />
              {row.purpose === 'Khac' && (
                <Field
                  label="Chi tiết mục đích khác"
                  required
                  value={row.otherPurposeDetails}
                  disabled={savingStop}
                  onChange={v => updateStopRow(row.key, { otherPurposeDetails: v })}
                />
              )}
            </View>
          ))}
          <ActionButton
            variant="secondary"
            icon="plus"
            label="Thêm dòng chỉ dẫn ngừng thuốc"
            disabled={savingStop}
            onPress={() => setStopRows(cur => [...cur, emptyStopRow()])}
          />
          <ActionButton
            ref={stopTriggerRef}
            variant="danger"
            icon="save"
            label="Thay toàn bộ bảng chỉ dẫn"
            busy={savingStop}
            disabled={offline}
            onPress={() => {
              const check = validateStopInstructions(savedPrescriptionId, stopRows);
              if (!check.valid) {
                setStopError(check.errors.join(' '));
                return;
              }
              setStopError('');
              setConfirmStopOpen(true);
            }}
          />
          {!!stopError && <TextBlock role="alert" tone="danger" text={stopError} />}
        </View>
      )}

      <ConfirmDialog
        visible={confirmStopOpen}
        summary="Xác nhận thay bảng chỉ dẫn ngừng thuốc"
        detail="Thao tác này sẽ cập nhật lại toàn bộ bảng chỉ dẫn ngừng thuốc hiện tại của đơn thuốc."
        confirmLabel="Xác nhận thay"
        cancelLabel="Hủy"
        danger
        trigger={stopTriggerRef}
        busy={savingStop}
        cancel={() => setConfirmStopOpen(false)}
        confirm={() => { void confirmReplaceStopInstructions(); }}
      />
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  recordBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
    padding: space.padding,
    borderRadius: radius.control,
    backgroundColor: colors.selected,
  },
  section: {
    gap: space.padding,
    paddingTop: space.padding,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
  },
  rowCard: {
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: space.padding,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  twoCol: {
    flexDirection: 'row',
    gap: space.gap,
  },
  col: {
    flex: 1,
  },
});
