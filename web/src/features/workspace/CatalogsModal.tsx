import { useEffect, useMemo, useState } from 'react';

import { describeError } from '@/core/http/decode';
import { useSession } from '@/core/session/SessionContext';
import {
  decodeMedicineList,
  decodeTestTypes,
  decodeWhealCharacteristics,
  type MedicineItem,
  type TestTypeItem,
  type WhealCharacteristic,
} from '@/features/records/types';
import { Modal } from '@/features/shared/Modal';
import { SkeletonPlaceholder } from '@/features/shared/Skeleton';
import { formatTreatmentGroupVn } from '@/shared/dates';

type Tab = 'medicines' | 'tests' | 'wheals';

type Props = {
  onClose: () => void;
};

export function CatalogsModal({ onClose }: Props) {
  const { client } = useSession();
  const [tab, setTab] = useState<Tab>('medicines');
  const [query, setQuery] = useState('');
  const [medicines, setMedicines] = useState<MedicineItem[]>([]);
  const [tests, setTests] = useState<TestTypeItem[]>([]);
  const [wheals, setWheals] = useState<WhealCharacteristic[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    void Promise.allSettled([
      client.get('A129', undefined, decodeMedicineList),
      client.get('A119', undefined, decodeTestTypes),
      client.get('A133', undefined, decodeWhealCharacteristics),
    ]).then(([mRes, tRes, wRes]) => {
      if (!active) return;
      if (mRes.status === 'fulfilled') setMedicines(mRes.value);
      if (tRes.status === 'fulfilled') setTests(tRes.value);
      if (wRes.status === 'fulfilled') setWheals(wRes.value);
      if (mRes.status === 'rejected' && tRes.status === 'rejected' && wRes.status === 'rejected') {
        setError(describeError(mRes.reason, 'Không tải được danh mục y khoa.'));
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [client]);

  const q = query.trim().toLowerCase();
  const filteredMedicines = useMemo(
    () =>
      !q
        ? medicines
        : medicines.filter(
            m =>
              m.medicineName.toLowerCase().includes(q) ||
              (m.activeIngredient ?? '').toLowerCase().includes(q) ||
              (m.treatmentGroup ?? '').toLowerCase().includes(q) ||
              formatTreatmentGroupVn(m.treatmentGroup).toLowerCase().includes(q),
          ),
    [medicines, q],
  );
  const filteredTests = useMemo(
    () =>
      !q
        ? tests
        : tests.filter(
            t =>
              t.testTypeName.toLowerCase().includes(q) ||
              (t.procedureMethod ?? '').toLowerCase().includes(q),
          ),
    [tests, q],
  );
  const filteredWheals = useMemo(
    () =>
      !q
        ? wheals
        : wheals.filter(
            w => w.name.toLowerCase().includes(q) || (w.description ?? '').toLowerCase().includes(q),
          ),
    [wheals, q],
  );

  return (
    <Modal title="Danh mục y khoa (Chỉ đọc)" maxWidth={820} onClose={onClose}>
      <div className="row" style={{ gap: 10, marginBottom: 12, flexWrap: 'wrap', justifyContent: 'space-between' }}>
        <div className="seg-tabs" role="tablist" aria-label="Nhóm danh mục y khoa">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'medicines'}
            className={`seg-tab ${tab === 'medicines' ? 'on' : ''}`}
            onClick={() => setTab('medicines')}
          >
            Thuốc <span className="cnt">{medicines.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'tests'}
            className={`seg-tab ${tab === 'tests' ? 'on' : ''}`}
            onClick={() => setTab('tests')}
          >
            Loại nghiệm pháp <span className="cnt">{tests.length}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'wheals'}
            className={`seg-tab ${tab === 'wheals' ? 'on' : ''}`}
            onClick={() => setTab('wheals')}
          >
            Đặc điểm sẩn phù <span className="cnt">{wheals.length}</span>
          </button>
        </div>
        <input
          type="text"
          className="search"
          style={{ flex: '1 1 220px', minWidth: 200 }}
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Tìm kiếm theo tên hoặc mã…"
        />
      </div>

        {error && (
          <div className="alert err" style={{ marginBottom: 12 }}>
            <div>{error}</div>
          </div>
        )}

        {loading ? (
          <SkeletonPlaceholder variant="list" count={5} />
        ) : tab === 'medicines' ? (
          <div className="tblwrap" style={{ maxHeight: 420, overflowY: 'auto' }}>
            <table className="tbl">
              <thead>
                <tr>
                  <th>Mã thuốc</th>
                  <th>Tên thuốc</th>
                  <th>Hoạt chất</th>
                  <th>Nhóm điều trị</th>
                </tr>
              </thead>
              <tbody>
                {filteredMedicines.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="muted sm">Không có thuốc phù hợp.</td>
                  </tr>
                ) : (
                  filteredMedicines.map(m => (
                    <tr key={m.medicineId}>
                      <td><code>#{m.medicineId}</code></td>
                      <td><b>{m.medicineName}</b></td>
                      <td>{m.activeIngredient ?? '—'}</td>
                      <td>{formatTreatmentGroupVn(m.treatmentGroup)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : tab === 'tests' ? (
          <div className="tblwrap" style={{ maxHeight: 420, overflowY: 'auto' }}>
            <table className="tbl">
              <thead>
                <tr>
                  <th>Mã</th>
                  <th>Tên nghiệm pháp</th>
                  <th>Phương pháp</th>
                  <th>Thời gian chuẩn</th>
                </tr>
              </thead>
              <tbody>
                {filteredTests.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="muted sm">Không có nghiệm pháp phù hợp.</td>
                  </tr>
                ) : (
                  filteredTests.map(t => (
                    <tr key={t.testTypeId}>
                      <td><code>#{t.testTypeId}</code></td>
                      <td><b>{t.testTypeName}</b></td>
                      <td>{t.procedureMethod ?? '—'}</td>
                      <td>{t.standardDuration ?? '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="tblwrap" style={{ maxHeight: 420, overflowY: 'auto' }}>
            <table className="tbl">
              <thead>
                <tr>
                  <th>Tên đặc điểm</th>
                  <th>Mô tả</th>
                </tr>
              </thead>
              <tbody>
                {filteredWheals.length === 0 ? (
                  <tr>
                    <td colSpan={2} className="muted sm">Không có đặc điểm sẩn phù phù hợp.</td>
                  </tr>
                ) : (
                  filteredWheals.map(w => (
                    <tr key={w.id}>
                      <td><b>{w.name}</b></td>
                      <td>{w.description ?? '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
    </Modal>
  );
}
