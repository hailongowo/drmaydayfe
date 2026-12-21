import { useNetworkState } from 'expo-network';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, type HostInstance, StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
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
import { withMinDelay } from '@/shared/utils/reloadDelay';

import {
  decodeLesionDetail,
  decodeLesionDetailList,
  decodeWhealCharacteristics,
  type LesionDetailItem,
  type LesionDraft,
  validateLesionDraft,
  type WhealCharacteristic,
} from './lesions';

const YES_NO = [
  { id: 'true', label: 'Có' },
  { id: 'false', label: 'Không' },
];

function emptyDraft(item?: LesionDetailItem | null): LesionDraft {
  return {
    location: item?.location ?? '',
    lesionType: item?.lesionType ?? '',
    maximumSizeMm: item?.maximumSizeMm != null ? String(item.maximumSizeMm) : '',
    averageDuration: item?.averageDuration != null ? String(item.averageDuration) : '',
    whealCount: item?.whealCount != null ? String(item.whealCount) : '',
    associatedAngioedema: item?.associatedAngioedema == null ? '' : item.associatedAngioedema ? 'true' : 'false',
    whealCharacteristicId: item?.whealCharacteristicId != null ? String(item.whealCharacteristicId) : '',
    size: item?.size != null ? String(item.size) : '',
    duration: item?.duration != null ? String(item.duration) : '',
    quantity: item?.quantity != null ? String(item.quantity) : '',
    medicationStatus: item?.medicationStatus ?? '',
  };
}

type Props = {
  client: ReturnType<typeof createClient>;
  examId: number;
  recordType: 'CAP' | 'MAN';
  onBack: () => void;
};

export function LesionDetailsScreen({ client, examId, recordType, onBack }: Props) {
  const isCap = recordType === 'CAP';
  const [rows, setRows] = useState<LesionDetailItem[]>([]);
  const [catalog, setCatalog] = useState<WhealCharacteristic[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');
  const [tick, setTick] = useState(0);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<LesionDetailItem | null>(null);
  const [draft, setDraft] = useState<LesionDraft>(() => emptyDraft());
  const [saving, setSaving] = useState(false);
  const [sheetError, setSheetError] = useState('');

  const [confirmDelete, setConfirmDelete] = useState<LesionDetailItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const deleteTriggerRef = useRef<HostInstance>(null);

  const network = useNetworkState();
  const offline = network.isConnected === false || network.isInternetReachable === false;

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (sheetOpen) return false;
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [sheetOpen, onBack]);

  useEffect(() => {
    let live = true;
    const listQ = client.get('A67', { query: { exam_id: String(examId) } }, decodeLesionDetailList);
    const catQ = !isCap ? client.get('A133', {}, decodeWhealCharacteristics) : null;

    const task = Promise.allSettled([listQ.promise, catQ ? catQ.promise : Promise.resolve([])]);
    void (tick > 0 ? withMinDelay(task) : task).then(([listRes, catRes]) => {
      if (!live) return;
      if (listRes.status === 'fulfilled') {
        setRows(listRes.value);
        setError('');
      } else {
        setError('Không tải được bảng tổn thương.');
      }
      if (catRes.status === 'fulfilled' && Array.isArray(catRes.value)) {
        setCatalog(catRes.value);
      }
      setLoading(false);
    });

    return () => {
      live = false;
      listQ.release();
      catQ?.release();
    };
  }, [client, examId, isCap, tick]);

  function openCreate() {
    setEditing(null);
    setDraft(emptyDraft());
    setSheetError('');
    setSheetOpen(true);
  }

  function openEdit(item: LesionDetailItem) {
    setEditing(item);
    setDraft(emptyDraft(item));
    setSheetError('');
    setSheetOpen(true);
  }

  async function saveRow() {
    if (saving || offline) return;
    const check = validateLesionDraft(recordType, draft);
    if (!check.valid || !check.item) {
      setSheetError(check.errors.join(' '));
      return;
    }
    setSaving(true);
    setSheetError('');
    try {
      if (editing) {
        await client.write(
          'A74',
          { path: { record_type: recordType, lesion_detail_id: String(editing.lesionDetailId) }, body: check.item },
          decodeLesionDetail,
        );
        setBanner('Đã cập nhật dòng tổn thương.');
      } else {
        await client.write(
          'A58',
          { body: { exam_id: String(examId), items: [check.item] } },
          decodeLesionDetailList,
        );
        setBanner('Đã thêm dòng tổn thương mới.');
      }
      client.invalidate('A67');
      setSheetOpen(false);
      setTick(n => n + 1);
    } catch {
      setSheetError('Không lưu được dòng tổn thương.');
    } finally {
      setSaving(false);
    }
  }

  async function deleteRow(item: LesionDetailItem) {
    if (deleting || offline) return;
    setDeleting(true);
    try {
      await client.write(
        'A63',
        { path: { record_type: item.recordType, lesion_detail_id: String(item.lesionDetailId) } },
        () => undefined,
      );
      client.invalidate('A67');
      setConfirmDelete(null);
      setBanner('Đã xóa dòng tổn thương.');
      setTick(n => n + 1);
    } catch {
      setConfirmDelete(null);
      setError('Không xóa được dòng tổn thương.');
    } finally {
      setDeleting(false);
    }
  }

  const main = (
    <ScreenFrame
      title={`Bảng tổn thương (${recordType}) · #${examId}`}
      safeInsets={{ top: 0, bottom: 0 }}
      onBack={onBack}
      headerRight={<IconButton icon="plus" label="Thêm dòng tổn thương" variant="tinted" onPress={openCreate} />}
    >
      {!!banner && <StatusPanel state="success" message={banner} />}
      {loading ? (
        <StatusPanel state="loading" skeleton="list" message="Đang tải bảng tổn thương…" />
      ) : error ? (
        <StatusPanel state="error" message={error} retry={() => { setLoading(true); setTick(n => n + 1); }} />
      ) : rows.length === 0 ? (
        <StatusPanel state="empty" message="Chưa có dòng tổn thương nào cho lượt khám này." />
      ) : (
        <View style={styles.list}>
          {rows.map(row => (
            <View key={row.lesionDetailId} style={styles.card}>
              <View style={styles.cardHeader}>
                <TextBlock
                  variant="action"
                  tone="primary"
                  text={
                    isCap
                      ? row.location || `Tổn thương #${row.lesionDetailId}`
                      : row.whealCharacteristicName || `Đặc điểm #${row.whealCharacteristicId ?? row.lesionDetailId}`
                  }
                />
                <View style={styles.actions}>
                  <IconButton icon="edit" label="Sửa dòng" variant="tinted" size={18} onPress={() => openEdit(row)} />
                  <IconButton icon="trash" label="Xóa dòng" variant="danger" size={18} onPress={() => setConfirmDelete(row)} />
                </View>
              </View>
              <View style={styles.grid}>
                {isCap ? (
                  <>
                    <SourceValue compact label="Loại" value={row.lesionType ?? undefined} />
                    <SourceValue compact label="Kích thước tối đa" value={row.maximumSizeMm} unit="mm" />
                    <SourceValue compact label="Thời gian tồn tại" value={row.averageDuration} unit="giờ" />
                    <SourceValue compact label="Số lượng sẩn" value={row.whealCount} />
                    <SourceValue compact label="Phù mạch kèm" value={row.associatedAngioedema ?? undefined} />
                  </>
                ) : (
                  <>
                    <SourceValue compact label="Kích thước" value={row.size} unit="mm" />
                    <SourceValue compact label="Thời gian tồn tại" value={row.duration} unit="giờ" />
                    <SourceValue compact label="Số lượng" value={row.quantity} />
                    <SourceValue compact label="Tình trạng thuốc" value={row.medicationStatus ?? undefined} />
                  </>
                )}
              </View>
            </View>
          ))}
        </View>
      )}
      <ActionButton icon="plus" label="Thêm dòng tổn thương mới" onPress={openCreate} />
    </ScreenFrame>
  );

  return (
    <>
      <FormSheet
        heading={editing ? `Sửa dòng tổn thương (${recordType})` : `Thêm dòng tổn thương (${recordType})`}
        visible={sheetOpen}
        dirty
        submitting={saving}
        onCancel={() => setSheetOpen(false)}
        onSave={() => { void saveRow(); }}
        disabledReason={offline ? 'Kết nối mạng để lưu.' : undefined}
        background={main}
      >
        {isCap ? (
          <>
            <Field label="Vị trí tổn thương" value={draft.location} disabled={saving}
              onChange={v => setDraft(c => ({ ...c, location: v }))} />
            <Field label="Loại tổn thương" value={draft.lesionType} disabled={saving}
              onChange={v => setDraft(c => ({ ...c, lesionType: v }))} />
            <Field label="Kích thước tối đa (mm)" keyboardType="decimal-pad" value={draft.maximumSizeMm} disabled={saving}
              onChange={v => setDraft(c => ({ ...c, maximumSizeMm: v }))} />
            <Field label="Thời gian tồn tại trung bình (giờ)" keyboardType="decimal-pad" value={draft.averageDuration} disabled={saving}
              onChange={v => setDraft(c => ({ ...c, averageDuration: v }))} />
            <Field label="Số lượng sẩn" keyboardType="number-pad" value={draft.whealCount} disabled={saving}
              onChange={v => setDraft(c => ({ ...c, whealCount: v }))} />
            <ChoiceGroup label="Có phù mạch kèm theo" mode="single" layout="row" items={YES_NO}
              value={draft.associatedAngioedema} disabled={saving}
              onChange={v => setDraft(c => ({ ...c, associatedAngioedema: v as LesionDraft['associatedAngioedema'] }))} />
          </>
        ) : (
          <>
            {catalog.length > 0 ? (
              <ChoiceGroup
                label="Đặc điểm sẩn phù"
                mode="single"
                items={catalog.map(c => ({ id: String(c.id), label: c.name }))}
                value={draft.whealCharacteristicId}
                disabled={saving}
                onChange={v => setDraft(c => ({ ...c, whealCharacteristicId: v }))}
              />
            ) : (
              <Field label="Mã đặc điểm sẩn phù" keyboardType="number-pad" value={draft.whealCharacteristicId} disabled={saving}
                onChange={v => setDraft(c => ({ ...c, whealCharacteristicId: v }))} />
            )}
            <Field label="Kích thước (mm)" keyboardType="decimal-pad" value={draft.size} disabled={saving}
              onChange={v => setDraft(c => ({ ...c, size: v }))} />
            <Field label="Thời gian tồn tại (giờ)" keyboardType="decimal-pad" value={draft.duration} disabled={saving}
              onChange={v => setDraft(c => ({ ...c, duration: v }))} />
            <Field label="Số lượng" keyboardType="number-pad" value={draft.quantity} disabled={saving}
              onChange={v => setDraft(c => ({ ...c, quantity: v }))} />
            <Field label="Tình trạng dùng thuốc" value={draft.medicationStatus} disabled={saving}
              onChange={v => setDraft(c => ({ ...c, medicationStatus: v }))} />
          </>
        )}
        {!!sheetError && <TextBlock role="alert" tone="danger" text={sheetError} />}
      </FormSheet>

      <ConfirmDialog
        visible={!!confirmDelete}
        summary="Xóa dòng tổn thương này?"
        detail="Thao tác này không thể hoàn tác."
        confirmLabel="Xóa"
        danger
        busy={deleting}
        trigger={deleteTriggerRef}
        confirm={() => {
          if (confirmDelete) void deleteRow(confirmDelete);
        }}
        cancel={() => setConfirmDelete(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.padding },
  card: {
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: space.gap,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.gap },
  actions: { flexDirection: 'row', alignItems: 'center', gap: space.gap },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.gap },
});
