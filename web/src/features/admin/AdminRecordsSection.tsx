import { type FormEvent, useCallback, useEffect, useState } from 'react';

import { describeError } from '@/core/http/decode';
import { useSession } from '@/core/session/SessionContext';
import {
  decodeMedicalRecord,
  decodeMedicalRecordPage,
  type MedicalRecordItem,
  preservePatientName,
} from '@/features/records/types';
import { ConfirmDialog } from '@/features/shared/ConfirmDialog';
import { Icon } from '@/features/shared/Icon';
import { Modal } from '@/features/shared/Modal';
import { SkeletonPlaceholder } from '@/features/shared/Skeleton';
import { useToast } from '@/features/shared/ToastContext';
import {
  allowedRecordStatusTransitions,
  formatDateTimeVn,
  formatRecordStatus,
  isTerminalRecordStatus,
  RECORD_STATUS_OPTIONS,
  type RecordStatus,
} from '@/shared/dates';

export function AdminRecordsSection() {
  const { client } = useSession();
  const { pushToast } = useToast();

  const [records, setRecords] = useState<MedicalRecordItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalElements, setTotalElements] = useState(0);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<'' | 'CAP' | 'MAN'>('');
  const [patientIdFilter, setPatientIdFilter] = useState('');
  const [appliedPatientId, setAppliedPatientId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Status update / reopen modal
  const [editing, setEditing] = useState<MedicalRecordItem | null>(null);
  const [nextStatus, setNextStatus] = useState<RecordStatus>('in_progress');
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState('');
  const [confirmClose, setConfirmClose] = useState<RecordStatus | null>(null);

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const query: Record<string, string | number> = { page, size: 20 };
      if (statusFilter) query.status = statusFilter;
      if (typeFilter) query.record_type = typeFilter;
      if (appliedPatientId && /^\d+$/.test(appliedPatientId)) {
        query.patient_id = Number(appliedPatientId);
      }
      const res = await client.get('A71', { query }, decodeMedicalRecordPage);
      setRecords(res.content);
      setTotalElements(res.totalElements);
      setTotalPages(Math.max(1, res.totalPages));
    } catch (err) {
      setError(describeError(err, 'Không tải được danh sách hồ sơ bệnh án.'));
    } finally {
      setLoading(false);
    }
  }, [appliedPatientId, client, page, statusFilter, typeFilter]);

  useEffect(() => {
    void loadRecords();
  }, [loadRecords]);

  function openStatusModal(item: MedicalRecordItem) {
    const allowed = allowedRecordStatusTransitions(item.status, 'ADMIN');
    const defaultNext = allowed.find(st => st !== item.status) ?? (item.status as RecordStatus);
    setEditing(item);
    setNextStatus(defaultNext);
    setModalError('');
    setConfirmClose(null);
  }

  async function commitStatusChange(target: RecordStatus) {
    if (!editing || saving) return;
    setSaving(true);
    setModalError('');
    try {
      const updated = await client.write(
        'A75',
        { path: { id: editing.recordId }, body: { status: target } },
        decodeMedicalRecord,
      );
      const merged = preservePatientName(updated, editing.fullName);
      setRecords(prev => prev.map(r => (r.recordId === merged.recordId ? merged : r)));
      const wasClosed = isTerminalRecordStatus(editing.status);
      pushToast(
        wasClosed
          ? `Đã mở lại hồ sơ #${merged.recordId} sang trạng thái ${formatRecordStatus(merged.status).label}.`
          : `Đã cập nhật hồ sơ #${merged.recordId} sang trạng thái ${formatRecordStatus(merged.status).label}.`,
        'ok',
      );
      setConfirmClose(null);
      setEditing(null);
    } catch (err) {
      setConfirmClose(null);
      setModalError(describeError(err, 'Không thể cập nhật trạng thái hồ sơ bệnh án.'));
    } finally {
      setSaving(false);
    }
  }

  function handleSubmitModal(e: FormEvent) {
    e.preventDefault();
    if (!editing || saving) return;
    if (nextStatus === editing.status) {
      setModalError('Hãy chọn một trạng thái khác với trạng thái hiện tại.');
      return;
    }
    if (isTerminalRecordStatus(nextStatus)) {
      setConfirmClose(nextStatus);
      return;
    }
    void commitStatusChange(nextStatus);
  }

  function handleFilterSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = patientIdFilter.trim();
    if (trimmed && !/^\d+$/.test(trimmed)) {
      setError('Mã bệnh nhân phải là số nguyên dương.');
      return;
    }
    setPage(1);
    setAppliedPatientId(trimmed);
  }

  return (
    <div className="pane">
      <div className="page-head">
        <div>
          <h2>Quản lý hồ sơ bệnh án</h2>
          <p>
            Theo dõi trạng thái hồ sơ toàn hệ thống và mở lại các hồ sơ đã đóng (Hoàn tất / Đã hủy) khi cần điều chỉnh.
          </p>
        </div>
        <button type="button" className="btn sec sm" disabled={loading} onClick={() => void loadRecords()}>
          <Icon name="refresh" size={15} />
          {loading ? 'Đang tải…' : 'Làm mới'}
        </button>
      </div>

      {error && (
        <div className="alert err" role="alert" style={{ marginBottom: 14 }}>
          <Icon name="alert-circle" size={18} />
          <div>{error}</div>
        </div>
      )}

      <section className="card">
        <form className="row" style={{ gap: 10, flexWrap: 'wrap', marginBottom: 14 }} onSubmit={handleFilterSubmit}>
          <select
            id="adm-rec-status"
            name="status"
            aria-label="Lọc theo trạng thái hồ sơ"
            style={{ width: 'auto', minHeight: 38 }}
            value={statusFilter}
            onChange={e => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả trạng thái</option>
            {RECORD_STATUS_OPTIONS.map(opt => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            id="adm-rec-type"
            name="record_type"
            aria-label="Lọc theo thể bệnh án"
            style={{ width: 'auto', minHeight: 38 }}
            value={typeFilter}
            onChange={e => {
              setTypeFilter(e.target.value as '' | 'CAP' | 'MAN');
              setPage(1);
            }}
          >
            <option value="">Tất cả thể (CAP/MAN)</option>
            <option value="CAP">Mày đay cấp (CAP)</option>
            <option value="MAN">Mày đay mạn (MAN)</option>
          </select>

          <input
            id="adm-rec-patient-id"
            name="patient_id"
            type="text"
            inputMode="numeric"
            aria-label="Lọc theo mã bệnh nhân"
            style={{ width: 170, minHeight: 38 }}
            value={patientIdFilter}
            onChange={e => setPatientIdFilter(e.target.value)}
            placeholder="Mã bệnh nhân…"
          />

          <button type="submit" className="btn sec sm">
            <Icon name="search" size={14} />
            Lọc
          </button>

          {(statusFilter || typeFilter || appliedPatientId) && (
            <button
              type="button"
              className="btn ghost sm"
              onClick={() => {
                setStatusFilter('');
                setTypeFilter('');
                setPatientIdFilter('');
                setAppliedPatientId('');
                setPage(1);
              }}
            >
              Xóa bộ lọc
            </button>
          )}

          <div className="spacer" />
          <span className="sm muted tabular-nums">
            Tổng: <b>{totalElements.toLocaleString('vi-VN')}</b> hồ sơ
          </span>
        </form>

        {loading ? (
          <SkeletonPlaceholder variant="list" />
        ) : records.length === 0 ? (
          <div className="empty">Không có hồ sơ bệnh án nào khớp với bộ lọc hiện tại.</div>
        ) : (
          <div className="tblwrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Mã HS</th>
                  <th>Bệnh nhân</th>
                  <th>Thể</th>
                  <th>Trạng thái</th>
                  <th>Chẩn đoán ban đầu</th>
                  <th>Khám đầu</th>
                  <th style={{ textAlign: 'right' }}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {records.map(rec => {
                  const st = formatRecordStatus(rec.status);
                  const terminal = isTerminalRecordStatus(rec.status);
                  return (
                    <tr key={rec.recordId}>
                      <td className="tabular-nums">
                        <b>#{rec.recordId}</b>
                      </td>
                      <td>
                        <div>
                          <b>{rec.fullName}</b>
                        </div>
                        <div className="sm muted tabular-nums">BN #{rec.patientId}</div>
                      </td>
                      <td>
                        <span className={`pill ${rec.recordType === 'MAN' ? 'cls' : ''}`}>{rec.recordType}</span>
                      </td>
                      <td>
                        <span className={`st ${st.tone}`}>
                          {terminal && <Icon name="lock" size={12} />}
                          {st.label}
                        </span>
                      </td>
                      <td>{rec.initialClinicDiagnosis || rec.referralDiagnosis || '—'}</td>
                      <td className="tabular-nums">{formatDateTimeVn(rec.firstExaminationAt)}</td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <button
                          type="button"
                          className={`btn ${terminal ? '' : 'sec'} sm`}
                          onClick={() => openStatusModal(rec)}
                        >
                          <Icon name={terminal ? 'rotate-ccw' : 'edit'} size={14} />
                          {terminal ? 'Mở lại hồ sơ' : 'Đổi trạng thái'}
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

      {editing && (
        <Modal
          title={
            isTerminalRecordStatus(editing.status)
              ? `Mở lại hồ sơ #${editing.recordId}`
              : `Cập nhật trạng thái hồ sơ #${editing.recordId}`
          }
          busy={saving}
          onClose={() => setEditing(null)}
        >
          <form onSubmit={handleSubmitModal} noValidate>
            {modalError && (
              <div className="alert err" role="alert" style={{ marginBottom: 12 }}>
                <Icon name="alert-circle" size={17} />
                <div>{modalError}</div>
              </div>
            )}

            <div className="alert info" style={{ marginBottom: 14 }}>
              <Icon name="info" size={17} />
              <div>
                {isTerminalRecordStatus(editing.status) ? (
                  <>
                    Chỉ mở lại được khi bệnh nhân <b>{editing.fullName}</b> chưa có hồ sơ nào khác đang mở. Hồ sơ đã có
                    bác sĩ phụ trách chỉ có thể mở lại sang <b>Đang xử lý</b>.
                  </>
                ) : (
                  <>
                    Hồ sơ tuân theo luồng <b>Nháp → Chờ xử lý → Đang xử lý → Hoàn tất / Đã hủy</b>. Hồ sơ đã có bác sĩ
                    phụ trách không thể chuyển về <b>Chờ xử lý</b>.
                  </>
                )}
              </div>
            </div>

            <div className="fld" style={{ marginBottom: 12 }}>
              <div className="lbl">
                <span>Trạng thái hiện tại</span>
              </div>
              <div>
                <span className={`st ${formatRecordStatus(editing.status).tone}`}>
                  {formatRecordStatus(editing.status).label}
                </span>
              </div>
            </div>

            <div className="fld" style={{ marginBottom: 18 }}>
              <label className="lbl" htmlFor="adm-rec-next-status">
                <span>Trạng thái mới</span>
                <b className="req">*</b>
              </label>
              <select
                id="adm-rec-next-status"
                value={nextStatus}
                disabled={saving}
                onChange={e => setNextStatus(e.target.value as RecordStatus)}
              >
                {allowedRecordStatusTransitions(editing.status, 'ADMIN').map(st => (
                  <option key={st} value={st} disabled={st === editing.status}>
                    {formatRecordStatus(st).label}
                    {st === editing.status ? ' (hiện tại)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="acts">
              <button type="button" className="btn sec" disabled={saving} onClick={() => setEditing(null)}>
                Hủy
              </button>
              <button type="submit" className="btn" disabled={saving || nextStatus === editing.status}>
                {saving
                  ? 'Đang lưu…'
                  : isTerminalRecordStatus(editing.status)
                    ? 'Mở lại hồ sơ'
                    : 'Lưu trạng thái'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      <ConfirmDialog
        visible={!!confirmClose}
        summary={confirmClose === 'completed' ? 'Đóng hồ sơ ở trạng thái Hoàn tất?' : 'Hủy hồ sơ bệnh án này?'}
        detail="Sau khi đóng, bác sĩ sẽ không thể chỉnh sửa hồ sơ này nữa trừ khi Quản trị viên mở lại."
        confirmLabel={confirmClose === 'completed' ? 'Hoàn tất hồ sơ' : 'Hủy hồ sơ'}
        danger={confirmClose === 'cancelled'}
        busy={saving}
        onCancel={() => setConfirmClose(null)}
        onConfirm={() => {
          if (confirmClose) void commitStatusChange(confirmClose);
        }}
      />
    </div>
  );
}
