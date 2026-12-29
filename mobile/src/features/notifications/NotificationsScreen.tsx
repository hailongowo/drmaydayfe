import * as Notifications from 'expo-notifications';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Platform, StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { useOffline, useOfflineGuard } from '@/core/network/offline';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, shadows, space } from '@/design/tokens';
import { SectionTabs, type SectionTabItem } from '@/shared/clinical/SectionTabs';
import { PressableScale } from '@/shared/motion/PressableScale';
import { IconButton } from '@/shared/ui/IconButton';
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
import {
  hasNotificationTarget,
  isNotificationTargetCached,
  notificationIconName,
  notificationTargetLabel,
  type ResolvedNotificationScreen,
  resolveNotificationTarget,
} from './notificationTarget';
import { SwipeableNotificationRow } from './SwipeableNotificationRow';
import { setUnreadNotificationsCount } from './unreadStore';

type NotificationFilter = 'all' | 'reminder' | 'doctor';

const FILTER_CHIPS: readonly SectionTabItem<NotificationFilter>[] = [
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
  refreshSignal?: number;
  onBack?: () => void;
  onOpenTarget?: (target: ResolvedNotificationScreen) => void;
};

export function NotificationsScreen({
  client,
  owner = null,
  refreshSignal = 0,
  onBack,
  onOpenTarget,
}: Props) {
  const [rows, setRows] = useState<NotificationItem[]>([]);
  const [filter, setFilter] = useState<NotificationFilter>('all');
  const [loading, setLoading] = useState(
    () => !client.hasCached('N01', { query: { page: 1, page_size: 20 } }),
  );
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [moreError, setMoreError] = useState('');
  const [actionError, setActionError] = useState('');
  const [nextPage, setNextPage] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const [deletingAll, setDeletingAll] = useState(false);
  const [markingAllRead, setMarkingAllRead] = useState(false);
  const [deletingCount, setDeletingCount] = useState(0);
  const [openingId, setOpeningId] = useState<number | null>(null);
  const deletingIdsRef = useRef<Set<number>>(new Set());
  const openingRef = useRef(false);
  const mountedRef = useRef(true);
  const tokenSyncedRef = useRef(false);
  const seqRef = useRef(0);
  const loadedOnceRef = useRef(false);
  const prevRefreshSignalRef = useRef(refreshSignal);
  const prevTickRef = useRef(tick);
  const offline = useOffline();
  const { guardOffline } = useOfflineGuard();

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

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
    const signalChanged = refreshSignal !== prevRefreshSignalRef.current;
    const tickChanged = tick !== prevTickRef.current;
    prevRefreshSignalRef.current = refreshSignal;
    prevTickRef.current = tick;
    const isSilent = loadedOnceRef.current && signalChanged && !tickChanged;

    const q = client.get('N01', { query: { page: 1, page_size: 20 } }, decodeNotificationPage);
    const task = isSilent || q.cached ? q.promise : withMinDelay(q.promise);
    void task
      .then(res => {
        if (!live || seq !== seqRef.current) return;
        loadedOnceRef.current = true;
        setRows(res.content);
        if (owner !== null) setUnreadNotificationsCount(owner, countUnread(res.content));
        setNextPage(res.page < res.totalPages ? res.page + 1 : null);
        setError('');
        setMoreError('');
        if (!isSilent) setActionError('');
        setLoading(false);
        setRefreshing(false);
      })
      .catch(err => {
        if (!live || seq !== seqRef.current) return;
        loadedOnceRef.current = true;
        if (!isSilent) {
          setError(
            err instanceof RequestError && (err.kind === 'network' || err.kind === 'timeout')
              ? 'Không thể kết nối. Hãy kiểm tra mạng.'
              : 'Không tải được hộp thư thông báo.',
          );
        }
        setLoading(false);
        setRefreshing(false);
      });
    return () => {
      live = false;
      q.release();
    };
  }, [client, owner, tick, refreshSignal]);

  const loadMore = useCallback(() => {
    if (!nextPage || loadingMore) return;
    if (guardOffline('Cần có kết nối mạng để tải thêm thông báo.')) return;
    const seq = ++seqRef.current;
    setLoadingMore(true);
    setMoreError('');
    const q = client.get('N01', { query: { page: nextPage, page_size: 20 } }, decodeNotificationPage);
    void withMinDelay(q.promise)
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
  }, [client, guardOffline, loadingMore, nextPage]);

  async function markRead(item: NotificationItem, opts?: { silentOffline?: boolean }) {
    if (item.isRead) return;
    if (opts?.silentOffline) {
      if (offline) return;
    } else if (guardOffline('Cần có kết nối mạng để đánh dấu đã đọc.')) {
      return;
    }
    try {
      const updated = await client.write('N02', { path: { id: String(item.id) } }, decodeNotification);
      client.invalidate('N01');
      if (mountedRef.current) {
        setRows(cur => cur.map(r => (r.id === item.id ? updated : r)));
      }
    } catch {
      // Ignore transient mark-read failure; user can retry on tap.
    }
  }

  async function handlePressNotification(item: NotificationItem) {
    if (openingRef.current || deletingAll || markingAllRead || deletingIdsRef.current.has(item.id)) {
      return;
    }

    const canJump = Boolean(onOpenTarget && hasNotificationTarget(item));
    if (!canJump) {
      await markRead(item);
      return;
    }

    const targetCached = isNotificationTargetCached(client, item);
    if (!targetCached && guardOffline('Cần có kết nối mạng để mở nội dung liên quan.')) {
      return;
    }

    setActionError('');
    openingRef.current = true;
    setOpeningId(item.id);

    const wasUnread = !item.isRead;
    if (wasUnread && !offline) {
      void markRead(item, { silentOffline: true });
    }

    try {
      const res = await resolveNotificationTarget(client, item, {
        refreshFresh: wasUnread && !offline,
      });
      if (!mountedRef.current) return;
      if (res.ok) {
        onOpenTarget?.(res.screen);
      } else {
        setActionError(res.message);
      }
    } finally {
      openingRef.current = false;
      if (mountedRef.current) {
        setOpeningId(null);
      }
    }
  }

  async function markAllRead() {
    const unreadItems = rows.filter(r => !r.isRead);
    if (markingAllRead || unreadItems.length === 0) return;
    if (guardOffline('Cần có kết nối mạng để đánh dấu tất cả đã đọc.')) return;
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

  function startDeleteRow(item: NotificationItem): boolean | Promise<boolean> {
    if (deletingIdsRef.current.has(item.id)) return false;
    if (guardOffline('Cần có kết nối mạng để xóa thông báo.')) return false;
    return deleteSingleRow(item.id);
  }

  async function deleteSingleRow(targetId: number): Promise<boolean> {
    deletingIdsRef.current.add(targetId);
    setDeletingCount(deletingIdsRef.current.size);
    setActionError('');
    try {
      await client.write('N03', { path: { id: String(targetId) } }, () => undefined);
      client.invalidate('N01');
      return true;
    } catch {
      if (mountedRef.current) {
        setActionError('Không xóa được thông báo. Vui lòng thử lại.');
      }
      return false;
    } finally {
      deletingIdsRef.current.delete(targetId);
      if (mountedRef.current) {
        setDeletingCount(deletingIdsRef.current.size);
      }
    }
  }

  async function removeAll() {
    if (deletingAll || rows.length === 0) return;
    if (guardOffline('Cần có kết nối mạng để xóa tất cả thông báo.')) return;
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
    if (guardOffline('Cần có kết nối mạng để tải lại thông báo.')) return;
    client.invalidate('N01');
    setRefreshing(true);
    setError('');
    setActionError('');
    setTick(n => n + 1);
  }, [client, guardOffline]);

  const retryLoad = useCallback(() => {
    if (guardOffline('Cần có kết nối mạng để tải lại thông báo.')) return;
    client.invalidate('N01');
    if (rows.length > 0) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError('');
    setActionError('');
    setTick(n => n + 1);
  }, [client, guardOffline, rows.length]);

  const deletingAnyRow = deletingCount > 0;

  return (
    <ScreenFrame
      title={unread > 0 ? `Thông báo (${unread})` : 'Thông báo'}
      headerRight={
        !loading && unread > 0 ? (
          <IconButton
            icon="check"
            label="Đánh dấu tất cả đã đọc"
            variant="tinted"
            disabled={markingAllRead || refreshing || deletingAll || deletingAnyRow}
            onPress={() => { void markAllRead(); }}
          />
        ) : undefined
      }
      safeInsets={{ bottom: 0 }}
      onBack={onBack}
      scroll={false}
    >
      {!loading && rows.length > 0 && (
        <View style={styles.topStack}>
          <SectionTabs tabs={FILTER_CHIPS} active={filter} onChange={setFilter} />
          <HoldToDeleteButton
            busy={deletingAll}
            disabled={loading || refreshing || markingAllRead || deletingAnyRow}
            onDeleteAll={removeAll}
          />
        </View>
      )}
      {!!actionError && (
        <View style={styles.topAction}>
          <StatusPanel state="error" message={actionError} />
        </View>
      )}
      <View style={{ flex: 1 }}>
        <ResourceList
          rows={filteredRows}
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
          renderRow={item => {
            const targetLabel = onOpenTarget ? notificationTargetLabel(item) : null;
            return (
              <SwipeableNotificationRow
                testID={`notification-row-${item.id}`}
                disabled={deletingAll || refreshing || markingAllRead || openingId !== null}
                onDelete={() => startDeleteRow(item)}
                onDismissed={() => {
                  if (!mountedRef.current) return;
                  setRows(cur => cur.filter(r => r.id !== item.id));
                }}
              >
                <PressableScale
                  scaleTo={0.985}
                  disabled={openingId !== null}
                  onPress={() => { void handlePressNotification(item); }}
                  style={[styles.card, !item.isRead && styles.unreadCard]}
                >
                  <View style={styles.rowTop}>
                    <View style={styles.titleRow}>
                      {!item.isRead && <View style={styles.unreadDot} />}
                      <Icon
                        name={notificationIconName(item, 'info')}
                        color={colors.primary}
                        size={17}
                      />
                      <TextBlock variant="caption" tone="primary" text={notificationTypeLabel(item.type)} style={styles.typeLabel} />
                    </View>
                    <TextBlock
                      variant="caption"
                      tone="inkMuted"
                      tabular
                      text={formatDateTimeVn(item.createdAt)}
                      style={styles.timeText}
                    />
                  </View>
                  <TextBlock variant="action" text={item.title} />
                  <TextBlock tone="inkMuted" text={item.body} />
                  {targetLabel && (
                    <View style={styles.targetRow}>
                      <TextBlock
                        variant="caption"
                        tone="primary"
                        text={openingId === item.id ? 'Đang mở…' : targetLabel}
                        style={styles.targetText}
                      />
                      <Icon name="chevron-right" color={colors.primary} size={15} />
                    </View>
                  )}
                </PressableScale>
              </SwipeableNotificationRow>
            );
          }}
        />
      </View>
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  topStack: {
    paddingTop: space.gap,
    paddingBottom: 4,
    gap: 10,
  },
  topAction: {
    paddingTop: space.gap,
  },
  card: {
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: 6,
    ...shadows.card,
  },
  unreadCard: {
    backgroundColor: '#F1FBF8',
    borderColor: 'rgba(0, 110, 105, 0.35)',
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
    gap: 6,
    flexShrink: 1,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  typeLabel: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  timeText: {
    fontSize: 13,
    lineHeight: 18,
  },
  targetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 2,
    paddingTop: 2,
  },
  targetText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
});
