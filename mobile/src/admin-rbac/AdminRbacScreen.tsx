import { FocusedInput } from '../ui/FocusedInput';
import { formatVietnameseDateTime } from '../ui/vietnameseDate';
import { knownRole, roles } from '../auth/contracts';
import { colors } from '../ui/theme';
import { useScreenPanel } from '../ui/screenNavigation';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { selectBranchClean } from '../topology/contracts';
import type { TopologySelection } from '../topology/contracts';
import { allowedOccupations, canAccessAdminRbac } from './contracts';
import type { AdminUser, PermissionItem, RoleTreeNode } from './contracts';
import type { AdminRbacFeature } from './state';

type AdminTab = 'catalog' | 'users' | 'wizard' | 'rbac';
type SubProfileKind = 'patient' | 'staff';

const fallbackRoles = [
  { roleId: '1', roleName: 'admin', description: 'Quản trị viên' },
  { roleId: '2', roleName: 'bac_si', description: 'Bác sĩ' },
  { roleId: '3', roleName: 'dieu_duong', description: 'Điều dưỡng' },
  { roleId: '4', roleName: 'benh_nhan', description: 'Bệnh nhân' },
];

const occupationLabels: Record<typeof allowedOccupations[number], string> = {
  'Cong nhan': 'Công nhân',
  'Nong dan': 'Nông dân',
  'Hoc sinh - Sinh vien': 'Học sinh - Sinh viên',
  'Can bo cong chuc': 'Cán bộ công chức',
  Khac: 'Khác',
};

function roleLabel({ roleName, description }: { roleName: string; description?: string }) {
  return knownRole(roleName) ? roles[roleName] : description?.trim() || roleName;
}

function renderRoleTree(
  nodes: readonly RoleTreeNode[],
  selectedRoleId: string,
  onSelect: (roleId: string) => void,
  depth = 0,
): ReactNode {
  return nodes.map((node) => (
    <View key={node.role.roleId} style={{ marginLeft: depth * 14, gap: 6 }}>
      <Pressable
        accessibilityRole="button"
        onPress={() => onSelect(node.role.roleId)}
        style={[styles.chip, selectedRoleId === node.role.roleId && styles.chipSelected]}
      >
        <Text style={styles.chipText}>
          {`${depth > 0 ? '↳ ' : ''}${roleLabel(node.role)} (#${node.role.roleId})`}
        </Text>
      </Pressable>
      {node.children.length > 0 && renderRoleTree(node.children, selectedRoleId, onSelect, depth + 1)}
    </View>
  ));
}

export function AdminRbacScreen({
  feature,
  Action,
  Feedback,
}: {
  feature: AdminRbacFeature;
  Action: ComponentType<{ label: string; onPress: () => void; secondary?: boolean; pending?: boolean; disabled?: boolean }>;
  Feedback: ComponentType<{ children: ReactNode; error?: boolean }>;
}) {
  const state = useSyncExternalStore(feature.subscribe, feature.getSnapshot);
  const isAdmin = canAccessAdminRbac(state.role);
  const busy = Boolean(state.busyAction);
  const loading = state.restoring || state.loadingUsers || state.loadingRoles ||
    state.loadingPermissions || state.loadingRolePermissions;

  const [tab, setTab] = useState<AdminTab>('users');

  // Edit user form
  const [editingUserId, setEditingUserId] = useState<string | undefined>();
  const [editUsername, setEditUsername] = useState('');
  const [editFullName, setEditFullName] = useState('');
  const [editRoleId, setEditRoleId] = useState('4');
  const [editIsActive, setEditIsActive] = useState<'1' | '0'>('1');

  // Wizard Step 1: Person
  const [personFullName, setPersonFullName] = useState('');
  const [personPhone, setPersonPhone] = useState('');
  const [personDob, setPersonDob] = useState('');
  const [personGender, setPersonGender] = useState<'Nam' | 'Nu' | ''>('');

  // Wizard Step 2: User Account
  const [userRoleId, setUserRoleId] = useState('4');
  const [userUsername, setUserUsername] = useState('');
  const [userPassword, setUserPassword] = useState('');

  // Wizard Step 3: Patient / Staff
  const [subKind, setSubKind] = useState<SubProfileKind>('patient');
  const [patientHisCode, setPatientHisCode] = useState('');
  const [patientOccupation, setPatientOccupation] = useState('Khac');
  const [staffBranchId, setStaffBranchId] = useState('');

  // Wizard Step 4: Assign
  const [assignSelection, setAssignSelection] = useState<TopologySelection>({});
  const [transferUserId, setTransferUserId] = useState<string>();
  const closeTransfer = () => {
    setTransferUserId(undefined);
    setAssignSelection({});
    setTab('users');
  };
  useScreenPanel({
    busy,
    id: transferUserId ? `transfer/${transferUserId}` : undefined,
    detail: Boolean(transferUserId),
    back: transferUserId ? closeTransfer : undefined,
  });

  // RBAC forms
  const [roleName, setRoleName] = useState('');
  const [roleDesc, setRoleDesc] = useState('');
  const [parentRoleId, setParentRoleId] = useState('');
  const [editingPermId, setEditingPermId] = useState<string | undefined>();
  const [permName, setPermName] = useState('');
  const [permDesc, setPermDesc] = useState('');
  const [permGroup, setPermGroup] = useState('');
  const [manualPermissionIds, setManualPermissionIds] = useState('');
  const [permissionDraft, setPermissionDraft] = useState<{ roleId: string; ids: string[] }>();

  if (!isAdmin) {
    return (
      <>
        <Text accessibilityRole="header" style={styles.title}>Tài khoản và phân quyền</Text>
        <Feedback error>Bạn không có quyền truy cập khu vực quản trị.</Feedback>
      </>
    );
  }

  const users = state.usersPage?.content ?? [];
  const activeBranches = state.branches.filter((b) => b.status);
  const filteredDepts = state.departments.filter((d) => d.branchId === assignSelection.branchId);
  const filteredRooms = state.rooms.filter((r) =>
    r.branchId === assignSelection.branchId && r.departmentId === assignSelection.departmentId,
  );
  const assigneeId = transferUserId ?? state.onboarding.createdUser?.userId;
  const roleChoices = state.roles && state.roles.length > 0 ? state.roles : fallbackRoles;
  const fetchedAt = state.usersFetchedAt ?? state.rolePermissionsFetchedAt;
  const selectedPermIds = permissionDraft?.roleId === state.selectedRoleId
    ? permissionDraft.ids
    : (state.rolePermissions ?? []).map(({ permissionId }) => permissionId);

  function startEditUser(user: AdminUser) {
    setEditingUserId(user.userId);
    setEditUsername(user.username ?? '');
    setEditFullName(user.fullName);
    setEditRoleId(user.roleId);
    setEditIsActive(user.isActive ? '1' : '0');
  }

  function startEditPermission(perm: PermissionItem) {
    setEditingPermId(perm.permissionId);
    setPermName(perm.permissionName);
    setPermDesc(perm.description);
    setPermGroup(perm.groupName ?? '');
  }

  function togglePermId(id: string) {
    setPermissionDraft({
      roleId: state.selectedRoleId,
      ids: selectedPermIds.includes(id) ? selectedPermIds.filter((item) => item !== id) : [...selectedPermIds, id],
    });
  }

  async function submitSetRolePermissions() {
    const ids = state.permissionsUnsupported
      ? manualPermissionIds.split(',').map((s) => s.trim()).filter(Boolean)
      : selectedPermIds;
    const result = await feature.setRolePermissions(state.selectedRoleId, ids);
    if (result.ok) setPermissionDraft(undefined);
  }

  return (
    <>
      <Text accessibilityRole="header" style={styles.title}>Tài khoản và phân quyền</Text>

      {!state.online && (
        <Feedback>
          {fetchedAt
            ? 'Đang xem bản đã lưu. Cần kết nối mạng để thay đổi quyền hoặc điều chuyển nhân sự.'
            : 'Bạn đang ngoại tuyến · Chưa có dữ liệu trên thiết bị.'}
        </Feedback>
      )}
      {fetchedAt && <Feedback>{`Tải lúc ${formatVietnameseDateTime(fetchedAt)}`}</Feedback>}
      {state.storageIssue && <Feedback error>Không thể đọc hoặc cập nhật bản lưu trên thiết bị.</Feedback>}
      {loading && <ActivityIndicator accessibilityLabel="Đang tải dữ liệu quản trị" color={colors.accent} />}
      {state.error && <Feedback error>{state.error}</Feedback>}
      {state.notice && <Feedback>{state.notice}</Feedback>}

      {state.pendingMutation && (
        <View style={styles.card}>
          <Text style={styles.heading}>Chưa xác nhận thay đổi gần nhất</Text>
          <Feedback error>Kiểm tra xem thay đổi đã được lưu trước khi gửi lại.</Feedback>
          <Action
            label="Kiểm tra thay đổi"
            onPress={() => void feature.reconcilePending()}
            disabled={!state.online || loading || busy}
          />
        </View>
      )}

      {/* Main tabs */}
      {!transferUserId && <View style={styles.metaRow}>
        <Pressable accessibilityRole="tab" accessibilityState={{ selected: tab === 'users' }}
          onPress={() => setTab('users')} style={[styles.chip, tab === 'users' && styles.chipSelected]}>
          <Text style={styles.chipText}>Người dùng</Text>
        </Pressable>
        {state.source === 'remote' && <Pressable accessibilityRole="tab" accessibilityState={{ selected: tab === 'catalog' }}
          onPress={() => setTab('catalog')} style={[styles.chip, tab === 'catalog' && styles.chipSelected]}>
          <Text style={styles.chipText}>Tra cứu hồ sơ</Text>
        </Pressable>}
        <Pressable accessibilityRole="tab" accessibilityState={{ selected: tab === 'wizard' }}
          onPress={() => setTab('wizard')} style={[styles.chip, tab === 'wizard' && styles.chipSelected]}>
          <Text style={styles.chipText}>Tạo tài khoản</Text>
        </Pressable>
        <Pressable accessibilityRole="tab" accessibilityState={{ selected: tab === 'rbac' }}
          onPress={() => setTab('rbac')} style={[styles.chip, tab === 'rbac' && styles.chipSelected]}>
          <Text style={styles.chipText}>Vai trò & Quyền</Text>
        </Pressable>
      </View>}

      {tab === 'catalog' && state.source === 'remote' && <CatalogPanel feature={feature} Action={Action} Feedback={Feedback} />}

      {/* TAB 1: USERS */}
      {tab === 'users' && (
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.heading}>Danh sách tài khoản</Text>
          <Text style={styles.muted}>
            {state.usersPage
              ? `Trang ${state.usersPage.page}/${Math.max(state.usersPage.totalPages, 1)} · Tổng ${state.usersPage.totalElements} tài khoản`
              : 'Chưa tải trang'}
          </Text>
          <View style={styles.rowActions}>
            <Action
              label="Trang trước"
              secondary
              disabled={busy || loading || state.page <= 1}
              onPress={() => void feature.loadUsers(state.page - 1, state.limit)}
            />
            <Action
              label="Trang sau"
              secondary
              disabled={busy || loading || (state.usersPage ? state.page >= state.usersPage.totalPages : false)}
              onPress={() => void feature.loadUsers(state.page + 1, state.limit)}
            />
          </View>

          {users.length === 0 && !loading ? (
            <Feedback>Chưa có dữ liệu</Feedback>
          ) : (
            <View style={styles.list}>
              {users.map((user) => (
                <View key={user.userId} style={styles.itemCard}>
                  <Text style={styles.itemTitle}>{`${user.fullName} (#${user.userId})`}</Text>
                  <Text style={styles.muted}>
                    {`Số điện thoại: ${user.phone} · Vai trò: ${roleChoices.find((role) => role.roleId === user.roleId)?.description || user.roleId} · ${user.isActive ? 'Hoạt động' : 'Tạm khóa'}`}
                  </Text>
                  <View style={styles.rowActions}>
                    <Action label="Chi tiết" secondary disabled={busy} onPress={() => void feature.inspectUser(user.userId)} />
                    <Action label="Sửa" secondary disabled={busy} onPress={() => startEditUser(user)} />
                    {user.isActive && (state.source === 'mock'
                      ? user.roleId !== roleChoices.find(({ roleName }) => roleName === 'benh_nhan')?.roleId
                      : user.personId && roleChoices.some(({ roleId, roleName }) =>
                        roleId === user.roleId && (roleName === 'bac_si' || roleName === 'dieu_duong'))) && (
                      <Action label={state.source === 'remote' ? 'Đổi chi nhánh' : 'Điều chuyển'} secondary disabled={busy || !state.online} onPress={() => {
                        setTransferUserId(user.userId);
                        setAssignSelection({});
                        setTab('wizard');
                      }} />
                    )}
                    <Action
                      label="Xóa"
                      secondary
                      disabled={busy || !state.online}
                      pending={state.busyAction === 'delete-user'}
                      onPress={() => Alert.alert('Xóa tài khoản', user.fullName, [
                        { text: 'Hủy', style: 'cancel' },
                        { text: 'Xóa', style: 'destructive', onPress: () => void feature.deleteUser(user.userId) },
                      ])}
                    />
                  </View>
                </View>
              ))}
            </View>
          )}

          {state.selectedUser && (
            <View style={styles.itemCard}>
              <Text style={styles.label}>{`Chi tiết tài khoản #${state.selectedUser.userId}`}</Text>
              <Text style={styles.value}>{`Họ tên: ${state.selectedUser.fullName}`}</Text>
              <Text style={styles.value}>{`Tài khoản: ${state.selectedUser.phone}`}</Text>
              <Text style={styles.value}>{`Vai trò: #${state.selectedUser.roleId}`}</Text>
              <Text style={styles.value}>{`Trạng thái: ${state.selectedUser.isActive ? 'Đang hoạt động' : 'Ngừng hoạt động'}`}</Text>
            </View>
          )}

          {editingUserId && (
            <View style={styles.form}>
              <Text style={styles.label}>{`Sửa tài khoản #${editingUserId}`}</Text>
              {state.source === 'remote' && <FocusedInput
                accessibilityLabel="Tên đăng nhập" placeholder="Tên đăng nhập" autoCapitalize="none"
                editable={!busy} value={editUsername} onChangeText={setEditUsername} maxLength={100}
                style={[styles.input, state.fieldErrors.username && styles.invalid]} />}
              {state.source === 'mock' && <FocusedInput
                accessibilityLabel="Họ tên tài khoản"
                placeholder="Họ tên"
                editable={!busy}
                value={editFullName}
                onChangeText={setEditFullName}
                style={[styles.input, state.fieldErrors.fullName && styles.invalid]}
              /> }
              <FocusedInput
                accessibilityLabel="Mã vai trò"
                placeholder="Mã vai trò"
                keyboardType="number-pad"
                editable={!busy}
                value={editRoleId}
                onChangeText={setEditRoleId}
                style={[styles.input, state.fieldErrors.roleId && styles.invalid]}
              />
              <Pressable
                accessibilityRole="button"
                onPress={() => setEditIsActive((prev) => (prev === '1' ? '0' : '1'))}
                style={[styles.chip, editIsActive === '1' && styles.chipSelected]}
              >
                <Text style={styles.chipText}>{`is_active: ${editIsActive === '1' ? '1 (Hoạt động)' : '0 (Khóa)'}`}</Text>
              </Pressable>
              <Action
                label="Lưu tài khoản"
                pending={state.busyAction === 'edit-user'}
                disabled={busy || !state.online}
                onPress={async () => {
                  const res = await feature.editUser(editingUserId, {
                    ...(state.source === 'mock' ? { fullName: editFullName } : { username: editUsername }),
                    roleId: editRoleId,
                    isActive: editIsActive,
                  });
                  if (res.ok) setEditingUserId(undefined);
                }}
              />
              <Action label="Hủy sửa" secondary disabled={busy} onPress={() => setEditingUserId(undefined)} />
            </View>
          )}
        </View>
      )}

      {/* TAB 2: SEQUENTIAL 5-STEP WIZARD */}
      {tab === 'wizard' && (
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.heading}>
            {transferUserId
              ? `Điều chuyển · ${users.find((user) => user.userId === transferUserId)?.fullName ?? `Tài khoản #${transferUserId}`}`
              : 'Tạo tài khoản mới'}
          </Text>
          {!transferUserId && <>
          <Text style={styles.muted}>
            {`Mã hồ sơ cá nhân: ${state.onboarding.person?.personId ?? 'Chưa tạo'} · Mã tài khoản: ${state.onboarding.createdUser?.userId ?? 'Chưa tạo'}`}
          </Text>

          {/* Step 1: Person */}
          <View style={styles.form}>
            <Text style={styles.label}>Bước 1 · Tạo hồ sơ cá nhân</Text>
            <FocusedInput
              accessibilityLabel="Họ tên người"
              placeholder="Họ tên *"
              editable={!busy && !state.onboarding.person}
              value={personFullName}
              onChangeText={setPersonFullName}
              style={[styles.input, state.fieldErrors.fullName && styles.invalid]}
            />
            {state.fieldErrors.fullName && <Feedback error>{state.fieldErrors.fullName}</Feedback>}
            <FocusedInput
              accessibilityLabel="Số điện thoại người"
              placeholder="Số điện thoại 10 chữ số *"
              keyboardType="phone-pad"
              editable={!busy && !state.onboarding.person}
              value={personPhone}
              onChangeText={setPersonPhone}
              style={[styles.input, state.fieldErrors.phoneNumber && styles.invalid]}
            />
            {state.fieldErrors.phoneNumber && <Feedback error>{state.fieldErrors.phoneNumber}</Feedback>}
            <FocusedInput
              accessibilityLabel="Ngày sinh"
              placeholder="Ngày sinh DD/MM/YYYY (tùy chọn)"
              calendarDate
              editable={!busy && !state.onboarding.person}
              value={personDob}
              onChangeText={setPersonDob}
              style={[styles.input, state.fieldErrors.dateOfBirth && styles.invalid]}
            />
            <View style={styles.metaRow}>
              {(['Nam', 'Nu'] as const).map((g) => (
                <Pressable
                  key={g}
                  disabled={Boolean(state.onboarding.person)}
                  onPress={() => setPersonGender(g)}
                  style={[styles.chip, personGender === g && styles.chipSelected]}
                >
                  <Text style={styles.chipText}>{g === 'Nu' ? 'Nữ' : g}</Text>
                </Pressable>
              ))}
            </View>
            <Action
              label={state.onboarding.person ? `Đã tạo người #${state.onboarding.person.personId}` : '1. Tạo người'}
              secondary={!personFullName.trim() || !/^\d{10}$/.test(personPhone.trim())}
              pending={state.busyAction === 'create-person'}
              disabled={busy || !state.online || Boolean(state.onboarding.person)}
              onPress={() => void feature.createPerson({
                fullName: personFullName,
                phoneNumber: personPhone,
                dateOfBirth: personDob,
                gender: personGender || undefined,
              })}
            />
          </View>

          {/* Step 2: User Account (keeps person_id on retry) */}
          <View style={styles.form}>
            <Text style={styles.label}>Bước 2 · Tạo tài khoản</Text>
            <Text style={styles.muted}>
              {state.onboarding.person ? `Dùng hồ sơ cá nhân #${state.onboarding.person.personId}` : 'Tạo hồ sơ cá nhân ở bước 1 trước.'}
            </Text>
            <View style={styles.metaRow}>
              {roleChoices.map((r) => (
                <Pressable
                  key={r.roleId}
                  onPress={() => setUserRoleId(r.roleId)}
                  style={[styles.chip, userRoleId === r.roleId && styles.chipSelected]}
                >
                  <Text style={styles.chipText}>{`${roleLabel(r)} (#${r.roleId})`}</Text>
                </Pressable>
              ))}
            </View>
            <FocusedInput
              accessibilityLabel="Tên đăng nhập"
              placeholder="Tên đăng nhập *"
              autoCapitalize="none"
              editable={!busy}
              value={userUsername}
              onChangeText={setUserUsername}
              style={[styles.input, state.fieldErrors.username && styles.invalid]}
            />
            <FocusedInput
              accessibilityLabel="Mật khẩu tài khoản mới"
              placeholder="Mật khẩu *"
              secureTextEntry
              editable={!busy}
              value={userPassword}
              onChangeText={setUserPassword}
              style={[styles.input, state.fieldErrors.password && styles.invalid]}
            />
            <Action
              label={state.onboarding.createdUser ? `Đã tạo tài khoản #${state.onboarding.createdUser.userId}` : '2. Tạo tài khoản'}
              secondary={!userUsername.trim() || !userPassword.trim()}
              pending={state.busyAction === 'create-user'}
              disabled={busy || !state.online || !state.onboarding.person || Boolean(state.onboarding.createdUser)}
              onPress={() => void feature.createUser({
                personId: state.onboarding.person?.personId ?? '',
                roleId: userRoleId,
                username: userUsername,
                password: userPassword,
              })}
            />
          </View>

          {/* Step 3: Patient or Staff */}
          <View style={styles.form}>
            <Text style={styles.label}>Bước 3 · Tạo hồ sơ bệnh nhân hoặc nhân viên</Text>
            <View style={styles.metaRow}>
              <Pressable onPress={() => setSubKind('patient')} style={[styles.chip, subKind === 'patient' && styles.chipSelected]}>
                <Text style={styles.chipText}>Bệnh nhân</Text>
              </Pressable>
              <Pressable onPress={() => setSubKind('staff')} style={[styles.chip, subKind === 'staff' && styles.chipSelected]}>
                <Text style={styles.chipText}>Nhân viên</Text>
              </Pressable>
            </View>
            {subKind === 'patient' ? (
              <>
                {state.source === 'mock' && <FocusedInput
                  accessibilityLabel="Mã HIS"
                  placeholder="Mã HIS (tùy chọn)"
                  editable={!busy}
                  value={patientHisCode}
                  onChangeText={setPatientHisCode}
                  style={styles.input}
                />}
                <View style={styles.metaRow}>
                  {allowedOccupations.map((occ) => (
                    <Pressable
                      key={occ}
                      onPress={() => setPatientOccupation(occ)}
                      style={[styles.chip, patientOccupation === occ && styles.chipSelected]}
                    >
                      <Text style={styles.chipText}>{occupationLabels[occ]}</Text>
                    </Pressable>
                  ))}
                </View>
                <Action
                  label="3. Tạo hồ sơ bệnh nhân"
                  pending={state.busyAction === 'create-patient'}
                  disabled={busy || !state.online}
                  onPress={() => void feature.createPatient({
                    personId: state.onboarding.person?.personId ?? '',
                    hisCode: patientHisCode,
                    occupation: patientOccupation,
                  })}
                />
              </>
            ) : (
              <>
                <Text style={styles.muted}>Chọn chi nhánh đang hoạt động</Text>
                <View style={styles.metaRow}>
                  {activeBranches.map((b) => (
                    <Pressable
                      key={b.branchId}
                      onPress={() => setStaffBranchId(b.branchId)}
                      style={[styles.chip, staffBranchId === b.branchId && styles.chipSelected]}
                    >
                      <Text style={styles.chipText}>{`${b.name} (#${b.branchId})`}</Text>
                    </Pressable>
                  ))}
                </View>
                <Action
                  label="3. Tạo hồ sơ nhân viên"
                  pending={state.busyAction === 'create-staff'}
                  disabled={busy || !state.online}
                  onPress={() => void feature.createStaff({
                    personId: state.onboarding.person?.personId ?? '',
                    branchId: staffBranchId,
                  })}
                />
              </>
            )}
          </View>
          </>}

          {state.source === 'remote' && transferUserId && (
            <View style={styles.form}>
              <Text style={styles.label}>Chi nhánh mới</Text>
              <View style={styles.metaRow}>
                {activeBranches.map(branch => (
                  <Pressable key={branch.branchId}
                    accessibilityRole="button"
                    accessibilityState={{ selected: assignSelection.branchId === branch.branchId }}
                    disabled={busy}
                    onPress={() => setAssignSelection({ branchId: branch.branchId })}
                    style={[styles.chip, assignSelection.branchId === branch.branchId && styles.chipSelected]}>
                    <Text style={styles.chipText}>{branch.name}</Text>
                  </Pressable>
                ))}
              </View>
              <Action
                label="Lưu chi nhánh"
                pending={state.busyAction === 'update-staff-branch'}
                disabled={busy || !state.online || !assignSelection.branchId}
                onPress={() => void feature.updateStaffBranch(transferUserId, assignSelection.branchId ?? '')}
              />
            </View>
          )}

          {/* Step 4: Assign */}
          {state.source === 'mock' && <View style={styles.form}>
            <Text style={styles.label}>{transferUserId ? 'Chọn nơi công tác mới' : 'Bước 4 · Phân công nơi công tác'}</Text>
            <Text style={styles.muted}>Chọn lần lượt chi nhánh, khoa và phòng khám.</Text>
            <Text style={styles.label}>Chi nhánh</Text>
            <View style={styles.metaRow}>
              {activeBranches.map((b) => (
                <Pressable
                  key={b.branchId}
                  accessibilityRole="button"
                  accessibilityState={{ selected: assignSelection.branchId === b.branchId }}
                  onPress={() => {
                    setAssignSelection((prev) => selectBranchClean(prev, b.branchId));
                    void feature.loadTopologyForBranch(b.branchId);
                  }}
                  style={[styles.chip, assignSelection.branchId === b.branchId && styles.chipSelected]}
                >
                  <Text style={styles.chipText}>{b.name}</Text>
                </Pressable>
              ))}
            </View>
            {state.loadingTopology && <Feedback>Đang tải danh sách nơi công tác…</Feedback>}
            {assignSelection.branchId && (
              <View style={styles.list}>
                <Text style={styles.label}>Khoa</Text>
                {!state.loadingTopology && !filteredDepts.length && <Feedback>Chi nhánh này chưa có khoa.</Feedback>}
                <View style={styles.metaRow}>
                  {filteredDepts.map((d) => (
                    <Pressable
                      key={d.departmentId}
                      accessibilityRole="button"
                      accessibilityState={{ selected: assignSelection.departmentId === d.departmentId }}
                      onPress={() => setAssignSelection((prev) => ({ branchId: prev.branchId, departmentId: d.departmentId }))}
                      style={[styles.chip, assignSelection.departmentId === d.departmentId && styles.chipSelected]}
                    >
                      <Text style={styles.chipText}>{d.name}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}
            {assignSelection.departmentId && (
              <View style={styles.list}>
                <Text style={styles.label}>Phòng khám</Text>
                {!state.loadingTopology && !filteredRooms.length && <Feedback>Khoa này chưa có phòng khám.</Feedback>}
                <View style={styles.metaRow}>
                  {filteredRooms.map((r) => (
                    <Pressable
                      key={r.roomId}
                      accessibilityRole="button"
                      accessibilityState={{ selected: assignSelection.roomId === r.roomId }}
                      onPress={() => setAssignSelection((prev) => ({ ...prev, roomId: r.roomId }))}
                      style={[styles.chip, assignSelection.roomId === r.roomId && styles.chipSelected]}
                    >
                      <Text style={styles.chipText}>{r.name}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}
            <Action
              label={transferUserId ? 'Lưu điều chuyển' : '4. Phân công nhân sự'}
              pending={state.busyAction === 'assign-user'}
              disabled={busy || !state.online || !assigneeId || !assignSelection.branchId ||
                !assignSelection.departmentId || !assignSelection.roomId}
              onPress={() => void feature.assignUser({
                userId: assigneeId ?? '',
                branchId: assignSelection.branchId ?? '',
                departmentId: assignSelection.departmentId ?? '',
                roomId: assignSelection.roomId ?? '',
              })}
            />
          </View>}

          {transferUserId ? <Action label="Quay về danh sách tài khoản" secondary disabled={busy} onPress={closeTransfer} />
            : <Action label="Bắt đầu tạo người mới" secondary disabled={busy} onPress={() => {
            setAssignSelection({});
            feature.resetOnboarding();
          }} />}
        </View>
      )}

      {/* TAB 3: RBAC ROLES & PERMISSIONS */}
      {tab === 'rbac' && (
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.heading}>Phân quyền theo vai trò</Text>

          {state.rolesUnsupported ? (
            <>
              <Feedback>Danh sách vai trò động chưa có trên máy chủ; chọn vai trò mặc định để đọc/gán quyền:</Feedback>
              <View style={styles.metaRow}>
                {fallbackRoles.map((r) => (
                  <Pressable
                    key={r.roleId}
                    onPress={() => void feature.selectRole(r.roleId)}
                    style={[styles.chip, state.selectedRoleId === r.roleId && styles.chipSelected]}
                  >
                    <Text style={styles.chipText}>{`${roleLabel(r)} (#${r.roleId})`}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : (
            <View style={styles.list}>
              <Text style={styles.label}>Phân cấp vai trò</Text>
              {state.roleTree.length === 0 ? (
                <Feedback>Chưa có dữ liệu</Feedback>
              ) : (
                renderRoleTree(state.roleTree, state.selectedRoleId, (id) => void feature.selectRole(id))
              )}
            </View>
          )}

          {/* Current role permissions */}
          <View style={styles.list}>
            <Text style={styles.label}>{`Quyền hiện tại của vai trò #${state.selectedRoleId}`}</Text>
            {(state.rolePermissions ?? []).length === 0 && !loading ? (
              <Feedback>Chưa có dữ liệu</Feedback>
            ) : (
              (state.rolePermissions ?? []).map((perm) => (
                <View key={perm.permissionId} style={styles.itemCard}>
                  <Text style={styles.itemTitle}>{`${perm.permissionName} (#${perm.permissionId})`}</Text>
                  {Boolean(perm.description) && <Text style={styles.muted}>{perm.description}</Text>}
                  <Action
                    label="Thu hồi quyền này"
                    secondary
                    pending={state.busyAction === 'delete-role-permission'}
                    disabled={busy || !state.online}
                    onPress={() => void feature.deleteRolePermission(state.selectedRoleId, perm.permissionId)}
                  />
                </View>
              ))
            )}
          </View>

          {/* Replace entire permission set */}
          <View style={styles.form}>
            <Text style={styles.label}>Chỉnh quyền của vai trò</Text>
            <Text style={styles.muted}>Khi lưu, danh sách đã chọn sẽ thay thế toàn bộ quyền hiện tại.</Text>
            {state.permissions ? (
              <View style={styles.metaRow}>
                {state.permissions.map((perm) => (
                  <Pressable
                    key={perm.permissionId}
                    disabled={busy || state.loadingRolePermissions || !state.rolePermissions}
                    onPress={() => togglePermId(perm.permissionId)}
                    style={[styles.chip, selectedPermIds.includes(perm.permissionId) && styles.chipSelected]}
                  >
                    <Text style={styles.chipText}>{`${perm.permissionName} (#${perm.permissionId})`}</Text>
                  </Pressable>
                ))}
              </View>
            ) : state.permissionsUnsupported ? (
              <FocusedInput
                accessibilityLabel="Danh sách mã quyền"
                placeholder="Nhập mã quyền cách nhau dấu phẩy, vd: 1,2"
                editable={!busy}
                value={manualPermissionIds}
                onChangeText={setManualPermissionIds}
                style={[styles.input, state.fieldErrors.permissionIds && styles.invalid]}
              />
            ) : null}
            <Action
              label="Lưu danh sách quyền"
              pending={state.busyAction === 'set-role-permissions'}
              disabled={busy || !state.online || state.loadingRolePermissions || !state.rolePermissions ||
                (!state.permissions && !state.permissionsUnsupported)}
              onPress={() => void submitSetRolePermissions()}
            />
          </View>

          {/* Create Role */}
          <View style={styles.form}>
            <Text style={styles.label}>Tạo vai trò mới</Text>
            <FocusedInput
              accessibilityLabel="Tên vai trò"
              placeholder="Tên vai trò *"
              editable={!busy}
              value={roleName}
              onChangeText={setRoleName}
              style={styles.input}
            />
            <FocusedInput
              accessibilityLabel="Mô tả vai trò"
              placeholder="Mô tả"
              editable={!busy}
              value={roleDesc}
              onChangeText={setRoleDesc}
              style={styles.input}
            />
            {state.source === 'mock' && <FocusedInput
              accessibilityLabel="Mã vai trò cha"
              placeholder="Mã vai trò cha (không bắt buộc)"
              keyboardType="number-pad"
              editable={!busy}
              value={parentRoleId}
              onChangeText={setParentRoleId}
              style={styles.input}
            /> }
            <Action
              label="Tạo vai trò"
              pending={state.busyAction === 'create-role'}
              disabled={busy || !state.online}
              onPress={async () => {
                const res = await feature.createRole({ roleName, description: roleDesc, parentRoleId });
                if (res.ok) { setRoleName(''); setRoleDesc(''); setParentRoleId(''); }
              }}
            />
          </View>

          {/* Permissions CRUD */}
          <View style={styles.form}>
            <Text style={styles.label}>
              {editingPermId ? `Sửa quyền #${editingPermId}` : 'Quản lý quyền'}
            </Text>
            {state.permissions && state.permissions.map((p) => (
              <View key={p.permissionId} style={styles.itemCard}>
                <Text style={styles.itemTitle}>{`${p.permissionName} (#${p.permissionId})`}</Text>
                <View style={styles.rowActions}>
                  <Action label="Sửa" secondary disabled={busy} onPress={() => startEditPermission(p)} />
                  {state.source === 'mock' && <Action
                    label="Xóa"
                    secondary
                    disabled={busy || !state.online}
                    pending={state.busyAction === 'delete-permission'}
                    onPress={() => void feature.deletePermission(p.permissionId)}
                  /> }
                </View>
              </View>
            ))}
            <FocusedInput
              accessibilityLabel="Tên quyền"
              placeholder="Tên quyền *"
              editable={!busy}
              value={permName}
              onChangeText={setPermName}
              style={styles.input}
            />
            <FocusedInput
              accessibilityLabel="Mô tả quyền"
              placeholder="Mô tả quyền"
              editable={!busy}
              value={permDesc}
              onChangeText={setPermDesc}
              style={styles.input}
            />
            <FocusedInput
              accessibilityLabel="Nhóm quyền"
              placeholder="Nhóm quyền (group_name)"
              editable={!busy}
              value={permGroup}
              onChangeText={setPermGroup}
              style={styles.input}
            />
            {editingPermId ? (
              <>
                <Action
                  label="Lưu quyền"
                  pending={state.busyAction === 'edit-permission'}
                  disabled={busy || !state.online}
                  onPress={async () => {
                    const res = await feature.editPermission(editingPermId, {
                      permissionName: permName,
                      description: permDesc,
                      groupName: permGroup,
                    });
                    if (res.ok) { setEditingPermId(undefined); setPermName(''); setPermDesc(''); setPermGroup(''); }
                  }}
                />
                <Action label="Hủy sửa" secondary disabled={busy} onPress={() => setEditingPermId(undefined)} />
              </>
            ) : state.source === 'mock' && (
              <Action
                label="Tạo quyền mới"
                pending={state.busyAction === 'create-permission'}
                disabled={busy || !state.online}
                onPress={async () => {
                  const res = await feature.createPermission({
                    permissionName: permName,
                    description: permDesc,
                    groupName: permGroup,
                  });
                  if (res.ok) { setPermName(''); setPermDesc(''); setPermGroup(''); }
                }}
              />
            )}
          </View>
        </View>
      )}

      {state.online && (
        <Action label="Tải lại" secondary disabled={loading || busy} onPress={() => void feature.refresh(true)} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.ink, fontSize: 28, fontWeight: '800' },
  heading: { color: colors.ink, fontSize: 19, fontWeight: '700' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  card: {
    backgroundColor: colors.surface, borderRadius: 20, padding: 18, gap: 12,
    borderWidth: 1, borderColor: colors.divider,
  },
  list: { gap: 10 },
  itemCard: {
    borderWidth: 1, borderColor: colors.divider, borderRadius: 12, padding: 12, gap: 8,
    backgroundColor: '#F8FBFA',
  },
  itemTitle: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  value: { color: colors.ink, fontSize: 15 },
  muted: { color: colors.muted, fontSize: 14 },
  chip: {
    borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12,
    backgroundColor: colors.surface,
  },
  chipSelected: { borderColor: colors.accent, backgroundColor: colors.accentTint },
  chipText: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  rowActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  form: { gap: 10 },
  label: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  input: {
    color: colors.ink, borderColor: colors.border, borderWidth: 1, borderRadius: 10,
    minHeight: 48, paddingHorizontal: 12, fontSize: 16, backgroundColor: colors.surface,
  },
  invalid: { borderColor: colors.error },
});

type Catalog = import('./contracts').Catalog;
const catalogs: Record<Catalog, string> = {
  persons: 'Cá nhân', patients: 'Bệnh nhân', staff: 'Nhân viên', roles: 'Vai trò', permissions: 'Quyền',
};
const editable: Record<Catalog, string[]> = {
  persons: ['full_name', 'phone_number', 'date_of_birth', 'gender', 'province_city', 'ward_commune', 'street_address'],
  patients: ['occupation', 'ethnicity', 'health_insurance_number', 'health_insurance_valid_until',
    'emergency_contact_name_and_address', 'emergency_contact_phone_number'],
  staff: ['branch_id'], roles: ['role_name', 'display_name', 'role_description'],
  permissions: ['description', 'permission_group'],
};
const fieldLabels: Record<string, string> = {
  full_name: 'Họ tên', phone_number: 'Số điện thoại', date_of_birth: 'Ngày sinh (YYYY-MM-DD)', gender: 'Giới tính (Nam/Nu)',
  province_city: 'Tỉnh, thành phố', ward_commune: 'Phường, xã', street_address: 'Địa chỉ',
  occupation: 'Nghề nghiệp', ethnicity: 'Dân tộc', health_insurance_number: 'Số thẻ BHYT',
  health_insurance_valid_until: 'Hạn BHYT (YYYY-MM-DD)', emergency_contact_name_and_address: 'Người liên hệ và địa chỉ',
  emergency_contact_phone_number: 'Điện thoại liên hệ', branch_id: 'Mã chi nhánh', role_name: 'Tên vai trò',
  display_name: 'Tên hiển thị', role_description: 'Mô tả vai trò', description: 'Mô tả', permission_group: 'Nhóm quyền',
};
type RecordRow = Record<string, unknown>;
const rowTitle = (row: RecordRow) => String(row.full_name ?? row.permission_name ?? row.display_name ?? row.role_name ?? '');
const rowId = (row: RecordRow) => String(row.person_id ?? row.permission_id ?? row.role_id);

function CatalogPanel({ feature, Action, Feedback }: Parameters<typeof AdminRbacScreen>[0]) {
  const [kind, setKind] = useState<Catalog>('persons');
  const [keyword, setKeyword] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [list, setList] = useState<{ items: RecordRow[]; pages: number }>();
  const [detail, setDetail] = useState<RecordRow>();
  const [changes, setChanges] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const sequence = useRef(0);
  const dirty = Object.keys(changes).length > 0;
  useEffect(() => {
    const id = ++sequence.current;
    setPending(true);
    setList(undefined);
    setError('');
    feature.catalog({ kind, method: 'GET', page, keyword: search }).then(data => {
      if (sequence.current === id) setList(data);
    }).catch(() => {
      if (sequence.current === id) setError('Không tải được danh sách. Hãy kiểm tra kết nối và thử lại.');
    }).finally(() => { if (sequence.current === id) setPending(false); });
    return () => { sequence.current++; };
  }, [feature, kind, page, search, revision]);

  async function run(request: import('./contracts').CatalogRequest) {
    if (pending) return;
    const id = ++sequence.current;
    setPending(true);
    setError('');
    try {
      const result = await feature.catalog(request);
      if (id !== sequence.current) return;
      if (request.method === 'GET') setDetail(result.items[0]);
      else {
        setDetail(undefined);
        setChanges({});
        if (request.method === 'DELETE') setPage(1);
        setRevision(value => value + 1);
      }
    } catch {
      if (id === sequence.current) setError(request.method === 'GET' ? 'Không tải được chi tiết.' :
        'Chưa xác nhận được thay đổi. Kiểm tra dữ liệu và tải lại trước khi thử lại.');
    } finally {
      if (id === sequence.current) setPending(false);
    }
  }

  function save() {
    if (!detail) return;
    const body: Record<string, string | number> = {};
    for (const [key, input] of Object.entries(changes)) {
      const value = input.trim();
      if (!value || (key === 'branch_id' && (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))))) {
        setError('Kiểm tra trường ' + fieldLabels[key] + '.');
        return;
      }
      body[key] = key === 'branch_id' ? Number(value) : value;
    }
    void run({ method: 'PUT', kind, id: rowId(detail), body });
  }

  return <View style={styles.card}>
    {detail ? <>
      <Text style={styles.label}>{rowTitle(detail)} · #{rowId(detail)}</Text>
      {detail.branch_name != null && <Text style={styles.value}>{String(detail.branch_name)}</Text>}
      {editable[kind].map(key => <View key={key} style={styles.form}>
        <Text style={styles.value}>{fieldLabels[key]}</Text>
        <FocusedInput accessibilityLabel={fieldLabels[key]} style={styles.input} editable={!pending}
          value={changes[key] ?? String(detail[key] ?? '')}
          onChangeText={value => setChanges(current => ({ ...current, [key]: value }))} />
      </View>)}
      <Action label="Lưu thay đổi" disabled={!dirty || pending} onPress={save} />
      <Action secondary label={dirty ? 'Hủy thay đổi' : 'Về danh sách'} disabled={pending}
        onPress={() => { setDetail(undefined); setChanges({}); setError(''); }} />
      {kind === 'roles' && <Action secondary label="Xóa vai trò" disabled={pending || dirty}
        onPress={() => Alert.alert('Xóa vai trò ' + rowTitle(detail) + '?', 'Thao tác này không thể hoàn tác.', [
          { text: 'Hủy', style: 'cancel' }, { text: 'Xóa', style: 'destructive',
            onPress: () => void run({ kind: 'roles', method: 'DELETE', id: rowId(detail) }) },
        ])} />}
    </> : <>
      <View style={styles.rowActions}>{(Object.keys(catalogs) as Catalog[]).map(key =>
        <Pressable key={key} accessibilityRole="tab" accessibilityState={{ selected: kind === key }}
          style={[styles.chip, kind === key && styles.chipSelected]}
          onPress={() => { setKind(key); setPage(1); setSearch(''); setKeyword(''); }}>
          <Text style={styles.chipText}>{catalogs[key]}</Text>
        </Pressable>)}</View>
      <FocusedInput accessibilityLabel="Từ khóa" placeholder="Nhập từ khóa" style={styles.input}
        value={keyword} onChangeText={setKeyword} />
      <Action label="Tìm kiếm" disabled={pending} onPress={() => {
        setPage(1); setSearch(keyword.trim()); setRevision(value => value + 1);
      }} />
      {list && !list.items.length && <Feedback>Không có kết quả.</Feedback>}
      {list?.items.map(row => <Action key={rowId(row)} secondary disabled={pending}
        label={rowTitle(row) + ' · #' + rowId(row)}
        onPress={() => void run({ method: 'GET', kind, id: rowId(row) })} />)}
      {list && list.pages > 1 && <View style={styles.rowActions}>
        <Action secondary label="Trước" disabled={pending || page === 1} onPress={() => setPage(page - 1)} />
        <Text style={styles.value}>{page} / {list.pages}</Text>
        <Action secondary label="Sau" disabled={pending || page >= list.pages} onPress={() => setPage(page + 1)} />
      </View>}
    </>}
    {pending && <ActivityIndicator />}
    {Boolean(error) && <Feedback error>{error}</Feedback>}
  </View>;
}
