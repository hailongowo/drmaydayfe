import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, shadows, sizes, space } from '@/design/tokens';
import { recordStatusLabel, recordTypeLabel } from '@/shared/clinical/RecordHeader';
import { ChoiceGroup } from '@/shared/forms/ChoiceGroup';
import { Field } from '@/shared/forms/Field';
import { PressableScale } from '@/shared/motion/PressableScale';
import { ActionButton } from '@/shared/ui/ActionButton';
import { IconButton } from '@/shared/ui/IconButton';
import { ResourceList } from '@/shared/ui/ResourceList';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateVn } from '@/shared/utils/dates';
import { withMinDelay } from '@/shared/utils/reloadDelay';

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
  onOpenPatients?: () => void;
  onOpenNotifications?: () => void;
  refreshSignal?: number;
};

export function RecordsListScreen({ client, onSelect, onOpenPatients, onOpenNotifications, refreshSignal = 0 }: Props) {
  const [draftFilter, setDraftFilter] = useState<RecordFilter>(emptyFilter);
  const [appliedFilter, setAppliedFilter] = useState<RecordFilter>(emptyFilter);
  const [filterOpen, setFilterOpen] = useState(false);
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
    (filter: RecordFilter, page: number, append: boolean, minDelay = false) => {
      activeRelease.current?.();
      const seq = ++seqRef.current;
      if (append) {
        setLoadingMore(true);
        setMoreError('');
      } else {
        if (minDelay) setRows([]);
        setLoading(true);
        setError('');
        setMoreError('');
      }

      const query = client.get('A71', { query: buildRecordQuery(filter, page) }, decodeMedicalRecordPage);
      activeRelease.current = query.release;

      void (minDelay ? withMinDelay(query.promise) : query.promise)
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

  const hasActiveFilter = Boolean(
    appliedFilter.patientId || appliedFilter.recordType || appliedFilter.status,
  );

  function openFilter() {
    setDraftFilter(appliedFilter);
    setPatientIdError('');
    setFilterOpen(true);
  }

  function applyFilter() {
    const pid = draftFilter.patientId.trim();
    if (pid && !/^\d+$/.test(pid)) {
      setPatientIdError('Mã bệnh nhân phải là số nguyên dương.');
      return;
    }
    setPatientIdError('');
    setAppliedFilter({ ...draftFilter, patientId: pid });
    setFilterOpen(false);
  }

  function clearFilter() {
    setPatientIdError('');
    setDraftFilter(emptyFilter);
    setAppliedFilter(emptyFilter);
    setFilterOpen(false);
  }

  return (
    <ScreenFrame scroll={false} safeInsets={{ top: 0, bottom: 0 }}>
      <View style={styles.toolbar}>
        <View style={styles.titleRow}>
          <Icon name="clipboard" color={colors.primary} size={22} />
          <TextBlock role="header" variant="action" tone="primary" text="Hồ sơ bệnh án" />
        </View>
        <View style={styles.toolbarActions}>
          {onOpenPatients && (
            <IconButton
              icon="search"
              label="Tra cứu bệnh nhân"
              variant="tinted"
              onPress={onOpenPatients}
            />
          )}
          {onOpenNotifications && (
            <IconButton
              icon="info"
              label="Hộp thư thông báo"
              variant="tinted"
              onPress={onOpenNotifications}
            />
          )}
          <IconButton
            icon="filter"
            label="Lọc hồ sơ bệnh án"
            variant="tinted"
            badge={hasActiveFilter}
            onPress={openFilter}
          />
          <IconButton
            icon="refresh"
            label="Tải lại danh sách"
            variant="tinted"
            onPress={() => {
              client.invalidate('A71');
              fetchPage(appliedFilter, 1, false, true);
            }}
          />
        </View>
      </View>

      {hasActiveFilter && (
        <View style={styles.activeChips}>
          {!!appliedFilter.patientId && (
            <View style={styles.chip}>
              <TextBlock variant="caption" tone="primary" text={`BN #${appliedFilter.patientId}`} />
            </View>
          )}
          {!!appliedFilter.recordType && (
            <View style={styles.chip}>
              <TextBlock variant="caption" tone="primary" text={appliedFilter.recordType} />
            </View>
          )}
          {!!appliedFilter.status && (
            <View style={styles.chip}>
              <TextBlock variant="caption" tone="primary" text={recordStatusLabel(appliedFilter.status)} />
            </View>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Xóa lọc"
            onPress={clearFilter}
            style={styles.clearChip}
          >
            <Icon name="close" color={colors.danger} size={14} />
            <TextBlock variant="caption" tone="danger" text="Xóa lọc" />
          </Pressable>
        </View>
      )}

      <View style={{ flex: 1 }}>
        <ResourceList
          rows={rows}
          keyOf={item => String(item.recordId)}
          emptyMessage="Không tìm thấy hồ sơ bệnh án phù hợp với bộ lọc."
          loading={loading && rows.length === 0}
          error={error || undefined}
          retry={() => fetchPage(appliedFilter, 1, false, true)}
          refresh={() => {
            client.invalidate('A71');
            fetchPage(appliedFilter, 1, false, true);
          }}
          refreshing={loading && rows.length > 0}
          loadMore={nextPage ? () => fetchPage(appliedFilter, nextPage, true) : undefined}
          loadingMore={loadingMore}
          moreError={moreError || undefined}
          renderRow={item => (
            <PressableScale
              scaleTo={0.985}
              accessibilityRole="button"
              onPress={() => onSelect(item)}
              style={({ pressed }) => [styles.rowCard, pressed && styles.rowPressed]}
            >
              <View style={styles.avatar}>
                <Icon name="person" color={colors.primary} size={20} />
              </View>
              <View style={styles.rowBody}>
                <View style={styles.rowTop}>
                  <View style={{ flex: 1 }}>
                    <TextBlock variant="action" text={item.fullName} />
                  </View>
                  <View style={styles.typeBadge}>
                    <TextBlock variant="caption" tone="primary" text={item.recordType} />
                  </View>
                </View>
                <TextBlock
                  variant="caption"
                  text={`Hồ sơ #${item.recordId} · BN #${item.patientId} · ${recordTypeLabel(item.recordType)}`}
                />
                <View style={styles.rowMeta}>
                  <Icon name="calendar" color={colors.primary} size={14} />
                  <TextBlock
                    variant="caption"
                    text={`${recordStatusLabel(item.status)} · ${formatDateVn(item.firstExaminationAt)}`}
                  />
                </View>
              </View>
              <Icon name="chevron-right" color={colors.primary} size={20} />
            </PressableScale>
          )}
        />
      </View>

      <Modal visible={filterOpen} transparent animationType="fade" onRequestClose={() => setFilterOpen(false)}>
        <SafeAreaProvider>
          <SafeAreaView style={styles.scrim} accessibilityViewIsModal onAccessibilityEscape={() => setFilterOpen(false)}>
            <View style={styles.sheet}>
              <View style={styles.handle} />
              <View style={styles.sheetHeader}>
                <View style={styles.titleRow}>
                  <Icon name="filter" color={colors.primary} size={20} />
                  <TextBlock role="header" variant="action" text="Tìm & lọc bệnh án" />
                </View>
                <IconButton icon="close" label="Đóng" variant="tinted" onPress={() => setFilterOpen(false)} />
              </View>
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.sheetBody}>
                <Field
                  label="Mã bệnh nhân"
                  icon="search"
                  value={draftFilter.patientId}
                  error={patientIdError || undefined}
                  keyboardType="number-pad"
                  returnKeyType="done"
                  onChange={v => {
                    setDraftFilter(cur => ({ ...cur, patientId: v }));
                    if (patientIdError) setPatientIdError('');
                  }}
                  onSubmitEditing={applyFilter}
                />
                <ChoiceGroup
                  label="Loại hồ sơ"
                  mode="single"
                  layout="row"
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
                    <ActionButton variant="secondary" icon="trash" label="Xóa lọc" onPress={clearFilter} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <ActionButton icon="check" label="Áp dụng lọc" onPress={applyFilter} />
                  </View>
                </View>
              </ScrollView>
            </View>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: space.gap,
    paddingBottom: space.gap,
    gap: space.gap,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
    flex: 1,
  },
  toolbarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
  },
  activeChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.gap,
    paddingBottom: space.gap,
  },
  chip: {
    paddingHorizontal: space.padding,
    paddingVertical: space.gap,
    borderRadius: radius.pill,
    backgroundColor: colors.selected,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  clearChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
    paddingHorizontal: space.padding,
    paddingVertical: space.gap,
    borderRadius: radius.pill,
    backgroundColor: colors.offlineSurface,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: space.padding,
  },
  rowPressed: {
    backgroundColor: colors.selected,
    borderColor: colors.primary,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.selected,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: {
    flex: 1,
    gap: space.gap,
  },
  rowTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: space.gap,
  },
  typeBadge: {
    paddingHorizontal: space.padding,
    paddingVertical: space.gap,
    borderRadius: radius.pill,
    backgroundColor: colors.selected,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  rowMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
  },
  scrim: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: colors.scrim,
  },
  sheet: {
    ...shadows.overlay,
    maxHeight: '85%',
    width: '100%',
    maxWidth: sizes.column,
    alignSelf: 'center',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.divider,
    marginTop: space.gap,
    marginBottom: space.gap,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.padding,
    paddingBottom: space.gap,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    gap: space.gap,
  },
  sheetBody: {
    padding: space.padding,
    gap: space.padding,
  },
  filterActions: {
    flexDirection: 'row',
    gap: space.gap,
    paddingTop: space.gap,
  },
});
