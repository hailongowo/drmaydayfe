import { useEffect, useState } from 'react';

import { describeError } from '@/core/http/decode';
import { useSession } from '@/core/session/SessionContext';
import { decodeNotificationPage, type NotificationItem } from '@/features/records/types';
import { HoldToDeleteButton } from '@/features/shared/HoldToDeleteButton';
import { Icon } from '@/features/shared/Icon';
import { SkeletonPlaceholder } from '@/features/shared/Skeleton';
import { useToast } from '@/features/shared/ToastContext';
import { formatDateTimeVn } from '@/shared/dates';
import { withMinDelay } from '@/shared/reloadDelay';

type Props = {
  onClose: () => void;
  onUnreadCountChange: (count: number) => void;
};

export function NotificationsModal({ onClose, onUnreadCountChange }: Props) {
  const { client } = useSession();
  const { pushToast } = useToast();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingAll, setDeletingAll] = useState(false);
  const [deletingIds, setDeletingIds] = useState<Set<number>>(() => new Set());
  const [error, setError] = useState('');

  async function load(manual = false) {
    setLoading(true);
    setError('');
    try {
      const task = client.get('N01', { query: { page: 1, page_size: 30 } }, decodeNotificationPage);
      const page = await (manual ? withMinDelay(task) : task);
      setItems(page.items);
      onUnreadCountChange(page.items.filter(n => !n.isRead).length);
    } catch (err) {
      setError(describeError(err, 'Không tải được thông báo.'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function markRead(id: number) {
    try {
      await client.write('N02', { path: { id } }, () => ({}));
      setItems(prev => {
        const next = prev.map(n => (n.id === id ? { ...n, isRead: true } : n));
        onUnreadCountChange(next.filter(n => !n.isRead).length);
        return next;
      });
    } catch (err) {
      pushToast(describeError(err, 'Không đánh dấu đã đọc được.'), 'err');
    }
  }

  async function removeItem(id: number) {
    if (deletingIds.has(id) || deletingAll) return;
    setDeletingIds(prev => new Set(prev).add(id));
    try {
      await client.write('N03', { path: { id } }, () => undefined);
      setItems(prev => {
        const next = prev.filter(n => n.id !== id);
        onUnreadCountChange(next.filter(n => !n.isRead).length);
        return next;
      });
      pushToast('Đã xóa thông báo.');
    } catch (err) {
      pushToast(describeError(err, 'Không xóa được thông báo.'), 'err');
    } finally {
      setDeletingIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }

  async function removeAll() {
    if (deletingAll || items.length === 0) return;
    setDeletingAll(true);
    setError('');
    const failedIds = new Set<number>();

    try {
      const ids = items.map(item => item.id);
      const batchSize = 5;
      for (let i = 0; i < ids.length; i += batchSize) {
        const slice = ids.slice(i, i + batchSize);
        const results = await Promise.allSettled(
          slice.map(id => client.write('N03', { path: { id } }, () => undefined)),
        );
        results.forEach((res, idx) => {
          if (res.status === 'rejected') failedIds.add(slice[idx]!);
        });
      }

      if (failedIds.size > 0) {
        setItems(prev => {
          const next = prev.filter(n => failedIds.has(n.id));
          onUnreadCountChange(next.filter(n => !n.isRead).length);
          return next;
        });
        setError('Một số thông báo chưa xóa được. Vui lòng thử lại.');
      } else {
        setItems([]);
        onUnreadCountChange(0);
        pushToast('Đã xóa tất cả thông báo.', 'ok');
      }
    } catch (err) {
      setError(describeError(err, 'Không xóa hết được thông báo.'));
    } finally {
      setDeletingAll(false);
    }
  }

  return (
    <div
      className="modal-bg"
      role="dialog"
      aria-modal="true"
      aria-label="Thông báo bác sĩ"
      onClick={() => {
        if (!deletingAll) onClose();
      }}
    >
      <div className="modal" style={{ maxWidth: 640 }} onClick={e => e.stopPropagation()}>
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>Thông báo</h3>
          <div className="row">
            <button type="button" className="btn sec sm" onClick={() => void load(true)} disabled={loading || deletingAll}>
              <Icon name="refresh" size={15} />
              Tải lại
            </button>
            <button type="button" className="btn ghost sm" onClick={onClose} disabled={deletingAll}>
              <Icon name="close" size={16} />
              Đóng
            </button>
          </div>
        </div>

        {!loading && items.length > 0 && (
          <div style={{ marginBottom: 12 }}>
            <HoldToDeleteButton busy={deletingAll} disabled={loading} onDeleteAll={removeAll} />
          </div>
        )}

        {error && (
          <div className="alert err">
            <span>⚠</span>
            <div>{error}</div>
          </div>
        )}

        {loading ? (
          <SkeletonPlaceholder variant="list" count={3} />
        ) : items.length === 0 ? (
          <div className="empty">Chưa có thông báo nào.</div>
        ) : (
          <div style={{ display: 'grid', gap: 8 }}>
            {items.map(n => {
              const deleting = deletingIds.has(n.id);
              return (
                <div
                  key={n.id}
                  className="card"
                  style={{
                    marginBottom: 0,
                    padding: '12px 14px',
                    background: n.isRead ? '#fff' : 'var(--pri-50)',
                    borderColor: n.isRead ? 'var(--line)' : 'var(--pri-100)',
                  }}
                >
                  <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <b>{n.title}</b>
                      {!n.isRead && (
                        <span className="src bs" style={{ marginLeft: 8 }}>
                          Mới
                        </span>
                      )}
                      <div className="muted sm" style={{ marginTop: 4 }}>
                        {n.body}
                      </div>
                      <div className="muted sm" style={{ marginTop: 4 }}>
                        {formatDateTimeVn(n.createdAt)}
                      </div>
                    </div>
                    <div className="row" style={{ gap: 6 }}>
                      {!n.isRead && (
                        <button
                          type="button"
                          className="btn sec sm"
                          disabled={deleting || deletingAll}
                          onClick={() => void markRead(n.id)}
                        >
                          Đã đọc
                        </button>
                      )}
                      <button
                        type="button"
                        className="btn danger sm icon-only"
                        aria-label="Xóa thông báo"
                        title="Xóa thông báo"
                        disabled={deleting || deletingAll}
                        onClick={() => void removeItem(n.id)}
                      >
                        {deleting ? <span className="spinner" /> : <Icon name="trash" size={16} color="#fff" />}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
