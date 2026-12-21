import * as Notifications from 'expo-notifications';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, type HostInstance, Platform, StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { PressableScale } from '@/shared/motion/PressableScale';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { IconButton } from '@/shared/ui/IconButton';
import { ResourceList } from '@/shared/ui/ResourceList';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateTimeVn } from '@/shared/utils/dates';
import { withMinDelay } from '@/shared/utils/reloadDelay';

import {
  buildDeviceTokenBody,
  countUnread,
  decodeDeviceToken,
  decodeNotification,
  decodeNotificationPage,
  type NotificationItem,
  notificationTypeLabel,
} from './notifications';

type Props = {
  client: ReturnType<typeof createClient>;
  onBack?: () => void;
};

export function NotificationsScreen({ client, onBack }: Props) {
  const [rows, setRows] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');
  const [moreError, setMoreError] = useState('');
  const [nextPage, setNextPage] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deleting, setDeleting] = useState(false);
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
    void (tick > 0 ? withMinDelay(q.promise) : q.promise)
      .then(res => {
        if (!live || seq !== seqRef.current) return;
        setRows(res.content);
        setNextPage(res.page < res.totalPages ? res.page + 1 : null);
        setError('');
        setMoreError('');
        setLoading(false);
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
      });
    return () => {
      live = false;
      q.release();
    };
  }, [client, tick]);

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

  async function removeItem(id: number) {
    if (deleting) return;
    setDeleting(true);
    try {
      await client.write('N03', { path: { id: String(id) } }, () => undefined);
      client.invalidate('N01');
      setRows(cur => cur.filter(r => r.id !== id));
      setConfirmDeleteId(null);
    } catch {
      setConfirmDeleteId(null);
    } finally {
      setDeleting(false);
    }
  }

  const unread = countUnread(rows);

  return (
    <ScreenFrame
      title={unread > 0 ? `Thông báo (${unread} chưa đọc)` : 'Thông báo'}
      safeInsets={{ top: 0, bottom: 0 }}
      onBack={onBack}
      scroll={false}
      headerRight={
        <IconButton
          icon="refresh"
          label="Tải lại thông báo"
          variant="tinted"
          onPress={() => {
            client.invalidate('N01');
            setLoading(true);
            setError('');
            setTick(n => n + 1);
          }}
        />
      }
    >
      <View style={{ flex: 1 }}>
        <ResourceList
          rows={loading ? [] : rows}
          keyOf={item => String(item.id)}
          emptyMessage="Bạn chưa có thông báo nào."
          loading={loading}
          error={error || undefined}
          retry={() => {
            client.invalidate('N01');
            setLoading(true);
            setError('');
            setTick(n => n + 1);
          }}
          loadMore={nextPage ? loadMore : undefined}
          loadingMore={loadingMore}
          moreError={moreError || undefined}
          renderRow={item => (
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
                <IconButton
                  icon="trash"
                  label="Xóa thông báo"
                  variant="danger"
                  onPress={() => setConfirmDeleteId(item.id)}
                />
              </View>
              <TextBlock variant="action" text={item.title} />
              <TextBlock text={item.body} />
              <TextBlock
                variant="caption"
                text={`${formatDateTimeVn(item.createdAt)}${item.isRead ? ' · Đã đọc' : ' · Mới'}`}
              />
            </PressableScale>
          )}
        />
      </View>
      <ConfirmDialog
        visible={confirmDeleteId !== null}
        summary="Xóa thông báo này?"
        detail="Thông báo sẽ bị xóa khỏi hộp thư của bạn."
        confirmLabel="Xóa"
        danger
        busy={deleting}
        trigger={deleteTriggerRef}
        confirm={() => {
          if (confirmDeleteId !== null) void removeItem(confirmDeleteId);
        }}
        cancel={() => setConfirmDeleteId(null)}
      />
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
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
