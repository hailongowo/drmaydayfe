import { type ExamHistoryItem } from '@/features/records/types';
import { formatDateVn } from '@/shared/dates';

type Props = {
  visits: ExamHistoryItem[];
  activeExamId: number | null;
  onOpenExam: (examId: number) => void;
  onCreateNewExam: () => void;
};

export function TabFollowUp({ visits, activeExamId, onOpenExam, onCreateNewExam }: Props) {
  const latestWithFollowUp = visits.find(v => v.followUpDate);

  return (
    <div className="pane">
      <section className="card">
        <header className="card-h">
          <h3>Lịch hẹn tái khám tiếp theo</h3>
          <button type="button" className="btn sm" onClick={onCreateNewExam}>
            ＋ Tạo lần khám mới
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
          <div className="empty">Chưa có lịch hẹn tái khám. Đặt lịch tại mục 8 trong tab B. Chuyên môn.</div>
        )}
      </section>

      <section className="card">
        <header className="card-h">
          <h3>Diễn biến qua các lần khám (A70)</h3>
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
                      <span className={`st ${v.status === 'completed' ? 'ok' : v.status === 'draft' ? 'cap' : 'muted'}`}>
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
    </div>
  );
}
