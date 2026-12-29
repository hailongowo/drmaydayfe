import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { useOfflineGuard } from '@/core/network/offline';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { VisitRow } from '@/shared/clinical/VisitRow';
import { ExpandableCard } from '@/shared/motion/ExpandableCard';
import { haptics } from '@/shared/motion/haptics';
import { ActionButton } from '@/shared/ui/ActionButton';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateVn } from '@/shared/utils/dates';
import { withMinDelay } from '@/shared/utils/reloadDelay';

import { decodeExamHistoryList, type ExamHistoryItem } from '../visits';

type Props = {
  client: ReturnType<typeof createClient>;
  patientId: number;
  filterRecordId?: number;
  onSelectVisit: (item: ExamHistoryItem) => void;
  onOpenPrescriptions?: (recordId: number) => void;
  onOpenGallery?: (recordId: number) => void;
  onEmptyGoBack?: () => void;
  emptyGoBackLabel?: string;
  onFollowUpDatesLoaded?: (dates: string[]) => void;
  refreshSignal?: number;
  reloadSignal?: number;
};

function readError(error: unknown) {
  if (error instanceof RequestError) {
    if (error.status === 403) return 'Bạn không có quyền xem lịch sử khám này.';
    if (error.kind === 'network' || error.kind === 'timeout') return 'Không thể kết nối. Hãy kiểm tra mạng.';
  }
  return 'Không tải được lịch sử lần khám.';
}

export function VisitHistoryList({
  client,
  patientId,
  filterRecordId,
  onSelectVisit,
  onOpenPrescriptions,
  onOpenGallery,
  onEmptyGoBack,
  emptyGoBackLabel,
  onFollowUpDatesLoaded,
  refreshSignal = 0,
  reloadSignal = 0,
}: Props) {
  const [items, setItems] = useState<ExamHistoryItem[] | undefined>(undefined);
  const [error, setError] = useState('');
  const [expandedRecords, setExpandedRecords] = useState<Record<number, boolean>>({});
  const [tick, reload] = useReducer((n: number) => n + 1, 0);
  const requestKey = `${patientId}:${filterRecordId ?? ''}:${tick}:${reloadSignal}`;
  const [settledKey, setSettledKey] = useState<string | null>(() =>
    client.hasCached('A70', { path: { patient_id: String(patientId) } }) ? requestKey : null,
  );
  const loading = settledKey !== requestKey;
  const loadedOnceRef = useRef(false);
  const prevRefreshSignalRef = useRef(refreshSignal);
  const prevReloadSignalRef = useRef(reloadSignal);
  const prevTickRef = useRef(tick);
  const { guardOffline } = useOfflineGuard();

  const toggleRecord = useCallback((recordId: number) => {
    haptics.selection();
    setExpandedRecords(cur => ({ ...cur, [recordId]: !cur[recordId] }));
  }, []);

  useEffect(() => {
    let live = true;
    const focusChanged = refreshSignal !== prevRefreshSignalRef.current;
    const reloadChanged = reloadSignal !== prevReloadSignalRef.current;
    const tickChanged = tick !== prevTickRef.current;
    prevRefreshSignalRef.current = refreshSignal;
    prevReloadSignalRef.current = reloadSignal;
    prevTickRef.current = tick;

    if (reloadChanged) {
      client.invalidate('A70');
    }
    const isSilent = loadedOnceRef.current && focusChanged && !reloadChanged && !tickChanged;
    const q = client.get('A70', { path: { patient_id: String(patientId) } }, decodeExamHistoryList(filterRecordId));
    const task = isSilent || q.cached ? q.promise : withMinDelay(q.promise);

    void task
      .then(list => {
        if (live) {
          loadedOnceRef.current = true;
          setItems(list);
          setError('');
          setSettledKey(requestKey);
          if (onFollowUpDatesLoaded) {
            onFollowUpDatesLoaded(list.map(i => i.followUpDate).filter((d): d is string => Boolean(d)));
          }
        }
      })
      .catch(err => {
        if (live) {
          if (!isSilent) {
            setError(readError(err));
          }
          loadedOnceRef.current = true;
          setSettledKey(requestKey);
        }
      });

    return () => {
      live = false;
      q.release();
    };
  }, [client, patientId, filterRecordId, onFollowUpDatesLoaded, tick, refreshSignal, reloadSignal, requestKey]);

  const retry = useCallback(() => {
    if (guardOffline('Cần có kết nối mạng để tải lại lịch sử lần khám.')) return;
    client.invalidate('A70');
    setItems(undefined);
    setError('');
    reload();
  }, [client, guardOffline]);

  if (loading) {
    return <StatusPanel state="loading" skeleton="list" message="Đang tải lịch sử lần khám…" />;
  }

  if (error) {
    return <StatusPanel state="error" message={error} retry={retry} />;
  }

  if (items === undefined) {
    return <StatusPanel state="loading" skeleton="list" message="Đang tải lịch sử lần khám…" />;
  }

  if (items.length === 0) {
    return (
      <View style={styles.empty}>
        <StatusPanel state="empty" message="Chưa có lần khám nào được ghi nhận." />
        {onEmptyGoBack && (
          <ActionButton variant="secondary" label={emptyGoBackLabel ?? 'Quay lại'} onPress={onEmptyGoBack} />
        )}
      </View>
    );
  }

  // When scoped to a single record inside MedicalRecordDetailScreen, render rows directly.
  if (filterRecordId !== undefined) {
    return (
      <View style={styles.rows}>
        {items.map(row => (
          <VisitRow
            key={row.examId}
            visitNumber={row.visitNumber}
            examDate={row.examDate}
            recordType={row.recordType}
            recordId={row.recordId}
            followUpDate={row.followUpDate}
            doctorName={row.doctor?.doctorName}
            onPress={() => {
              const cached = client.hasCached('A65', { path: { exam_id: String(row.examId) } });
              if (!cached && guardOffline('Cần có kết nối mạng để xem chi tiết lần khám.')) return;
              onSelectVisit(row);
            }}
          />
        ))}
      </View>
    );
  }

  // Group by record_id as expandable cards when viewing patient-level history (H -> Lần khám)
  const grouped = new Map<number, { recordType: string; rows: ExamHistoryItem[] }>();
  for (const row of items) {
    const existing = grouped.get(row.recordId);
    if (existing) existing.rows.push(row);
    else grouped.set(row.recordId, { recordType: row.recordType, rows: [row] });
  }

  return (
    <View style={styles.list}>
      {[...grouped.entries()].map(([recordId, group]) => {
        const expanded = Boolean(expandedRecords[recordId]);
        const typeLabel =
          group.recordType === 'MAN'
            ? 'Mày đay mạn'
            : group.recordType === 'CAP'
              ? 'Mày đay cấp'
              : group.recordType;
        const latestDate = group.rows[0]?.examDate ? formatDateVn(group.rows[0].examDate) : '';
        const subtitle = latestDate
          ? `${group.rows.length} lần khám · Gần nhất ${latestDate}`
          : `${group.rows.length} lần khám`;

        return (
          <ExpandableCard
            key={recordId}
            expanded={expanded}
            onToggle={() => toggleRecord(recordId)}
            accessibilityLabel={`Hồ sơ #${recordId}, ${typeLabel}, ${subtitle}`}
            header={
              <>
                <View style={styles.folderBadge}>
                  <Icon name="folder" color={colors.primary} size={18} />
                </View>
                <View style={styles.headerText}>
                  <TextBlock variant="action" tone="primary" text={`Hồ sơ #${recordId} · ${typeLabel}`} />
                  <TextBlock variant="caption" tone="inkMuted" text={subtitle} />
                </View>
              </>
            }
          >
            <View style={styles.expandedContent}>
              {(onOpenPrescriptions || (onOpenGallery && group.recordType === 'MAN')) && (
                <View style={styles.groupLinks}>
                  {onOpenPrescriptions && (
                    <ActionButton
                      variant="text"
                      icon="pill"
                      label="Đơn thuốc"
                      onPress={() => {
                        const cached = client.hasCached('A95', {
                          query: { record_id: recordId, page: 1, page_size: 20 },
                        });
                        if (!cached && guardOffline('Cần có kết nối mạng để xem đơn thuốc.')) return;
                        onOpenPrescriptions(recordId);
                      }}
                    />
                  )}
                  {onOpenGallery && group.recordType === 'MAN' && (
                    <ActionButton
                      variant="text"
                      icon="image"
                      label="Ảnh tổn thương"
                      onPress={() => {
                        const cached = client.hasCached('A115', {
                          query: { chronic_record_id: String(recordId) },
                        });
                        if (!cached && guardOffline('Cần có kết nối mạng để mở kho ảnh tổn thương.')) return;
                        onOpenGallery(recordId);
                      }}
                    />
                  )}
                </View>
              )}
              <View style={styles.rows}>
                {group.rows.map(row => (
                  <VisitRow
                    key={row.examId}
                    visitNumber={row.visitNumber}
                    examDate={row.examDate}
                    recordType={row.recordType}
                    recordId={row.recordId}
                    followUpDate={row.followUpDate}
                    doctorName={row.doctor?.doctorName}
                    onPress={() => {
                      if (guardOffline('Cần có kết nối mạng để xem chi tiết lần khám.')) return;
                      onSelectVisit(row);
                    }}
                  />
                ))}
              </View>
            </View>
          </ExpandableCard>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: space.padding,
  },
  rows: {
    gap: space.gap,
  },
  folderBadge: {
    width: 38,
    height: 38,
    borderRadius: radius.control,
    backgroundColor: colors.selected,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  expandedContent: {
    gap: space.padding,
    paddingTop: space.gap,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
  groupLinks: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.gap,
  },
  empty: {
    gap: space.padding,
  },
});
