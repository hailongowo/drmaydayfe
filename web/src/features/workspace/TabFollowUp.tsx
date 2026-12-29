import { useCallback, useEffect, useState } from 'react';

import { describeError } from '@/core/http/decode';
import { useSession } from '@/core/session/SessionContext';
import { decodeExamHistory, type ExamHistoryItem } from '@/features/records/types';
import { Icon } from '@/features/shared/Icon';
import { formatDateVn } from '@/shared/dates';

type Props = {
  recordId: number;
  patientId: number;
  visits: ExamHistoryItem[];
  activeExamId: number | null;
  isClosed?: boolean;
  onOpenExam: (examId: number) => void;
  onCreateNewExam: () => void;
  onOpenOtherRecord?: (recordId: number, examId: number) => void;
};

export function TabFollowUp({
  recordId,
  patientId,
  visits,
  activeExamId,
  isClosed = false,
  onOpenExam,
  onCreateNewExam,
  onOpenOtherRecord,
}: Props) {
  const { client } = useSession();
  const [allHistory, setAllHistory] = useState<ExamHistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');

  const loadPatientHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError('');
    try {
      const items = await client.get('A70', { path: { patient_id: patientId } }, decodeExamHistory());
      setAllHistory(items);
    } catch (err) {
      setHistoryError(describeError(err, 'Không tải được lịch sử khám toàn bộ bệnh án của bệnh nhân.'));
    } finally {
      setHistoryLoading(false);
    }
  }, [client, patientId]);

  useEffect(() => {
    void loadPatientHistory();
  }, [loadPatientHistory, visits.length]);

  const latestWithFollowUp = visits.find(v => v.followUpDate);
  const otherRecordCount = new Set(allHistory.filter(h => h.recordId !== recordId).map(h => h.recordId)).size;

  return (
    <div className="pane">
      {isClosed && (
        <div className="alert warn" style={{ marginBottom: 12 }}>
          <Icon name="lock" size={18} />
          <div>Hồ sơ bệnh án đã đóng. Không thể tạo thêm lần khám mới.</div>
        </div>
      )}

      <section className="card">
        <header className="card-h">
          <h3>Lịch hẹn tái khám tiếp theo</h3>
          <button type="button" className="btn sm" disabled={isClosed} onClick={onCreateNewExam}>
            <Icon name="plus" size={15} />
            Tạo lần khám mới
          </button>
        </header>
        {latestWithFollowUp?.followUpDate ? (
          <dl className="kv">
            <dt>Ngày hẹn gần nhất</dt>
            <dd>{formatDateVn(latestWithFollowUp.followUpDate)}</dd>
            <dt>Từ lần khám</dt>
            <dd>
              Lần {latestWithFollowUp.visitNumber} ({formatDateVn(latestWithFollowUp.examDate)})
            </dd>
            <dt>Nhắc lịch</dt>
            <dd>Tự động gửi qua ứng dụng di động của bệnh nhân</dd>
          </dl>
        ) : (
          <div className="empty">Chưa có lịch hẹn tái khám. Đặt lịch tại mục 8 trong phần B. Chuyên môn.</div>
        )}
      </section>

      <section className="card">
        <header className="card-h">
          <h3>Các lần khám của bệnh án hiện tại (#{recordId})</h3>
          <span className="muted sm">{visits.length} lần khám</span>
        </header>
        {visits.length === 0 ? (
          <div className="empty">Bệnh án này chưa có lần khám nào.</div>
        ) : (
          <div className="tblwrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Lần khám</th>
                  <th>Ngày khám</th>
                  <th>Trạng thái</th>
                  <th>Phòng khám</th>
                  <th>Bác sĩ phụ trách</th>
                  <th>Hẹn tái khám</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {visits.map(v => (
                  <tr key={v.examId} className={v.examId === activeExamId ? 'active-row' : ''}>
                    <td>
                      <b>Lần {v.visitNumber}</b> <span className="muted sm">(#{v.examId})</span>
                    </td>
                    <td>{formatDateVn(v.examDate)}</td>
                    <td>
                      <span className={`st ${v.status === 'completed' ? 'ok' : v.status === 'draft' ? 'warn' : 'muted'}`}>
                        {v.status === 'completed' ? 'Hoàn tất' : v.status === 'draft' ? 'Nháp' : '—'}
                      </span>
                    </td>
                    <td>{v.clinicName ?? '—'}</td>
                    <td>{v.doctorName ?? (v.doctorId ? `BS #${v.doctorId}` : '—')}</td>
                    <td>{formatDateVn(v.followUpDate)}</td>
                    <td>
                      <button type="button" className="btn sec sm" onClick={() => onOpenExam(v.examId)}>
                        Mở chi tiết
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card">
        <header className="card-h">
          <div>
            <h3>Lịch sử khám toàn bộ bệnh án của bệnh nhân</h3>
            <span className="muted sm">
              {allHistory.length} lượt khám
              {otherRecordCount > 0 ? ` · bao gồm ${otherRecordCount} bệnh án khác` : ''}
            </span>
          </div>
          <button
            type="button"
            className="btn sec sm"
            disabled={historyLoading}
            onClick={() => void loadPatientHistory()}
          >
            {historyLoading ? 'Đang tải…' : 'Làm mới'}
          </button>
        </header>

        {historyError && (
          <div className="alert err" role="alert" style={{ marginBottom: 12 }}>
            <div>{historyError}</div>
          </div>
        )}

        {historyLoading && allHistory.length === 0 ? (
          <div className="empty">Đang tải lịch sử khám của bệnh nhân…</div>
        ) : allHistory.length === 0 ? (
          <div className="empty">Bệnh nhân chưa có lịch sử lần khám nào trên hệ thống.</div>
        ) : (
          <div className="tblwrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Bệnh án</th>
                  <th>Lần khám</th>
                  <th>Ngày khám</th>
                  <th>Trạng thái</th>
                  <th>Phòng khám</th>
                  <th>Bác sĩ phụ trách</th>
                  <th>Hẹn tái khám</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {allHistory.map(item => {
                  const isCurrentRecord = item.recordId === recordId;
                  return (
                    <tr
                      key={`${item.recordId}-${item.examId}`}
                      className={isCurrentRecord && item.examId === activeExamId ? 'active-row' : ''}
                    >
                      <td>
                        <span className={`st ${item.recordType === 'CAP' ? 'cap' : 'man'}`}>
                          {item.recordType === 'CAP' ? 'CẤP' : 'MẠN'}
                        </span>{' '}
                        <b>#{item.recordId}</b>
                        {isCurrentRecord && <span className="muted sm"> (đang mở)</span>}
                      </td>
                      <td>
                        <b>Lần {item.visitNumber}</b> <span className="muted sm">(#{item.examId})</span>
                      </td>
                      <td>{formatDateVn(item.examDate)}</td>
                      <td>
                        <span className={`st ${item.status === 'completed' ? 'ok' : item.status === 'draft' ? 'warn' : 'muted'}`}>
                          {item.status === 'completed' ? 'Hoàn tất' : item.status === 'draft' ? 'Nháp' : '—'}
                        </span>
                      </td>
                      <td>{item.clinicName ?? '—'}</td>
                      <td>{item.doctorName ?? (item.doctorId ? `BS #${item.doctorId}` : '—')}</td>
                      <td>{formatDateVn(item.followUpDate)}</td>
                      <td>
                        {isCurrentRecord ? (
                          <button type="button" className="btn sec sm" onClick={() => onOpenExam(item.examId)}>
                            Mở chi tiết
                          </button>
                        ) : onOpenOtherRecord ? (
                          <button
                            type="button"
                            className="btn ghost sm"
                            onClick={() => onOpenOtherRecord(item.recordId, item.examId)}
                          >
                            Mở bệnh án
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
