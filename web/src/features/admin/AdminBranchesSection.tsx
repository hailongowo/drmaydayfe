import { type FormEvent, useEffect, useState } from 'react';

import { describeError, isRecord } from '@/core/http/decode';
import { useSession } from '@/core/session/SessionContext';
import { ConfirmDialog } from '@/features/shared/ConfirmDialog';
import { Icon } from '@/features/shared/Icon';
import { Modal } from '@/features/shared/Modal';
import { SkeletonPlaceholder } from '@/features/shared/Skeleton';
import { useToast } from '@/features/shared/ToastContext';

type BranchItem = {
  branchId: number;
  name: string;
  address: string;
  phone: string;
  isActive: boolean;
};

type ClinicItem = {
  clinicId: number;
  branchId: number;
  name: string;
};

type DeleteTarget =
  | { kind: 'branch'; item: BranchItem }
  | { kind: 'clinic'; item: ClinicItem }
  | null;

function decodeArr(d: unknown): Record<string, unknown>[] {
  const arr =
    isRecord(d) && Array.isArray(d.items)
      ? d.items
      : isRecord(d) && Array.isArray(d.content)
        ? d.content
        : Array.isArray(d)
          ? d
          : [];
  return arr.filter(isRecord);
}

export function AdminBranchesSection() {
  const { client } = useSession();
  const { pushToast } = useToast();
  const [keyword, setKeyword] = useState('');
  const [branches, setBranches] = useState<BranchItem[]>([]);
  const [selectedBranch, setSelectedBranch] = useState<BranchItem | null>(null);
  const [clinics, setClinics] = useState<ClinicItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingClinics, setLoadingClinics] = useState(false);

  // Create branch & clinic modals
  const [showCreateBranch, setShowCreateBranch] = useState(false);
  const [bName, setBName] = useState('');
  const [bAddress, setBAddress] = useState('');
  const [bPhone, setBPhone] = useState('');

  const [showCreateClinic, setShowCreateClinic] = useState(false);
  const [cName, setCName] = useState('');
  const [saving, setSaving] = useState(false);

  // Edit branch modal
  const [editBranch, setEditBranch] = useState<BranchItem | null>(null);
  const [ebName, setEbName] = useState('');
  const [ebAddress, setEbAddress] = useState('');
  const [ebPhone, setEbPhone] = useState('');
  const [ebActive, setEbActive] = useState(true);

  // Edit clinic modal
  const [editClinic, setEditClinic] = useState<ClinicItem | null>(null);
  const [ecName, setEcName] = useState('');

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget>(null);
  const [deleting, setDeleting] = useState(false);

  async function loadBranches(q = keyword) {
    setLoading(true);
    try {
      const list = await client.get(
        'ADM_BRANCH_LIST',
        { query: { keyword: q.trim() || undefined, page: 1, page_size: 50 } },
        d =>
          decodeArr(d).map(b => ({
            branchId: Number(b.branch_id ?? b.id ?? 0),
            name: String(b.branch_name ?? b.name ?? ''),
            address: String(b.address ?? ''),
            phone: String(b.phone_number ?? b.phone ?? ''),
            isActive: b.is_active !== false,
          })),
      );
      setBranches(list);
      setSelectedBranch(prev => {
        if (prev) {
          const updated = list.find(x => x.branchId === prev.branchId);
          if (updated) return updated;
        }
        return list.length > 0 ? list[0]! : null;
      });
    } catch (err) {
      pushToast(describeError(err, 'Không tải được danh sách chi nhánh.'), 'err');
    } finally {
      setLoading(false);
    }
  }

  async function loadClinics(branchId: number) {
    setLoadingClinics(true);
    try {
      const list = await client.get('ADM_CLINIC_LIST', { path: { branch_id: branchId } }, d =>
        decodeArr(d).map(c => ({
          clinicId: Number(c.clinic_id ?? c.id ?? 0),
          branchId,
          name: String(c.clinic_name ?? c.name ?? ''),
        })),
      );
      setClinics(list);
    } catch {
      setClinics([]);
    } finally {
      setLoadingClinics(false);
    }
  }

  useEffect(() => {
    void loadBranches('');
  }, [client]);

  useEffect(() => {
    if (selectedBranch) void loadClinics(selectedBranch.branchId);
    else setClinics([]);
  }, [selectedBranch?.branchId]);

  async function createBranch(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (!bName.trim() || !bAddress.trim()) {
      pushToast('Vui lòng nhập đầy đủ Tên chi nhánh và Địa chỉ.', 'err');
      return;
    }
    setSaving(true);
    try {
      await client.write(
        'ADM_BRANCH_CREATE',
        {
          body: {
            branch_name: bName.trim(),
            address: bAddress.trim(),
            phone_number: bPhone.trim() || undefined,
            is_active: true,
          },
        },
        () => ({}),
      );
      setBName('');
      setBAddress('');
      setBPhone('');
      setShowCreateBranch(false);
      pushToast('Đã thêm chi nhánh mới.', 'ok');
      void loadBranches();
    } catch (err) {
      pushToast(describeError(err, 'Không thể tạo chi nhánh.'), 'err');
    } finally {
      setSaving(false);
    }
  }

  function openEditBranch(b: BranchItem) {
    setEditBranch(b);
    setEbName(b.name);
    setEbAddress(b.address);
    setEbPhone(b.phone);
    setEbActive(b.isActive);
  }

  async function saveEditBranch(e: FormEvent) {
    e.preventDefault();
    if (!editBranch || saving) return;
    if (!ebName.trim() || !ebAddress.trim()) {
      pushToast('Tên chi nhánh và Địa chỉ không được để trống.', 'err');
      return;
    }
    setSaving(true);
    try {
      await client.write(
        'ADM_BRANCH_UPDATE',
        {
          path: { branch_id: editBranch.branchId },
          body: {
            branch_name: ebName.trim(),
            address: ebAddress.trim(),
            phone_number: ebPhone.trim(),
            is_active: ebActive,
          },
        },
        () => ({}),
      );
      pushToast(`Đã cập nhật chi nhánh ${ebName.trim()}.`, 'ok');
      setEditBranch(null);
      void loadBranches();
    } catch (err) {
      pushToast(describeError(err, 'Không thể cập nhật chi nhánh.'), 'err');
    } finally {
      setSaving(false);
    }
  }

  async function createClinic(e: FormEvent) {
    e.preventDefault();
    if (!selectedBranch || saving || !cName.trim()) return;
    setSaving(true);
    try {
      await client.write(
        'ADM_CLINIC_CREATE',
        {
          path: { branch_id: selectedBranch.branchId },
          body: { clinic_name: cName.trim() },
        },
        () => ({}),
      );
      setCName('');
      setShowCreateClinic(false);
      pushToast('Đã thêm phòng khám mới.', 'ok');
      void loadClinics(selectedBranch.branchId);
    } catch (err) {
      pushToast(describeError(err, 'Không thể tạo phòng khám.'), 'err');
    } finally {
      setSaving(false);
    }
  }

  function openEditClinic(c: ClinicItem) {
    setEditClinic(c);
    setEcName(c.name);
  }

  async function saveEditClinic(e: FormEvent) {
    e.preventDefault();
    if (!editClinic || saving || !ecName.trim()) return;
    setSaving(true);
    try {
      await client.write(
        'ADM_CLINIC_UPDATE',
        {
          path: { clinic_id: editClinic.clinicId },
          body: { clinic_name: ecName.trim() },
        },
        () => ({}),
      );
      pushToast(`Đã cập nhật phòng khám ${ecName.trim()}.`, 'ok');
      setEditClinic(null);
      if (selectedBranch) void loadClinics(selectedBranch.branchId);
    } catch (err) {
      pushToast(describeError(err, 'Không thể cập nhật phòng khám.'), 'err');
    } finally {
      setSaving(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      if (deleteTarget.kind === 'branch') {
        await client.write('ADM_BRANCH_DELETE', { path: { branch_id: deleteTarget.item.branchId } }, () => undefined);
        pushToast(`Đã xóa chi nhánh ${deleteTarget.item.name}.`, 'ok');
        if (selectedBranch?.branchId === deleteTarget.item.branchId) setSelectedBranch(null);
        setDeleteTarget(null);
        void loadBranches();
      } else {
        await client.write('ADM_CLINIC_DELETE', { path: { clinic_id: deleteTarget.item.clinicId } }, () => undefined);
        pushToast(`Đã xóa phòng khám ${deleteTarget.item.name}.`, 'ok');
        setDeleteTarget(null);
        if (selectedBranch) void loadClinics(selectedBranch.branchId);
      }
    } catch (err) {
      pushToast(
        describeError(
          err,
          deleteTarget.kind === 'branch' ? 'Không thể xóa chi nhánh.' : 'Không thể xóa phòng khám.',
        ),
        'err',
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="pane">
      <div className="page-head">
        <div>
          <h2>Chi nhánh &amp; Phòng khám</h2>
          <p>Quản lý cơ cấu chi nhánh y tế và danh sách phòng khám trực thuộc từng chi nhánh.</p>
        </div>
        <button
          type="button"
          className="btn sm"
          onClick={() => {
            setBName('');
            setBAddress('');
            setBPhone('');
            setShowCreateBranch(true);
          }}
        >
          <Icon name="plus" size={15} />
          Thêm chi nhánh
        </button>
      </div>

      <div className="grid-2">
        <section className="card">
          <header className="card-h">
            <h3>Chi nhánh ({branches.length})</h3>
          </header>

          <form
            className="row"
            style={{ gap: 6, marginBottom: 12 }}
            onSubmit={e => {
              e.preventDefault();
              void loadBranches(keyword);
            }}
          >
            <input
              type="text"
              className="search"
              style={{ flex: 1 }}
              placeholder="Tìm chi nhánh theo tên, địa chỉ…"
              value={keyword}
              onChange={e => setKeyword(e.target.value)}
            />
            <button type="submit" className="btn sec sm" disabled={loading}>
              Tìm kiếm
            </button>
          </form>

          {loading ? (
            <SkeletonPlaceholder variant="list" count={4} />
          ) : (
            <div className="tblwrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Tên chi nhánh</th>
                    <th>Địa chỉ / SĐT</th>
                    <th>Trạng thái</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {branches.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="muted sm">Không tìm thấy chi nhánh nào.</td>
                    </tr>
                  ) : (
                    branches.map(b => (
                      <tr
                        key={b.branchId}
                        className={selectedBranch?.branchId === b.branchId ? 'active-row' : ''}
                        onClick={() => setSelectedBranch(b)}
                        style={{ cursor: 'pointer' }}
                      >
                        <td><b>{b.name}</b></td>
                        <td className="sm">
                          <div>{b.address || '—'}</div>
                          {b.phone && <div className="muted">{b.phone}</div>}
                        </td>
                        <td>
                          <span className={`st ${b.isActive ? 'ok' : 'muted'}`}>
                            {b.isActive ? 'Hoạt động' : 'Ngừng'}
                          </span>
                        </td>
                        <td>
                          <div className="row" style={{ gap: 4 }}>
                            <button
                              type="button"
                              className="btn ghost sm"
                              onClick={e => {
                                e.stopPropagation();
                                openEditBranch(b);
                              }}
                            >
                              Sửa
                            </button>
                            <button
                              type="button"
                              className="btn ghost sm"
                              style={{ color: 'var(--err)' }}
                              onClick={e => {
                                e.stopPropagation();
                                setDeleteTarget({ kind: 'branch', item: b });
                              }}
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

        <section className="card">
          <header className="card-h">
            <h3>Phòng khám{selectedBranch ? ` — ${selectedBranch.name}` : ''}</h3>
            {selectedBranch && (
              <button
                type="button"
                className="btn sec sm"
                onClick={() => {
                  setCName('');
                  setShowCreateClinic(true);
                }}
              >
                <Icon name="plus" size={15} />
                Thêm phòng khám
              </button>
            )}
          </header>
          {loadingClinics ? (
            <SkeletonPlaceholder variant="list" count={3} />
          ) : !selectedBranch ? (
            <div className="empty">Chọn một chi nhánh bên trái để quản lý phòng khám.</div>
          ) : clinics.length === 0 ? (
            <div className="empty">Chi nhánh này chưa có phòng khám nào.</div>
          ) : (
            <div className="tblwrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Tên phòng khám</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {clinics.map(c => (
                    <tr key={c.clinicId}>
                      <td>#{c.clinicId}</td>
                      <td><b>{c.name}</b></td>
                      <td>
                        <div className="row" style={{ gap: 4 }}>
                          <button
                            type="button"
                            className="btn ghost sm"
                            onClick={() => openEditClinic(c)}
                          >
                            Sửa
                          </button>
                          <button
                            type="button"
                            className="btn ghost sm"
                            style={{ color: 'var(--err)' }}
                            onClick={() => setDeleteTarget({ kind: 'clinic', item: c })}
                          >
                            Xóa
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {showCreateBranch && (
        <Modal
          title="Thêm chi nhánh mới"
          maxWidth={500}
          busy={saving}
          onClose={() => setShowCreateBranch(false)}
        >
          <form onSubmit={e => void createBranch(e)}>
            <div className="fld" style={{ marginBottom: 10 }}>
              <label className="lbl" htmlFor="new-branch-name"><span>Tên chi nhánh <span className="req">*</span></span></label>
              <input id="new-branch-name" type="text" value={bName} onChange={e => setBName(e.target.value)} placeholder="VD: Cơ sở 1 – Trung tâm" required />
            </div>
            <div className="fld" style={{ marginBottom: 10 }}>
              <label className="lbl" htmlFor="new-branch-addr"><span>Địa chỉ <span className="req">*</span></span></label>
              <input id="new-branch-addr" type="text" value={bAddress} onChange={e => setBAddress(e.target.value)} placeholder="Số nhà, đường, quận/huyện, tỉnh/TP" required />
            </div>
            <div className="fld" style={{ marginBottom: 10 }}>
              <label className="lbl" htmlFor="new-branch-phone"><span>Số điện thoại</span></label>
              <input id="new-branch-phone" type="text" value={bPhone} onChange={e => setBPhone(e.target.value)} placeholder="8–15 chữ số" />
            </div>
            <div className="acts">
              <button type="button" className="btn sec sm" onClick={() => setShowCreateBranch(false)}>Hủy</button>
              <button type="submit" className="btn sm" disabled={saving}>
                {saving ? 'Đang tạo…' : 'Thêm chi nhánh'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {showCreateClinic && selectedBranch && (
        <Modal
          title={`Thêm phòng khám — ${selectedBranch.name}`}
          maxWidth={440}
          busy={saving}
          onClose={() => setShowCreateClinic(false)}
        >
          <form onSubmit={e => void createClinic(e)}>
            <div className="fld" style={{ marginBottom: 10 }}>
              <label className="lbl" htmlFor="new-clinic-name"><span>Tên phòng khám <span className="req">*</span></span></label>
              <input id="new-clinic-name" type="text" value={cName} onChange={e => setCName(e.target.value)} placeholder="VD: Phòng khám Mày đay 01" required />
            </div>
            <div className="acts">
              <button type="button" className="btn sec sm" onClick={() => setShowCreateClinic(false)}>Hủy</button>
              <button type="submit" className="btn sm" disabled={saving}>
                {saving ? 'Đang tạo…' : 'Thêm phòng khám'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {editBranch && (
        <Modal
          title={`Cập nhật chi nhánh #${editBranch.branchId}`}
          maxWidth={500}
          busy={saving}
          onClose={() => setEditBranch(null)}
        >
          <form onSubmit={e => void saveEditBranch(e)}>
            <div className="fld" style={{ marginBottom: 10 }}>
              <div className="lbl"><span>Tên chi nhánh <span className="req">*</span></span></div>
              <input type="text" value={ebName} onChange={e => setEbName(e.target.value)} required />
            </div>
            <div className="fld" style={{ marginBottom: 10 }}>
              <div className="lbl"><span>Địa chỉ <span className="req">*</span></span></div>
              <input type="text" value={ebAddress} onChange={e => setEbAddress(e.target.value)} required />
            </div>
            <div className="fld" style={{ marginBottom: 10 }}>
              <div className="lbl"><span>Số điện thoại</span></div>
              <input type="text" value={ebPhone} onChange={e => setEbPhone(e.target.value)} placeholder="8–15 chữ số" />
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <input type="checkbox" checked={ebActive} onChange={e => setEbActive(e.target.checked)} />
              <span>Chi nhánh đang hoạt động</span>
            </label>
            <div className="acts">
              <button type="button" className="btn sec sm" onClick={() => setEditBranch(null)}>Hủy</button>
              <button type="submit" className="btn sm" disabled={saving}>
                {saving ? 'Đang lưu…' : 'Lưu thay đổi'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {editClinic && (
        <Modal
          title={`Cập nhật phòng khám #${editClinic.clinicId}`}
          maxWidth={440}
          busy={saving}
          onClose={() => setEditClinic(null)}
        >
          <form onSubmit={e => void saveEditClinic(e)}>
            <div className="fld" style={{ marginBottom: 10 }}>
              <div className="lbl"><span>Tên phòng khám <span className="req">*</span></span></div>
              <input type="text" value={ecName} onChange={e => setEcName(e.target.value)} required />
            </div>
            <div className="acts">
              <button type="button" className="btn sec sm" onClick={() => setEditClinic(null)}>Hủy</button>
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
          deleteTarget?.kind === 'branch'
            ? `Xóa chi nhánh "${deleteTarget.item.name}"?`
            : deleteTarget?.kind === 'clinic'
              ? `Xóa phòng khám "${deleteTarget.item.name}"?`
              : ''
        }
        detail={
          deleteTarget?.kind === 'branch'
            ? 'Chi nhánh đang có nhân sự hoặc phòng khám liên kết có thể bị máy chủ từ chối xóa.'
            : 'Phòng khám đang có lịch sử lượt khám liên kết có thể bị máy chủ từ chối xóa.'
        }
        confirmLabel="Xóa"
        danger
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
