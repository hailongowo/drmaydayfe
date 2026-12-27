import { type FormEvent, useCallback, useEffect, useState } from 'react';

import { describeError, isRecord, RequestError } from '@/core/http/decode';
import { useSession } from '@/core/session/SessionContext';
import { ConfirmDialog } from '@/features/shared/ConfirmDialog';
import { Icon } from '@/features/shared/Icon';
import { Modal } from '@/features/shared/Modal';
import { SkeletonPlaceholder } from '@/features/shared/Skeleton';
import { useToast } from '@/features/shared/ToastContext';
import { formatDateTimeVn } from '@/shared/dates';

type RequestLogSummary = {
  id: string;
  timestamp: string | null;
  method: string;
  path: string;
  query: string | null;
  status: number;
  responseCode: string | null;
  durationMs: number;
  userId: number | null;
  role: string | null;
  clientIp: string | null;
  errorType: string | null;
  errorMessage: string | null;
};

type RequestLogPage = {
  items: RequestLogSummary[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
};

type RequestLogStats = {
  total: number;
  success: number;
  clientErrors: number;
  serverErrors: number;
  averageDurationMs: number;
  topFailingPaths: Array<{ path: string; count: number }>;
};

type RequestLogDetail = {
  summary: RequestLogSummary;
  requestHeaders: Record<string, string>;
  requestContentType: string | null;
  requestBody: string | null;
  responseContentType: string | null;
  responseBody: string | null;
  stackTrace: string | null;
};

function decodeSummary(raw: unknown): RequestLogSummary {
  if (!isRecord(raw)) throw new RequestError('malformed');
  return {
    id: String(raw.id ?? ''),
    timestamp: typeof raw.timestamp === 'string' ? raw.timestamp : null,
    method: typeof raw.method === 'string' ? raw.method.toUpperCase() : 'GET',
    path: typeof raw.path === 'string' ? raw.path : '',
    query: typeof raw.query === 'string' && raw.query ? raw.query : null,
    status: typeof raw.status === 'number' ? raw.status : Number(raw.status ?? 0),
    responseCode: typeof raw.response_code === 'string' ? raw.response_code : null,
    durationMs: typeof raw.duration_ms === 'number' ? raw.duration_ms : Number(raw.duration_ms ?? 0),
    userId: typeof raw.user_id === 'number' ? raw.user_id : null,
    role: typeof raw.role === 'string' ? raw.role : null,
    clientIp: typeof raw.client_ip === 'string' ? raw.client_ip : null,
    errorType: typeof raw.error_type === 'string' ? raw.error_type : null,
    errorMessage: typeof raw.error_message === 'string' ? raw.error_message : null,
  };
}

function decodeLogPage(raw: unknown): RequestLogPage {
  if (!isRecord(raw)) throw new RequestError('malformed');
  const rawItems = Array.isArray(raw.items) ? raw.items : Array.isArray(raw.content) ? raw.content : [];
  return {
    items: rawItems.map(decodeSummary),
    page: typeof raw.page === 'number' ? raw.page : 1,
    pageSize: typeof raw.page_size === 'number' ? raw.page_size : 50,
    totalItems: typeof raw.total_items === 'number' ? raw.total_items : rawItems.length,
    totalPages: typeof raw.total_pages === 'number' ? raw.total_pages : 1,
  };
}

function decodeLogStats(raw: unknown): RequestLogStats {
  if (!isRecord(raw)) throw new RequestError('malformed');
  const topRaw = Array.isArray(raw.top_failing_paths) ? raw.top_failing_paths : [];
  return {
    total: Number(raw.total ?? 0),
    success: Number(raw.success ?? 0),
    clientErrors: Number(raw.client_errors ?? 0),
    serverErrors: Number(raw.server_errors ?? 0),
    averageDurationMs: Number(raw.average_duration_ms ?? 0),
    topFailingPaths: topRaw
      .filter(isRecord)
      .map(item => ({ path: String(item.path ?? ''), count: Number(item.count ?? 0) }))
      .filter(item => Boolean(item.path)),
  };
}

function decodeLogDetail(raw: unknown): RequestLogDetail {
  if (!isRecord(raw)) throw new RequestError('malformed');
  const headersObj: Record<string, string> = {};
  if (isRecord(raw.request_headers)) {
    for (const [k, v] of Object.entries(raw.request_headers)) {
      headersObj[k] = v == null ? '' : String(v);
    }
  }
  return {
    summary: decodeSummary(raw.summary),
    requestHeaders: headersObj,
    requestContentType: typeof raw.request_content_type === 'string' ? raw.request_content_type : null,
    requestBody: typeof raw.request_body === 'string' ? raw.request_body : null,
    responseContentType: typeof raw.response_content_type === 'string' ? raw.response_content_type : null,
    responseBody: typeof raw.response_body === 'string' ? raw.response_body : null,
    stackTrace: typeof raw.stack_trace === 'string' ? raw.stack_trace : null,
  };
}

function statusTone(status: number): 'ok' | 'warn' | 'err' | 'muted' {
  if (status >= 200 && status < 400) return 'ok';
  if (status >= 400 && status < 500) return 'warn';
  if (status >= 500) return 'err';
  return 'muted';
}

function prettyPayload(raw: string | null): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      return JSON.stringify(JSON.parse(trimmed), null, 2);
    } catch {
      return raw;
    }
  }
  return raw;
}

export function AdminRequestLogsSection() {
  const { client } = useSession();
  const { pushToast } = useToast();

  // Filter form state
  const [method, setMethod] = useState('');
  const [statusGroup, setStatusGroup] = useState('');
  const [pathInput, setPathInput] = useState('');
  const [userIdInput, setUserIdInput] = useState('');
  const [errorsOnly, setErrorsOnly] = useState(false);
  const [fromAt, setFromAt] = useState('');
  const [toAt, setToAt] = useState('');

  // Applied filter state
  const [applied, setApplied] = useState({
    method: '',
    status: '',
    path: '',
    userId: '',
    errorsOnly: false,
    from: '',
    to: '',
  });
  const [page, setPage] = useState(1);

  // Data state
  const [stats, setStats] = useState<RequestLogStats | null>(null);
  const [logPage, setLogPage] = useState<RequestLogPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Detail modal state
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<RequestLogDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  // Clear all logs
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    const query: Record<string, string | number | boolean> = { page, page_size: 30 };
    if (applied.method) query.method = applied.method;
    if (applied.status) query.status = applied.status;
    if (applied.path) query.path = applied.path;
    if (applied.userId && /^\d+$/.test(applied.userId)) query.user_id = Number(applied.userId);
    if (applied.errorsOnly) query.errors_only = true;
    if (applied.from) query.from = new Date(applied.from).toISOString();
    if (applied.to) query.to = new Date(applied.to).toISOString();

    const [statsRes, listRes] = await Promise.allSettled([
      client.get('ADM_REQ_LOG_STATS', undefined, decodeLogStats),
      client.get('ADM_REQ_LOG_LIST', { query }, decodeLogPage),
    ]);

    if (statsRes.status === 'fulfilled') {
      setStats(statsRes.value);
    }
    if (listRes.status === 'fulfilled') {
      setLogPage(listRes.value);
    } else {
      setError(describeError(listRes.reason, 'Không tải được nhật ký request từ Redis.'));
    }
    setLoading(false);
  }, [applied, client, page]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function openDetail(logId: string) {
    setSelectedId(logId);
    setDetail(null);
    setDetailError('');
    setDetailLoading(true);
    try {
      const res = await client.get('ADM_REQ_LOG_DETAIL', { path: { log_id: logId } }, decodeLogDetail);
      setDetail(res);
    } catch (err) {
      setDetailError(describeError(err, 'Không tải được chi tiết log request (có thể đã hết hạn 72 giờ).'));
    } finally {
      setDetailLoading(false);
    }
  }

  async function clearLogsConfirmed() {
    if (clearing) return;
    setClearing(true);
    setError('');
    try {
      const res = await client.write('ADM_REQ_LOG_CLEAR', undefined, data =>
        isRecord(data) ? Number(data.deleted ?? 0) : 0,
      );
      setConfirmClear(false);
      pushToast(`Đã xóa ${res.toLocaleString('vi-VN')} bản ghi nhật ký API trong Redis.`, 'ok');
      setPage(1);
      void loadAll();
    } catch (err) {
      setConfirmClear(false);
      setError(describeError(err, 'Không thể xóa nhật ký request.'));
    } finally {
      setClearing(false);
    }
  }

  function applyFilters(e: FormEvent) {
    e.preventDefault();
    const trimmedUid = userIdInput.trim();
    if (trimmedUid && !/^\d+$/.test(trimmedUid)) {
      setError('User ID phải là số nguyên dương.');
      return;
    }
    if (fromAt && toAt && toAt < fromAt) {
      setError('Thời điểm kết thúc phải sau thời điểm bắt đầu.');
      return;
    }
    setError('');
    setPage(1);
    setApplied({
      method,
      status: statusGroup,
      path: pathInput.trim(),
      userId: trimmedUid,
      errorsOnly,
      from: fromAt,
      to: toAt,
    });
  }

  function resetFilters() {
    setMethod('');
    setStatusGroup('');
    setPathInput('');
    setUserIdInput('');
    setErrorsOnly(false);
    setFromAt('');
    setToAt('');
    setPage(1);
    setApplied({ method: '', status: '', path: '', userId: '', errorsOnly: false, from: '', to: '' });
  }

  function filterByFailingPath(targetPath: string) {
    setPathInput(targetPath);
    setErrorsOnly(true);
    setPage(1);
    setApplied(prev => ({ ...prev, path: targetPath, errorsOnly: true }));
  }

  async function copyText(label: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      pushToast(`Đã sao chép ${label}.`, 'ok');
    } catch {
      pushToast('Không thể sao chép vào clipboard.', 'err');
    }
  }

  const items = logPage?.items ?? [];
  const totalPages = Math.max(1, logPage?.totalPages ?? 1);

  return (
    <div className="pane">
      <div className="page-head">
        <div>
          <h2>Nhật ký API (Redis)</h2>
          <p>
            Giám sát các request gần đây đến <code>/api/**</code> (giữ tối đa 2.000 mục, chi tiết hết hạn sau 72 giờ;
            mật khẩu, token và cookie đã được che tự động).
          </p>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="btn sec sm" disabled={loading} onClick={() => void loadAll()}>
            <Icon name="refresh" size={15} />
            {loading ? 'Đang tải…' : 'Làm mới'}
          </button>
          <button
            type="button"
            className="btn ghost sm"
            style={{ color: 'var(--err)' }}
            disabled={clearing || loading}
            onClick={() => setConfirmClear(true)}
          >
            <Icon name="trash" size={15} />
            Xóa toàn bộ log
          </button>
        </div>
      </div>

      {error && (
        <div className="alert err" role="alert" style={{ marginBottom: 14 }}>
          <Icon name="alert-circle" size={18} />
          <div>{error}</div>
        </div>
      )}

      {/* Stats KPI strip */}
      {stats && (
        <div className="kpi-grid" style={{ marginBottom: 16 }}>
          <div className="kpi-card">
            <div className="kpi-top">
              <span className="kpi-label">Tổng request lưu trữ</span>
              <span className="kpi-icon">
                <Icon name="activity" size={18} />
              </span>
            </div>
            <div className="kpi-val tabular-nums">{stats.total.toLocaleString('vi-VN')}</div>
            <span className="kpi-foot muted tabular-nums">
              Phản hồi TB: <b>{stats.averageDurationMs} ms</b>
            </span>
          </div>

          <div className="kpi-card">
            <div className="kpi-top">
              <span className="kpi-label">Thành công (2xx/3xx)</span>
              <span className="kpi-icon ok">
                <Icon name="check-circle" size={18} />
              </span>
            </div>
            <div className="kpi-val tabular-nums" style={{ color: 'var(--ok)' }}>
              {stats.success.toLocaleString('vi-VN')}
            </div>
            <span className="kpi-foot muted tabular-nums">
              {stats.total > 0 ? `${Math.round((stats.success / stats.total) * 100)}% tổng lưu lượng` : 'Chưa có dữ liệu'}
            </span>
          </div>

          <button
            type="button"
            className="kpi-card clickable"
            onClick={() => {
              setStatusGroup('4xx');
              setErrorsOnly(true);
              setPage(1);
              setApplied(prev => ({ ...prev, status: '4xx', errorsOnly: true }));
            }}
          >
            <div className="kpi-top">
              <span className="kpi-label">Lỗi Client (4xx)</span>
              <span className="kpi-icon warn">
                <Icon name="alert-circle" size={18} />
              </span>
            </div>
            <div className="kpi-val tabular-nums" style={{ color: 'var(--warn)' }}>
              {stats.clientErrors.toLocaleString('vi-VN')}
            </div>
            <span className="kpi-foot">
              Lọc lỗi 4xx <Icon name="arrow-right" size={14} />
            </span>
          </button>

          <button
            type="button"
            className="kpi-card clickable"
            onClick={() => {
              setStatusGroup('5xx');
              setErrorsOnly(true);
              setPage(1);
              setApplied(prev => ({ ...prev, status: '5xx', errorsOnly: true }));
            }}
          >
            <div className="kpi-top">
              <span className="kpi-label">Lỗi Server (5xx)</span>
              <span className="kpi-icon" style={{ background: 'var(--err-50)', color: 'var(--err)' }}>
                <Icon name="alert-circle" size={18} />
              </span>
            </div>
            <div className="kpi-val tabular-nums" style={{ color: 'var(--err)' }}>
              {stats.serverErrors.toLocaleString('vi-VN')}
            </div>
            <span className="kpi-foot">
              Lọc lỗi 5xx <Icon name="arrow-right" size={14} />
            </span>
          </button>
        </div>
      )}

      {/* Top Failing Paths */}
      {stats && stats.topFailingPaths.length > 0 && (
        <section className="card" style={{ marginBottom: 14 }}>
          <header className="card-h" style={{ marginBottom: 10 }}>
            <h3>Đường dẫn phát sinh lỗi nhiều nhất</h3>
            <span className="sm muted">Bấm để lọc nhanh</span>
          </header>
          <div className="chips">
            {stats.topFailingPaths.map(item => (
              <button
                key={item.path}
                type="button"
                className={`chip-btn ${applied.path === item.path && applied.errorsOnly ? 'on' : ''}`}
                onClick={() => filterByFailingPath(item.path)}
              >
                <code>{item.path}</code>
                <span className="st err tabular-nums" style={{ marginLeft: 4 }}>
                  {item.count}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Filter & Table */}
      <section className="card">
        <form onSubmit={applyFilters} style={{ marginBottom: 14 }}>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
            <select
              id="log-method"
              name="method"
              aria-label="Lọc phương thức HTTP"
              style={{ width: 'auto', minHeight: 38 }}
              value={method}
              onChange={e => setMethod(e.target.value)}
            >
              <option value="">Tất cả Method</option>
              <option value="GET">GET</option>
              <option value="POST">POST</option>
              <option value="PUT">PUT</option>
              <option value="DELETE">DELETE</option>
              <option value="PATCH">PATCH</option>
            </select>

            <select
              id="log-status"
              name="status"
              aria-label="Lọc nhóm mã HTTP"
              style={{ width: 'auto', minHeight: 38 }}
              value={statusGroup}
              onChange={e => setStatusGroup(e.target.value)}
            >
              <option value="">Tất cả Status</option>
              <option value="2xx">2xx Thành công</option>
              <option value="4xx">4xx Lỗi client</option>
              <option value="5xx">5xx Lỗi server</option>
              <option value="401">401 Unauthorized</option>
              <option value="403">403 Forbidden</option>
              <option value="404">404 Not Found</option>
              <option value="409">409 Conflict</option>
            </select>

            <input
              id="log-path"
              name="path"
              type="text"
              aria-label="Lọc theo đường dẫn API"
              style={{ flex: '1 1 200px', minHeight: 38 }}
              value={pathInput}
              onChange={e => setPathInput(e.target.value)}
              placeholder="Đường dẫn (VD: /api/v1/medical-records)…"
            />

            <input
              id="log-user-id"
              name="user_id"
              type="text"
              inputMode="numeric"
              aria-label="Lọc theo User ID"
              style={{ width: 120, minHeight: 38 }}
              value={userIdInput}
              onChange={e => setUserIdInput(e.target.value)}
              placeholder="User ID…"
            />

            <button
              type="button"
              className={`chip-btn ${errorsOnly ? 'on' : ''}`}
              aria-pressed={errorsOnly}
              onClick={() => setErrorsOnly(v => !v)}
            >
              <Icon name="alert-circle" size={14} />
              Chỉ hiện lỗi
            </button>
          </div>

          <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <label className="sm muted" htmlFor="log-from">
              Từ:
            </label>
            <input
              id="log-from"
              type="datetime-local"
              style={{ width: 'auto', minHeight: 36 }}
              value={fromAt}
              onChange={e => setFromAt(e.target.value)}
            />
            <label className="sm muted" htmlFor="log-to">
              Đến:
            </label>
            <input
              id="log-to"
              type="datetime-local"
              style={{ width: 'auto', minHeight: 36 }}
              value={toAt}
              onChange={e => setToAt(e.target.value)}
            />
            <button type="submit" className="btn sm">
              <Icon name="search" size={14} />
              Áp dụng lọc
            </button>
            <button type="button" className="btn ghost sm" onClick={resetFilters}>
              Đặt lại
            </button>
            <div className="spacer" />
            <span className="sm muted tabular-nums">
              Khớp: <b>{(logPage?.totalItems ?? 0).toLocaleString('vi-VN')}</b> bản ghi
            </span>
          </div>
        </form>

        {loading ? (
          <SkeletonPlaceholder variant="list" />
        ) : items.length === 0 ? (
          <div className="empty">Chưa có log request nào khớp với bộ lọc hiện tại.</div>
        ) : (
          <div className="tblwrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Thời gian</th>
                  <th>Method</th>
                  <th>Đường dẫn</th>
                  <th>Trạng thái</th>
                  <th>Độ trễ</th>
                  <th>Tài khoản</th>
                  <th>Lỗi / Ghi chú</th>
                  <th style={{ textAlign: 'right' }}>Chi tiết</th>
                </tr>
              </thead>
              <tbody>
                {items.map(row => {
                  const tone = statusTone(row.status);
                  return (
                    <tr key={row.id}>
                      <td className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
                        {formatDateTimeVn(row.timestamp)}
                      </td>
                      <td>
                        <span className={`method-badge m-${row.method.toLowerCase()}`}>{row.method}</span>
                      </td>
                      <td style={{ maxWidth: 320 }}>
                        <code
                          title={row.query ? `${row.path}?${row.query}` : row.path}
                          style={{
                            display: 'block',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {row.path}
                          {row.query ? `?${row.query}` : ''}
                        </code>
                      </td>
                      <td className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
                        <span className={`st ${tone}`}>{row.status}</span>
                        {row.responseCode && (
                          <span className="sm muted" style={{ marginLeft: 6 }}>
                            #{row.responseCode}
                          </span>
                        )}
                      </td>
                      <td className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
                        {row.durationMs} ms
                      </td>
                      <td className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
                        {row.userId != null ? `#${row.userId}` : 'Khách'}
                        {row.role && <span className="sm muted"> · {row.role}</span>}
                      </td>
                      <td style={{ maxWidth: 240 }}>
                        {row.errorMessage || row.errorType ? (
                          <span
                            className="sm"
                            style={{
                              color: 'var(--err)',
                              display: 'block',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                            title={`${row.errorType ?? ''}${row.errorMessage ? `: ${row.errorMessage}` : ''}`}
                          >
                            {row.errorMessage || row.errorType}
                          </span>
                        ) : (
                          <span className="sm muted">—</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <button type="button" className="btn sec sm" onClick={() => void openDetail(row.id)}>
                          <Icon name="eye" size={14} />
                          Xem
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="row" style={{ justifyContent: 'space-between', marginTop: 14 }}>
            <span className="sm muted tabular-nums">
              Trang {page} / {totalPages}
            </span>
            <div className="row" style={{ gap: 8 }}>
              <button
                type="button"
                className="btn sec sm"
                disabled={page <= 1 || loading}
                onClick={() => setPage(p => Math.max(1, p - 1))}
              >
                <Icon name="chevron-left" size={15} />
                Trước
              </button>
              <button
                type="button"
                className="btn sec sm"
                disabled={page >= totalPages || loading}
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              >
                Sau
                <Icon name="chevron-right" size={15} />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Log Detail Modal */}
      {selectedId && (
        <Modal
          title={
            detail ? (
              <span className="row" style={{ gap: 8 }}>
                <span className={`method-badge m-${detail.summary.method.toLowerCase()}`}>{detail.summary.method}</span>
                <code>{detail.summary.path}</code>
              </span>
            ) : (
              'Chi tiết Request Log'
            )
          }
          maxWidth={780}
          onClose={() => {
            setSelectedId(null);
            setDetail(null);
            setDetailError('');
          }}
        >
          {detailLoading ? (
            <SkeletonPlaceholder variant="detail" />
          ) : detailError ? (
            <div className="alert err" role="alert">
              <Icon name="alert-circle" size={18} />
              <div>{detailError}</div>
            </div>
          ) : detail ? (
            <div style={{ display: 'grid', gap: 14 }}>
              <dl className="kv tabular-nums">
                <dt>Log ID</dt>
                <dd>
                  <code>{detail.summary.id}</code>
                </dd>
                <dt>Thời điểm</dt>
                <dd>{formatDateTimeVn(detail.summary.timestamp)}</dd>
                <dt>Trạng thái HTTP</dt>
                <dd>
                  <span className={`st ${statusTone(detail.summary.status)}`}>{detail.summary.status}</span>
                  {detail.summary.responseCode && (
                    <span className="sm muted" style={{ marginLeft: 8 }}>
                      Mã phản hồi: {detail.summary.responseCode}
                    </span>
                  )}
                </dd>
                <dt>Độ trễ</dt>
                <dd>{detail.summary.durationMs} ms</dd>
                <dt>Người dùng / IP</dt>
                <dd>
                  {detail.summary.userId != null ? `User #${detail.summary.userId}` : 'Chưa xác thực'}
                  {detail.summary.role ? ` (${detail.summary.role})` : ''}
                  {detail.summary.clientIp ? ` · IP ${detail.summary.clientIp}` : ''}
                </dd>
                {detail.summary.query && (
                  <>
                    <dt>Query</dt>
                    <dd>
                      <code>{detail.summary.query}</code>
                    </dd>
                  </>
                )}
                {(detail.summary.errorType || detail.summary.errorMessage) && (
                  <>
                    <dt>Lỗi ghi nhận</dt>
                    <dd style={{ color: 'var(--err)' }}>
                      <b>{detail.summary.errorType}</b>
                      {detail.summary.errorMessage ? ` — ${detail.summary.errorMessage}` : ''}
                    </dd>
                  </>
                )}
              </dl>

              {Object.keys(detail.requestHeaders).length > 0 && (
                <div>
                  <div className="subh" style={{ marginTop: 0 }}>
                    Request Headers (đã che thông tin nhạy cảm)
                  </div>
                  <div className="code-block">
                    {Object.entries(detail.requestHeaders)
                      .map(([k, v]) => `${k}: ${v}`)
                      .join('\n')}
                  </div>
                </div>
              )}

              <div>
                <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                  <div className="subh" style={{ margin: 0 }}>
                    Request Body {detail.requestContentType ? `(${detail.requestContentType})` : ''}
                  </div>
                  {detail.requestBody && (
                    <button
                      type="button"
                      className="btn ghost sm"
                      onClick={() => void copyText('Request Body', prettyPayload(detail.requestBody))}
                    >
                      <Icon name="copy" size={14} />
                      Sao chép
                    </button>
                  )}
                </div>
                {detail.requestBody ? (
                  <pre className="code-block">{prettyPayload(detail.requestBody)}</pre>
                ) : (
                  <div className="sm muted">Không có body hoặc nội dung nhị phân/multipart không lưu trữ.</div>
                )}
              </div>

              <div>
                <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                  <div className="subh" style={{ margin: 0 }}>
                    Response Body {detail.responseContentType ? `(${detail.responseContentType})` : ''}
                  </div>
                  {detail.responseBody && (
                    <button
                      type="button"
                      className="btn ghost sm"
                      onClick={() => void copyText('Response Body', prettyPayload(detail.responseBody))}
                    >
                      <Icon name="copy" size={14} />
                      Sao chép
                    </button>
                  )}
                </div>
                {detail.responseBody ? (
                  <pre className="code-block">{prettyPayload(detail.responseBody)}</pre>
                ) : (
                  <div className="sm muted">Không có nội dung phản hồi.</div>
                )}
              </div>

              {detail.stackTrace && (
                <div>
                  <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                    <div className="subh" style={{ margin: 0, color: 'var(--err)' }}>
                      Stack Trace (5xx)
                    </div>
                    <button
                      type="button"
                      className="btn ghost sm"
                      onClick={() => void copyText('Stack Trace', detail.stackTrace!)}
                    >
                      <Icon name="copy" size={14} />
                      Sao chép
                    </button>
                  </div>
                  <pre className="code-block err">{detail.stackTrace}</pre>
                </div>
              )}
            </div>
          ) : null}
        </Modal>
      )}

      <ConfirmDialog
        visible={confirmClear}
        summary="Xóa toàn bộ nhật ký API trong Redis?"
        detail="Toàn bộ bản ghi request log đang lưu trữ sẽ bị xóa vĩnh viễn và không thể khôi phục."
        confirmLabel="Xóa toàn bộ log"
        danger
        busy={clearing}
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => void clearLogsConfirmed()}
      />
    </div>
  );
}
