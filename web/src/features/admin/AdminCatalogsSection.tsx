import { type FormEvent, useEffect, useState } from 'react';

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
import { ConfirmDialog } from '@/features/shared/ConfirmDialog';
import { Icon } from '@/features/shared/Icon';
import { Modal } from '@/features/shared/Modal';
import { SkeletonPlaceholder } from '@/features/shared/Skeleton';
import { useToast } from '@/features/shared/ToastContext';

type CatalogTab = 'medicines' | 'tests' | 'wheals';

const TREATMENT_GROUPS: Array<{ value: string; label: string }> = [
  { value: 'Khang histamine H1 TH2', label: 'Kháng histamine H1 thế hệ 2' },
  { value: 'Sinh hoc/dich', label: 'Sinh học / Miễn dịch' },
  { value: 'Uc che mien dich', label: 'Ức chế miễn dịch' },
  { value: 'Corticosteroid toan than', label: 'Corticosteroid toàn thân' },
  { value: 'Khac', label: 'Nhóm khác' },
];

function formatTreatmentGroup(val: string | null | undefined): string {
  if (!val) return '—';
  return TREATMENT_GROUPS.find(g => g.value === val)?.label ?? val;
}

type DeleteTarget =
  | { kind: 'medicine'; item: MedicineItem }
  | { kind: 'test'; item: TestTypeItem }
  | { kind: 'wheal'; item: WhealCharacteristic }
  | null;

export function AdminCatalogsSection() {
  const { client } = useSession();
  const { pushToast } = useToast();
  const [tab, setTab] = useState<CatalogTab>('medicines');
  const [search, setSearch] = useState('');
  const [medicines, setMedicines] = useState<MedicineItem[]>([]);
  const [tests, setTests] = useState<TestTypeItem[]>([]);
  const [wheals, setWheals] = useState<WhealCharacteristic[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Create modals & fields
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [medId, setMedId] = useState('');
  const [medName, setMedName] = useState('');
  const [medIngredient, setMedIngredient] = useState('');
  const [medGroup, setMedGroup] = useState<string>(TREATMENT_GROUPS[0]!.value);

  const [testName, setTestName] = useState('');
  const [testMethod, setTestMethod] = useState('');
  const [testDuration, setTestDuration] = useState('');

  const [whealName, setWhealName] = useState('');
  const [whealDesc, setWhealDesc] = useState('');

  // Edit modals
  const [editMed, setEditMed] = useState<MedicineItem | null>(null);
  const [emName, setEmName] = useState('');
  const [emIngredient, setEmIngredient] = useState('');
  const [emGroup, setEmGroup] = useState<string>(TREATMENT_GROUPS[0]!.value);

  const [editTest, setEditTest] = useState<TestTypeItem | null>(null);
  const [etName, setEtName] = useState('');
  const [etMethod, setEtMethod] = useState('');
  const [etDuration, setEtDuration] = useState('');

  const [editWheal, setEditWheal] = useState<WhealCharacteristic | null>(null);
  const [ewName, setEwName] = useState('');
  const [ewDesc, setEwDesc] = useState('');

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null);
  const [deleting, setDeleting] = useState(false);

  async function loadAll() {
    setLoading(true);
    const [mRes, tRes, wRes] = await Promise.allSettled([
      client.get('A129', undefined, decodeMedicineList),
      client.get('A119', undefined, decodeTestTypes),
      client.get('A133', undefined, decodeWhealCharacteristics),
    ]);
    if (mRes.status === 'fulfilled') setMedicines(mRes.value);
    if (tRes.status === 'fulfilled') setTests(tRes.value);
    if (wRes.status === 'fulfilled') setWheals(wRes.value);
    setLoading(false);
  }

  useEffect(() => {
    void loadAll();
  }, [client]);

  async function addMedicine(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (!medId.trim() || !medName.trim()) {
      pushToast('Vui lòng nhập Mã thuốc và Tên thuốc.', 'err');
      return;
    }
    setSaving(true);
    try {
      await client.write(
        'ADM_MED_CREATE',
        {
          body: {
            medicine_id: medId.trim(),
            medicine_name: medName.trim(),
            active_ingredient: medIngredient.trim() || undefined,
            treatment_group: medGroup || undefined,
          },
        },
        () => ({}),
      );
      setMedId('');
      setMedName('');
      setMedIngredient('');
      setMedGroup(TREATMENT_GROUPS[0]!.value);
      setShowCreateModal(false);
      pushToast('Đã thêm thuốc vào danh mục.', 'ok');
      void loadAll();
    } catch (err) {
      pushToast(describeError(err, 'Không thể thêm thuốc.'), 'err');
    } finally {
      setSaving(false);
    }
  }

  function openEditMed(m: MedicineItem) {
    setEditMed(m);
    setEmName(m.medicineName);
    setEmIngredient(m.activeIngredient ?? '');
    setEmGroup(m.treatmentGroup && TREATMENT_GROUPS.some(g => g.value === m.treatmentGroup) ? m.treatmentGroup : TREATMENT_GROUPS[4]!.value);
  }

  async function saveEditMed(e: FormEvent) {
    e.preventDefault();
    if (!editMed || saving || !emName.trim()) return;
    setSaving(true);
    try {
      await client.write(
        'ADM_MED_UPDATE',
        {
          path: { medicine_id: editMed.medicineId },
          body: {
            medicine_name: emName.trim(),
            active_ingredient: emIngredient.trim() || undefined,
            treatment_group: emGroup || undefined,
          },
        },
        () => ({}),
      );
      pushToast(`Đã cập nhật thuốc ${emName.trim()}.`, 'ok');
      setEditMed(null);
      void loadAll();
    } catch (err) {
      pushToast(describeError(err, 'Không thể cập nhật thuốc.'), 'err');
    } finally {
      setSaving(false);
    }
  }

  async function addTestType(e: FormEvent) {
    e.preventDefault();
    if (saving || !testName.trim()) return;
    const durVal = testDuration.trim() ? Number(testDuration.trim()) : undefined;
    if (durVal !== undefined && (!Number.isFinite(durVal) || durVal < 0)) {
      pushToast('Thời gian chuẩn phải là số hợp lệ không âm.', 'err');
      return;
    }
    setSaving(true);
    try {
      await client.write(
        'ADM_TEST_CREATE',
        {
          body: {
            test_type_name: testName.trim(),
            procedure_method: testMethod.trim() || undefined,
            standard_duration: durVal,
          },
        },
        () => ({}),
      );
      setTestName('');
      setTestMethod('');
      setTestDuration('');
      setShowCreateModal(false);
      pushToast('Đã thêm loại nghiệm pháp.', 'ok');
      void loadAll();
    } catch (err) {
      pushToast(describeError(err, 'Không thể thêm loại nghiệm pháp.'), 'err');
    } finally {
      setSaving(false);
    }
  }

  function openEditTest(t: TestTypeItem) {
    setEditTest(t);
    setEtName(t.testTypeName);
    setEtMethod(t.procedureMethod ?? '');
    setEtDuration(t.standardDuration != null ? String(t.standardDuration) : '');
  }

  async function saveEditTest(e: FormEvent) {
    e.preventDefault();
    if (!editTest || saving || !etName.trim()) return;
    const durVal = etDuration.trim() ? Number(etDuration.trim()) : undefined;
    if (durVal !== undefined && (!Number.isFinite(durVal) || durVal < 0)) {
      pushToast('Thời gian chuẩn phải là số hợp lệ không âm.', 'err');
      return;
    }
    setSaving(true);
    try {
      await client.write(
        'ADM_TEST_UPDATE',
        {
          path: { test_type_id: editTest.testTypeId },
          body: {
            test_type_name: etName.trim(),
            procedure_method: etMethod.trim() || undefined,
            standard_duration: durVal,
          },
        },
        () => ({}),
      );
      pushToast(`Đã cập nhật nghiệm pháp ${etName.trim()}.`, 'ok');
      setEditTest(null);
      void loadAll();
    } catch (err) {
      pushToast(describeError(err, 'Không thể cập nhật loại nghiệm pháp.'), 'err');
    } finally {
      setSaving(false);
    }
  }

  async function addWheal(e: FormEvent) {
    e.preventDefault();
    if (saving || !whealName.trim()) return;
    setSaving(true);
    try {
      await client.write(
        'ADM_WHEAL_CREATE',
        { body: { characteristic_name: whealName.trim(), description: whealDesc.trim() || undefined } },
        () => ({}),
      );
      setWhealName('');
      setWhealDesc('');
      setShowCreateModal(false);
      pushToast('Đã thêm đặc điểm sẩn phù.', 'ok');
      void loadAll();
    } catch (err) {
      pushToast(describeError(err, 'Không thể thêm đặc điểm sẩn phù.'), 'err');
    } finally {
      setSaving(false);
    }
  }

  function openEditWheal(w: WhealCharacteristic) {
    setEditWheal(w);
    setEwName(w.name);
    setEwDesc(w.description ?? '');
  }

  async function saveEditWheal(e: FormEvent) {
    e.preventDefault();
    if (!editWheal || saving || !ewName.trim()) return;
    setSaving(true);
    try {
      await client.write(
        'ADM_WHEAL_UPDATE',
        {
          path: { characteristic_id: editWheal.id },
          body: {
            characteristic_name: ewName.trim(),
            description: ewDesc.trim() || undefined,
          },
        },
        () => ({}),
      );
      pushToast(`Đã cập nhật đặc điểm ${ewName.trim()}.`, 'ok');
      setEditWheal(null);
      void loadAll();
    } catch (err) {
      pushToast(describeError(err, 'Không thể cập nhật đặc điểm sẩn phù.'), 'err');
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      if (deleteTarget.kind === 'medicine') {
        await client.write('ADM_MED_DELETE', { path: { medicine_id: deleteTarget.item.medicineId } }, () => undefined);
        pushToast(`Đã xóa thuốc ${deleteTarget.item.medicineName}.`, 'ok');
      } else if (deleteTarget.kind === 'test') {
        await client.write('ADM_TEST_DELETE', { path: { test_type_id: deleteTarget.item.testTypeId } }, () => undefined);
        pushToast(`Đã xóa nghiệm pháp ${deleteTarget.item.testTypeName}.`, 'ok');
      } else {
        await client.write('ADM_WHEAL_DELETE', { path: { characteristic_id: deleteTarget.item.id } }, () => undefined);
        pushToast(`Đã xóa đặc điểm ${deleteTarget.item.name}.`, 'ok');
      }
      setDeleteTarget(null);
      void loadAll();
    } catch (err) {
      pushToast(describeError(err, 'Không thể xóa mục danh mục này (có thể đang được tham chiếu).'), 'err');
    } finally {
      setDeleting(false);
    }
  }

  const q = search.trim().toLowerCase();
  const filteredMedicines = q
    ? medicines.filter(
        m =>
          m.medicineId.toLowerCase().includes(q) ||
          m.medicineName.toLowerCase().includes(q) ||
          (m.activeIngredient ?? '').toLowerCase().includes(q) ||
          (m.treatmentGroup ?? '').toLowerCase().includes(q),
      )
    : medicines;

  const filteredTests = q
    ? tests.filter(
        t =>
          String(t.testTypeId).includes(q) ||
          t.testTypeName.toLowerCase().includes(q) ||
          (t.procedureMethod ?? '').toLowerCase().includes(q),
      )
    : tests;

  const filteredWheals = q
    ? wheals.filter(
        w =>
          w.name.toLowerCase().includes(q) ||
          (w.description ?? '').toLowerCase().includes(q),
      )
    : wheals;

  return (
    <div className="pane">
      <div className="page-head">
        <div>
          <h2>Danh mục y khoa</h2>
          <p>Quản lý danh mục thuốc điều trị, loại nghiệm pháp kích thích và đặc điểm tổn thương sẩn phù.</p>
        </div>
        <button type="button" className="btn sm" onClick={() => setShowCreateModal(true)}>
          <Icon name="plus" size={15} />
          {tab === 'medicines' ? 'Thêm thuốc' : tab === 'tests' ? 'Thêm nghiệm pháp' : 'Thêm đặc điểm'}
        </button>
      </div>

      <section className="card">
        <header className="card-h">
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
              Nghiệm pháp <span className="cnt">{tests.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'wheals'}
              className={`seg-tab ${tab === 'wheals' ? 'on' : ''}`}
              onClick={() => setTab('wheals')}
            >
              Sẩn phù <span className="cnt">{wheals.length}</span>
            </button>
          </div>
        </header>

        <div className="row" style={{ gap: 8, marginBottom: 12 }}>
          <input
            type="text"
            className="search"
            style={{ flex: 1 }}
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={
              tab === 'medicines'
                ? 'Tìm theo mã thuốc, tên thuốc, hoạt chất, nhóm điều trị…'
                : tab === 'tests'
                  ? 'Tìm theo tên nghiệm pháp, phương pháp thực hiện…'
                  : 'Tìm theo tên đặc điểm sẩn phù, mô tả…'
            }
          />
          {search && (
            <button type="button" className="btn ghost sm" onClick={() => setSearch('')}>
              Xóa lọc
            </button>
          )}
        </div>

        {loading ? (
          <SkeletonPlaceholder variant="list" count={5} />
        ) : tab === 'medicines' ? (
          <div className="tblwrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Mã thuốc</th>
                  <th>Tên thuốc</th>
                  <th>Hoạt chất</th>
                  <th>Nhóm điều trị</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredMedicines.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="muted sm">Không có thuốc phù hợp.</td>
                  </tr>
                ) : (
                  filteredMedicines.map(m => (
                    <tr key={m.medicineId}>
                      <td><code>{m.medicineId}</code></td>
                      <td><b>{m.medicineName}</b></td>
                      <td>{m.activeIngredient ?? '—'}</td>
                      <td>{formatTreatmentGroup(m.treatmentGroup)}</td>
                      <td>
                        <div className="row" style={{ gap: 4 }}>
                          <button type="button" className="btn ghost sm" onClick={() => openEditMed(m)}>
                            Sửa
                          </button>
                          <button
                            type="button"
                            className="btn ghost sm"
                            style={{ color: 'var(--err)' }}
                            onClick={() => setDeleteTarget({ kind: 'medicine', item: m })}
                          >
                            Xóa
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : tab === 'tests' ? (
          <div className="tblwrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Tên nghiệm pháp</th>
                  <th>Phương pháp thực hiện</th>
                  <th>Thời gian chuẩn</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredTests.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="muted sm">Không có nghiệm pháp phù hợp.</td>
                  </tr>
                ) : (
                  filteredTests.map(t => (
                    <tr key={t.testTypeId}>
                      <td><code>#{t.testTypeId}</code></td>
                      <td><b>{t.testTypeName}</b></td>
                      <td className="sm">{t.procedureMethod ?? '—'}</td>
                      <td>{t.standardDuration != null ? `${t.standardDuration} phút` : '—'}</td>
                      <td>
                        <div className="row" style={{ gap: 4 }}>
                          <button type="button" className="btn ghost sm" onClick={() => openEditTest(t)}>
                            Sửa
                          </button>
                          <button
                            type="button"
                            className="btn ghost sm"
                            style={{ color: 'var(--err)' }}
                            onClick={() => setDeleteTarget({ kind: 'test', item: t })}
                          >
                            Xóa
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="tblwrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Tên đặc điểm</th>
                  <th>Mô tả</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {filteredWheals.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="muted sm">Không có đặc điểm sẩn phù nào phù hợp.</td>
                  </tr>
                ) : (
                  filteredWheals.map(w => (
                    <tr key={w.id}>
                      <td><b>{w.name}</b></td>
                      <td>{w.description ?? '—'}</td>
                      <td>
                        <div className="row" style={{ gap: 4 }}>
                          <button type="button" className="btn ghost sm" onClick={() => openEditWheal(w)}>
                            Sửa
                          </button>
                          <button
                            type="button"
                            className="btn ghost sm"
                            style={{ color: 'var(--err)' }}
                            onClick={() => setDeleteTarget({ kind: 'wheal', item: w })}
                          >
                            Xóa
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {showCreateModal && tab === 'medicines' && (
        <Modal
          title="Thêm thuốc vào danh mục"
          maxWidth={480}
          busy={saving}
          onClose={() => setShowCreateModal(false)}
        >
          <form onSubmit={e => void addMedicine(e)}>
            <div className="fld" style={{ marginBottom: 10 }}>
              <label className="lbl" htmlFor="new-med-id"><span>Mã thuốc <span className="req">*</span></span></label>
              <input id="new-med-id" type="text" value={medId} onChange={e => setMedId(e.target.value)} placeholder="VD: CET10" required />
            </div>
            <div className="fld" style={{ marginBottom: 10 }}>
              <label className="lbl" htmlFor="new-med-name"><span>Tên thuốc <span className="req">*</span></span></label>
              <input id="new-med-name" type="text" value={medName} onChange={e => setMedName(e.target.value)} placeholder="VD: Cetirizine 10mg" required />
            </div>
            <div className="fld" style={{ marginBottom: 10 }}>
              <label className="lbl" htmlFor="new-med-ing"><span>Hoạt chất</span></label>
              <input id="new-med-ing" type="text" value={medIngredient} onChange={e => setMedIngredient(e.target.value)} />
            </div>
            <div className="fld" style={{ marginBottom: 10 }}>
              <label className="lbl" htmlFor="new-med-grp"><span>Nhóm điều trị</span></label>
              <select id="new-med-grp" value={medGroup} onChange={e => setMedGroup(e.target.value)}>
                {TREATMENT_GROUPS.map(g => (
                  <option key={g.value} value={g.value}>{g.label}</option>
                ))}
              </select>
            </div>
            <div className="acts">
              <button type="button" className="btn sec sm" onClick={() => setShowCreateModal(false)}>Hủy</button>
              <button type="submit" className="btn sm" disabled={saving}>
                {saving ? 'Đang tạo…' : 'Thêm thuốc'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {showCreateModal && tab === 'tests' && (
        <Modal
          title="Thêm loại nghiệm pháp"
          maxWidth={480}
          busy={saving}
          onClose={() => setShowCreateModal(false)}
        >
          <form onSubmit={e => void addTestType(e)}>
            <div className="fld" style={{ marginBottom: 10 }}>
              <label className="lbl" htmlFor="new-test-name"><span>Tên loại nghiệm pháp <span className="req">*</span></span></label>
              <input id="new-test-name" type="text" value={testName} onChange={e => setTestName(e.target.value)} required />
            </div>
            <div className="fld" style={{ marginBottom: 10 }}>
              <label className="lbl" htmlFor="new-test-method"><span>Phương pháp thực hiện</span></label>
              <textarea id="new-test-method" value={testMethod} onChange={e => setTestMethod(e.target.value)} />
            </div>
            <div className="fld" style={{ marginBottom: 10 }}>
              <label className="lbl" htmlFor="new-test-dur"><span>Thời gian chuẩn (phút)</span></label>
              <input id="new-test-dur" type="number" step="any" min="0" value={testDuration} onChange={e => setTestDuration(e.target.value)} />
            </div>
            <div className="acts">
              <button type="button" className="btn sec sm" onClick={() => setShowCreateModal(false)}>Hủy</button>
              <button type="submit" className="btn sm" disabled={saving}>
                {saving ? 'Đang tạo…' : 'Thêm nghiệm pháp'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {showCreateModal && tab === 'wheals' && (
        <Modal
          title="Thêm đặc điểm sẩn phù"
          maxWidth={460}
          busy={saving}
          onClose={() => setShowCreateModal(false)}
        >
          <form onSubmit={e => void addWheal(e)}>
            <div className="fld" style={{ marginBottom: 10 }}>
              <label className="lbl" htmlFor="new-wheal-name"><span>Tên đặc điểm <span className="req">*</span></span></label>
              <input id="new-wheal-name" type="text" value={whealName} onChange={e => setWhealName(e.target.value)} required />
            </div>
            <div className="fld" style={{ marginBottom: 10 }}>
              <label className="lbl" htmlFor="new-wheal-desc"><span>Mô tả</span></label>
              <textarea id="new-wheal-desc" value={whealDesc} onChange={e => setWhealDesc(e.target.value)} />
            </div>
            <div className="acts">
              <button type="button" className="btn sec sm" onClick={() => setShowCreateModal(false)}>Hủy</button>
              <button type="submit" className="btn sm" disabled={saving}>
                {saving ? 'Đang tạo…' : 'Thêm đặc điểm'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {editMed && (
        <Modal
          title="Cập nhật thuốc"
          maxWidth={480}
          busy={saving}
          onClose={() => setEditMed(null)}
        >
          <form onSubmit={e => void saveEditMed(e)}>
            <div className="fld" style={{ marginBottom: 10 }}>
              <div className="lbl"><span>Mã thuốc (chỉ đọc)</span></div>
              <input type="text" value={editMed.medicineId} disabled />
            </div>
            <div className="fld" style={{ marginBottom: 10 }}>
              <div className="lbl"><span>Tên thuốc <span className="req">*</span></span></div>
              <input type="text" value={emName} onChange={e => setEmName(e.target.value)} required />
            </div>
            <div className="fld" style={{ marginBottom: 10 }}>
              <div className="lbl"><span>Hoạt chất</span></div>
              <input type="text" value={emIngredient} onChange={e => setEmIngredient(e.target.value)} />
            </div>
            <div className="fld" style={{ marginBottom: 10 }}>
              <div className="lbl"><span>Nhóm điều trị</span></div>
              <select value={emGroup} onChange={e => setEmGroup(e.target.value)}>
                {TREATMENT_GROUPS.map(g => (
                  <option key={g.value} value={g.value}>{g.label}</option>
                ))}
              </select>
            </div>
            <div className="acts">
              <button type="button" className="btn sec sm" onClick={() => setEditMed(null)}>Hủy</button>
              <button type="submit" className="btn sm" disabled={saving}>
                {saving ? 'Đang lưu…' : 'Lưu thay đổi'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {editTest && (
        <Modal
          title={`Cập nhật loại nghiệm pháp #${editTest.testTypeId}`}
          maxWidth={480}
          busy={saving}
          onClose={() => setEditTest(null)}
        >
          <form onSubmit={e => void saveEditTest(e)}>
            <div className="fld" style={{ marginBottom: 10 }}>
              <div className="lbl"><span>Tên loại nghiệm pháp <span className="req">*</span></span></div>
              <input type="text" value={etName} onChange={e => setEtName(e.target.value)} required />
            </div>
            <div className="fld" style={{ marginBottom: 10 }}>
              <div className="lbl"><span>Phương pháp thực hiện</span></div>
              <textarea value={etMethod} onChange={e => setEtMethod(e.target.value)} />
            </div>
            <div className="fld" style={{ marginBottom: 10 }}>
              <div className="lbl"><span>Thời gian chuẩn (phút)</span></div>
              <input type="number" step="any" min="0" value={etDuration} onChange={e => setEtDuration(e.target.value)} />
            </div>
            <div className="acts">
              <button type="button" className="btn sec sm" onClick={() => setEditTest(null)}>Hủy</button>
              <button type="submit" className="btn sm" disabled={saving}>
                {saving ? 'Đang lưu…' : 'Lưu thay đổi'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {editWheal && (
        <Modal
          title={`Cập nhật đặc điểm sẩn phù #${editWheal.id}`}
          maxWidth={460}
          busy={saving}
          onClose={() => setEditWheal(null)}
        >
          <form onSubmit={e => void saveEditWheal(e)}>
            <div className="fld" style={{ marginBottom: 10 }}>
              <div className="lbl"><span>Tên đặc điểm <span className="req">*</span></span></div>
              <input type="text" value={ewName} onChange={e => setEwName(e.target.value)} required />
            </div>
            <div className="fld" style={{ marginBottom: 10 }}>
              <div className="lbl"><span>Mô tả</span></div>
              <textarea value={ewDesc} onChange={e => setEwDesc(e.target.value)} />
            </div>
            <div className="acts">
              <button type="button" className="btn sec sm" onClick={() => setEditWheal(null)}>Hủy</button>
              <button type="submit" className="btn sm" disabled={saving}>
                {saving ? 'Đang lưu…' : 'Lưu thay đổi'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      <ConfirmDialog
        visible={deleteTarget !== null}
        summary={
          deleteTarget?.kind === 'medicine'
            ? `Xóa thuốc "${deleteTarget.item.medicineName}" (${deleteTarget.item.medicineId})?`
            : deleteTarget?.kind === 'test'
              ? `Xóa nghiệm pháp "${deleteTarget.item.testTypeName}"?`
              : deleteTarget?.kind === 'wheal'
                ? `Xóa đặc điểm sẩn phù "${deleteTarget.item.name}"?`
                : ''
        }
        detail="Hành động này không thể hoàn tác. Mục đang được tham chiếu trong đơn thuốc hoặc bệnh án có thể bị máy chủ từ chối xóa."
        confirmLabel="Xóa"
        danger
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
