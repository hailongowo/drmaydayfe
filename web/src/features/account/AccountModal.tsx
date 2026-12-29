import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from 'react';

import { describeError, isRecord } from '@/core/http/decode';
import { useSession } from '@/core/session/SessionContext';
import { decodePersonProfile, type PersonProfile } from '@/features/records/types';
import { AvatarViewerModal } from '@/features/shared/AvatarViewerModal';
import { ConfirmDialog } from '@/features/shared/ConfirmDialog';
import { DateInputVn } from '@/features/shared/DateInputVn';
import { Icon } from '@/features/shared/Icon';
import { Modal } from '@/features/shared/Modal';
import { EyeMorphIcon } from '@/features/shared/MorphingIcons';
import { SkeletonPlaceholder } from '@/features/shared/Skeleton';
import { useToast } from '@/features/shared/ToastContext';

type Props = {
  onClose: () => void;
};

type BranchOption = {
  branchId: number;
  branchName: string;
  address: string | null;
};

function decodeBranches(data: unknown): BranchOption[] {
  const arr = Array.isArray(data)
    ? data
    : isRecord(data) && Array.isArray(data.items)
      ? data.items
      : isRecord(data) && Array.isArray(data.content)
        ? data.content
        : [];
  return arr
    .filter(isRecord)
    .map(b => ({
      branchId: Number(b.branch_id ?? b.id ?? 0),
      branchName: String(b.branch_name ?? b.name ?? ''),
      address: typeof b.address === 'string' ? b.address : null,
    }))
    .filter(b => b.branchId > 0);
}

export function AccountModal({ onClose }: Props) {
  const { client, session, logout, updateUserDisplay } = useSession();
  const { pushToast } = useToast();
  const isAdmin = session?.user.roleName === 'ADMIN';
  const roleLabel = isAdmin ? 'Quản trị viên' : 'Bác sĩ';

  const [profile, setProfile] = useState<PersonProfile | null>(null);
  const [branchId, setBranchId] = useState<number | null>(null);
  const [branchName, setBranchName] = useState<string>('—');
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [branchSearch, setBranchSearch] = useState('');
  const [selectedBranchId, setSelectedBranchId] = useState('');
  const [savingBranch, setSavingBranch] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Editable profile fields
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState('');
  const [dob, setDob] = useState(''); // YYYY-MM-DD optional replacement date
  const [province, setProvince] = useState('');
  const [ward, setWard] = useState('');
  const [street, setStreet] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Change password (A01)
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [cfPw, setCfPw] = useState('');
  const [showCurPw, setShowCurPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showCfPw, setShowCfPw] = useState(false);
  const [savingPw, setSavingPw] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarViewerOpen, setAvatarViewerOpen] = useState(false);
  const [confirmDeleteAvatar, setConfirmDeleteAvatar] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    void Promise.allSettled([
      client.get('A12', undefined, decodePersonProfile),
      client.get('A08', undefined, d => (isRecord(d) && d.branch_id != null ? Number(d.branch_id) : null)),
      client.get('ADM_BRANCH_LIST', { query: { page: 1, page_size: 100 } }, decodeBranches),
    ]).then(async ([pRes, eRes, bRes]) => {
      if (!active) return;
      if (pRes.status === 'fulfilled') {
        const p = pRes.value;
        setProfile(p);
        setFullName(p.fullName);
        setPhone(p.phoneNumber);
        setGender(p.gender ?? '');
        setDob('');
        setProvince(p.provinceCity ?? '');
        setWard(p.wardCommune ?? '');
        setStreet(p.streetAddress ?? '');
      } else {
        setError(describeError(pRes.reason, 'Không tải được hồ sơ cá nhân.'));
      }
      const list = bRes.status === 'fulfilled' ? bRes.value : [];
      setBranches(list);

      if (eRes.status === 'fulfilled' && eRes.value && Number.isFinite(eRes.value)) {
        const bId = eRes.value;
        setBranchId(bId);
        setSelectedBranchId(String(bId));
        const matched = list.find(b => b.branchId === bId);
        if (matched) {
          setBranchName(matched.branchName);
        } else {
          try {
            const detail = await client.get('ADM_BRANCH_GET', { path: { branch_id: bId } }, d =>
              isRecord(d) && typeof d.branch_name === 'string' ? d.branch_name : `#${bId}`,
            );
            if (active) setBranchName(detail);
          } catch {
            if (active) setBranchName(`#${bId}`);
          }
        }
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [client]);

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    if (savingProfile) return;
    setSavingProfile(true);
    setError('');
    try {
      const body: Record<string, unknown> = {};
      if (fullName.trim()) body.full_name = fullName.trim();
      if (phone.trim()) body.phone_number = phone.trim();
      if (gender) body.gender = gender;
      if (dob.trim()) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dob.trim())) {
          setError('Ngày sinh không hợp lệ.');
          setSavingProfile(false);
          return;
        }
        body.date_of_birth = dob.trim();
      }
      if (province.trim()) body.province_city = province.trim();
      if (ward.trim()) body.ward_commune = ward.trim();
      if (street.trim()) body.street_address = street.trim();

      const updated = await client.write('A13', { body }, decodePersonProfile);
      setProfile(updated);
      setDob('');
      updateUserDisplay(updated.fullName, updated.phoneNumber);
      pushToast(`Đã cập nhật thông tin tài khoản ${roleLabel.toLowerCase()}.`, 'ok');
    } catch (err) {
      setError(describeError(err, 'Không thể cập nhật thông tin cá nhân.'));
    } finally {
      setSavingProfile(false);
    }
  }

  async function saveEmployeeBranch(e: FormEvent) {
    e.preventDefault();
    if (savingBranch || !session?.user.personId || !selectedBranchId) return;
    const nextBranchId = Number(selectedBranchId);
    if (!Number.isFinite(nextBranchId) || nextBranchId <= 0) return;
    setSavingBranch(true);
    setError('');
    try {
      await client.write(
        'A09',
        { body: { person_id: session.user.personId, branch_id: nextBranchId } },
        d => d,
      );
      setBranchId(nextBranchId);
      const matched = branches.find(b => b.branchId === nextBranchId);
      setBranchName(matched ? matched.branchName : `#${nextBranchId}`);
      pushToast('Đã cập nhật chi nhánh công tác.', 'ok');
    } catch (err) {
      setError(describeError(err, 'Không thể cập nhật chi nhánh công tác.'));
    } finally {
      setSavingBranch(false);
    }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    if (savingPw) return;
    if (!curPw || !newPw || newPw !== cfPw) {
      setError('Kiểm tra lại mật khẩu hiện tại và mật khẩu mới xác nhận.');
      return;
    }
    setSavingPw(true);
    setError('');
    try {
      await client.write(
        'A01',
        {
          body: {
            current_password: curPw,
            new_password: newPw,
            confirm_password: cfPw,
          },
        },
        () => undefined,
      );
      setCurPw('');
      setNewPw('');
      setCfPw('');
      onClose();
      // Backend revokes all active tokens on password change; sign out cleanly and prompt re-login.
      await logout('Đã đổi mật khẩu thành công. Vui lòng đăng nhập lại bằng mật khẩu mới.');
    } catch (err) {
      setError(describeError(err, 'Không thể đổi mật khẩu.'));
    } finally {
      setSavingPw(false);
    }
  }

  async function uploadAvatar(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || avatarBusy) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('Ảnh đại diện vượt quá 5 MB.');
      return;
    }
    const form = new FormData();
    form.append('file', file);
    setAvatarBusy(true);
    setError('');
    try {
      const res = await client.write('AV01', { body: form }, d =>
        isRecord(d) && typeof d.avatar_url === 'string' ? d.avatar_url : null,
      );
      setProfile(prev => (prev ? { ...prev, avatarUrl: res } : prev));
      pushToast('Đã cập nhật ảnh đại diện.', 'ok');
    } catch (err) {
      setError(describeError(err, 'Không thể tải ảnh đại diện lên.'));
    } finally {
      setAvatarBusy(false);
    }
  }

  async function removeAvatar() {
    if (avatarBusy) return;
    setAvatarBusy(true);
    setError('');
    try {
      await client.write('AV02', undefined, () => undefined);
      setProfile(prev => (prev ? { ...prev, avatarUrl: null } : prev));
      setConfirmDeleteAvatar(false);
      setAvatarViewerOpen(false);
      pushToast('Đã xóa ảnh đại diện.');
    } catch (err) {
      setError(describeError(err, 'Không thể xóa ảnh đại diện.'));
    } finally {
      setAvatarBusy(false);
    }
  }

  const resolvedAvatarUrl = profile?.avatarUrl ? client.resolveMediaUrl(profile.avatarUrl) : null;
  const filteredBranches = branches.filter(b => {
    const q = branchSearch.trim().toLowerCase();
    if (!q) return true;
    return b.branchName.toLowerCase().includes(q) || (b.address ?? '').toLowerCase().includes(q);
  });

  const modalBusy = savingProfile || savingPw || savingBranch || avatarBusy;

  return (
    <>
      <Modal
        title={`Tài khoản ${roleLabel}`}
        maxWidth={680}
        busy={modalBusy}
        onClose={onClose}
      >
        {error && (
          <div className="alert err">
            <Icon name="alert-circle" size={18} />
            <div>{error}</div>
          </div>
        )}

        {loading ? (
          <SkeletonPlaceholder variant="detail" />
        ) : (
          <>
            <div className="alert info" style={{ marginBottom: 14, justifyContent: 'space-between', alignItems: 'center' }}>
              <div className="row" style={{ gap: 12 }}>
                <button
                  type="button"
                  className="avatar-trigger"
                  aria-label="Xem ảnh đại diện"
                  title="Xem hoặc thay đổi ảnh đại diện"
                  onClick={() => setAvatarViewerOpen(true)}
                >
                  {resolvedAvatarUrl ? (
                    <img
                      src={resolvedAvatarUrl}
                      alt={`Ảnh đại diện ${roleLabel.toLowerCase()}`}
                      style={{ width: 48, height: 48, borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--pri)' }}
                    />
                  ) : (
                    <div className="pav" style={{ width: 48, height: 48 }}>
                      <Icon name="person" size={22} />
                    </div>
                  )}
                </button>
                <div>
                  <b>{session?.user.fullName}</b>
                  <div className="sm muted">
                    Mã nhân sự: <b>#{session?.user.personId}</b> · Vai trò: <b>{roleLabel}</b> · Chi nhánh: <b>{branchName}</b>
                  </div>
                </div>
              </div>
              <div className="row" style={{ gap: 6 }}>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={e => void uploadAvatar(e)}
                />
                <button
                  type="button"
                  className="btn sec sm"
                  disabled={avatarBusy}
                  onClick={() => avatarInputRef.current?.click()}
                >
                  {avatarBusy ? 'Đang tải…' : 'Đổi ảnh'}
                </button>
                {profile?.avatarUrl && (
                  <button type="button" className="btn ghost sm" disabled={avatarBusy} onClick={() => setConfirmDeleteAvatar(true)}>
                    Xóa ảnh
                  </button>
                )}
              </div>
            </div>

            <form onSubmit={saveProfile} style={{ marginBottom: 20 }}>
              <div className="subh">Thông tin cá nhân</div>
              <div className="grid">
                <div className="fld">
                  <label className="lbl" htmlFor="acc-name"><span>Họ và tên</span></label>
                  <input id="acc-name" type="text" value={fullName} onChange={e => setFullName(e.target.value)} />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="acc-phone"><span>Số điện thoại</span></label>
                  <input id="acc-phone" type="text" value={phone} onChange={e => setPhone(e.target.value)} />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="acc-gender"><span>Giới tính</span></label>
                  <select id="acc-gender" value={gender} onChange={e => setGender(e.target.value)}>
                    <option value="">— Chọn —</option>
                    <option value="Nam">Nam</option>
                    <option value="Nu">Nữ</option>
                  </select>
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="acc-dob">
                    <span>Ngày sinh mới {profile?.dateOfBirth ? `(hiện tại: năm ${profile.dateOfBirth})` : ''}</span>
                  </label>
                  <DateInputVn id="acc-dob" value={dob} onChange={setDob} />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="acc-prov"><span>Tỉnh / Thành phố</span></label>
                  <input id="acc-prov" type="text" value={province} onChange={e => setProvince(e.target.value)} />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="acc-ward"><span>Xã / Phường</span></label>
                  <input id="acc-ward" type="text" value={ward} onChange={e => setWard(e.target.value)} />
                </div>
                <div className="fld full">
                  <label className="lbl" htmlFor="acc-street"><span>Số nhà, đường</span></label>
                  <input id="acc-street" type="text" value={street} onChange={e => setStreet(e.target.value)} />
                </div>
              </div>
              <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
                <button type="submit" className="btn sm" disabled={savingProfile || !profile}>
                  {savingProfile ? 'Đang lưu…' : 'Lưu thông tin cá nhân'}
                </button>
              </div>
            </form>

            {branches.length > 0 && (
              <form onSubmit={saveEmployeeBranch} style={{ marginBottom: 20 }}>
                <div className="subh">Chi nhánh công tác</div>
                <div className="grid">
                  <div className="fld">
                    <label className="lbl" htmlFor="acc-branch-search"><span>Tìm chi nhánh</span></label>
                    <input
                      id="acc-branch-search"
                      type="text"
                      placeholder="Lọc theo tên hoặc địa chỉ…"
                      value={branchSearch}
                      onChange={e => setBranchSearch(e.target.value)}
                    />
                  </div>
                  <div className="fld">
                    <label className="lbl" htmlFor="acc-branch-select"><span>Chi nhánh công tác</span></label>
                    <select
                      id="acc-branch-select"
                      value={selectedBranchId}
                      onChange={e => setSelectedBranchId(e.target.value)}
                    >
                      <option value="">— Chọn chi nhánh —</option>
                      {filteredBranches.map(b => (
                        <option key={b.branchId} value={String(b.branchId)}>
                          {b.branchName}{b.address ? ` (${b.address})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="row" style={{ justifyContent: 'flex-end', marginTop: 10 }}>
                  <button
                    type="submit"
                    className="btn sec sm"
                    disabled={savingBranch || !selectedBranchId || Number(selectedBranchId) === branchId}
                  >
                    {savingBranch ? 'Đang lưu…' : 'Lưu chi nhánh công tác'}
                  </button>
                </div>
              </form>
            )}

            <form onSubmit={changePassword}>
              <div className="subh">Đổi mật khẩu</div>
              <div className="grid">
                <div className="fld">
                  <label className="lbl" htmlFor="pw-cur"><span>Mật khẩu hiện tại</span></label>
                  <div className="ig">
                    <input id="pw-cur" type={showCurPw ? 'text' : 'password'} value={curPw} onChange={e => setCurPw(e.target.value)} />
                    <button
                      type="button"
                      className="sfx"
                      style={{ cursor: 'pointer' }}
                      aria-label={showCurPw ? 'Ẩn mật khẩu hiện tại' : 'Hiện mật khẩu hiện tại'}
                      onClick={() => setShowCurPw(v => !v)}
                    >
                      <EyeMorphIcon slashed={showCurPw} size={17} color="var(--pri)" />
                    </button>
                  </div>
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="pw-new"><span>Mật khẩu mới</span></label>
                  <div className="ig">
                    <input id="pw-new" type={showNewPw ? 'text' : 'password'} value={newPw} onChange={e => setNewPw(e.target.value)} />
                    <button
                      type="button"
                      className="sfx"
                      style={{ cursor: 'pointer' }}
                      aria-label={showNewPw ? 'Ẩn mật khẩu mới' : 'Hiện mật khẩu mới'}
                      onClick={() => setShowNewPw(v => !v)}
                    >
                      <EyeMorphIcon slashed={showNewPw} size={17} color="var(--pri)" />
                    </button>
                  </div>
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="pw-cf"><span>Xác nhận mật khẩu mới</span></label>
                  <div className="ig">
                    <input id="pw-cf" type={showCfPw ? 'text' : 'password'} value={cfPw} onChange={e => setCfPw(e.target.value)} />
                    <button
                      type="button"
                      className="sfx"
                      style={{ cursor: 'pointer' }}
                      aria-label={showCfPw ? 'Ẩn xác nhận mật khẩu' : 'Hiện xác nhận mật khẩu'}
                      onClick={() => setShowCfPw(v => !v)}
                    >
                      <EyeMorphIcon slashed={showCfPw} size={17} color="var(--pri)" />
                    </button>
                  </div>
                </div>
              </div>
              <div className="row sm muted" style={{ marginTop: 8, gap: 12 }}>
                <span className="row" style={{ gap: 4 }}>
                  <Icon name={newPw.length >= 8 ? 'check-circle' : 'circle'} size={14} color={newPw.length >= 8 ? 'var(--ok)' : 'var(--muted)'} />
                  ≥ 8 ký tự
                </span>
                <span className="row" style={{ gap: 4 }}>
                  <Icon
                    name={/[A-Z]/.test(newPw) && /[a-z]/.test(newPw) ? 'check-circle' : 'circle'}
                    size={14}
                    color={/[A-Z]/.test(newPw) && /[a-z]/.test(newPw) ? 'var(--ok)' : 'var(--muted)'}
                  />
                  Hoa &amp; thường
                </span>
                <span className="row" style={{ gap: 4 }}>
                  <Icon name={/\d/.test(newPw) ? 'check-circle' : 'circle'} size={14} color={/\d/.test(newPw) ? 'var(--ok)' : 'var(--muted)'} />
                  Có số
                </span>
                <span className="row" style={{ gap: 4 }}>
                  <Icon
                    name={Boolean(newPw) && newPw === cfPw ? 'check-circle' : 'circle'}
                    size={14}
                    color={Boolean(newPw) && newPw === cfPw ? 'var(--ok)' : 'var(--muted)'}
                  />
                  Khớp xác nhận
                </span>
              </div>
              <div className="row" style={{ justifyContent: 'space-between', marginTop: 16 }}>
                <button
                  type="button"
                  className="btn danger sm"
                  onClick={() => {
                    void logout();
                    onClose();
                  }}
                >
                  Đăng xuất
                </button>
                <button type="submit" className="btn sec sm" disabled={savingPw}>
                  {savingPw ? 'Đang đổi…' : 'Cập nhật mật khẩu'}
                </button>
              </div>
            </form>
          </>
        )}
      </Modal>

      <AvatarViewerModal
        visible={avatarViewerOpen}
        avatarUrl={resolvedAvatarUrl}
        busy={avatarBusy}
        errorMessage={error || undefined}
        onClose={() => setAvatarViewerOpen(false)}
        onChangeAvatar={() => avatarInputRef.current?.click()}
        onDeleteAvatar={() => setConfirmDeleteAvatar(true)}
      />

      <ConfirmDialog
        visible={confirmDeleteAvatar}
        summary="Xóa ảnh đại diện?"
        detail={`Ảnh đại diện hiện tại sẽ bị gỡ khỏi hồ sơ ${roleLabel.toLowerCase()}.`}
        confirmLabel="Xóa ảnh"
        danger
        busy={avatarBusy}
        onCancel={() => setConfirmDeleteAvatar(false)}
        onConfirm={() => void removeAvatar()}
      />
    </>
  );
}
