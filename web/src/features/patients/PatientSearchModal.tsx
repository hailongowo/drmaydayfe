import { type FormEvent, useState } from 'react';

import { describeError } from '@/core/http/decode';
import { useSession } from '@/core/session/SessionContext';
import {
  decodeMedicalRecord,
  decodePatientDetail,
  decodePatientSearchPage,
  type DoctorPatientDetail,
  type DoctorPatientListItem,
  type MedicalRecordItem,
} from '@/features/records/types';
import { Icon } from '@/features/shared/Icon';
import { SkeletonPlaceholder } from '@/features/shared/Skeleton';
import { useToast } from '@/features/shared/ToastContext';
import { ageFromYearOrDate, formatDateVn } from '@/shared/dates';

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
    } catch (err) {
      setError(describeError(err, 'Không tải được thông tin hành chính bệnh nhân.'));
    } finally {
      setDetailLoading(false);
    }
  }

  async function createRecord(patientId: number, type: 'CAP' | 'MAN') {
    if (creatingType) return;
    setCreatingType(type);
    setError('');
    try {
      const created = await client.write(
        'A61',
        { path: { patient_id: patientId }, body: { loai_benh_an: type } },
        decodeMedicalRecord,
      );
      pushToast(`Đã tạo bệnh án ${type} #${created.recordId} cho ${created.fullName}`, 'ok');
      onRecordCreated(created);
      onClose();
    } catch (err) {
      setError(describeError(err, `Không thể tạo bệnh án ${type}.`));
    } finally {
      setCreatingType(null);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void runSearch(query);
  }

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
      <div className="modal" style={{ maxWidth: 820 }} onClick={e => e.stopPropagation()}>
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
          <div className="tblwrap" style={{ maxHeight: 380 }}>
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
                <h4 style={{ margin: '0 0 8px', color: 'var(--pri)' }}>{selected.fullName}</h4>
                <dl className="kv" style={{ marginBottom: 14 }}>
                  <dt>Mã bệnh nhân</dt>
                  <dd>#{selected.patientId}</dd>
                  <dt>Giới tính / Năm sinh</dt>
                  <dd>
                    {selected.gender ?? '—'} · {selected.yearOfBirth ?? '—'}
                  </dd>
                  <dt>Số điện thoại</dt>
                  <dd>{selected.phone ?? '—'}</dd>
                  <dt>BHYT</dt>
                  <dd>
                    {selected.healthInsuranceNumber ?? 'Chưa có'}{' '}
                    {selected.healthInsuranceExpiryDate ? `(đến ${formatDateVn(selected.healthInsuranceExpiryDate)})` : ''}
                  </dd>
                  <dt>Địa chỉ</dt>
                  <dd>
                    {[selected.streetAddress, selected.wardCommune, selected.provinceCity].filter(Boolean).join(', ') || '—'}
                  </dd>
                  <dt>Người nhà</dt>
                  <dd>
                    {selected.emergencyContactName ?? '—'} {selected.emergencyContactPhone ? `(${selected.emergencyContactPhone})` : ''}
                  </dd>
                </dl>

                {selected.currentRecord && (
                  <div className="alert info" style={{ marginBottom: 12 }}>
                    <div>
                      Đang có bệnh án <b>#{selected.currentRecord.recordId}</b> ({selected.currentRecord.recordType}) ·{' '}
                      {selected.currentRecord.status}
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

                <div className="row">
                  <button
                    type="button"
                    className="btn ok sm"
                    disabled={!!creatingType}
                    onClick={() => void createRecord(selected.patientId, 'MAN')}
                  >
                    {creatingType === 'MAN' ? 'Đang tạo…' : '+ Tạo bệnh án MẠN'}
                  </button>
                  <button
                    type="button"
                    className="btn sec sm"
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
