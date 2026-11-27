import { colors } from '../ui/theme';
import { useScreenPanel } from '../ui/screenNavigation';
import { useState, useSyncExternalStore } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { selectBranchClean } from '../topology/contracts';
import type { TopologySelection } from '../topology/contracts';
import { allowedOccupations, canAccessAdminRbac } from './contracts';
import type { AdminUser, PermissionItem, RoleTreeNode } from './contracts';
import type { AdminRbacFeature } from './state';

type AdminTab = 'users' | 'wizard' | 'rbac';
type SubProfileKind = 'patient' | 'staff';

const fallbackRoles = [
  { roleId: '1', roleName: 'admin', description: 'Quản trị viên' },
  { roleId: '2', roleName: 'bac_si', description: 'Bác sĩ' },
  { roleId: '3', roleName: 'dieu_duong', description: 'Điều dưỡng' },
  { roleId: '4', roleName: 'benh_nhan', description: 'Bệnh nhân' },
];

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
          {`${depth > 0 ? '↳ ' : ''}${node.role.roleName} (#${node.role.roleId})`}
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
  useScreenPanel({ busy });
  const loading = state.restoring || state.loadingUsers || state.loadingRoles ||
    state.loadingPermissions || state.loadingRolePermissions;

  const [tab, setTab] = useState<AdminTab>('users');

  // Edit user form
  const [editingUserId, setEditingUserId] = useState<string | undefined>();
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

  // Wizard Step 4: Assign (mock)
  const [assignSelection, setAssignSelection] = useState<TopologySelection>({});

  // RBAC forms
  const [roleName, setRoleName] = useState('');
  const [roleDesc, setRoleDesc] = useState('');
  const [parentRoleId, setParentRoleId] = useState('');
  const [editingPermId, setEditingPermId] = useState<string | undefined>();
  const [permName, setPermName] = useState('');
  const [permDesc, setPermDesc] = useState('');
  const [permGroup, setPermGroup] = useState('');
  const [manualPermissionIds, setManualPermissionIds] = useState('1');
  const [selectedPermIds, setSelectedPermIds] = useState<string[]>([]);

  if (!isAdmin) {
    return (
      <>
        <Text accessibilityRole="header" style={styles.title}>Quản trị người dùng & RBAC</Text>
        <Feedback error>Bạn không có quyền truy cập khu vực quản trị (403/3102).</Feedback>
      </>
    );
  }

  const users = state.usersPage?.content ?? [];
  const activeBranches = state.branches.filter((b) => b.status);
  const filteredDepts = state.departments.filter((d) => !assignSelection.branchId || d.branchId === assignSelection.branchId);
  const filteredRooms = state.rooms.filter((r) =>
    (!assignSelection.branchId || r.branchId === assignSelection.branchId) &&
    (!assignSelection.departmentId || r.departmentId === assignSelection.departmentId),
  );
  const roleChoices = state.roles && state.roles.length > 0 ? state.roles : fallbackRoles;
  const fetchedAt = state.usersFetchedAt ?? state.rolePermissionsFetchedAt;

  function startEditUser(user: AdminUser) {
    setEditingUserId(user.userId);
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
    setSelectedPermIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  async function submitSetRolePermissions() {
    const ids = state.permissions && state.permissions.length > 0
      ? selectedPermIds
      : manualPermissionIds.split(',').map((s) => s.trim()).filter(Boolean);
    await feature.setRolePermissions(state.selectedRoleId, ids);
  }

  return (
    <>
      <Text accessibilityRole="header" style={styles.title}>Quản trị người dùng & RBAC</Text>
      <View style={styles.metaRow}>
        <Text style={styles.badge}>{state.source === 'mock' ? 'Nguồn QA / Mock' : 'Nguồn Remote'}</Text>
        <Text style={styles.badge}>Admin · tham chiếu Web Admin</Text>
      </View>

      {!state.online && (
        <Feedback>
          {fetchedAt
            ? 'Đang xem bản đã lưu (ngoại tuyến). Thay quyền và điều chuyển chỉ thực hiện online.'
            : 'Bạn đang ngoại tuyến · Chưa có dữ liệu trên thiết bị.'}
        </Feedback>
      )}
      {fetchedAt && <Feedback>{`Tải lúc ${new Date(fetchedAt).toLocaleString('vi-VN')}`}</Feedback>}
      {state.storageIssue && <Feedback error>Không thể đọc hoặc cập nhật bản lưu trên thiết bị.</Feedback>}
      {loading && <ActivityIndicator accessibilityLabel="Đang tải dữ liệu quản trị" color={colors.accent} />}
      {state.error && <Feedback error>{state.error}</Feedback>}
      {state.notice && <Feedback>{state.notice}</Feedback>}

      {state.pendingMutation && (
        <View style={styles.card}>
          <Text style={styles.heading}>Chưa xác nhận thay đổi gần nhất</Text>
          <Feedback error>Mất phản hồi sau khi gửi. Hãy đối soát bằng GET trước khi thử lại.</Feedback>
          <Action
            label="Kiểm tra lại (GET)"
            onPress={() => void feature.reconcilePending()}
            disabled={!state.online || loading || busy}
          />
        </View>
      )}

      {/* Main tabs */}
      <View style={styles.metaRow}>
        <Pressable onPress={() => setTab('users')} style={[styles.chip, tab === 'users' && styles.chipSelected]}>
          <Text style={styles.chipText}>Người dùng</Text>
        </Pressable>
        <Pressable onPress={() => setTab('wizard')} style={[styles.chip, tab === 'wizard' && styles.chipSelected]}>
          <Text style={styles.chipText}>Tạo mới (5 bước)</Text>
        </Pressable>
        <Pressable onPress={() => setTab('rbac')} style={[styles.chip, tab === 'rbac' && styles.chipSelected]}>
          <Text style={styles.chipText}>Vai trò & Quyền</Text>
        </Pressable>
      </View>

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
                    {`SĐT/User: ${user.phone} · Role #${user.roleId} · ${user.isActive ? 'Hoạt động' : 'Tạm khóa'}`}
                  </Text>
                  <View style={styles.rowActions}>
                    <Action label="Chi tiết" secondary disabled={busy} onPress={() => void feature.inspectUser(user.userId)} />
                    <Action label="Sửa" secondary disabled={busy} onPress={() => startEditUser(user)} />
                    {state.source === 'mock' && (
                      <Action
                        label="Xóa"
                        secondary
                        disabled={busy || !state.online}
                        pending={state.busyAction === 'delete-user'}
                        onPress={() => void feature.deleteUser(user.userId)}
                      />
                    )}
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
              <TextInput
                accessibilityLabel="Họ tên tài khoản"
                placeholder="Họ tên"
                editable={!busy}
                value={editFullName}
                onChangeText={setEditFullName}
                style={[styles.input, state.fieldErrors.fullName && styles.invalid]}
              />
              <TextInput
                accessibilityLabel="Mã vai trò"
                placeholder="Mã vai trò (role_id)"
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
                    fullName: editFullName,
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
          <Text accessibilityRole="header" style={styles.heading}>Luồng tạo tuần tự (5 bước)</Text>
          <Text style={styles.muted}>
            {`person_id đã cấp: ${state.onboarding.person?.personId ?? 'Chưa tạo'} · user_id: ${state.onboarding.createdUser?.userId ?? 'Chưa tạo'}`}
          </Text>

          {/* Step 1: Person */}
          <View style={styles.form}>
            <Text style={styles.label}>Bước 1 · Tạo hồ sơ người (POST /admin/persons)</Text>
            <TextInput
              accessibilityLabel="Họ tên người"
              placeholder="Họ tên *"
              editable={!busy && !state.onboarding.person}
              value={personFullName}
              onChangeText={setPersonFullName}
              style={[styles.input, state.fieldErrors.fullName && styles.invalid]}
            />
            {state.fieldErrors.fullName && <Feedback error>{state.fieldErrors.fullName}</Feedback>}
            <TextInput
              accessibilityLabel="Số điện thoại người"
              placeholder="Số điện thoại 10 chữ số *"
              keyboardType="phone-pad"
              editable={!busy && !state.onboarding.person}
              value={personPhone}
              onChangeText={setPersonPhone}
              style={[styles.input, state.fieldErrors.phoneNumber && styles.invalid]}
            />
            {state.fieldErrors.phoneNumber && <Feedback error>{state.fieldErrors.phoneNumber}</Feedback>}
            <TextInput
              accessibilityLabel="Ngày sinh"
              placeholder="Ngày sinh YYYY-MM-DD (tùy chọn)"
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
                  <Text style={styles.chipText}>{g}</Text>
                </Pressable>
              ))}
            </View>
            <Action
              label={state.onboarding.person ? `Đã tạo người #${state.onboarding.person.personId}` : '1. Tạo người'}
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
            <Text style={styles.label}>Bước 2 · Tạo tài khoản (POST /admin/users)</Text>
            <Text style={styles.muted}>
              {`Dùng person_id: ${state.onboarding.person?.personId ?? '(cần hoàn tất Bước 1)'}`}
            </Text>
            <View style={styles.metaRow}>
              {roleChoices.map((r) => (
                <Pressable
                  key={r.roleId}
                  onPress={() => setUserRoleId(r.roleId)}
                  style={[styles.chip, userRoleId === r.roleId && styles.chipSelected]}
                >
                  <Text style={styles.chipText}>{`${r.roleName} (#${r.roleId})`}</Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              accessibilityLabel="Tên đăng nhập"
              placeholder="Tên đăng nhập (username) *"
              autoCapitalize="none"
              editable={!busy}
              value={userUsername}
              onChangeText={setUserUsername}
              style={[styles.input, state.fieldErrors.username && styles.invalid]}
            />
            <TextInput
              accessibilityLabel="Mật khẩu tài khoản mới"
              placeholder="Mật khẩu *"
              secureTextEntry
              editable={!busy}
              value={userPassword}
              onChangeText={setUserPassword}
              style={[styles.input, state.fieldErrors.password && styles.invalid]}
            />
            <Action
              label={state.onboarding.createdUser ? `Đã tạo user #${state.onboarding.createdUser.userId}` : '2. Tạo tài khoản'}
              pending={state.busyAction === 'create-user'}
              disabled={busy || !state.online || Boolean(state.onboarding.createdUser)}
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
            <Text style={styles.label}>Bước 3 · Hồ sơ con (Bệnh nhân / Nhân viên)</Text>
            <View style={styles.metaRow}>
              <Pressable onPress={() => setSubKind('patient')} style={[styles.chip, subKind === 'patient' && styles.chipSelected]}>
                <Text style={styles.chipText}>Bệnh nhân</Text>
              </Pressable>
              <Pressable onPress={() => setSubKind('staff')} style={[styles.chip, subKind === 'staff' && styles.chipSelected]}>
                <Text style={styles.chipText}>Nhân viên (chọn F23)</Text>
              </Pressable>
            </View>
            {subKind === 'patient' ? (
              <>
                <TextInput
                  accessibilityLabel="Mã HIS"
                  placeholder="Mã HIS (tùy chọn)"
                  editable={!busy}
                  value={patientHisCode}
                  onChangeText={setPatientHisCode}
                  style={styles.input}
                />
                <View style={styles.metaRow}>
                  {allowedOccupations.map((occ) => (
                    <Pressable
                      key={occ}
                      onPress={() => setPatientOccupation(occ)}
                      style={[styles.chip, patientOccupation === occ && styles.chipSelected]}
                    >
                      <Text style={styles.chipText}>{occ}</Text>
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
                <Text style={styles.muted}>Chọn chi nhánh đang hoạt động (F23):</Text>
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

          {/* Step 4: Assign (QA mock only) */}
          <View style={styles.form}>
            <Text style={styles.label}>Bước 4 · Phân công Chi nhánh/Khoa/Phòng (QA)</Text>
            {state.source === 'remote' ? (
              <Feedback>Phân công khoa/phòng chưa có trên máy chủ (chỉ khả dụng ở bản QA/mock).</Feedback>
            ) : (
              <>
                <View style={styles.metaRow}>
                  {activeBranches.map((b) => (
                    <Pressable
                      key={b.branchId}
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
                <View style={styles.metaRow}>
                  {filteredDepts.map((d) => (
                    <Pressable
                      key={d.departmentId}
                      onPress={() => setAssignSelection((prev) => ({ branchId: prev.branchId, departmentId: d.departmentId }))}
                      style={[styles.chip, assignSelection.departmentId === d.departmentId && styles.chipSelected]}
                    >
                      <Text style={styles.chipText}>{d.name}</Text>
                    </Pressable>
                  ))}
                </View>
                <View style={styles.metaRow}>
                  {filteredRooms.map((r) => (
                    <Pressable
                      key={r.roomId}
                      onPress={() => setAssignSelection((prev) => ({ ...prev, roomId: r.roomId }))}
                      style={[styles.chip, assignSelection.roomId === r.roomId && styles.chipSelected]}
                    >
                      <Text style={styles.chipText}>{r.name}</Text>
                    </Pressable>
                  ))}
                </View>
                <Action
                  label="4. Phân công nhân sự"
                  pending={state.busyAction === 'assign-user'}
                  disabled={busy || !state.online}
                  onPress={() => void feature.assignUser({
                    userId: state.onboarding.createdUser?.userId ?? '',
                    branchId: assignSelection.branchId ?? '',
                    departmentId: assignSelection.departmentId ?? '',
                    roomId: assignSelection.roomId ?? '',
                  })}
                />
              </>
            )}
          </View>

          <Action label="Bắt đầu tạo người mới" secondary disabled={busy} onPress={() => feature.resetOnboarding()} />
        </View>
      )}

      {/* TAB 3: RBAC ROLES & PERMISSIONS */}
      {tab === 'rbac' && (
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.heading}>Vai trò & Phân quyền (RBAC)</Text>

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
                    <Text style={styles.chipText}>{`${r.roleName} (#${r.roleId})`}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : (
            <View style={styles.list}>
              <Text style={styles.label}>Cây vai trò (parent_role_id)</Text>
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
            <Text style={styles.label}>Thay toàn bộ tập quyền (POST /roles/{'{role_id}'}/permissions)</Text>
            {state.permissions && state.permissions.length > 0 ? (
              <View style={styles.metaRow}>
                {state.permissions.map((perm) => (
                  <Pressable
                    key={perm.permissionId}
                    onPress={() => togglePermId(perm.permissionId)}
                    style={[styles.chip, selectedPermIds.includes(perm.permissionId) && styles.chipSelected]}
                  >
                    <Text style={styles.chipText}>{`${perm.permissionName} (#${perm.permissionId})`}</Text>
                  </Pressable>
                ))}
              </View>
            ) : (
              <TextInput
                accessibilityLabel="Danh sách mã quyền"
                placeholder="Nhập mã quyền cách nhau dấu phẩy, vd: 1,2"
                editable={!busy}
                value={manualPermissionIds}
                onChangeText={setManualPermissionIds}
                style={[styles.input, state.fieldErrors.permissionIds && styles.invalid]}
              />
            )}
            <Action
              label="Áp dụng toàn bộ tập quyền"
              pending={state.busyAction === 'set-role-permissions'}
              disabled={busy || !state.online}
              onPress={() => void submitSetRolePermissions()}
            />
          </View>

          {/* Create Role (mock only) */}
          {state.source === 'mock' && (
            <View style={styles.form}>
              <Text style={styles.label}>Tạo vai trò mới (QA)</Text>
              <TextInput
                accessibilityLabel="Tên vai trò"
                placeholder="Tên vai trò *"
                editable={!busy}
                value={roleName}
                onChangeText={setRoleName}
                style={styles.input}
              />
              <TextInput
                accessibilityLabel="Mô tả vai trò"
                placeholder="Mô tả"
                editable={!busy}
                value={roleDesc}
                onChangeText={setRoleDesc}
                style={styles.input}
              />
              <TextInput
                accessibilityLabel="Mã vai trò cha"
                placeholder="parent_role_id (tùy chọn)"
                keyboardType="number-pad"
                editable={!busy}
                value={parentRoleId}
                onChangeText={setParentRoleId}
                style={styles.input}
              />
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
          )}

          {/* Permissions CRUD */}
          <View style={styles.form}>
            <Text style={styles.label}>
              {editingPermId ? `Sửa quyền #${editingPermId}` : state.source === 'mock' ? 'Quản lý quyền (QA)' : 'Sửa / Xóa quyền'}
            </Text>
            {state.permissions && state.permissions.map((p) => (
              <View key={p.permissionId} style={styles.itemCard}>
                <Text style={styles.itemTitle}>{`${p.permissionName} (#${p.permissionId})`}</Text>
                <View style={styles.rowActions}>
                  <Action label="Sửa" secondary disabled={busy} onPress={() => startEditPermission(p)} />
                  <Action
                    label="Xóa"
                    secondary
                    disabled={busy || !state.online}
                    pending={state.busyAction === 'delete-permission'}
                    onPress={() => void feature.deletePermission(p.permissionId)}
                  />
                </View>
              </View>
            ))}
            <TextInput
              accessibilityLabel="Tên quyền"
              placeholder="Tên quyền *"
              editable={!busy}
              value={permName}
              onChangeText={setPermName}
              style={styles.input}
            />
            <TextInput
              accessibilityLabel="Mô tả quyền"
              placeholder="Mô tả quyền"
              editable={!busy}
              value={permDesc}
              onChangeText={setPermDesc}
              style={styles.input}
            />
            <TextInput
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
            ) : state.source === 'mock' ? (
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
            ) : null}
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
  badge: {
    color: colors.accent, backgroundColor: colors.accentTint, paddingVertical: 4, paddingHorizontal: 10,
    borderRadius: 8, fontSize: 13, fontWeight: '600',
  },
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
