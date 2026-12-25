import { type FormEvent, useEffect, useState } from 'react';

import { describeError, isRecord, RequestError } from '@/core/http/decode';
import { useSession } from '@/core/session/SessionContext';
import {
  decodeMedicalRecord,
  decodePatientDetail,
  decodePatientSearchPage,
  type DoctorPatientDetail,
  type DoctorPatientListItem,
  type MedicalRecordItem,
  occupationLabel,
  preservePatientName,
} from '@/features/records/types';
import { Icon } from '@/features/shared/Icon';
import { SkeletonPlaceholder } from '@/features/shared/Skeleton';
import { useToast } from '@/features/shared/ToastContext';
import { ageFromYearOrDate, formatDateVn, todayIso } from '@/shared/dates';

type Props = {
  onClose: () => void;
  onRecordCreated: (record: MedicalRecordItem) => void;
  onSelectRecordId: (recordId: number) => void;
};

export function PatientSearchModal({ onClose, onRecordCreated, onSelectRecordId }: Props) {
  const { client } = useSession();
  const { pushToast } = useToast();
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<DoctorPatientListItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<DoctorPatientDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [creatingType, setCreatingType] = useState<'CAP' | 'MAN' | null>(null);
  const [templates, setTemplates] = useState<Array<{ code: string; name: string }>>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState('');
  const [onsetWeeks, setOnsetWeeks] = useState('');
  const [referralDiagnosis, setReferralDiagnosis] = useState('');
  const [initialClinicDiagnosis, setInitialClinicDiagnosis] = useState('');

  useEffect(() => {
    let active = true;
    void client
      .get('FB05', { query: { is_active: true, page: 1, limit: 50 } }, data => {
        const content = isRecord(data) && Array.isArray(data.content) ? data.content : [];
        return content
          .filter(isRecord)
          .filter(t => typeof t.code_template === 'string' && typeof t.name === 'string')
          .map(t => ({ code: String(t.code_template), name: String(t.name) }));
      })
      .then(list => {
        if (active) setTemplates(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [client]);

  async function runSearch(q: string) {
    const trimmed = q.trim();
    if (!trimmed) {
      setError('Vui lòng nhập họ tên, số điện thoại hoặc mã bệnh nhân để tìm kiếm.');
      setItems([]);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const page = await client.get('DP01', { query: { q: trimmed, page: 1, page_size: 20 } }, decodePatientSearchPage);
      setItems(page.items);
    } catch (err) {
      setError(describeError(err, 'Không tải được danh bạ bệnh nhân.'));
    } finally {
      setLoading(false);
    }
  }

  async function openPatient(patientId: number) {
    setDetailLoading(true);
    setError('');
    try {
      const detail = await client.get('DP02', { path: { patient_id: patientId } }, decodePatientDetail);
      setSelected(detail);
      setOnsetWeeks('');
      setReferralDiagnosis('');
      setInitialClinicDiagnosis('');
    } catch (err) {
      setError(describeError(err, 'Không tải được thông tin hành chính bệnh nhân.'));
    } finally {
      setDetailLoading(false);
    }
  }

  const parsedWeeks = onsetWeeks.trim() === '' ? null : Number(onsetWeeks);
  const validWeeks = parsedWeeks !== null && Number.isFinite(parsedWeeks) && parsedWeeks >= 0 ? parsedWeeks : null;
  const suggestedType: 'CAP' | 'MAN' | null = validWeeks === null ? null : validWeeks < 6 ? 'CAP' : 'MAN';

  async function createRecord(patientId: number, type: 'CAP' | 'MAN') {
    if (creatingType) return;
    if (onsetWeeks.trim() !== '' && validWeeks === null) {
      setError('Thời gian khởi phát (tuần) phải là số không âm.');
      return;
    }
    setCreatingType(type);
    setError('');
    try {
      let created: MedicalRecordItem;
      if (selectedTemplateId) {
        created = await client.write(
          'FB02',
          {
            body: {
              patient_id: patientId,
              loai_benh_an: type,
              template_id: selectedTemplateId,
              answers: [],
            },
          },
          decodeMedicalRecord,
        );
      } else {
        const body: Record<string, unknown> = { loai_benh_an: type };
        if (validWeeks !== null) body.onset_duration_weeks = validWeeks;
        if (referralDiagnosis.trim()) body.referral_diagnosis = referralDiagnosis.trim();
        if (initialClinicDiagnosis.trim()) body.initial_clinic_diagnosis = initialClinicDiagnosis.trim();
        created = await client.write(
          'A61',
          { path: { patient_id: patientId }, body },
          decodeMedicalRecord,
        );
      }
      const namedCreated = preservePatientName(created, selected?.fullName);
      pushToast(`Đã tạo bệnh án ${type} #${namedCreated.recordId} cho ${namedCreated.fullName}`, 'ok');
      onRecordCreated(namedCreated);
      onClose();
    } catch (err) {
      if (err instanceof RequestError && (err.code === '1005' || err.status === 409)) {
        setError(
          'Bệnh nhân hiện đã có bệnh án đang mở (chưa hoàn tất hoặc chưa hủy). Vui lòng mở bệnh án hiện tại hoặc đóng hồ sơ cũ trước khi tạo mới.',
        );
      } else {
        setError(describeError(err, `Không thể tạo bệnh án ${type}.`));
      }
    } finally {
      setCreatingType(null);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void runSearch(query);
  }

  const bhytExpired =
    selected?.healthInsuranceExpiryDate && selected.healthInsuranceExpiryDate.slice(0, 10) < todayIso();

  return (
    <div
      className="modal-bg"
      role="dialog"
      aria-modal="true"
      aria-label="Tìm kiếm bệnh nhân và tạo bệnh án"
      onClick={() => {
        if (!creatingType) onClose();
      }}
    >
      <div className="modal" style={{ maxWidth: 880 }} onClick={e => e.stopPropagation()}>
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
          <h3 style={{ margin: 0 }}>Danh bạ bệnh nhân &amp; Tạo bệnh án mới</h3>
          <button type="button" className="btn ghost sm" onClick={onClose}>
            <Icon name="close" size={16} />
            Đóng
          </button>
        </div>

        <form onSubmit={onSubmit} className="row" style={{ marginBottom: 14 }}>
          <input
            type="text"
            className="search"
            style={{ flex: 1 }}
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Tìm theo họ tên, số điện thoại hoặc mã bệnh nhân…"
          />
          <button type="submit" className="btn" disabled={loading}>
            {loading ? 'Đang tìm…' : 'Tìm kiếm'}
          </button>
        </form>

        {error && (
          <div className="alert err">
            <span>⚠</span>
            <div>{error}</div>
          </div>
        )}

        <div className="grid-2" style={{ alignItems: 'start' }}>
          <div className="tblwrap" style={{ maxHeight: 460 }}>
            <table className="tbl">
              <thead>
                <tr>
                  <th>Bệnh nhân</th>
                  <th>SĐT</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {items.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="muted" style={{ textAlign: 'center', padding: 18 }}>
                      {loading ? 'Đang tải…' : 'Không tìm thấy bệnh nhân phù hợp.'}
                    </td>
                  </tr>
                ) : (
                  items.map(p => (
                    <tr key={p.patientId} className={selected?.patientId === p.patientId ? 'active-row' : ''}>
                      <td>
                        <b>{p.fullName}</b>
                        <div className="muted sm">
                          #{p.patientId} · {p.gender ?? '—'} · {ageFromYearOrDate(p.yearOfBirth)}
                        </div>
                      </td>
                      <td>{p.phone ?? '—'}</td>
                      <td>
                        <button type="button" className="btn sec sm" onClick={() => void openPatient(p.patientId)}>
                          Xem
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="card" style={{ marginBottom: 0 }}>
            {detailLoading ? (
              <SkeletonPlaceholder variant="card" />
            ) : !selected ? (
              <div className="empty">Chọn một bệnh nhân bên trái để xem hành chính hoặc tạo bệnh án mới.</div>
            ) : (
              <div>
                <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <h4 style={{ margin: 0, color: 'var(--pri)' }}>{selected.fullName}</h4>
                  {selected.hisCode && <span className="src his">HIS: {selected.hisCode}</span>}
                </div>
                <dl className="kv" style={{ marginBottom: 14 }}>
                  <dt>Mã bệnh nhân</dt>
                  <dd>
                    #{selected.patientId}
                    {selected.hisCode ? ` · Mã HIS: ${selected.hisCode}` : ''}
                  </dd>
                  <dt>Giới tính / Năm sinh</dt>
                  <dd>
                    {selected.gender ?? '—'} · {selected.yearOfBirth ?? '—'}{' '}
                    {selected.yearOfBirth ? `(${ageFromYearOrDate(selected.yearOfBirth)})` : ''}
                  </dd>
                  <dt>Số điện thoại</dt>
                  <dd>{selected.phone ?? '—'}</dd>
                  <dt>Nghề nghiệp</dt>
                  <dd>{occupationLabel(selected.occupation) ?? '—'}</dd>
                  <dt>BHYT</dt>
                  <dd>
                    {selected.healthInsuranceNumber ?? 'Chưa có'}
                    {selected.healthInsuranceExpiryDate && (
                      <>
                        {' '}
                        · Hạn: {formatDateVn(selected.healthInsuranceExpiryDate)}{' '}
                        <span className={`sev ${bhytExpired ? 'r' : 'g'}`}>
                          {bhytExpired ? 'Hết hạn' : 'Còn hạn'}
                        </span>
                      </>
                    )}
                  </dd>
                  <dt>Địa chỉ</dt>
                  <dd>
                    {[selected.streetAddress, selected.wardCommune, selected.provinceCity].filter(Boolean).join(', ') || '—'}
                  </dd>
                  <dt>Người nhà</dt>
                  <dd>
                    {selected.emergencyContactName ?? '—'}{' '}
                    {selected.emergencyContactPhone ? `(${selected.emergencyContactPhone})` : ''}
                  </dd>
                </dl>

                {selected.currentRecord && (
                  <div className="alert info" style={{ marginBottom: 12 }}>
                    <div style={{ width: '100%' }}>
                      <div>
                        Đang có bệnh án <b>#{selected.currentRecord.recordId}</b> ({selected.currentRecord.recordType}) ·{' '}
                        <b>{selected.currentRecord.status}</b>
                      </div>
                      {selected.currentRecord.primaryDiagnosis && (
                        <div className="sm" style={{ marginTop: 2 }}>
                          Chẩn đoán: <b>{selected.currentRecord.primaryDiagnosis}</b>
                        </div>
                      )}
                      {(selected.currentRecord.latestExamNumber != null ||
                        selected.currentRecord.latestUas7 != null ||
                        selected.currentRecord.latestUct != null ||
                        selected.currentRecord.latestDlqi != null) && (
                        <div className="sm muted" style={{ marginTop: 2 }}>
                          {selected.currentRecord.latestExamNumber != null
                            ? `Khám gần nhất: Lần ${selected.currentRecord.latestExamNumber} (${formatDateVn(selected.currentRecord.latestExamDate)})`
                            : ''}
                          {selected.currentRecord.latestUas7 != null ? ` · UAS7: ${selected.currentRecord.latestUas7}` : ''}
                          {selected.currentRecord.latestUct != null ? ` · UCT: ${selected.currentRecord.latestUct}` : ''}
                          {selected.currentRecord.latestDlqi != null ? ` · DLQI: ${selected.currentRecord.latestDlqi}` : ''}
                        </div>
                      )}
                      <div style={{ marginTop: 6 }}>
                        <button
                          type="button"
                          className="btn sec sm"
                          onClick={() => {
                            onSelectRecordId(selected.currentRecord!.recordId);
                            onClose();
                          }}
                        >
                          Mở bệnh án hiện tại
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {templates.length > 0 && (
                  <div className="fld" style={{ marginBottom: 10 }}>
                    <label className="lbl" htmlFor="new-rec-tpl">
                      <span>Biểu mẫu động (tùy chọn)</span>
                    </label>
                    <select
                      id="new-rec-tpl"
                      value={selectedTemplateId}
                      onChange={e => setSelectedTemplateId(e.target.value)}
                    >
                      <option value="">Không dùng biểu mẫu (A61)</option>
                      {templates.map(t => (
                        <option key={t.code} value={t.code}>
                          {t.name} ({t.code})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="fld" style={{ marginBottom: 10 }}>
                  <label className="lbl" htmlFor="new-rec-weeks">
                    <span>Thời gian khởi phát (tuần)</span>
                    {suggestedType && (
                      <span className={`st ${suggestedType === 'MAN' ? 'man' : 'cap'}`}>
                        Gợi ý: {suggestedType === 'CAP' ? 'CẤP (< 6 tuần)' : 'MẠN (≥ 6 tuần)'}
                      </span>
                    )}
                  </label>
                  <div className="ig">
                    <input
                      id="new-rec-weeks"
                      type="number"
                      min={0}
                      step="0.5"
                      value={onsetWeeks}
                      onChange={e => setOnsetWeeks(e.target.value)}
                      placeholder="Nhập số tuần (< 6 tuần → CẤP, ≥ 6 tuần → MẠN)…"
                    />
                    <span className="sfx">tuần</span>
                  </div>
                </div>

                {!selectedTemplateId && (
                  <div className="grid-2" style={{ gap: 8, marginBottom: 12 }}>
                    <div className="fld">
                      <label className="lbl" htmlFor="new-rec-ref">
                        <span>Chẩn đoán tuyến trước (tùy chọn)</span>
                      </label>
                      <input
                        id="new-rec-ref"
                        type="text"
                        value={referralDiagnosis}
                        onChange={e => setReferralDiagnosis(e.target.value)}
                        placeholder="Nếu có…"
                      />
                    </div>
                    <div className="fld">
                      <label className="lbl" htmlFor="new-rec-init">
                        <span>Chẩn đoán ban đầu PK (tùy chọn)</span>
                      </label>
                      <input
                        id="new-rec-init"
                        type="text"
                        value={initialClinicDiagnosis}
                        onChange={e => setInitialClinicDiagnosis(e.target.value)}
                        placeholder="Nếu có…"
                      />
                    </div>
                  </div>
                )}

                <div className="row" style={{ gap: 8 }}>
                  <button
                    type="button"
                    className={`btn sm ${suggestedType === 'MAN' || !suggestedType ? 'ok' : 'sec'}`}
                    disabled={!!creatingType}
                    onClick={() => void createRecord(selected.patientId, 'MAN')}
                  >
                    {creatingType === 'MAN' ? 'Đang tạo…' : '+ Tạo bệnh án MẠN'}
                  </button>
                  <button
                    type="button"
                    className={`btn sm ${suggestedType === 'CAP' ? 'ok' : 'sec'}`}
                    disabled={!!creatingType}
                    onClick={() => void createRecord(selected.patientId, 'CAP')}
                  >
                    {creatingType === 'CAP' ? 'Đang tạo…' : '+ Tạo bệnh án CẤP'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
