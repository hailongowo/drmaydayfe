import * as Notifications from 'expo-notifications';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, type HostInstance, Platform, Pressable, StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { PressableScale } from '@/shared/motion/PressableScale';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { ResourceList } from '@/shared/ui/ResourceList';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateTimeVn } from '@/shared/utils/dates';
import { withMinDelay } from '@/shared/utils/reloadDelay';

import { HoldToDeleteButton } from './HoldToDeleteButton';
import {
  buildDeviceTokenBody,
  countUnread,
  decodeDeviceToken,
  decodeNotification,
  decodeNotificationPage,
  type NotificationItem,
  notificationTypeLabel,
} from './notifications';
import { SwipeableNotificationRow } from './SwipeableNotificationRow';
import { setUnreadNotificationsCount } from './unreadStore';

type NotificationFilter = 'all' | 'reminder' | 'doctor';

const FILTER_CHIPS: readonly { id: NotificationFilter; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'reminder', label: 'Nhắc nhập' },
  { id: 'doctor', label: 'Từ bác sĩ' },
];

function isReminderNotification(item: NotificationItem): boolean {
  const t = item.type.trim().toLowerCase();
  if (t.includes('remind') || t.includes('uas7') || t.includes('aas7') || t.includes('diary') || t.includes('daily')) {
    return true;
  }
  const text = `${item.title} ${item.body}`.toLowerCase();
  return text.includes('nhắc nhập') || text.includes('nhật ký');
}

type Props = {
  client: ReturnType<typeof createClient>;
  owner?: number | null;
  onBack?: () => void;
};

export function NotificationsScreen({ client, owner = null, onBack }: Props) {
  const [rows, setRows] = useState<NotificationItem[]>([]);
  const [filter, setFilter] = useState<NotificationFilter>('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [moreError, setMoreError] = useState('');
  const [actionError, setActionError] = useState('');
  const [nextPage, setNextPage] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const [deletingAll, setDeletingAll] = useState(false);
  const [markingAllRead, setMarkingAllRead] = useState(false);
  const [confirmDeleteRow, setConfirmDeleteRow] = useState<NotificationItem | null>(null);
  const [deletingRow, setDeletingRow] = useState(false);
  const deleteTriggerRef = useRef<HostInstance>(null);
  const tokenSyncedRef = useRef(false);
  const seqRef = useRef(0);

  // Best-effort N04 registration when native device push token is available (gracefully skipped in Expo Go).
  useEffect(() => {
    if (tokenSyncedRef.current) return;
    tokenSyncedRef.current = true;
    void (async () => {
      try {
        const perm = await Notifications.getPermissionsAsync();
        if (perm.status !== 'granted') return;
        const dev = await Notifications.getDevicePushTokenAsync();
        const rawToken = typeof dev?.data === 'string' ? dev.data : '';
        const body = buildDeviceTokenBody(rawToken, Platform.OS);
        if (!body) return;
        await client.write('N04', { body }, decodeDeviceToken);
      } catch {
        // Expo Go on Android/simulator may not provide native FCM token; keep silent.
      }
    })();
  }, [client]);

  useEffect(() => {
    if (!onBack) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);

  useEffect(() => {
    let live = true;
    const seq = ++seqRef.current;
    const q = client.get('N01', { query: { page: 1, page_size: 20 } }, decodeNotificationPage);
    void withMinDelay(q.promise)
      .then(res => {
        if (!live || seq !== seqRef.current) return;
        setRows(res.content);
        if (owner !== null) setUnreadNotificationsCount(owner, countUnread(res.content));
        setNextPage(res.page < res.totalPages ? res.page + 1 : null);
        setError('');
        setMoreError('');
        setActionError('');
        setLoading(false);
        setRefreshing(false);
      })
      .catch(err => {
        if (!live || seq !== seqRef.current) return;
        client.invalidate('N01');
        setError(
          err instanceof RequestError && (err.kind === 'network' || err.kind === 'timeout')
            ? 'Không thể kết nối. Hãy kiểm tra mạng.'
            : 'Không tải được hộp thư thông báo.',
        );
        setLoading(false);
        setRefreshing(false);
      });
    return () => {
      live = false;
      q.release();
    };
  }, [client, owner, tick]);

  const loadMore = useCallback(() => {
    if (!nextPage || loadingMore) return;
    const seq = ++seqRef.current;
    setLoadingMore(true);
    setMoreError('');
    const q = client.get('N01', { query: { page: nextPage, page_size: 20 } }, decodeNotificationPage);
    void q.promise
      .then(res => {
        if (seq !== seqRef.current) return;
        setRows(cur => {
          const seen = new Set(cur.map(i => i.id));
          return [...cur, ...res.content.filter(i => !seen.has(i.id))];
        });
        setNextPage(res.page < res.totalPages ? res.page + 1 : null);
        setLoadingMore(false);
      })
      .catch(() => {
        if (seq !== seqRef.current) return;
        setMoreError('Không tải thêm được thông báo.');
        setLoadingMore(false);
      })
      .finally(() => q.release());
  }, [client, loadingMore, nextPage]);

  async function markRead(item: NotificationItem) {
    if (item.isRead) return;
    try {
      const updated = await client.write('N02', { path: { id: String(item.id) } }, decodeNotification);
      client.invalidate('N01');
      setRows(cur => cur.map(r => (r.id === item.id ? updated : r)));
    } catch {
      // Ignore transient mark-read failure; user can retry on tap.
    }
  }

  async function markAllRead() {
    const unreadItems = rows.filter(r => !r.isRead);
    if (markingAllRead || unreadItems.length === 0) return;
    setMarkingAllRead(true);
    setActionError('');
    try {
      const results = await Promise.allSettled(
        unreadItems.map(item =>
          client.write('N02', { path: { id: String(item.id) } }, decodeNotification),
        ),
      );
      const updatedMap = new Map<number, NotificationItem>();
      let anyFailed = false;
      results.forEach(res => {
        if (res.status === 'fulfilled') updatedMap.set(res.value.id, res.value);
        else anyFailed = true;
      });
      client.invalidate('N01');
      if (updatedMap.size > 0) {
        setRows(cur => cur.map(r => updatedMap.get(r.id) ?? r));
      }
      if (anyFailed) {
        setActionError('Một số thông báo chưa thể đánh dấu đã đọc. Vui lòng thử lại.');
      }
    } finally {
      setMarkingAllRead(false);
    }
  }

  async function confirmDeleteSingleRow() {
    if (!confirmDeleteRow || deletingRow) return;
    const targetId = confirmDeleteRow.id;
    setDeletingRow(true);
    setActionError('');
    try {
      await client.write('N03', { path: { id: String(targetId) } }, () => undefined);
      client.invalidate('N01');
      setRows(cur => cur.filter(r => r.id !== targetId));
      setConfirmDeleteRow(null);
    } catch {
      setConfirmDeleteRow(null);
      setActionError('Không xóa được thông báo. Vui lòng thử lại.');
    } finally {
      setDeletingRow(false);
    }
  }

  async function removeAll() {
    if (deletingAll || rows.length === 0) return;
    setDeletingAll(true);
    setActionError('');
    const failedIds = new Set<number>();

    try {
      let currentIds = rows.map(r => r.id);
      let hasMorePages = nextPage !== null;
      let rounds = 0;

      while (currentIds.length > 0 && rounds < 20) {
        rounds += 1;
        const batchSize = 5;
        for (let i = 0; i < currentIds.length; i += batchSize) {
          const slice = currentIds.slice(i, i + batchSize);
          const results = await Promise.allSettled(
            slice.map(id => client.write('N03', { path: { id: String(id) } }, () => undefined)),
          );
          results.forEach((res, idx) => {
            if (res.status === 'rejected') failedIds.add(slice[idx]);
          });
        }

        if (!hasMorePages || failedIds.size > 0) break;

        client.invalidate('N01');
        const q = client.get('N01', { query: { page: 1, page_size: 20 } }, decodeNotificationPage);
        try {
          const page = await q.promise;
          currentIds = page.content.map(item => item.id).filter(id => !failedIds.has(id));
          hasMorePages = page.page < page.totalPages;
        } finally {
          q.release();
        }
      }

      client.invalidate('N01');
      if (failedIds.size > 0) {
        setRows(cur => cur.filter(r => failedIds.has(r.id)));
        setActionError('Một số thông báo chưa xóa được. Vui lòng thử lại.');
      } else {
        setRows([]);
        setNextPage(null);
      }
    } catch {
      client.invalidate('N01');
      setActionError('Không xóa hết được thông báo. Vui lòng thử lại.');
    } finally {
      setDeletingAll(false);
    }
  }

  const unread = countUnread(rows);
  const filteredRows = rows.filter(item => {
    if (filter === 'all') return true;
    if (filter === 'reminder') return isReminderNotification(item);
    return !isReminderNotification(item);
  });

  useEffect(() => {
    if (!loading && !refreshing && owner !== null) {
      setUnreadNotificationsCount(owner, unread);
    }
  }, [loading, refreshing, owner, unread]);

  const refreshList = useCallback(() => {
    client.invalidate('N01');
    setRefreshing(true);
    setError('');
    setActionError('');
    setTick(n => n + 1);
  }, [client]);

  const retryLoad = useCallback(() => {
    client.invalidate('N01');
    if (rows.length > 0) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError('');
    setActionError('');
    setTick(n => n + 1);
  }, [client, rows.length]);

  return (
    <View style={{ flex: 1 }}>
      <ScreenFrame
        title={unread > 0 ? `Thông báo (${unread} chưa đọc)` : 'Thông báo'}
        safeInsets={{ bottom: 0 }}
        onBack={onBack}
        scroll={false}
      >
        {!loading && rows.length > 0 && (
          <View style={styles.topStack}>
            <View style={styles.filterRow}>
              {FILTER_CHIPS.map(chip => {
                const active = filter === chip.id;
                return (
                  <Pressable
                    key={chip.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    hitSlop={4}
                    onPress={() => setFilter(chip.id)}
                    style={[styles.filterChip, active && styles.filterChipActive]}
                  >
                    <TextBlock variant="caption" tone={active ? 'onStrong' : 'primary'} text={chip.label} />
                  </Pressable>
                );
              })}
            </View>
            {unread > 0 && (
              <ActionButton
                variant="secondary"
                icon="check"
                label="Đánh dấu tất cả đã đọc"
                busy={markingAllRead}
                disabled={refreshing || deletingAll || deletingRow}
                onPress={() => { void markAllRead(); }}
              />
            )}
            <HoldToDeleteButton
              busy={deletingAll}
              disabled={loading || refreshing || markingAllRead || deletingRow}
              onDeleteAll={removeAll}
            />
          </View>
        )}
        {!!actionError && (
          <View style={styles.topAction}>
            <StatusPanel state="error" message={actionError} />
          </View>
        )}
        <View ref={deleteTriggerRef} style={{ flex: 1 }}>
          <ResourceList
            rows={loading ? [] : filteredRows}
            keyOf={item => String(item.id)}
            emptyMessage={
              rows.length === 0
                ? 'Bạn chưa có thông báo nào.'
                : 'Không có thông báo nào trong mục lọc này.'
            }
            loading={loading}
            error={error || undefined}
            itemGap={0}
            refresh={refreshList}
            refreshing={refreshing}
            retry={retryLoad}
            loadMore={nextPage ? loadMore : undefined}
            loadingMore={loadingMore}
            moreError={moreError || undefined}
            renderRow={item => (
              <SwipeableNotificationRow
                testID={`notification-row-${item.id}`}
                disabled={deletingAll || deletingRow}
                onDelete={async () => {
                  setConfirmDeleteRow(item);
                  return false;
                }}
              >
                <PressableScale
                  scaleTo={0.985}
                  onPress={() => { void markRead(item); }}
                  style={[styles.card, !item.isRead && styles.unreadCard]}
                >
                  <View style={styles.rowTop}>
                    <View style={styles.titleRow}>
                      <Icon
                        name={item.type === 'appointment' ? 'calendar' : item.type === 'lab_result' ? 'flask' : 'info'}
                        color={colors.primary}
                        size={18}
                      />
                      <TextBlock variant="caption" tone="primary" text={notificationTypeLabel(item.type)} />
                    </View>
                  </View>
                  <TextBlock variant="action" text={item.title} />
                  <TextBlock text={item.body} />
                  <TextBlock
                    variant="caption"
                    text={`${formatDateTimeVn(item.createdAt)}${item.isRead ? ' · Đã đọc' : ' · Mới'}`}
                  />
                </PressableScale>
              </SwipeableNotificationRow>
            )}
          />
        </View>
      </ScreenFrame>
      <ConfirmDialog
        visible={confirmDeleteRow !== null}
        summary="Xóa thông báo này?"
        detail={confirmDeleteRow ? confirmDeleteRow.title : ''}
        confirmLabel="Xóa"
        danger
        busy={deletingRow}
        trigger={deleteTriggerRef}
        cancel={() => setConfirmDeleteRow(null)}
        confirm={() => { void confirmDeleteSingleRow(); }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  topStack: {
    paddingTop: space.gap,
    gap: space.gap,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.gap,
  },
  filterChip: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: space.padding,
    paddingVertical: space.gap,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
  },
  filterChipActive: {
    backgroundColor: colors.primary,
  },
  topAction: {
    paddingTop: space.gap,
  },
  card: {
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: space.gap,
  },
  unreadCard: {
    backgroundColor: colors.selected,
    borderColor: colors.primary,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.gap,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
  },
});
