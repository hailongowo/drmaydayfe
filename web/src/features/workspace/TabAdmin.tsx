import { useEffect, useState } from 'react';

import { describeError } from '@/core/http/decode';
import { useSession } from '@/core/session/SessionContext';
import {
  type AnswerImageItem,
  decodeAnswerImages,
  decodeMedicalRecord,
  decodeRedAlertHistory,
  decodeStoredAnswers,
  type DoctorPatientDetail,
  type MedicalRecordDetail,
  type MedicalRecordItem,
  type RedAlertHistoryItem,
  type StoredFormAnswer,
} from '@/features/records/types';
import { ExpandableCard } from '@/features/shared/ExpandableCard';
import { Icon } from '@/features/shared/Icon';
import { SkeletonPlaceholder } from '@/features/shared/Skeleton';
import { useToast } from '@/features/shared/ToastContext';
import { ageFromYearOrDate, formatDateTimeVn, formatDateVn, todayIso } from '@/shared/dates';

type Props = {
  record: MedicalRecordItem;
  detail: MedicalRecordDetail | null;
  patient: DoctorPatientDetail | null;
  classificationText: string | null;
  onRecordUpdated: (next: MedicalRecordItem) => void;
  onRefreshAdmin: () => void;
  onZoomImage: (url: string, caption: string) => void;
};

function formatAnswerValue(val: unknown): string {
  if (val == null || val === '') return '—';
  if (typeof val === 'boolean') return val ? 'Có' : 'Không';
  if (Array.isArray(val)) return val.map(v => String(v)).join(', ');
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
}

export function TabAdmin({
  record,
  patient,
  classificationText,
  onRecordUpdated,
  onRefreshAdmin,
  onZoomImage,
}: Props) {
  const { client } = useSession();
  const { pushToast } = useToast();

  // Referral diagnosis (A75)
  const [referral, setReferral] = useState(record.referralDiagnosis ?? '');
  const [initialClinic, setInitialClinic] = useState(record.initialClinicDiagnosis ?? '');
  const [savingRef, setSavingRef] = useState(false);
  const [refError, setRefError] = useState('');

  // Self-intake (FB03 + AI02) & Red Alert history (A55)
  const [answers, setAnswers] = useState<StoredFormAnswer[]>([]);
  const [answerImages, setAnswerImages] = useState<Record<number, AnswerImageItem[]>>({});
  const [redAlerts, setRedAlerts] = useState<RedAlertHistoryItem[]>([]);
  const [loadingExtra, setLoadingExtra] = useState(true);

  useEffect(() => {
    setReferral(record.referralDiagnosis ?? '');
    setInitialClinic(record.initialClinicDiagnosis ?? '');
    setRefError('');
  }, [record.recordId, record.referralDiagnosis, record.initialClinicDiagnosis]);

  useEffect(() => {
    let active = true;
    setLoadingExtra(true);
    setAnswers([]);
    setAnswerImages({});
    setRedAlerts([]);

    void Promise.allSettled([
      client.get('FB03', { path: { id: record.recordId } }, decodeStoredAnswers),
      client.get('A55', { query: { patient_id: record.patientId } }, decodeRedAlertHistory),
    ]).then(([ansRes, alertRes]) => {
      if (!active) return;
      if (ansRes.status === 'fulfilled') {
        setAnswers(ansRes.value);
        for (const a of ansRes.value) {
          if (!a.id) continue;
          void client
            .get('AI02', { path: { answer_id: a.id } }, decodeAnswerImages)
            .then(imgs => {
              if (active && imgs.length > 0) {
                setAnswerImages(prev => ({ ...prev, [a.id]: imgs }));
              }
            })
            .catch(() => {});
        }
      }
      if (alertRes.status === 'fulfilled') {
        setRedAlerts(alertRes.value);
      }
      setLoadingExtra(false);
    });

    return () => {
      active = false;
    };
  }, [client, record.recordId, record.patientId]);

  async function saveReferral() {
    if (savingRef) return;
    const nextRef = referral.trim();
    const nextInit = initialClinic.trim();
    const curRef = (record.referralDiagnosis ?? '').trim();
    const curInit = (record.initialClinicDiagnosis ?? '').trim();

    if ((curRef && !nextRef) || (curInit && !nextInit)) {
      setRefError('Hệ thống không cho phép xóa trống chẩn đoán đã lưu.');
      return;
    }

    const body: Record<string, string> = {};
    if (nextRef !== curRef && nextRef) body.chan_doan_tuyen_truoc = nextRef;
    if (nextInit !== curInit && nextInit) body.chan_doan_ban_dau_phong_kham = nextInit;
    if (Object.keys(body).length === 0) {
      setRefError('Chưa có thay đổi mới để lưu.');
      return;
    }

    setSavingRef(true);
    setRefError('');
    try {
      const updated = await client.write('A75', { path: { id: record.recordId }, body }, decodeMedicalRecord);
      onRecordUpdated(updated);
      pushToast('Đã lưu chẩn đoán tuyến trước & phòng khám lên hệ thống.', 'ok');
    } catch (err) {
      setRefError(describeError(err, 'Không thể lưu cập nhật hồ sơ.'));
    } finally {
      setSavingRef(false);
    }
  }

  const bhytExpired =
    patient?.healthInsuranceExpiryDate && patient.healthInsuranceExpiryDate.slice(0, 10) < todayIso();

  return (
    <div className="pane">
      {/* Card 1: Hồ sơ */}
      <section className="card">
        <header className="card-h">
          <h3>Hồ sơ</h3>
        </header>
        <div className="grid">
          <div className="fld">
            <div className="lbl">
              <span>Mã bệnh nhân</span>
              <span className="src his">HIS</span>
            </div>
            <input type="text" readOnly value={`#${record.patientId}`} />
          </div>
          <div className="fld">
            <div className="lbl">
              <span>Mã hồ sơ</span>
              <span className="src auto">Tự động</span>
            </div>
            <input type="text" readOnly value={`#${record.recordId} · ${record.recordType}`} />
          </div>
          <div className="fld">
            <div className="lbl">
              <span>Phân loại</span>
              <span className="src auto">Tự động</span>
            </div>
            <div className={`pill cls ${classificationText ? '' : 'none'}`}>
              {classificationText ? `🩺 ${classificationText}` : 'Chưa có chẩn đoán xác định'}
            </div>
            <div className="hint">Tự cập nhật theo Chẩn đoán xác định (mục 6)</div>
          </div>
        </div>
      </section>

      {/* Card 2: Thông tin hành chính */}
      <section className="card">
        <header className="card-h">
          <h3>Thông tin hành chính</h3>
          <button type="button" className="btn sec sm" onClick={onRefreshAdmin}>
            <Icon name="refresh" size={15} />
            Đồng bộ lại từ hệ thống
          </button>
        </header>

        <div className="subh">Thông tin cá nhân</div>
        <div className="grid">
          <div className="fld">
            <div className="lbl">
              <span>Họ và tên</span>
              <span className="src his">HIS</span>
            </div>
            <input type="text" readOnly value={patient?.fullName ?? record.fullName} />
          </div>
          <div className="fld">
            <div className="lbl">
              <span>Năm sinh</span>
              <span className="src his">HIS</span>
            </div>
            <input type="text" readOnly value={patient?.yearOfBirth ? `${patient.yearOfBirth} (${ageFromYearOrDate(patient.yearOfBirth)})` : 'Chưa cập nhật'} />
          </div>
          <div className="fld">
            <div className="lbl">
              <span>Giới tính</span>
              <span className="src his">HIS</span>
            </div>
            <input type="text" readOnly value={patient?.gender ?? 'Chưa cập nhật'} />
          </div>
          <div className="fld">
            <div className="lbl">
              <span>Số điện thoại</span>
              <span className="src his">HIS</span>
            </div>
            <input type="text" readOnly value={patient?.phone ?? 'Chưa cập nhật'} />
          </div>
          <div className="fld">
            <div className="lbl">
              <span>Nghề nghiệp</span>
              <span className="src his">HIS</span>
            </div>
            <input type="text" readOnly value={patient?.occupation ?? 'Chưa cập nhật'} />
          </div>
          <div className="fld">
            <div className="lbl">
              <span>Dân tộc</span>
              <span className="src his">HIS</span>
            </div>
            <input type="text" readOnly value={patient?.ethnicity ?? 'Chưa cập nhật'} />
          </div>
          <div className="fld">
            <div className="lbl">
              <span>Nơi làm việc</span>
              <span className="src his">HIS</span>
            </div>
            <input type="text" readOnly value={patient?.workplace ?? 'Chưa cập nhật'} />
          </div>
        </div>

        <div className="subh">Địa chỉ</div>
        <div className="grid">
          <div className="fld">
            <div className="lbl"><span>Số nhà, thôn, phố</span><span className="src his">HIS</span></div>
            <input type="text" readOnly value={patient?.streetAddress ?? 'Chưa cập nhật'} />
          </div>
          <div className="fld">
            <div className="lbl"><span>Xã / phường</span><span className="src his">HIS</span></div>
            <input type="text" readOnly value={patient?.wardCommune ?? 'Chưa cập nhật'} />
          </div>
          <div className="fld">
            <div className="lbl"><span>Tỉnh / thành phố</span><span className="src his">HIS</span></div>
            <input type="text" readOnly value={patient?.provinceCity ?? 'Chưa cập nhật'} />
          </div>
        </div>

        <div className="subh">Bảo hiểm y tế &amp; Người nhà</div>
        <div className="grid">
          <div className="fld">
            <div className="lbl"><span>Số thẻ BHYT</span><span className="src his">HIS</span></div>
            <input type="text" readOnly value={patient?.healthInsuranceNumber ?? 'Chưa cập nhật'} />
          </div>
          <div className="fld">
            <div className="lbl"><span>BHYT giá trị đến</span><span className="src his">HIS</span></div>
            <input type="text" readOnly value={formatDateVn(patient?.healthInsuranceExpiryDate)} />
            {patient?.healthInsuranceExpiryDate && (
              <div className="hint">
                <span className={`sev ${bhytExpired ? 'r' : 'g'}`}>
                  {bhytExpired ? 'Thẻ BHYT đã hết hạn' : 'Còn hiệu lực'}
                </span>
              </div>
            )}
          </div>
          <div className="fld">
            <div className="lbl"><span>Người nhà – họ tên</span><span className="src his">HIS</span></div>
            <input type="text" readOnly value={patient?.emergencyContactName ?? 'Chưa cập nhật'} />
          </div>
          <div className="fld">
            <div className="lbl"><span>Người nhà – SĐT</span><span className="src his">HIS</span></div>
            <input type="text" readOnly value={patient?.emergencyContactPhone ?? 'Chưa cập nhật'} />
          </div>
        </div>

        <div className="subh">Thời gian điều trị</div>
        <div className="grid">
          <div className="fld">
            <div className="lbl"><span>Khám lần đầu</span><span className="src auto">Hệ thống</span></div>
            <input type="text" readOnly value={formatDateTimeVn(record.firstExaminationAt)} />
          </div>
          <div className="fld">
            <div className="lbl"><span>Bắt đầu ngoại trú</span><span className="src auto">Hệ thống</span></div>
            <input type="text" readOnly value={formatDateVn(record.outpatientTreatmentStartDate)} />
          </div>
          <div className="fld">
            <div className="lbl"><span>Kết thúc ngoại trú</span><span className="src auto">Hệ thống</span></div>
            <input type="text" readOnly value={formatDateVn(record.outpatientTreatmentEndDate)} />
          </div>
        </div>
      </section>

      {/* Card 3: Chẩn đoán tuyến trước & phòng khám (A75) */}
      <section className="card">
        <header className="card-h">
          <h3>Chẩn đoán tuyến trước &amp; ban đầu tại phòng khám</h3>
          <button type="button" className="btn sm" disabled={savingRef} onClick={() => void saveReferral()}>
            {savingRef ? 'Đang lưu…' : 'Lưu thay đổi'}
          </button>
        </header>
        {refError && (
          <div className="alert err">
            <span>⚠</span>
            <div>{refError}</div>
          </div>
        )}
        <div className="grid-2">
          <div className="fld">
            <label className="lbl" htmlFor="ref-diag">
              <span>Chẩn đoán tuyến trước</span>
              <span className="src bs">BS sửa</span>
            </label>
            <textarea
              id="ref-diag"
              rows={3}
              value={referral}
              onChange={e => setReferral(e.target.value)}
              placeholder="Nhập chẩn đoán của cơ sở chuyển tuyến…"
            />
          </div>
          <div className="fld">
            <label className="lbl" htmlFor="init-diag">
              <span>Chẩn đoán ban đầu tại phòng khám</span>
              <span className="src bs">BS sửa</span>
            </label>
            <textarea
              id="init-diag"
              rows={3}
              value={initialClinic}
              onChange={e => setInitialClinic(e.target.value)}
              placeholder="Nhập chẩn đoán ban đầu tại phòng khám…"
            />
          </div>
        </div>
      </section>

      {/* Card 4: Bản tự khai bệnh nhân (FB03 + AI02) */}
      <ExpandableCard
        defaultExpanded={true}
        header={
          <h3>
            Bản tự khai trước khám của bệnh nhân <span className="src bn">BN nhập</span>
          </h3>
        }
        badge={
          !loadingExtra && answers.length > 0 ? (
            <span className="st ok">{answers.length} mục</span>
          ) : undefined
        }
      >
        {loadingExtra ? (
          <SkeletonPlaceholder variant="card" />
        ) : answers.length === 0 ? (
          <div className="empty">Bệnh nhân chưa gửi bản tự khai cho bệnh án này.</div>
        ) : (
          <div className="tblwrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th style={{ width: '40%' }}>Câu hỏi / mục</th>
                  <th>Câu trả lời</th>
                  <th style={{ width: 160 }}>Ảnh đính kèm</th>
                </tr>
              </thead>
              <tbody>
                {answers.map(ans => {
                  const imgs = answerImages[ans.id] ?? [];
                  return (
                    <tr key={ans.id || ans.questionId}>
                      <td>
                        <b>{ans.questionText ?? ans.questionCode ?? `Câu hỏi #${ans.questionId}`}</b>
                      </td>
                      <td>{formatAnswerValue(ans.answerValue)}</td>
                      <td>
                        {imgs.length === 0 ? (
                          <span className="muted sm">—</span>
                        ) : (
                          <div className="row" style={{ gap: 6 }}>
                            {imgs.map(im => {
                              const resolved = client.resolveMediaUrl(im.imageUrl);
                              if (!resolved) return null;
                              return (
                                <img
                                  key={im.id}
                                  src={resolved}
                                  alt={im.fileName ?? 'Ảnh tự khai'}
                                  style={{ width: 48, height: 48, objectFit: 'cover', borderRadius: 6, cursor: 'zoom-in', border: '1px solid var(--line)' }}
                                  onClick={() => onZoomImage(resolved, ans.questionText ?? 'Ảnh tự khai')}
                                />
                              );
                            })}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </ExpandableCard>

      {/* Card 5: Lịch sử Báo động đỏ (A55) */}
      <ExpandableCard
        defaultExpanded={true}
        header={<h3>Lịch sử sàng lọc Báo động đỏ (A55)</h3>}
        badge={
          !loadingExtra && redAlerts.length > 0 ? (
            <span className="st cap">{redAlerts.length} lượt</span>
          ) : undefined
        }
      >
        {loadingExtra ? (
          <SkeletonPlaceholder variant="inline" />
        ) : redAlerts.length === 0 ? (
          <div className="empty">Chưa ghi nhận lượt sàng lọc báo động đỏ nào.</div>
        ) : (
          <div className="tblwrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Thời gian</th>
                  <th>Nguy cơ phản vệ</th>
                  <th>Định tuyến</th>
                  <th>Xác nhận gọi cấp cứu</th>
                </tr>
              </thead>
              <tbody>
                {redAlerts.map(item => (
                  <tr key={item.sessionId}>
                    <td>{formatDateTimeVn(item.createdAt)}</td>
                    <td>
                      <span className={`sev ${item.hasAnaphylaxisRisk ? 'r' : 'g'}`}>
                        {item.hasAnaphylaxisRisk ? 'Có nguy cơ phản vệ' : 'Không nguy cơ'}
                      </span>
                    </td>
                    <td>{item.routingResult ?? '—'}</td>
                    <td>{item.emergencyCallConfirmed === true ? 'Đã xác nhận gọi' : item.emergencyCallConfirmed === false ? 'Chưa gọi' : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ExpandableCard>
    </div>
  );
}
