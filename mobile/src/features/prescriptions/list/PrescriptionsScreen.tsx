import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { ActionButton } from '@/shared/ui/ActionButton';
import { IconButton } from '@/shared/ui/IconButton';
import { ResourceList } from '@/shared/ui/ResourceList';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateVn } from '@/shared/utils/dates';

import { PrescriptionFormScreen } from '../form/PrescriptionFormScreen';
import {
  decodePrescriptionList,
  decodeStopMedication,
  type PrescriptionItem,
  type StopMedicationData,
} from '../prescriptions';

type Props = {
  client: ReturnType<typeof createClient>;
  role: 'PATIENT' | 'DOCTOR';
  recordId: number;
  patientName?: string;
  onBack: () => void;
};

type FormMode = { kind: 'none' } | { kind: 'create' } | { kind: 'edit'; item: PrescriptionItem; stopData?: StopMedicationData };

function readError(error: unknown) {
  if (error instanceof RequestError) {
    if (error.status === 403) return 'Bạn không có quyền xem đơn thuốc của hồ sơ này.';
    if (error.kind === 'network' || error.kind === 'timeout') return 'Không thể kết nối. Hãy kiểm tra mạng.';
  }
  return 'Không tải được danh sách đơn thuốc.';
}

export function PrescriptionsScreen({ client, role, recordId, patientName, onBack }: Props) {
  const isDoctor = role === 'DOCTOR';
  const [rows, setRows] = useState<PrescriptionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [moreError, setMoreError] = useState('');
  const [nextPage, setNextPage] = useState<number | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [stopMap, setStopMap] = useState<Record<string, { loading?: boolean; data?: StopMedicationData; error?: string }>>({});
  const [formMode, setFormMode] = useState<FormMode>({ kind: 'none' });
  const [banner, setBanner] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  const seqRef = useRef(0);
  const stopSeqRef = useRef(0);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (formMode.kind !== 'none') return false;
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [formMode.kind, onBack]);

  useEffect(() => {
    let live = true;
    const seq = ++seqRef.current;
    const q = client.get(
      'A95',
      { query: { record_id: recordId, page: 1, page_size: 20 } },
      decodePrescriptionList(recordId),
    );

    void q.promise
      .then(list => {
        if (!live || seq !== seqRef.current) return;
        setRows(list);
        setNextPage(list.length >= 20 ? 2 : null);
        setError('');
        setMoreError('');
        setLoading(false);
      })
      .catch(err => {
        if (!live || seq !== seqRef.current) return;
        client.invalidate('A95');
        setError(readError(err));
        setLoading(false);
      });

    return () => {
      live = false;
      q.release();
    };
  }, [client, recordId, refreshTick]);

  const loadMore = useCallback(() => {
    if (!nextPage || loadingMore) return;
    const seq = ++seqRef.current;
    setLoadingMore(true);
    setMoreError('');
    const q = client.get(
      'A95',
      { query: { record_id: recordId, page: nextPage, page_size: 20 } },
      decodePrescriptionList(recordId),
    );
    void q.promise
      .then(list => {
        if (seq !== seqRef.current) return;
        setRows(cur => {
          const seen = new Set(cur.map(i => i.prescriptionId));
          return [...cur, ...list.filter(i => !seen.has(i.prescriptionId))];
        });
        setNextPage(list.length >= 20 ? nextPage + 1 : null);
        setLoadingMore(false);
      })
      .catch(err => {
        if (seq !== seqRef.current) return;
        setMoreError(readError(err));
        setLoadingMore(false);
      })
      .finally(() => q.release());
  }, [client, loadingMore, nextPage, recordId]);

  const loadStopInstructions = useCallback(
    (prescriptionId: string) => {
      const stopSeq = ++stopSeqRef.current;
      setStopMap(cur => ({ ...cur, [prescriptionId]: { loading: true } }));
      const q = client.get(
        'A96',
        { query: { prescription_id: prescriptionId } },
        decodeStopMedication(prescriptionId),
      );
      void q.promise
        .then(data => {
          if (stopSeq !== stopSeqRef.current) return;
          setStopMap(cur => ({ ...cur, [prescriptionId]: { data } }));
        })
        .catch(err => {
          if (stopSeq !== stopSeqRef.current) return;
          setStopMap(cur => ({
            ...cur,
            [prescriptionId]: {
              error: err instanceof RequestError && (err.status === 404 || err.code === '1004')
                ? ''
                : readError(err),
              data: err instanceof RequestError && (err.status === 404 || err.code === '1004')
                ? { prescriptionId, stopMedicationNextTime: false, instructions: [] }
                : undefined,
            },
          }));
        })
        .finally(() => q.release());
    },
    [client],
  );

  const toggleExpand = useCallback(
    (prescriptionId: string) => {
      if (expandedId === prescriptionId) {
        setExpandedId(null);
        return;
      }
      setExpandedId(prescriptionId);
      loadStopInstructions(prescriptionId);
    },
    [expandedId, loadStopInstructions],
  );

  if (formMode.kind !== 'none' && isDoctor) {
    return (
      <PrescriptionFormScreen
        client={client}
        recordId={recordId}
        patientName={patientName}
        existing={formMode.kind === 'edit' ? formMode.item : undefined}
        existingStop={formMode.kind === 'edit' ? formMode.stopData : undefined}
        onBack={() => setFormMode({ kind: 'none' })}
        onSaved={msg => {
          setFormMode({ kind: 'none' });
          setBanner(msg);
          client.invalidate('A95');
          client.invalidate('A96');
          setStopMap({});
          setRefreshTick(n => n + 1);
        }}
      />
    );
  }

  return (
    <ScreenFrame
      title={`Đơn thuốc · Hồ sơ #${recordId}`}
      onBack={onBack}
      headerRight={
        <IconButton
          icon="refresh"
          label="Tải lại đơn thuốc"
          variant="tinted"
          onPress={() => {
            client.invalidate('A95');
            setLoading(true);
            setError('');
            setRefreshTick(n => n + 1);
          }}
        />
      }
      scroll={false}
      footer={
        isDoctor ? (
          <ActionButton icon="plus" label="Lập đơn thuốc mới" onPress={() => setFormMode({ kind: 'create' })} />
        ) : undefined
      }
    >
      {!!banner && <StatusPanel state="success" message={banner} />}
      <View style={{ flex: 1 }}>
        <ResourceList
          rows={rows}
          keyOf={item => item.prescriptionId}
          emptyMessage="Hồ sơ này chưa có đơn thuốc nào."
          loading={loading && rows.length === 0}
          error={error || undefined}
          retry={() => {
            client.invalidate('A95');
            setLoading(true);
            setError('');
            setRefreshTick(n => n + 1);
          }}
          loadMore={nextPage ? loadMore : undefined}
          loadingMore={loadingMore}
          moreError={moreError || undefined}
          renderRow={item => {
            const open = expandedId === item.prescriptionId;
            const stopState = stopMap[item.prescriptionId];
            return (
              <View style={styles.card}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Đơn số ${item.prescriptionId}`}
                  accessibilityState={{ expanded: open }}
                  onPress={() => toggleExpand(item.prescriptionId)}
                  style={({ pressed }) => [styles.cardHeader, pressed && styles.cardPressed]}
                >
                  <View style={styles.pillIcon}>
                    <Icon name="pill" color={colors.primary} size={20} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <TextBlock
                      variant="action"
                      text={`Đơn #${item.prescriptionId} · ${formatDateVn(item.prescribedDate)}`}
                    />
                    <TextBlock
                      variant="caption"
                      tone="primary"
                      text={`${item.prescriptionStatus} · ${item.items.length} thuốc`}
                    />
                  </View>
                  <Icon name={open ? 'chevron-up' : 'chevron-down'} color={colors.primary} size={20} />
                </Pressable>

                {open && (
                  <View style={styles.cardBody}>
                    <View style={styles.drugList}>
                      {item.items.map((drug, idx) => (
                        <View key={drug.prescriptionItemId ?? String(idx)} style={styles.drugRow}>
                          <TextBlock
                            variant="action"
                            text={drug.medicineName || drug.customMedicineName || `Thuốc #${drug.medicineId}`}
                          />
                          <TextBlock variant="caption" text={`Liều dùng: ${drug.dosage || '—'}`} />
                          <TextBlock variant="caption" text={`Thời gian: ${drug.duration || '—'}`} />
                        </View>
                      ))}
                    </View>

                    {!!item.treatmentNotes && (
                      <TextBlock variant="caption" text={`Ghi chú điều trị: ${item.treatmentNotes}`} />
                    )}
                    {item.stopMedicationNextTime && !!item.medicationsToStopBeforeFollowUp && (
                      <TextBlock
                        variant="caption"
                        tone="danger"
                        text={`Thuốc cần ngừng trước tái khám: ${item.medicationsToStopBeforeFollowUp}`}
                      />
                    )}

                    <View style={styles.stopBox}>
                      <TextBlock variant="caption" tone="primary" text="Bảng chỉ dẫn ngừng thuốc" />
                      {stopState?.loading ? (
                        <StatusPanel state="loading" message="Đang tải chỉ dẫn ngừng thuốc…" />
                      ) : stopState?.error ? (
                        <StatusPanel
                          state="error"
                          message={stopState.error}
                          retry={() => loadStopInstructions(item.prescriptionId)}
                        />
                      ) : stopState?.data && stopState.data.instructions.length > 0 ? (
                        stopState.data.instructions.map((s, idx) => (
                          <View key={s.stopInstructionId ?? String(idx)} style={styles.stopRow}>
                            <TextBlock variant="action" text={s.medicationToStop} />
                            <TextBlock
                              variant="caption"
                              text={`Mục đích: ${s.purpose}${s.otherPurposeDetails ? ` (${s.otherPurposeDetails})` : ''}`}
                            />
                            <TextBlock
                              variant="caption"
                              text={`Từ ngày: ${formatDateVn(s.stopFromDate)} · Số ngày ngừng: ${s.durationOffDays ?? '—'}`}
                            />
                          </View>
                        ))
                      ) : (
                        <TextBlock variant="caption" text="Chưa có bảng chỉ dẫn ngừng thuốc riêng." />
                      )}
                    </View>

                    {isDoctor && (
                      <ActionButton
                        variant="secondary"
                        icon="edit"
                        label="Sửa đơn & chỉ dẫn ngừng thuốc"
                        onPress={() =>
                          setFormMode({
                            kind: 'edit',
                            item,
                            stopData: stopState?.data,
                          })
                        }
                      />
                    )}
                  </View>
                )}
              </View>
            );
          }}
        />
      </View>
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  cardHeader: {
    padding: space.padding,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  cardPressed: {
    backgroundColor: colors.selected,
  },
  pillIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: colors.selected,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: {
    padding: space.padding,
    paddingTop: 0,
    gap: space.padding,
  },
  drugList: {
    gap: space.gap,
  },
  drugRow: {
    padding: 10,
    borderRadius: radius.control,
    backgroundColor: colors.selected,
    gap: 2,
  },
  stopBox: {
    gap: space.gap,
    paddingTop: space.gap,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  stopRow: {
    padding: 10,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.divider,
    gap: 2,
  },
});
