import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { describeError } from '@/core/http/decode';
import { useSession } from '@/core/session/SessionContext';
import { decodeNotificationPage, type NotificationItem } from '@/features/records/types';
import { HoldToDeleteButton } from '@/features/shared/HoldToDeleteButton';
import { Icon, type IconName } from '@/features/shared/Icon';
import { SkeletonPlaceholder } from '@/features/shared/Skeleton';
import { useToast } from '@/features/shared/ToastContext';
import { formatDateTimeVn, todayIso } from '@/shared/dates';
import { withMinDelay } from '@/shared/reloadDelay';

type Props = {
  onClose: () => void;
  onUnreadCountChange: (count: number) => void;
};

type FilterKey = 'all' | 'unread' | 'exam' | 'lab';

type PendingUndo = {
  item: NotificationItem;
  index: number;
  secondsLeft: number;
};

function matchesExam(type: string): boolean {
  const t = type.toLowerCase();
  return t.includes('exam') || t.includes('follow') || t.includes('visit') || t.includes('appointment') || t.includes('tai_kham');
}

function matchesLab(type: string): boolean {
  const t = type.toLowerCase();
  return t.includes('lab') || t.includes('test') || t.includes('xet_nghiem');
}

function notificationIcon(type: string): IconName {
  if (matchesExam(type)) return 'calendar';
  if (matchesLab(type)) return 'flask';
  const t = type.toLowerCase();
  if (t.includes('alert') || t.includes('red') || t.includes('urgent')) return 'alert-circle';
  return 'bell';
}

function isCreatedToday(createdAt: string | null): boolean {
  if (!createdAt) return false;
  return createdAt.slice(0, 10) === todayIso();
}

export function NotificationsModal({ onClose, onUnreadCountChange }: Props) {
  const { client } = useSession();
  const { pushToast } = useToast();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterKey>('all');
  const [markingAll, setMarkingAll] = useState(false);
  const [deletingAll, setDeletingAll] = useState(false);
  const [error, setError] = useState('');

  // 5-second undo queue for single-row deletion
  const [pendingUndo, setPendingUndo] = useState<PendingUndo | null>(null);
  const pendingUndoRef = useRef<PendingUndo | null>(null);
  const undoCommitTimerRef = useRef<number | null>(null);
  const undoTickTimerRef = useRef<number | null>(null);

  pendingUndoRef.current = pendingUndo;

  const clearUndoTimers = useCallback(() => {
    if (undoCommitTimerRef.current !== null) {
      window.clearTimeout(undoCommitTimerRef.current);
      undoCommitTimerRef.current = null;
    }
    if (undoTickTimerRef.current !== null) {
      window.clearInterval(undoTickTimerRef.current);
      undoTickTimerRef.current = null;
    }
  }, []);

  const commitDeleteItem = useCallback(
    async (item: NotificationItem) => {
      try {
        await client.write('N03', { path: { id: item.id } }, () => undefined);
      } catch (err) {
        pushToast(describeError(err, 'Không xóa được thông báo. Đã khôi phục.'), 'err');
        setItems(prev => {
          if (prev.some(n => n.id === item.id)) return prev;
          const next = [item, ...prev];
          onUnreadCountChange(next.filter(n => !n.isRead).length);
          return next;
        });
      }
    },
    [client, onUnreadCountChange, pushToast],
  );

  const flushPendingUndo = useCallback(() => {
    clearUndoTimers();
    const cur = pendingUndoRef.current;
    if (cur) {
      pendingUndoRef.current = null;
      setPendingUndo(null);
      void commitDeleteItem(cur.item);
    }
  }, [clearUndoTimers, commitDeleteItem]);

  useEffect(() => {
    return () => {
      clearUndoTimers();
      const cur = pendingUndoRef.current;
      if (cur) {
        pendingUndoRef.current = null;
        void client.write('N03', { path: { id: cur.item.id } }, () => undefined).catch(() => {});
      }
    };
  }, [clearUndoTimers, client]);

  async function load(manual = false) {
    flushPendingUndo();
    setLoading(true);
    setError('');
    try {
      const task = client.get('N01', { query: { page: 1, page_size: 50 } }, decodeNotificationPage);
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

  async function markAllRead() {
    const unread = items.filter(n => !n.isRead);
    if (markingAll || unread.length === 0) return;
    setMarkingAll(true);
    setError('');
    try {
      const ids = unread.map(u => u.id);
      const readSucceeded = new Set<number>();
      for (let i = 0; i < ids.length; i += 5) {
        const slice = ids.slice(i, i + 5);
        const results = await Promise.allSettled(
          slice.map(id => client.write('N02', { path: { id } }, () => ({}))),
        );
        results.forEach((res, idx) => {
          if (res.status === 'fulfilled') readSucceeded.add(slice[idx]!);
        });
      }
      setItems(prev => {
        const next = prev.map(n => (readSucceeded.has(n.id) ? { ...n, isRead: true } : n));
        onUnreadCountChange(next.filter(n => !n.isRead).length);
        return next;
      });
      if (readSucceeded.size === ids.length) {
        pushToast('Đã đánh dấu tất cả thông báo là đã đọc.', 'ok');
      } else {
        setError('Một số thông báo chưa đánh dấu đã đọc được.');
      }
    } catch (err) {
      setError(describeError(err, 'Không thể đánh dấu tất cả đã đọc.'));
    } finally {
      setMarkingAll(false);
    }
  }

  function queueDeleteItem(item: NotificationItem) {
    if (deletingAll) return;
    // Commit any previously queued deletion immediately
    if (pendingUndoRef.current) {
      flushPendingUndo();
    }
    const index = items.findIndex(n => n.id === item.id);
    setItems(prev => {
      const next = prev.filter(n => n.id !== item.id);
      onUnreadCountChange(next.filter(n => !n.isRead).length);
      return next;
    });
    const entry: PendingUndo = { item, index: index >= 0 ? index : 0, secondsLeft: 5 };
    setPendingUndo(entry);
    pendingUndoRef.current = entry;

    undoTickTimerRef.current = window.setInterval(() => {
      setPendingUndo(cur => (cur && cur.secondsLeft > 1 ? { ...cur, secondsLeft: cur.secondsLeft - 1 } : cur));
    }, 1000);

    undoCommitTimerRef.current = window.setTimeout(() => {
      clearUndoTimers();
      const current = pendingUndoRef.current;
      if (current && current.item.id === item.id) {
        pendingUndoRef.current = null;
        setPendingUndo(null);
        void commitDeleteItem(item);
      }
    }, 5000);
  }

  function undoDelete() {
    const cur = pendingUndoRef.current;
    if (!cur) return;
    clearUndoTimers();
    pendingUndoRef.current = null;
    setPendingUndo(null);
    setItems(prev => {
      if (prev.some(n => n.id === cur.item.id)) return prev;
      const next = [...prev];
      next.splice(Math.min(cur.index, next.length), 0, cur.item);
      onUnreadCountChange(next.filter(n => !n.isRead).length);
      return next;
    });
  }

  async function removeAll() {
    if (deletingAll || items.length === 0) return;
    flushPendingUndo();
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

  const counts = useMemo(
    () => ({
      all: items.length,
      unread: items.filter(n => !n.isRead).length,
      exam: items.filter(n => matchesExam(n.type)).length,
      lab: items.filter(n => matchesLab(n.type)).length,
    }),
    [items],
  );

  const filtered = useMemo(() => {
    switch (filter) {
      case 'unread':
        return items.filter(n => !n.isRead);
      case 'exam':
        return items.filter(n => matchesExam(n.type));
      case 'lab':
        return items.filter(n => matchesLab(n.type));
      default:
        return items;
    }
  }, [items, filter]);

  const todayItems = useMemo(() => filtered.filter(n => isCreatedToday(n.createdAt)), [filtered]);
  const earlierItems = useMemo(() => filtered.filter(n => !isCreatedToday(n.createdAt)), [filtered]);

  function handleClose() {
    if (deletingAll) return;
    flushPendingUndo();
    onClose();
  }

  function renderCard(n: NotificationItem) {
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
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
          <div style={{ paddingTop: 2, color: n.isRead ? 'var(--muted)' : 'var(--pri)' }}>
            <Icon name={notificationIcon(n.type)} size={18} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div>
              <b>{n.title}</b>
              {!n.isRead && (
                <span className="src bs" style={{ marginLeft: 8 }}>
                  Mới
                </span>
              )}
            </div>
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
                disabled={deletingAll || markingAll}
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
              disabled={deletingAll}
              onClick={() => queueDeleteItem(n)}
            >
              <Icon name="trash" size={16} color="#fff" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="modal-bg"
      role="dialog"
      aria-modal="true"
      aria-label="Thông báo bác sĩ"
      onClick={handleClose}
    >
      <div className="modal" style={{ maxWidth: 680 }} onClick={e => e.stopPropagation()}>
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
          <h3 style={{ margin: 0 }}>Thông báo</h3>
          <div className="row" style={{ gap: 6 }}>
            {counts.unread > 0 && (
              <button
                type="button"
                className="btn sec sm"
                disabled={markingAll || deletingAll || loading}
                onClick={() => void markAllRead()}
              >
                <Icon name="check" size={15} />
                {markingAll ? 'Đang xử lý…' : `Đánh dấu tất cả đã đọc (${counts.unread})`}
              </button>
            )}
            <button type="button" className="btn sec sm" onClick={() => void load(true)} disabled={loading || deletingAll}>
              <Icon name="refresh" size={15} />
              Tải lại
            </button>
            <button type="button" className="btn ghost sm" onClick={handleClose} disabled={deletingAll}>
              <Icon name="close" size={16} />
              Đóng
            </button>
          </div>
        </div>

        {/* Filter chips */}
        <div className="chips" style={{ marginBottom: 12 }}>
          {(
            [
              { id: 'all' as const, label: `Tất cả (${counts.all})` },
              { id: 'unread' as const, label: `Chưa đọc (${counts.unread})` },
              { id: 'exam' as const, label: `Lịch khám (${counts.exam})` },
              { id: 'lab' as const, label: `Xét nghiệm (${counts.lab})` },
            ] as const
          ).map(chip => (
            <button
              key={chip.id}
              type="button"
              className={`chip-btn ${filter === chip.id ? 'on' : ''}`}
              onClick={() => setFilter(chip.id)}
            >
              {chip.label}
            </button>
          ))}
        </div>

        {pendingUndo && (
          <div className="alert warn" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <div>
              Đã xóa thông báo <b>&ldquo;{pendingUndo.item.title}&rdquo;</b>. Tự động xác nhận sau{' '}
              <b>{pendingUndo.secondsLeft}s</b>.
            </div>
            <button type="button" className="btn sm" onClick={undoDelete}>
              Hoàn tác
            </button>
          </div>
        )}

        {!loading && items.length > 0 && (
          <div style={{ marginBottom: 12 }}>
            <HoldToDeleteButton busy={deletingAll} disabled={loading} onDeleteAll={removeAll} />
          </div>
        )}

        {error && (
          <div className="alert err">
            <Icon name="alert-circle" size={18} />
            <div>{error}</div>
          </div>
        )}

        {loading ? (
          <SkeletonPlaceholder variant="list" count={3} />
        ) : filtered.length === 0 ? (
          <div className="empty">Không có thông báo nào trong mục này.</div>
        ) : (
          <div style={{ maxHeight: 440, overflowY: 'auto', display: 'grid', gap: 10 }}>
            {todayItems.length > 0 && (
              <div>
                <div className="subh" style={{ marginTop: 0, marginBottom: 8 }}>
                  Hôm nay ({todayItems.length})
                </div>
                <div style={{ display: 'grid', gap: 8 }}>{todayItems.map(renderCard)}</div>
              </div>
            )}
            {earlierItems.length > 0 && (
              <div>
                <div className="subh" style={{ marginTop: todayItems.length > 0 ? 6 : 0, marginBottom: 8 }}>
                  Trước đó ({earlierItems.length})
                </div>
                <div style={{ display: 'grid', gap: 8 }}>{earlierItems.map(renderCard)}</div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
