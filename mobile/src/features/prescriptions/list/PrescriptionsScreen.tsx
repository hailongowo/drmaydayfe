import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { useOffline, useOfflineGuard } from '@/core/network/offline';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { ExpandableCard } from '@/shared/motion/ExpandableCard';
import { ResourceList } from '@/shared/ui/ResourceList';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateVn } from '@/shared/utils/dates';
import { withMinDelay } from '@/shared/utils/reloadDelay';

import {
  decodeMedicineList,
  decodePrescriptionList,
  decodeStopMedication,
  PRESCRIPTION_STATUSES,
  type PrescriptionItem,
  STOP_PURPOSES,
  type StopMedicationData,
} from '../prescriptions';

function prescriptionStatusLabel(status: string): string {
  return PRESCRIPTION_STATUSES.find(s => s.id === status)?.label ?? status;
}

function stopPurposeLabel(purpose: string): string {
  return STOP_PURPOSES.find(p => p.id === purpose)?.label ?? purpose;
}

type Props = {
  client: ReturnType<typeof createClient>;
  role: 'PATIENT';
  recordId: number;
  initialExpandedId?: string;
  onBack: () => void;
};

function readError(error: unknown) {
  if (error instanceof RequestError) {
    if (error.status === 403) return 'Bạn không có quyền xem đơn thuốc của hồ sơ này.';
    if (error.kind === 'network' || error.kind === 'timeout') return 'Không thể kết nối. Hãy kiểm tra mạng.';
  }
  return 'Không tải được danh sách đơn thuốc.';
}

export function PrescriptionsScreen({ client, recordId, initialExpandedId, onBack }: Props) {
  const [rows, setRows] = useState<PrescriptionItem[]>([]);
  const [medicineMap, setMedicineMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(
    () => !client.hasCached('A95', { query: { record_id: recordId, page: 1, page_size: 20 } }),
  );
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [moreError, setMoreError] = useState('');
  const [nextPage, setNextPage] = useState<number | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [stopMap, setStopMap] = useState<Record<string, { loading?: boolean; data?: StopMedicationData; error?: string }>>({});
  const [refreshTick, setRefreshTick] = useState(0);

  const seqRef = useRef(0);
  const stopSeqRef = useRef(0);
  const liveRef = useRef(true);
  const autoExpandedRef = useRef<string | null>(null);
  const offline = useOffline();
  const offlineRef = useRef(offline);
  const { guardOffline } = useOfflineGuard();

  useEffect(() => {
    offlineRef.current = offline;
  }, [offline]);

  useEffect(() => {
    liveRef.current = true;
    return () => { liveRef.current = false; };
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);

  const loadStopInstructions = useCallback(
    (prescriptionId: string, opts?: { silentOffline?: boolean }) => {
      const cached = client.hasCached('A96', { query: { prescription_id: prescriptionId } });
      if (!cached) {
        if (opts?.silentOffline) {
          if (offlineRef.current) return;
        } else if (guardOffline('Cần có kết nối mạng để tải hướng dẫn ngừng thuốc.')) {
          return;
        }
      }
      const stopSeq = ++stopSeqRef.current;
      if (!cached) {
        setStopMap(cur => ({ ...cur, [prescriptionId]: { loading: true } }));
      }
      const q = client.get(
        'A96',
        { query: { prescription_id: prescriptionId } },
        decodeStopMedication(prescriptionId),
      );
      const task = q.cached ? q.promise : withMinDelay(q.promise);
      void task
        .then(data => {
          if (!liveRef.current || stopSeq !== stopSeqRef.current) return;
          setStopMap(cur => ({ ...cur, [prescriptionId]: { data } }));
        })
        .catch(err => {
          if (!liveRef.current || stopSeq !== stopSeqRef.current) return;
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
    [client, guardOffline],
  );

  const maybeAutoExpand = useCallback(
    (list: readonly PrescriptionItem[]) => {
      if (!initialExpandedId || autoExpandedRef.current === initialExpandedId) return;
      if (!list.some(item => item.prescriptionId === initialExpandedId)) return;
      autoExpandedRef.current = initialExpandedId;
      setExpandedId(initialExpandedId);
      loadStopInstructions(initialExpandedId, { silentOffline: true });
    },
    [initialExpandedId, loadStopInstructions],
  );

  useEffect(() => {
    let live = true;
    const seq = ++seqRef.current;
    const q = client.get(
      'A95',
      { query: { record_id: recordId, page: 1, page_size: 20 } },
      decodePrescriptionList(recordId),
    );
    const medQ = client.get('A129', {}, decodeMedicineList);

    void medQ.promise
      .then(meds => {
        if (!live) return;
        const map: Record<string, string> = {};
        for (const m of meds) map[m.medicineId] = m.medicineName;
        setMedicineMap(map);
      })
      .catch(() => {
        // Fallback catalog is best-effort; ignore if unavailable.
      });

    const task = q.cached ? q.promise : withMinDelay(q.promise);
    void task
      .then(list => {
        if (!live || seq !== seqRef.current) return;
        setRows(list);
        setNextPage(list.length >= 20 ? 2 : null);
        setError('');
        setMoreError('');
        setLoading(false);
        maybeAutoExpand(list);
      })
      .catch(err => {
        if (!live || seq !== seqRef.current) return;
        setError(readError(err));
        setLoading(false);
      });

    return () => {
      live = false;
      q.release();
      medQ.release();
    };
  }, [client, maybeAutoExpand, recordId, refreshTick]);

  const loadMore = useCallback(() => {
    if (!nextPage || loadingMore) return;
    if (guardOffline('Cần có kết nối mạng để tải thêm đơn thuốc.')) return;
    const seq = ++seqRef.current;
    setLoadingMore(true);
    setMoreError('');
    const q = client.get(
      'A95',
      { query: { record_id: recordId, page: nextPage, page_size: 20 } },
      decodePrescriptionList(recordId),
    );
    void withMinDelay(q.promise)
      .then(list => {
        if (seq !== seqRef.current) return;
        setRows(cur => {
          const seen = new Set(cur.map(i => i.prescriptionId));
          return [...cur, ...list.filter(i => !seen.has(i.prescriptionId))];
        });
        setNextPage(list.length >= 20 ? nextPage + 1 : null);
        setLoadingMore(false);
        maybeAutoExpand(list);
      })
      .catch(err => {
        if (seq !== seqRef.current) return;
        setMoreError(readError(err));
        setLoadingMore(false);
      })
      .finally(() => q.release());
  }, [client, guardOffline, loadingMore, maybeAutoExpand, nextPage, recordId]);

  const toggleExpand = useCallback(
    (prescriptionId: string) => {
      if (expandedId === prescriptionId) {
        setExpandedId(null);
        return;
      }
      const existing = stopMap[prescriptionId];
      const cached = client.hasCached('A96', { query: { prescription_id: prescriptionId } });
      if (!existing?.data && !existing?.loading && !cached) {
        if (guardOffline('Cần có kết nối mạng để tải hướng dẫn ngừng thuốc.')) return;
      }
      setExpandedId(prescriptionId);
      if (!existing?.data && !existing?.loading) {
        loadStopInstructions(prescriptionId);
      }
    },
    [client, expandedId, guardOffline, loadStopInstructions, stopMap],
  );

  const reloadList = useCallback(() => {
    if (guardOffline('Cần có kết nối mạng để tải lại danh sách đơn thuốc.')) return;
    client.invalidate('A95');
    client.invalidate('A96');
    setStopMap({});
    setLoading(true);
    setError('');
    setRefreshTick(n => n + 1);
  }, [client, guardOffline]);

  return (
    <View style={{ flex: 1 }}>
      <ScreenFrame
        title={`Đơn thuốc · Hồ sơ #${recordId}`}
        safeInsets={{ bottom: 0 }}
        onBack={onBack}
        scroll={false}
      >
        <View style={{ flex: 1 }}>
          <ResourceList
            rows={rows}
            keyOf={item => item.prescriptionId}
            emptyMessage="Hồ sơ này chưa có đơn thuốc nào."
            loading={loading}
            error={error || undefined}
            refresh={reloadList}
            refreshing={loading}
            retry={reloadList}
            loadMore={nextPage ? loadMore : undefined}
            loadingMore={loadingMore}
            moreError={moreError || undefined}
            renderRow={item => {
              const open = expandedId === item.prescriptionId;
              const stopState = stopMap[item.prescriptionId];
              return (
                <ExpandableCard
                  expanded={open}
                  onToggle={() => toggleExpand(item.prescriptionId)}
                  accessibilityLabel={`Đơn số ${item.prescriptionId}`}
                  header={
                    <>
                      <View style={styles.pillIcon}>
                        <Icon name="pill" color={colors.primary} size={20} />
                      </View>
                      <View style={{ flex: 1, gap: space.gap }}>
                        <TextBlock
                          variant="action"
                          text={`Đơn #${item.prescriptionId} · ${formatDateVn(item.prescribedDate)}`}
                        />
                        <TextBlock
                          variant="caption"
                          tone="primary"
                          text={`${prescriptionStatusLabel(item.prescriptionStatus)} · ${item.items.length} thuốc`}
                        />
                      </View>
                    </>
                  }
                >
                  <View style={styles.cardBody}>
                    <View style={styles.drugList}>
                      {item.items.map((drug, idx) => (
                        <View key={drug.prescriptionItemId ?? String(idx)} style={styles.drugRow}>
                          <TextBlock
                            variant="action"
                            text={
                              drug.medicineName ||
                              (drug.medicineId ? medicineMap[drug.medicineId] : undefined) ||
                              drug.customMedicineName ||
                              `Thuốc #${drug.medicineId}`
                            }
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
                        <StatusPanel state="loading" skeleton="inline" message="Đang tải chỉ dẫn ngừng thuốc…" />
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
                              text={`Mục đích: ${stopPurposeLabel(s.purpose)}${s.otherPurposeDetails ? ` (${s.otherPurposeDetails})` : ''}`}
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
                  </View>
                </ExpandableCard>
              );
            }}
          />
        </View>
      </ScreenFrame>
    </View>
  );
}

const styles = StyleSheet.create({
  pillIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    backgroundColor: colors.selected,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: {
    gap: space.padding,
  },
  drugList: {
    gap: space.gap,
  },
  drugRow: {
    padding: space.padding,
    borderRadius: radius.control,
    backgroundColor: colors.selected,
    gap: space.gap,
  },
  stopBox: {
    gap: space.gap,
    paddingTop: space.gap,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  stopRow: {
    padding: space.padding,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.divider,
    gap: space.gap,
  },
});
