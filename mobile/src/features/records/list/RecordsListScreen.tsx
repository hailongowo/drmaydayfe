import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { colors, radius, space } from '@/design/tokens';
import { recordStatusLabel, recordTypeLabel } from '@/shared/clinical/RecordHeader';
import { ChoiceGroup } from '@/shared/forms/ChoiceGroup';
import { Field } from '@/shared/forms/Field';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ResourceList } from '@/shared/ui/ResourceList';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateVn } from '@/shared/utils/dates';

import {
  buildRecordQuery,
  decodeMedicalRecordPage,
  type MedicalRecordItem,
  type RecordFilter,
} from '../records';

const TYPE_ITEMS = [
  { id: '', label: 'Tất cả' },
  { id: 'CAP', label: 'CAP' },
  { id: 'MAN', label: 'MAN' },
];

const STATUS_ITEMS = [
  { id: '', label: 'Tất cả' },
  { id: 'DANG_DIEU_TRI', label: 'Đang điều trị' },
  { id: 'HOAN_THANH', label: 'Hoàn thành' },
];

const emptyFilter: RecordFilter = { patientId: '', recordType: '', status: '' };

function readError(error: unknown) {
  if (error instanceof RequestError) {
    if (error.status === 403) return 'Bạn không có quyền xem danh sách bệnh án.';
    if (error.status === 429) return 'Đã đạt giới hạn yêu cầu. Vui lòng quay lại sau.';
    if (error.kind === 'network' || error.kind === 'timeout') return 'Không thể kết nối. Hãy kiểm tra mạng.';
  }
  return 'Không tải được danh sách bệnh án.';
}

type Props = {
  client: ReturnType<typeof createClient>;
  onSelect: (record: MedicalRecordItem) => void;
  refreshSignal?: number;
};

export function RecordsListScreen({ client, onSelect, refreshSignal = 0 }: Props) {
  const [draftFilter, setDraftFilter] = useState<RecordFilter>(emptyFilter);
  const [appliedFilter, setAppliedFilter] = useState<RecordFilter>(emptyFilter);
  const [patientIdError, setPatientIdError] = useState('');
  const [rows, setRows] = useState<MedicalRecordItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [moreError, setMoreError] = useState('');
  const [nextPage, setNextPage] = useState<number | null>(null);

  const seqRef = useRef(0);
  const activeRelease = useRef<(() => void) | undefined>(undefined);

  const fetchPage = useCallback(
    (filter: RecordFilter, page: number, append: boolean) => {
      activeRelease.current?.();
      const seq = ++seqRef.current;
      if (append) {
        setLoadingMore(true);
        setMoreError('');
      } else {
        setLoading(true);
        setError('');
        setMoreError('');
      }

      const query = client.get('A71', { query: buildRecordQuery(filter, page) }, decodeMedicalRecordPage);
      activeRelease.current = query.release;

      void query.promise
        .then(result => {
          if (seq !== seqRef.current) return;
          setRows(current => {
            const merged = append ? [...current, ...result.content] : result.content;
            const seen = new Set<number>();
            return merged.filter(item => {
              if (seen.has(item.recordId)) return false;
              seen.add(item.recordId);
              return true;
            });
          });
          const hasMore = result.content.length > 0 && page < result.totalPages;
          setNextPage(hasMore ? page + 1 : null);
          setLoading(false);
          setLoadingMore(false);
        })
        .catch(err => {
          if (seq !== seqRef.current) return;
          client.invalidate('A71');
          const msg = readError(err);
          if (append) {
            setMoreError(msg);
            setLoadingMore(false);
          } else {
            setError(msg);
            setLoading(false);
          }
        });
    },
    [client],
  );

  useEffect(() => {
    let live = true;
    const seq = ++seqRef.current;
    const query = client.get('A71', { query: buildRecordQuery(appliedFilter, 1) }, decodeMedicalRecordPage);
    activeRelease.current = query.release;

    void query.promise
      .then(result => {
        if (!live || seq !== seqRef.current) return;
        const seen = new Set<number>();
        const deduped = result.content.filter(item => {
          if (seen.has(item.recordId)) return false;
          seen.add(item.recordId);
          return true;
        });
        setRows(deduped);
        const hasMore = result.content.length > 0 && 1 < result.totalPages;
        setNextPage(hasMore ? 2 : null);
        setError('');
        setMoreError('');
        setLoading(false);
        setLoadingMore(false);
      })
      .catch(err => {
        if (!live || seq !== seqRef.current) return;
        client.invalidate('A71');
        setError(readError(err));
        setLoading(false);
      });

    return () => {
      live = false;
      query.release();
    };
  }, [appliedFilter, client, refreshSignal]);

  function applyFilter() {
    const pid = draftFilter.patientId.trim();
    if (pid && !/^\d+$/.test(pid)) {
      setPatientIdError('Mã bệnh nhân phải là số nguyên dương.');
      return;
    }
    setPatientIdError('');
    setAppliedFilter({ ...draftFilter, patientId: pid });
  }

  function clearFilter() {
    setPatientIdError('');
    setDraftFilter(emptyFilter);
    setAppliedFilter(emptyFilter);
  }

  return (
    <ScreenFrame scroll={false} safeInsets={{ top: 0, bottom: 0 }}>
      <View style={styles.filterBox}>
        <TextBlock role="header" variant="action" tone="primary" text="Tìm hồ sơ bệnh án" />
        <Field
          label="Mã bệnh nhân (ID số)"
          value={draftFilter.patientId}
          error={patientIdError || undefined}
          keyboardType="number-pad"
          onChange={v => {
            setDraftFilter(cur => ({ ...cur, patientId: v }));
            if (patientIdError) setPatientIdError('');
          }}
        />
        <ChoiceGroup
          label="Loại hồ sơ"
          mode="single"
          items={TYPE_ITEMS}
          value={draftFilter.recordType}
          onChange={v => setDraftFilter(cur => ({ ...cur, recordType: v as RecordFilter['recordType'] }))}
        />
        <ChoiceGroup
          label="Trạng thái"
          mode="single"
          items={STATUS_ITEMS}
          value={draftFilter.status}
          onChange={v => setDraftFilter(cur => ({ ...cur, status: v }))}
        />
        <View style={styles.filterActions}>
          <View style={{ flex: 1 }}>
            <ActionButton label="Áp dụng lọc" onPress={applyFilter} />
          </View>
          <View style={{ flex: 1 }}>
            <ActionButton variant="secondary" label="Xóa lọc" onPress={clearFilter} />
          </View>
        </View>
      </View>
      <View style={{ flex: 1 }}>
        <ResourceList
          rows={rows}
          keyOf={item => String(item.recordId)}
          emptyMessage="Không tìm thấy hồ sơ bệnh án phù hợp với bộ lọc."
          loading={loading && rows.length === 0}
          error={error || undefined}
          retry={() => fetchPage(appliedFilter, 1, false)}
          loadMore={nextPage ? () => fetchPage(appliedFilter, nextPage, true) : undefined}
          loadingMore={loadingMore}
          moreError={moreError || undefined}
          renderRow={item => (
            <Pressable
              accessibilityRole="button"
              onPress={() => onSelect(item)}
              style={({ pressed }) => [styles.rowCard, pressed && styles.rowPressed]}
            >
              <View style={styles.rowTop}>
                <TextBlock variant="action" text={item.fullName} />
                <TextBlock variant="caption" tone="primary" text={item.recordType} />
              </View>
              <TextBlock
                variant="caption"
                text={`Hồ sơ #${item.recordId} · BN #${item.patientId} · ${recordTypeLabel(item.recordType)}`}
              />
              <TextBlock
                variant="caption"
                text={`Trạng thái: ${recordStatusLabel(item.status)} · Khám đầu: ${formatDateVn(item.firstExaminationAt)}`}
              />
            </Pressable>
          )}
        />
      </View>
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  filterBox: {
    gap: space.padding,
    paddingBottom: space.padding,
    marginBottom: space.gap,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  filterActions: {
    flexDirection: 'row',
    gap: space.gap,
  },
  rowCard: {
    padding: space.padding,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: 4,
  },
  rowPressed: {
    backgroundColor: colors.selected,
  },
  rowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space.gap,
  },
});
