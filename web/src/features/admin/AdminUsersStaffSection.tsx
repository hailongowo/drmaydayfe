import { type FormEvent, useEffect, useMemo, useState } from 'react';

import { describeError, isRecord } from '@/core/http/decode';
import { useSession } from '@/core/session/SessionContext';
import { ConfirmDialog } from '@/features/shared/ConfirmDialog';
import { SkeletonPlaceholder } from '@/features/shared/Skeleton';
import { useToast } from '@/features/shared/ToastContext';

type UserRow = {
  userId: number;
  personId: number;
  username: string;
  fullName: string;
  phoneNumber: string;
  roleId: number | null;
  roleName: string;
  isActive: boolean;
};

type StaffRow = {
  personId: number;
  fullName: string;
  phoneNumber: string;
  branchId: number | null;
  branchName: string;
};

type PersonCandidate = {
  personId: number;
  fullName: string;
  phoneNumber: string;
};

type RoleOption = { roleId: number; roleName: string; displayName: string };
type BranchOption = { branchId: number; name: string };

type PendingAccountAction =
  | { kind: 'toggleActive'; user: UserRow; nextActive: boolean }
  | { kind: 'changeRole'; user: UserRow; nextRoleId: number; nextRoleLabel: string }
  | null;

function decodeList<T>(data: unknown, map: (r: Record<string, unknown>) => T): T[] {
  const arr =
    isRecord(data) && Array.isArray(data.items)
      ? data.items
      : isRecord(data) && Array.isArray(data.content)
        ? data.content
        : Array.isArray(data)
          ? data
          : [];
  return arr.filter(isRecord).map(map);
}

function readTotalPages(d: unknown): number {
  if (!isRecord(d)) return 1;
  if (typeof d.total_pages === 'number' && d.total_pages >= 1) return d.total_pages;
  if (typeof d.totalPages === 'number' && d.totalPages >= 1) return d.totalPages;
  return 1;
}

function mapStaffRow(r: Record<string, unknown>): StaffRow {
  return {
    personId: Number(r.person_id ?? 0),
    fullName: String(r.full_name ?? '—'),
    phoneNumber: String(r.phone_number ?? '—'),
    branchId: r.branch_id != null ? Number(r.branch_id) : null,
    branchName: String(r.branch_name ?? ''),
  };
}

function generateTempPassword(): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnpqrstuvwxyz';
  const digits = '23456789';
  const specials = '@#$!%&*';
  const all = upper + lower + digits + specials;
  const pick = (s: string) => s[Math.floor(Math.random() * s.length)]!;
  const chars = [pick(upper), pick(lower), pick(digits), pick(specials)];
  while (chars.length < 12) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = chars[i]!;
    chars[i] = chars[j]!;
    chars[j] = tmp;
  }
  return chars.join('');
}

export function AdminUsersStaffSection() {
  const { client } = useSession();
  const { pushToast } = useToast();
  const [subTab, setSubTab] = useState<'accounts' | 'staff'>('accounts');

  // Shared lookup lists
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [allStaff, setAllStaff] = useState<StaffRow[]>([]);

  // A3 Accounts state & filters
  const [keyword, setKeyword] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'locked'>('all');
  const [users, setUsers] = useState<UserRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  // Confirm with reason note for lock/unlock & role change
  const [pendingAction, setPendingAction] = useState<PendingAccountAction>(null);
  const [actionReason, setActionReason] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  // Edit User modal (A3)
  const [editUser, setEditUser] = useState<UserRow | null>(null);
  const [euFullName, setEuFullName] = useState('');
  const [euPhone, setEuPhone] = useState('');
  const [euUsername, setEuUsername] = useState('');
  const [euRoleId, setEuRoleId] = useState('');
  const [euBranchId, setEuBranchId] = useState('');
  const [euOrigBranchId, setEuOrigBranchId] = useState('');
  const [euHasStaff, setEuHasStaff] = useState(false);
  const [euBusy, setEuBusy] = useState(false);
  const [euErr, setEuErr] = useState('');

  // 2.4 Create Staff Account Wizard (Person -> Staff -> User)
  const [showWizard, setShowWizard] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState('Nam');
  const [dob, setDob] = useState('1990-01-01');
  const [branchId, setBranchId] = useState('');
  const [username, setUsername] = useState('');
  const [roleId, setRoleId] = useState('');
  const [sessionTempPw, setSessionTempPw] = useState<string>('');
  const [createdPersonId, setCreatedPersonId] = useState<number | null>(null);
  const [createdStaffDone, setCreatedStaffDone] = useState(false);
  const [failedStep, setFailedStep] = useState<1 | 2 | 3 | null>(null);
  const [activeStep, setActiveStep] = useState<1 | 2 | 3 | null>(null);
  const [wizardBusy, setWizardBusy] = useState(false);
  const [wizardErr, setWizardErr] = useState('');
  const [wizardComplete, setWizardComplete] = useState(false);

  // A5 Staff Management tab state
  const [staffKeyword, setStaffKeyword] = useState('');
  const [staffBranchFilter, setStaffBranchFilter] = useState('');
  const [staffList, setStaffList] = useState<StaffRow[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(false);

  // Add existing person as staff modal (A5)
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [asPersonSearch, setAsPersonSearch] = useState('');
  const [asCandidates, setAsCandidates] = useState<PersonCandidate[]>([]);
  const [asPersonId, setAsPersonId] = useState('');
  const [asBranchId, setAsBranchId] = useState('');
  const [asBusy, setAsBusy] = useState(false);

  // Edit staff branch modal + ConfirmDialog (A5)
  const [editStaff, setEditStaff] = useState<StaffRow | null>(null);
  const [esBranchId, setEsBranchId] = useState('');
  const [confirmStaffBranch, setConfirmStaffBranch] = useState(false);
  const [esBusy, setEsBusy] = useState(false);

  const staffByPersonId = useMemo(() => {
    const map = new Map<number, StaffRow>();
    for (const s of allStaff) map.set(s.personId, s);
    return map;
  }, [allStaff]);

  const branchNameById = useMemo(() => {
    const map = new Map<number, string>();
    for (const b of branches) map.set(b.branchId, b.name);
    return map;
  }, [branches]);

  async function loadAccounts(
    q = keyword,
    rFilter = roleFilter,
    sFilter: 'all' | 'active' | 'locked' = statusFilter,
  ) {
    setLoading(true);
    setError('');
    try {
      const isActiveParam = sFilter === 'all' ? undefined : sFilter === 'active';
      const [uRes, rRes, bRes, stRes] = await Promise.allSettled([
        client.get(
          'ADM_USER_LIST',
          {
            query: {
              keyword: q.trim() || undefined,
              role_id: rFilter ? Number(rFilter) : undefined,
              is_active: isActiveParam,
              page: 1,
              page_size: 50,
            },
          },
          d =>
            decodeList(d, r => ({
              userId: Number(r.user_id ?? r.id ?? 0),
              personId: Number(r.person_id ?? 0),
              username: String(r.username ?? ''),
              fullName: String(r.full_name ?? r.person_name ?? '—'),
              phoneNumber: String(r.phone_number ?? '—'),
              roleId: r.role_id != null ? Number(r.role_id) : null,
              roleName: String(r.role_name ?? '—'),
              isActive: r.is_active !== false,
            })),
        ),
        client.get('ADM_ROLE_LIST', { query: { page: 1, page_size: 100 } }, d =>
          decodeList(d, r => ({
            roleId: Number(r.role_id ?? r.id ?? 0),
            roleName: String(r.role_name ?? r.name ?? ''),
            displayName: String(r.display_name ?? r.role_name ?? r.name ?? ''),
          })),
        ),
        client.get('ADM_BRANCH_LIST', { query: { page: 1, page_size: 100 } }, d =>
          decodeList(d, r => ({
            branchId: Number(r.branch_id ?? r.id ?? 0),
            name: String(r.branch_name ?? r.name ?? ''),
          })),
        ),
        (async () => {
          const first = await client.get('ADM_STAFF_LIST', { query: { page: 1, page_size: 100 } }, d => ({
            items: decodeList(d, mapStaffRow),
            totalPages: readTotalPages(d),
          }));
          if (first.totalPages <= 1) return first.items;
          const rest = await Promise.all(
            Array.from({ length: first.totalPages - 1 }, (_, i) =>
              client.get('ADM_STAFF_LIST', { query: { page: i + 2, page_size: 100 } }, d => decodeList(d, mapStaffRow)),
            ),
          );
          return [...first.items, ...rest.flat()];
        })(),
      ]);
      if (uRes.status === 'fulfilled') setUsers(uRes.value);
      else setError(describeError(uRes.reason, 'Không tải được danh sách tài khoản.'));
      if (rRes.status === 'fulfilled') {
        setRoles(rRes.value);
        if (!roleId && rRes.value.length > 0) setRoleId(String(rRes.value[0]!.roleId));
      }
      if (bRes.status === 'fulfilled') {
        setBranches(bRes.value);
        if (!branchId && bRes.value.length > 0) setBranchId(String(bRes.value[0]!.branchId));
      }
      if (stRes.status === 'fulfilled') {
        setAllStaff(stRes.value);
      }
    } finally {
      setLoading(false);
    }
  }

  async function loadStaffTab(q = staffKeyword, bFilter = staffBranchFilter) {
    setLoadingStaff(true);
    try {
      const list = await client.get(
        'ADM_STAFF_LIST',
        {
          query: {
            keyword: q.trim() || undefined,
            branch_id: bFilter ? Number(bFilter) : undefined,
            page: 1,
            page_size: 100,
          },
        },
        d =>
          decodeList(d, r => ({
            personId: Number(r.person_id ?? 0),
            fullName: String(r.full_name ?? '—'),
            phoneNumber: String(r.phone_number ?? '—'),
            branchId: r.branch_id != null ? Number(r.branch_id) : null,
            branchName: String(r.branch_name ?? ''),
          })),
      );
      setStaffList(list);
      if (!q.trim() && !bFilter) setAllStaff(list);
    } catch (err) {
      pushToast(describeError(err, 'Không tải được danh sách nhân sự.'), 'err');
    } finally {
      setLoadingStaff(false);
    }
  }

  useEffect(() => {
    void loadAccounts('', '', 'all');
    void loadStaffTab('', '');
  }, [client]);

  function resolveUserBranch(u: UserRow): string {
    const st = staffByPersonId.get(u.personId);
    if (!st) return '—';
    if (st.branchName) return st.branchName;
    if (st.branchId != null) return branchNameById.get(st.branchId) ?? `Chi nhánh #${st.branchId}`;
    return '—';
  }

  async function executePendingAction(e: FormEvent) {
    e.preventDefault();
    if (!pendingAction || actionBusy) return;
    setActionBusy(true);
    setBusyId(pendingAction.user.userId);
    const note = actionReason.trim() ? ` (Lý do: ${actionReason.trim()})` : '';
    try {
      if (pendingAction.kind === 'toggleActive') {
        const { user, nextActive } = pendingAction;
        await client.write(
          'ADM_USER_UPDATE',
          { path: { user_id: user.userId }, body: { is_active: nextActive } },
          () => ({}),
        );
        setUsers(prev => prev.map(x => (x.userId === user.userId ? { ...x, isActive: nextActive } : x)));
        pushToast(
          nextActive
            ? `Đã mở khóa tài khoản ${user.username}.${note}`
            : `Đã khóa tài khoản ${user.username}.${note}`,
          'ok',
        );
      } else {
        const { user, nextRoleId, nextRoleLabel } = pendingAction;
        await client.write(
          'ADM_USER_ROLE',
          { path: { user_id: user.userId }, body: { role_id: nextRoleId } },
          () => ({}),
        );
        const matched = roles.find(r => r.roleId === nextRoleId);
        setUsers(prev =>
          prev.map(x =>
            x.userId === user.userId
              ? { ...x, roleId: nextRoleId, roleName: matched?.roleName ?? x.roleName }
              : x,
          ),
        );
        pushToast(`Đã đổi vai trò của ${user.username} sang ${nextRoleLabel}.${note}`, 'ok');
      }
      setPendingAction(null);
      setActionReason('');
    } catch (err) {
      pushToast(describeError(err, 'Không thể thực hiện thao tác trên tài khoản.'), 'err');
    } finally {
      setActionBusy(false);
      setBusyId(null);
    }
  }

  function openEditUser(u: UserRow) {
    const st = staffByPersonId.get(u.personId);
    const bIdStr = st?.branchId != null ? String(st.branchId) : '';
    setEditUser(u);
    setEuFullName(u.fullName === '—' ? '' : u.fullName);
    setEuPhone(u.phoneNumber === '—' ? '' : u.phoneNumber);
    setEuUsername(u.username);
    setEuRoleId(u.roleId != null ? String(u.roleId) : '');
    setEuBranchId(bIdStr);
    setEuOrigBranchId(bIdStr);
    setEuHasStaff(Boolean(st));
    setEuErr('');
  }

  async function saveEditUser(e: FormEvent) {
    e.preventDefault();
    if (!editUser || euBusy) return;
    const trimmedName = euFullName.trim();
    const trimmedPhone = euPhone.trim();
    const trimmedUser = euUsername.trim();
    if (!trimmedName || !trimmedUser) {
      setEuErr('Họ tên và Tên đăng nhập không được để trống.');
      return;
    }
    if (trimmedPhone && trimmedPhone !== editUser.phoneNumber && !/^[0-9]{10}$/.test(trimmedPhone)) {
      setEuErr('Số điện thoại phải gồm đúng 10 chữ số.');
      return;
    }

    const personChanges: Record<string, unknown> = {};
    if (trimmedName !== editUser.fullName) personChanges.full_name = trimmedName;
    if (trimmedPhone && trimmedPhone !== editUser.phoneNumber) personChanges.phone_number = trimmedPhone;
    const usernameChanged = trimmedUser !== editUser.username;
    const branchChanged = euBranchId !== euOrigBranchId && Boolean(euBranchId);
    const roleChanged = Boolean(euRoleId) && Number(euRoleId) !== editUser.roleId;

    if (
      Object.keys(personChanges).length === 0 &&
      !usernameChanged &&
      !branchChanged &&
      !roleChanged
    ) {
      pushToast('Không có thay đổi nào cần lưu.', 'default');
      setEditUser(null);
      return;
    }

    setEuBusy(true);
    setEuErr('');
    try {
      if (Object.keys(personChanges).length > 0) {
        await client.write(
          'ADM_PERSON_UPDATE',
          { path: { person_id: editUser.personId }, body: personChanges },
          () => ({}),
        );
      }
      if (usernameChanged) {
        await client.write(
          'ADM_USER_UPDATE',
          { path: { user_id: editUser.userId }, body: { username: trimmedUser } },
          () => ({}),
        );
      }
      if (branchChanged) {
        if (euHasStaff) {
          await client.write(
            'ADM_STAFF_UPDATE',
            { path: { person_id: editUser.personId }, body: { branch_id: Number(euBranchId) } },
            () => ({}),
          );
        } else {
          await client.write(
            'ADM_STAFF_CREATE',
            { body: { person_id: editUser.personId, branch_id: Number(euBranchId) } },
            () => ({}),
          );
        }
      }
      if (roleChanged) {
        await client.write(
          'ADM_USER_ROLE',
          { path: { user_id: editUser.userId }, body: { role_id: Number(euRoleId) } },
          () => ({}),
        );
      }
      pushToast(`Đã cập nhật thông tin tài khoản ${trimmedUser}.`, 'ok');
      setEditUser(null);
      void loadAccounts();
      void loadStaffTab();
    } catch (err) {
      setEuErr(describeError(err, 'Lỗi khi lưu thay đổi tài khoản. Vui lòng kiểm tra và thử lại.'));
      void loadAccounts();
      void loadStaffTab();
    } finally {
      setEuBusy(false);
    }
  }

  function openWizard() {
    setShowWizard(true);
    setFullName('');
    setPhone('');
    setGender('Nam');
    setDob('1990-01-01');
    setUsername('');
    if (!branchId && branches.length > 0) setBranchId(String(branches[0]!.branchId));
    if (!roleId && roles.length > 0) setRoleId(String(roles[0]!.roleId));
    setSessionTempPw(generateTempPassword());
    setCreatedPersonId(null);
    setCreatedStaffDone(false);
    setFailedStep(null);
    setActiveStep(null);
    setWizardErr('');
    setWizardComplete(false);
  }

  function resetWizard() {
    setShowWizard(false);
    setFullName('');
    setPhone('');
    setUsername('');
    setSessionTempPw('');
    setCreatedPersonId(null);
    setCreatedStaffDone(false);
    setFailedStep(null);
    setActiveStep(null);
    setWizardErr('');
    setWizardComplete(false);
  }

  async function submitWizard(e: FormEvent) {
    e.preventDefault();
    if (wizardBusy) return;
    const trimmedPhone = phone.trim();
    if (!fullName.trim() || !trimmedPhone || !username.trim() || !roleId || !branchId) {
      setWizardErr('Vui lòng nhập đầy đủ họ tên, số điện thoại, chi nhánh công tác, vai trò và tên đăng nhập.');
      return;
    }
    if (!/^[0-9]{10}$/.test(trimmedPhone)) {
      setWizardErr('Số điện thoại phải gồm đúng 10 chữ số.');
      return;
    }

    const tempPassword = sessionTempPw || generateTempPassword();
    if (!sessionTempPw) setSessionTempPw(tempPassword);

    setWizardBusy(true);
    setWizardErr('');
    setFailedStep(null);
    let currentStep: 1 | 2 | 3 = createdPersonId ? (createdStaffDone ? 3 : 2) : 1;
    try {
      let pid = createdPersonId;
      if (!pid) {
        currentStep = 1;
        setActiveStep(1);
        // Pre-check duplicate phone via ADM_PERSON_LIST
        const existingPersons = await client.get(
          'ADM_PERSON_LIST',
          { query: { keyword: trimmedPhone, page: 1, page_size: 20 } },
          d =>
            decodeList(d, r => ({
              personId: Number(r.person_id ?? r.id ?? 0),
              fullName: String(r.full_name ?? ''),
              phoneNumber: String(r.phone_number ?? ''),
            })),
        );
        const dup = existingPersons.find(p => p.phoneNumber.trim() === trimmedPhone);
        if (dup) {
          setFailedStep(1);
          setWizardErr(
            `Số điện thoại ${trimmedPhone} đã tồn tại trong hệ thống (Hồ sơ #${dup.personId} — ${dup.fullName}). Bạn có thể gán nhân sự cho người này tại tab Nhân sự / Chi nhánh (A5).`,
          );
          return;
        }

        const pRes = await client.write(
          'ADM_PERSON_CREATE',
          {
            body: {
              full_name: fullName.trim(),
              phone_number: trimmedPhone,
              gender,
              date_of_birth: dob || undefined,
            },
          },
          d => (isRecord(d) ? Number(d.person_id ?? d.id ?? 0) : 0),
        );
        if (!pRes) throw new Error('Không nhận được mã người sau khi tạo.');
        pid = pRes;
        setCreatedPersonId(pid);
      }

      if (!createdStaffDone) {
        currentStep = 2;
        setActiveStep(2);
        await client.write(
          'ADM_STAFF_CREATE',
          { body: { person_id: pid, branch_id: Number(branchId) } },
          () => ({}),
        );
        setCreatedStaffDone(true);
      }

      currentStep = 3;
      setActiveStep(3);
      await client.write(
        'ADM_USER_CREATE',
        {
          body: {
            person_id: pid,
            username: username.trim(),
            password: tempPassword,
            role_id: Number(roleId),
            is_active: true,
          },
        },
        () => ({}),
      );

      setWizardComplete(true);
      setActiveStep(null);
      pushToast(`Đã tạo tài khoản nhân viên ${username.trim()}.`, 'ok');
      void loadAccounts();
      void loadStaffTab();
    } catch (err) {
      setFailedStep(currentStep);
      setWizardErr(
        describeError(
          err,
          `Lỗi tại Bước ${currentStep}. Bấm "Thử lại từ bước ${currentStep}" để tiếp tục mà không tạo trùng.`,
        ),
      );
    } finally {
      setWizardBusy(false);
    }
  }

  async function searchAddStaffCandidates(q: string) {
    try {
      const list = await client.get(
        'ADM_PERSON_LIST',
        { query: { keyword: q.trim() || undefined, page: 1, page_size: 30 } },
        d =>
          decodeList(d, r => ({
            personId: Number(r.person_id ?? r.id ?? 0),
            fullName: String(r.full_name ?? '—'),
            phoneNumber: String(r.phone_number ?? '—'),
          })),
      );
      setAsCandidates(list);
    } catch {
      setAsCandidates([]);
    }
  }

  function openAddStaffModal() {
    setShowAddStaff(true);
    setAsPersonSearch('');
    setAsPersonId('');
    setAsBranchId(branches.length > 0 ? String(branches[0]!.branchId) : '');
    void searchAddStaffCandidates('');
  }

  async function submitAddStaff(e: FormEvent) {
    e.preventDefault();
    if (asBusy) return;
    if (!asPersonId || !asBranchId) {
      pushToast('Vui lòng chọn Hồ sơ Người và Chi nhánh.', 'err');
      return;
    }
    setAsBusy(true);
    try {
      await client.write(
        'ADM_STAFF_CREATE',
        { body: { person_id: Number(asPersonId), branch_id: Number(asBranchId) } },
        () => ({}),
      );
      pushToast('Đã thêm nhân sự vào chi nhánh.', 'ok');
      setShowAddStaff(false);
      void loadStaffTab();
      void loadAccounts();
    } catch (err) {
      pushToast(describeError(err, 'Không thể gán nhân sự cho người này.'), 'err');
    } finally {
      setAsBusy(false);
    }
  }

  function openEditStaffBranch(s: StaffRow) {
    setEditStaff(s);
    setEsBranchId(s.branchId != null ? String(s.branchId) : branches[0] ? String(branches[0].branchId) : '');
  }

  async function submitEditStaffBranch() {
    if (!editStaff || !esBranchId || esBusy) return;
    setEsBusy(true);
    try {
      await client.write(
        'ADM_STAFF_UPDATE',
        { path: { person_id: editStaff.personId }, body: { branch_id: Number(esBranchId) } },
        () => ({}),
      );
      pushToast(`Đã cập nhật chi nhánh cho nhân sự ${editStaff.fullName}.`, 'ok');
      setConfirmStaffBranch(false);
      setEditStaff(null);
      void loadStaffTab();
      void loadAccounts();
    } catch (err) {
      pushToast(describeError(err, 'Không thể cập nhật chi nhánh nhân sự.'), 'err');
    } finally {
      setEsBusy(false);
    }
  }

  function stepBadge(step: 1 | 2 | 3) {
    const done =
      (step === 1 && createdPersonId !== null) ||
      (step === 2 && createdStaffDone) ||
      (step === 3 && wizardComplete);
    if (done) return <span className="st ok">✓ Hoàn tất</span>;
    if (failedStep === step) return <span className="st cap">Lỗi bước {step}</span>;
    if (wizardBusy && activeStep === step) return <span className="st man">Đang xử lý…</span>;
    return <span className="st muted">Chờ</span>;
  }

  return (
    <div className="pane">
      <section className="card">
        <header className="card-h">
          <div className="tabs" style={{ marginBottom: 0 }}>
            <button
              type="button"
              className={`tab ${subTab === 'accounts' ? 'on' : ''}`}
              onClick={() => setSubTab('accounts')}
            >
              Tài khoản người dùng ({users.length}) (A3)
            </button>
            <button
              type="button"
              className={`tab ${subTab === 'staff' ? 'on' : ''}`}
              onClick={() => setSubTab('staff')}
            >
              Nhân sự / Chi nhánh ({staffList.length}) (A5)
            </button>
          </div>
          {subTab === 'accounts' ? (
            <button type="button" className="btn sm" onClick={openWizard}>
              + Tạo tài khoản nhân viên
            </button>
          ) : (
            <button type="button" className="btn sm" onClick={openAddStaffModal}>
              + Gán người có sẵn làm nhân sự
            </button>
          )}
        </header>

        {subTab === 'accounts' ? (
          <>
            <form
              className="row"
              style={{ gap: 8, marginBottom: 12, flexWrap: 'wrap' }}
              onSubmit={e => {
                e.preventDefault();
                void loadAccounts(keyword, roleFilter, statusFilter);
              }}
            >
              <input
                type="text"
                className="search"
                style={{ flex: '1 1 220px' }}
                value={keyword}
                onChange={e => setKeyword(e.target.value)}
                placeholder="Tìm theo tên đăng nhập, họ tên, SĐT…"
              />
              <select
                style={{ width: 190 }}
                aria-label="Lọc theo vai trò"
                value={roleFilter}
                onChange={e => {
                  const next = e.target.value;
                  setRoleFilter(next);
                  void loadAccounts(keyword, next, statusFilter);
                }}
              >
                <option value="">Tất cả vai trò</option>
                {roles.map(r => (
                  <option key={r.roleId} value={r.roleId}>{r.displayName}</option>
                ))}
              </select>
              <select
                style={{ width: 165 }}
                aria-label="Lọc theo trạng thái"
                value={statusFilter}
                onChange={e => {
                  const next = e.target.value as 'all' | 'active' | 'locked';
                  setStatusFilter(next);
                  void loadAccounts(keyword, roleFilter, next);
                }}
              >
                <option value="all">Tất cả trạng thái</option>
                <option value="active">Đang hoạt động</option>
                <option value="locked">Đã khóa</option>
              </select>
              <button type="submit" className="btn sec sm" disabled={loading}>
                Tìm kiếm
              </button>
            </form>

            {error && (
              <div className="alert err" style={{ marginBottom: 12 }}>
                <div>{error}</div>
              </div>
            )}

            {loading ? (
              <SkeletonPlaceholder variant="list" count={5} />
            ) : (
              <div className="tblwrap">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>ID</th>
                      <th>Tên đăng nhập</th>
                      <th>Họ tên</th>
                      <th>SĐT</th>
                      <th>Chi nhánh</th>
                      <th>Vai trò</th>
                      <th>Trạng thái</th>
                      <th>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="muted sm">Không có tài khoản nào phù hợp.</td>
                      </tr>
                    ) : (
                      users.map(u => (
                        <tr key={u.userId}>
                          <td>#{u.userId}</td>
                          <td><b>{u.username}</b></td>
                          <td>{u.fullName}</td>
                          <td>{u.phoneNumber}</td>
                          <td className="sm">{resolveUserBranch(u)}</td>
                          <td>
                            <select
                              aria-label={`Vai trò của ${u.username}`}
                              value={u.roleId ?? ''}
                              disabled={busyId === u.userId}
                              style={{ minWidth: 140 }}
                              onChange={e => {
                                const nextId = Number(e.target.value);
                                if (!nextId || nextId === u.roleId) return;
                                const matched = roles.find(r => r.roleId === nextId);
                                setActionReason('');
                                setPendingAction({
                                  kind: 'changeRole',
                                  user: u,
                                  nextRoleId: nextId,
                                  nextRoleLabel: matched?.displayName ?? `#${nextId}`,
                                });
                              }}
                            >
                              {roles.map(r => (
                                <option key={r.roleId} value={r.roleId}>{r.displayName}</option>
                              ))}
                            </select>
                          </td>
                          <td>
                            <span className={`st ${u.isActive ? 'ok' : 'cap'}`}>
                              {u.isActive ? 'Hoạt động' : 'Đã khóa'}
                            </span>
                          </td>
                          <td>
                            <div className="row" style={{ gap: 4 }}>
                              <button
                                type="button"
                                className="btn ghost sm"
                                disabled={busyId === u.userId}
                                onClick={() => openEditUser(u)}
                              >
                                Sửa
                              </button>
                              <button
                                type="button"
                                className="btn ghost sm"
                                style={{ color: u.isActive ? 'var(--err)' : 'var(--ok)' }}
                                disabled={busyId === u.userId}
                                onClick={() => {
                                  setActionReason('');
                                  setPendingAction({
                                    kind: 'toggleActive',
                                    user: u,
                                    nextActive: !u.isActive,
                                  });
                                }}
                              >
                                {u.isActive ? 'Khóa' : 'Mở khóa'}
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
          </>
        ) : (
          <>
            <form
              className="row"
              style={{ gap: 8, marginBottom: 12, flexWrap: 'wrap' }}
              onSubmit={e => {
                e.preventDefault();
                void loadStaffTab(staffKeyword, staffBranchFilter);
              }}
            >
              <input
                type="text"
                className="search"
                style={{ flex: '1 1 220px' }}
                value={staffKeyword}
                onChange={e => setStaffKeyword(e.target.value)}
                placeholder="Tìm nhân sự theo họ tên, SĐT…"
              />
              <select
                style={{ width: 220 }}
                aria-label="Lọc nhân sự theo chi nhánh"
                value={staffBranchFilter}
                onChange={e => {
                  const next = e.target.value;
                  setStaffBranchFilter(next);
                  void loadStaffTab(staffKeyword, next);
                }}
              >
                <option value="">Tất cả chi nhánh</option>
                {branches.map(b => (
                  <option key={b.branchId} value={b.branchId}>{b.name}</option>
                ))}
              </select>
              <button type="submit" className="btn sec sm" disabled={loadingStaff}>
                Tìm kiếm
              </button>
            </form>

            {loadingStaff ? (
              <SkeletonPlaceholder variant="list" count={5} />
            ) : (
              <div className="tblwrap">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>Mã Người</th>
                      <th>Họ tên</th>
                      <th>SĐT</th>
                      <th>Chi nhánh công tác</th>
                      <th>Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    {staffList.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="muted sm">Không có nhân sự phù hợp.</td>
                      </tr>
                    ) : (
                      staffList.map(s => (
                        <tr key={s.personId}>
                          <td>#{s.personId}</td>
                          <td><b>{s.fullName}</b></td>
                          <td>{s.phoneNumber}</td>
                          <td>
                            {s.branchName || (s.branchId != null ? branchNameById.get(s.branchId) : null) || '—'}
                          </td>
                          <td>
                            <button
                              type="button"
                              className="btn ghost sm"
                              onClick={() => openEditStaffBranch(s)}
                            >
                              Đổi chi nhánh
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>

      {/* Confirm with Reason Note Modal for Lock/Unlock & Role Change */}
      {pendingAction && (
        <div
          className="modal-bg confirm-bg"
          role="alertdialog"
          aria-modal="true"
          aria-label="Xác nhận thay đổi tài khoản"
          onClick={() => {
            if (!actionBusy) setPendingAction(null);
          }}
        >
          <div className="modal confirm-modal" style={{ maxWidth: 460 }} onClick={e => e.stopPropagation()}>
            <h3>
              {pendingAction.kind === 'toggleActive'
                ? pendingAction.nextActive
                  ? `Mở khóa tài khoản "${pendingAction.user.username}"?`
                  : `Khóa tài khoản "${pendingAction.user.username}"?`
                : `Đổi vai trò tài khoản "${pendingAction.user.username}"?`}
            </h3>
            <p className="muted sm" style={{ margin: '6px 0 12px' }}>
              {pendingAction.kind === 'toggleActive'
                ? pendingAction.nextActive
                  ? 'Tài khoản sẽ có thể đăng nhập lại vào hệ thống.'
                  : 'Tài khoản sẽ bị vô hiệu hóa ngay lập tức và không thể tiếp tục đăng nhập.'
                : `Vai trò của ${pendingAction.user.username} sẽ được đổi từ "${pendingAction.user.roleName}" sang "${pendingAction.nextRoleLabel}".`}
            </p>
            <form onSubmit={e => void executePendingAction(e)}>
              <div className="fld">
                <div className="lbl"><span>Ghi chú / Lý do thao tác</span></div>
                <input
                  type="text"
                  value={actionReason}
                  onChange={e => setActionReason(e.target.value)}
                  placeholder="Nhập lý do nghiệp vụ (tùy chọn)…"
                />
              </div>
              <div className="acts">
                <button
                  type="button"
                  className="btn sec sm"
                  disabled={actionBusy}
                  onClick={() => setPendingAction(null)}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className={`btn sm ${pendingAction.kind === 'toggleActive' && !pendingAction.nextActive ? 'danger' : ''}`}
                  disabled={actionBusy}
                >
                  {actionBusy
                    ? 'Đang xử lý…'
                    : pendingAction.kind === 'toggleActive'
                      ? pendingAction.nextActive
                        ? 'Xác nhận mở khóa'
                        : 'Xác nhận khóa'
                      : 'Xác nhận đổi vai trò'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit User Modal (A3) */}
      {editUser && (
        <div className="modal-bg" role="dialog" aria-modal="true" aria-label="Chỉnh sửa tài khoản" onClick={() => setEditUser(null)}>
          <div className="modal" style={{ maxWidth: 540 }} onClick={e => e.stopPropagation()}>
            <h3>Chỉnh sửa tài khoản #{editUser.userId} (Người #{editUser.personId})</h3>
            {euErr && (
              <div className="alert err" style={{ marginBottom: 10 }}>
                <div>{euErr}</div>
              </div>
            )}
            <form onSubmit={e => void saveEditUser(e)}>
              <div className="grid-2">
                <div className="fld">
                  <div className="lbl"><span>Họ và tên <span className="req">*</span></span></div>
                  <input type="text" value={euFullName} onChange={e => setEuFullName(e.target.value)} required />
                </div>
                <div className="fld">
                  <div className="lbl"><span>Số điện thoại</span></div>
                  <input type="text" value={euPhone} onChange={e => setEuPhone(e.target.value)} placeholder="10 chữ số" />
                </div>
                <div className="fld">
                  <div className="lbl"><span>Tên đăng nhập <span className="req">*</span></span></div>
                  <input type="text" value={euUsername} onChange={e => setEuUsername(e.target.value)} required />
                </div>
                <div className="fld">
                  <div className="lbl"><span>Vai trò <span className="req">*</span></span></div>
                  <select value={euRoleId} onChange={e => setEuRoleId(e.target.value)} required>
                    {roles.map(r => (
                      <option key={r.roleId} value={r.roleId}>{r.displayName}</option>
                    ))}
                  </select>
                </div>
                <div className="fld full">
                  <div className="lbl">
                    <span>Chi nhánh công tác {euHasStaff ? '(Nhân sự)' : '(Tùy chọn — gán mới nếu là nhân sự)'}</span>
                  </div>
                  <select value={euBranchId} onChange={e => setEuBranchId(e.target.value)}>
                    <option value="">— Không gán / Giữ nguyên —</option>
                    {branches.map(b => (
                      <option key={b.branchId} value={b.branchId}>{b.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="acts">
                <button type="button" className="btn sec sm" disabled={euBusy} onClick={() => setEditUser(null)}>
                  Hủy
                </button>
                <button type="submit" className="btn sm" disabled={euBusy}>
                  {euBusy ? 'Đang cập nhật…' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2.4 Create Staff Account 3-step Wizard */}
      {showWizard && (
        <div className="modal-bg" role="dialog" aria-modal="true" aria-label="Tạo tài khoản nhân viên" onClick={resetWizard}>
          <div className="modal" style={{ maxWidth: 580 }} onClick={e => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Tạo tài khoản nhân viên (3 bước: Người → Nhân sự → Tài khoản)</h3>

            <div
              className="row"
              style={{
                gap: 8,
                marginBottom: 12,
                padding: '8px 10px',
                background: 'var(--bg)',
                borderRadius: 10,
                border: '1px solid var(--line)',
                flexWrap: 'wrap',
              }}
            >
              <div className="row" style={{ gap: 6 }}>
                <b>1. Người{createdPersonId ? ` (#${createdPersonId})` : ''}</b>
                {stepBadge(1)}
              </div>
              <span className="muted">→</span>
              <div className="row" style={{ gap: 6 }}>
                <b>2. Nhân sự</b>
                {stepBadge(2)}
              </div>
              <span className="muted">→</span>
              <div className="row" style={{ gap: 6 }}>
                <b>3. Tài khoản</b>
                {stepBadge(3)}
              </div>
            </div>

            {wizardComplete ? (
              <div>
                <div className="alert ok" style={{ marginBottom: 12 }}>
                  <div>
                    Đã tạo tài khoản <b>{username}</b> thành công! Mật khẩu tạm 12 ký tự (chỉ hiển thị một lần):{' '}
                    <code>{sessionTempPw}</code>
                  </div>
                </div>
                <div className="acts">
                  <button
                    type="button"
                    className="btn sec sm"
                    onClick={() => {
                      void navigator.clipboard?.writeText(sessionTempPw);
                      pushToast('Đã sao chép mật khẩu tạm.', 'ok');
                    }}
                  >
                    Sao chép mật khẩu tạm
                  </button>
                  <button type="button" className="btn sm" onClick={resetWizard}>
                    Hoàn tất
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={e => void submitWizard(e)}>
                {wizardErr && (
                  <div className="alert err" style={{ marginBottom: 10 }}>
                    <div>{wizardErr}</div>
                  </div>
                )}
                <div className="grid-2">
                  <div className="fld">
                    <div className="lbl"><span>Họ và tên <span className="req">*</span></span></div>
                    <input
                      type="text"
                      value={fullName}
                      onChange={e => setFullName(e.target.value)}
                      disabled={createdPersonId !== null}
                      required
                    />
                  </div>
                  <div className="fld">
                    <div className="lbl"><span>Số điện thoại <span className="req">*</span></span></div>
                    <input
                      type="text"
                      value={phone}
                      onChange={e => setPhone(e.target.value)}
                      placeholder="10 chữ số"
                      disabled={createdPersonId !== null}
                      required
                    />
                  </div>
                  <div className="fld">
                    <div className="lbl"><span>Giới tính</span></div>
                    <select value={gender} onChange={e => setGender(e.target.value)} disabled={createdPersonId !== null}>
                      <option value="Nam">Nam</option>
                      <option value="Nu">Nữ</option>
                    </select>
                  </div>
                  <div className="fld">
                    <div className="lbl"><span>Ngày sinh</span></div>
                    <input type="date" value={dob} onChange={e => setDob(e.target.value)} disabled={createdPersonId !== null} />
                  </div>
                  <div className="fld">
                    <div className="lbl"><span>Chi nhánh công tác <span className="req">*</span></span></div>
                    <select
                      value={branchId}
                      onChange={e => setBranchId(e.target.value)}
                      disabled={createdStaffDone}
                      required
                    >
                      <option value="">— Chọn chi nhánh —</option>
                      {branches.map(b => (
                        <option key={b.branchId} value={b.branchId}>{b.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="fld">
                    <div className="lbl"><span>Vai trò <span className="req">*</span></span></div>
                    <select value={roleId} onChange={e => setRoleId(e.target.value)} required>
                      {roles.map(r => (
                        <option key={r.roleId} value={r.roleId}>{r.displayName}</option>
                      ))}
                    </select>
                  </div>
                  <div className="fld full">
                    <div className="lbl"><span>Tên đăng nhập <span className="req">*</span></span></div>
                    <input type="text" value={username} onChange={e => setUsername(e.target.value)} required />
                    <div className="hint">Mật khẩu tạm mạnh (12 ký tự) được sinh cố định cho phiên tạo này và chỉ hiển thị sau khi hoàn tất.</div>
                  </div>
                </div>
                <div className="acts">
                  <button type="button" className="btn sec sm" onClick={resetWizard}>Hủy</button>
                  <button type="submit" className="btn sm" disabled={wizardBusy}>
                    {wizardBusy
                      ? 'Đang xử lý…'
                      : failedStep
                        ? `Thử lại từ bước ${failedStep}`
                        : createdPersonId
                          ? 'Tiếp tục tạo tài khoản'
                          : 'Tạo tài khoản'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Add Existing Person as Staff Modal (A5) */}
      {showAddStaff && (
        <div className="modal-bg" role="dialog" aria-modal="true" aria-label="Gán người làm nhân sự" onClick={() => setShowAddStaff(false)}>
          <div className="modal" style={{ maxWidth: 520 }} onClick={e => e.stopPropagation()}>
            <h3>Gán Hồ sơ Người có sẵn làm Nhân sự (A5)</h3>
            <div className="row" style={{ gap: 6, marginBottom: 10 }}>
              <input
                type="text"
                className="search"
                style={{ flex: 1 }}
                value={asPersonSearch}
                onChange={e => setAsPersonSearch(e.target.value)}
                placeholder="Tìm người theo tên hoặc SĐT…"
              />
              <button type="button" className="btn sec sm" onClick={() => void searchAddStaffCandidates(asPersonSearch)}>
                Tìm
              </button>
            </div>
            <form onSubmit={e => void submitAddStaff(e)}>
              <div className="fld" style={{ marginBottom: 10 }}>
                <div className="lbl"><span>Chọn Hồ sơ Người <span className="req">*</span></span></div>
                <select value={asPersonId} onChange={e => setAsPersonId(e.target.value)} required>
                  <option value="">— Chọn một người —</option>
                  {asCandidates.map(c => {
                    const alreadyStaff = staffByPersonId.has(c.personId);
                    return (
                      <option key={c.personId} value={c.personId} disabled={alreadyStaff}>
                        #{c.personId} — {c.fullName} ({c.phoneNumber}){alreadyStaff ? ' [Đã là nhân sự]' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="fld" style={{ marginBottom: 10 }}>
                <div className="lbl"><span>Chi nhánh công tác <span className="req">*</span></span></div>
                <select value={asBranchId} onChange={e => setAsBranchId(e.target.value)} required>
                  <option value="">— Chọn chi nhánh —</option>
                  {branches.map(b => (
                    <option key={b.branchId} value={b.branchId}>{b.name}</option>
                  ))}
                </select>
              </div>
              <div className="acts">
                <button type="button" className="btn sec sm" onClick={() => setShowAddStaff(false)}>Hủy</button>
                <button type="submit" className="btn sm" disabled={asBusy}>
                  {asBusy ? 'Đang lưu…' : 'Gán làm nhân sự'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Staff Branch Modal (A5) */}
      {editStaff && (
        <div className="modal-bg" role="dialog" aria-modal="true" aria-label="Đổi chi nhánh nhân sự" onClick={() => setEditStaff(null)}>
          <div className="modal" style={{ maxWidth: 440 }} onClick={e => e.stopPropagation()}>
            <h3>Đổi chi nhánh cho {editStaff.fullName} (#{editStaff.personId})</h3>
            <form
              onSubmit={e => {
                e.preventDefault();
                if (!esBranchId) return;
                setConfirmStaffBranch(true);
              }}
            >
              <div className="fld" style={{ marginBottom: 10 }}>
                <div className="lbl"><span>Chi nhánh công tác mới <span className="req">*</span></span></div>
                <select value={esBranchId} onChange={e => setEsBranchId(e.target.value)} required>
                  <option value="">— Chọn chi nhánh —</option>
                  {branches.map(b => (
                    <option key={b.branchId} value={b.branchId}>{b.name}</option>
                  ))}
                </select>
              </div>
              <div className="acts">
                <button type="button" className="btn sec sm" onClick={() => setEditStaff(null)}>Hủy</button>
                <button type="submit" className="btn sm" disabled={!esBranchId}>Tiếp tục</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        visible={confirmStaffBranch && editStaff !== null}
        summary={`Chuyển chi nhánh cho nhân sự "${editStaff?.fullName ?? ''}"?`}
        detail={`Nhân sự #${editStaff?.personId ?? ''} sẽ được chuyển sang chi nhánh "${branchNameById.get(Number(esBranchId)) ?? `#${esBranchId}`}".`}
        confirmLabel="Xác nhận chuyển"
        busy={esBusy}
        onCancel={() => setConfirmStaffBranch(false)}
        onConfirm={() => void submitEditStaffBranch()}
      />
    </div>
  );
}
