import { FocusedInput } from '../ui/FocusedInput';
import { Overlay } from '../ui/Overlay';
import { formatVietnameseDateTime } from '../ui/vietnameseDate';
import { colors } from '../ui/theme';
import { useScreenPanel } from '../ui/screenNavigation';
import { useState, useSyncExternalStore } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { canManageTopology } from './contracts';
import type { Branch, Department, Room } from './contracts';
import type { TopologyFeature } from './state';

type AdminTab = 'branch' | 'room' | 'department';

export function TopologyScreen({
  feature,
  Action,
  Feedback,
}: {
  feature: TopologyFeature;
  Action: ComponentType<{ label: string; onPress: () => void; secondary?: boolean; pending?: boolean; disabled?: boolean }>;
  Feedback: ComponentType<{ children: ReactNode; error?: boolean }>;
}) {
  const state = useSyncExternalStore(feature.subscribe, feature.getSnapshot);
  const isAdmin = canManageTopology(state.role);
  const busy = Boolean(state.busyAction);
  useScreenPanel({ busy });
  const loading = state.restoring || state.loadingBranches || state.loadingRooms || state.loadingDepartments;

  const [adminTab, setAdminTab] = useState<AdminTab>('branch');
  const [filters, setFilters] = useState<{ branchId?: string; departmentId?: string }>();
  // Branch form
  const [editingBranchId, setEditingBranchId] = useState<string | undefined>();
  const [branchName, setBranchName] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const [branchPhone, setBranchPhone] = useState('');
  const [branchStatus, setBranchStatus] = useState(true);
  // Room form
  const [editingRoomId, setEditingRoomId] = useState<string | undefined>();
  const [roomName, setRoomName] = useState('');
  const [roomBranchId, setRoomBranchId] = useState('');
  const [roomDepartmentId, setRoomDepartmentId] = useState('');
  // Department form (mock only)
  const [editingDeptId, setEditingDeptId] = useState<string | undefined>();
  const [deptName, setDeptName] = useState('');
  const [deptBranchId, setDeptBranchId] = useState('');
  const [deptDesc, setDeptDesc] = useState('');

  const branches = state.branches ?? [];
  const departments = state.departments ?? [];
  const rooms = (state.rooms ?? []).filter((room) =>
    state.selection.departmentId
      ? room.departmentId === state.selection.departmentId
      : true,
  );
  const selectedBranch = branches.find((b) => b.branchId === state.selection.branchId);
  const selectedDepartment = departments.find((d) => d.departmentId === state.selection.departmentId);
  const selectedRoom = (state.rooms ?? []).find((r) => r.roomId === state.selection.roomId);

  const fetchedAt = state.roomsFetchedAt ?? state.branchesFetchedAt;
  const activeBranches = branches.filter((b) => b.status);

  function startEditBranch(branch: Branch) {
    setAdminTab('branch');
    setEditingBranchId(branch.branchId);
    setBranchName(branch.name);
    setBranchAddress(branch.address);
    setBranchPhone(branch.phone ?? '');
    setBranchStatus(branch.status);
  }

  function resetBranchForm() {
    setEditingBranchId(undefined);
    setBranchName('');
    setBranchAddress('');
    setBranchPhone('');
    setBranchStatus(true);
  }

  function startEditRoom(room: Room) {
    setAdminTab('room');
    setEditingRoomId(room.roomId);
    setRoomName(room.name);
    setRoomBranchId(room.branchId);
    setRoomDepartmentId(room.departmentId ?? '');
  }

  function resetRoomForm() {
    setEditingRoomId(undefined);
    setRoomName('');
    setRoomBranchId(state.selection.branchId ?? '');
    setRoomDepartmentId('');
  }

  function startEditDepartment(dept: Department) {
    setAdminTab('department');
    setEditingDeptId(dept.departmentId);
    setDeptName(dept.name);
    setDeptBranchId(dept.branchId);
    setDeptDesc(dept.description);
  }

  function resetDeptForm() {
    setEditingDeptId(undefined);
    setDeptName('');
    setDeptBranchId(state.selection.branchId ?? '');
    setDeptDesc('');
  }

  async function submitBranch() {
    const result = editingBranchId
      ? await feature.editBranch(editingBranchId, {
          name: branchName,
          address: branchAddress,
          phone: branchPhone,
          status: branchStatus,
        })
      : await feature.createBranch({
          name: branchName,
          address: branchAddress,
          phone: branchPhone,
        });
    if (result.ok) resetBranchForm();
  }

  async function submitRoom() {
    const result = editingRoomId
      ? await feature.editRoom(editingRoomId, {
          name: roomName,
          branchId: roomBranchId,
          ...(state.source === 'mock' ? { departmentId: roomDepartmentId } : {}),
        })
      : await feature.createRoom({
          name: roomName,
          branchId: roomBranchId,
          ...(state.source === 'mock' && roomDepartmentId ? { departmentId: roomDepartmentId } : {}),
        });
    if (result.ok) resetRoomForm();
  }

  async function submitDepartment() {
    const result = editingDeptId
      ? await feature.editDepartment(editingDeptId, {
          branchId: deptBranchId,
          name: deptName,
          description: deptDesc,
        })
      : await feature.createDepartment({
          branchId: deptBranchId,
          name: deptName,
          description: deptDesc,
        });
    if (result.ok) resetDeptForm();
  }

  return (
    <>
      <Text accessibilityRole="header" style={styles.title}>Chi nhánh & Phòng khám</Text>
      <View style={styles.metaRow}>
        <Text style={styles.badge}>{isAdmin ? 'Quyền quản trị (Admin)' : 'Chế độ đọc & chọn nơi khám'}</Text>
      </View>

      {!state.online && (
        <Feedback>
          {fetchedAt ? 'Đang xem bản đã lưu (ngoại tuyến).' : 'Bạn đang ngoại tuyến · Chưa có dữ liệu trên thiết bị.'}
        </Feedback>
      )}
      {fetchedAt && <Feedback>{`Tải lúc ${formatVietnameseDateTime(fetchedAt)}`}</Feedback>}
      {state.storageIssue && <Feedback error>Không thể đọc hoặc cập nhật bản lưu trên thiết bị.</Feedback>}
      {loading && <ActivityIndicator accessibilityLabel="Đang tải danh mục cơ sở" color={colors.accent} />}
      {state.error && <Feedback error>{state.error}</Feedback>}
      {state.error && !isAdmin && state.online && (
        <Action label="Thử lại" secondary disabled={loading} onPress={() => void feature.refresh()} />
      )}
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

      {/* Selected place summary */}
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>Nơi khám đang chọn</Text>
        <Text style={styles.value}>
          {`Chi nhánh: ${selectedBranch ? selectedBranch.name : 'Chưa chọn (đang xem tất cả)'}`}
        </Text>
        {state.source === 'mock' && <Text style={styles.value}>{`Khoa: ${selectedDepartment?.name ?? 'Chưa chọn'}`}</Text>}
        <Text style={styles.value}>
          {`Phòng khám: ${selectedRoom ? `${selectedRoom.name} (${selectedRoom.branchName})` : 'Chưa chọn'}`}
        </Text>
      </View>

      <View style={styles.rowActions}>
        <Action label="Bộ lọc" secondary onPress={() => setFilters({
          branchId: state.selection.branchId, departmentId: state.selection.departmentId,
        })} />
        <Action label="Xóa bộ lọc" secondary onPress={() => {
          if (state.selection.branchId) void feature.selectBranch(undefined);
          else feature.selectDepartment(undefined);
        }} />
      </View>
      {filters && <Overlay title="Bộ lọc phòng khám" close={() => setFilters(undefined)}>
        <Text style={styles.heading}>Chi nhánh</Text>
        <Action label="Tất cả chi nhánh" secondary={Boolean(filters.branchId)} onPress={() => setFilters({})} />
        {branches.map((branch) => <Action key={branch.branchId} label={branch.name}
          secondary={filters.branchId !== branch.branchId} onPress={() => setFilters({ branchId: branch.branchId })} />)}
        {state.source === 'mock' && <>
        <Text style={styles.heading}>Khoa</Text>
        <Action label="Tất cả khoa" secondary={Boolean(filters.departmentId)}
          onPress={() => setFilters({ branchId: filters.branchId })} />
        {departments.filter((department) => !filters.branchId || department.branchId === filters.branchId)
          .map((department) => <Action key={department.departmentId} label={department.name}
            secondary={filters.departmentId !== department.departmentId}
            onPress={() => setFilters({ ...filters, departmentId: department.departmentId })} />)}
        </>}
        <Action label="Áp dụng" onPress={() => {
          setFilters(undefined);
          if (filters.branchId === state.selection.branchId) feature.selectDepartment(filters.departmentId);
          else void feature.selectBranch(filters.branchId).then(() => {
            if (feature.getSnapshot().selection.branchId === filters.branchId && filters.departmentId) {
              feature.selectDepartment(filters.departmentId);
            }
          });
        }} />
      </Overlay>}

      {/* Branches list */}
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>1. Chi nhánh</Text>
        {state.branches?.length === 0 && !loading ? (
          <Feedback>Chưa có dữ liệu</Feedback>
        ) : (
          <View style={styles.list}>
            <Pressable
              accessibilityRole="button"
              onPress={() => void feature.selectBranch(undefined)}
              style={[styles.chip, !state.selection.branchId && styles.chipSelected]}
            >
              <Text style={styles.chipText}>Tất cả chi nhánh</Text>
            </Pressable>
            {branches.map((branch) => {
              const selected = state.selection.branchId === branch.branchId;
              return (
                <View key={branch.branchId} style={[styles.itemCard, selected && styles.itemSelected]}>
                  <Pressable
                    accessibilityRole="button"
                    testID={`topology-branch-${branch.branchId}`}
                    onPress={() => void feature.selectBranch(branch.branchId)}
                    style={styles.itemBody}
                  >
                    <Text style={styles.itemTitle}>{branch.name}</Text>
                    <Text style={styles.value}>{branch.address}</Text>
                    <Text style={styles.muted}>
                      {`${branch.phone ? `SĐT: ${branch.phone} · ` : ''}${branch.status ? 'Đang hoạt động' : 'Ngừng hoạt động'}`}
                    </Text>
                  </Pressable>
                  {isAdmin && (
                    <View style={styles.rowActions}>
                      <Action label="Sửa" secondary disabled={busy} onPress={() => startEditBranch(branch)} />
                      <Action
                        label="Xóa"
                        secondary
                        pending={state.busyAction === 'delete-branch'}
                        disabled={busy || !state.online}
                        onPress={() => void feature.deleteBranch(branch.branchId)}
                      />
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}
      </View>

      {/* Departments section */}
      {state.source === 'mock' && <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>2. Khoa</Text>
        {state.departments?.length === 0 && !loading ? (
          <Feedback>Chưa có dữ liệu</Feedback>
        ) : (
          <View style={styles.list}>
            <Pressable
              accessibilityRole="button"
              onPress={() => feature.selectDepartment(undefined)}
              style={[styles.chip, !state.selection.departmentId && styles.chipSelected]}
            >
              <Text style={styles.chipText}>Tất cả khoa</Text>
            </Pressable>
            {departments.map((dept) => {
              const selected = state.selection.departmentId === dept.departmentId;
              return (
                <View key={dept.departmentId} style={[styles.itemCard, selected && styles.itemSelected]}>
                  <Pressable
                    accessibilityRole="button"
                    testID={`topology-department-${dept.departmentId}`}
                    onPress={() => feature.selectDepartment(dept.departmentId)}
                    style={styles.itemBody}
                  >
                    <Text style={styles.itemTitle}>{dept.name}</Text>
                    {Boolean(dept.description) && <Text style={styles.muted}>{dept.description}</Text>}
                  </Pressable>
                  {isAdmin && (
                    <View style={styles.rowActions}>
                      <Action label="Sửa" secondary disabled={busy} onPress={() => startEditDepartment(dept)} />
                      <Action
                        label="Xóa"
                        secondary
                        pending={state.busyAction === 'delete-department'}
                        disabled={busy || !state.online}
                        onPress={() => void feature.deleteDepartment(dept.departmentId)}
                      />
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}
      </View>}

      {/* Rooms list */}
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.heading}>
          {state.source === 'remote' ? 'Phòng khám theo chi nhánh' : selectedDepartment ? '3. Phòng khám theo khoa đã chọn' :
            state.selection.branchId ? '3. Phòng khám theo chi nhánh đã chọn' : '3. Tất cả phòng khám'}
        </Text>
        {state.rooms && rooms.length === 0 && !loading ? (
          <Feedback>Chưa có dữ liệu</Feedback>
        ) : (
          <View style={styles.list}>
            {rooms.map((room) => {
              const selected = state.selection.roomId === room.roomId;
              return (
                <View key={room.roomId} style={[styles.itemCard, selected && styles.itemSelected]}>
                  <Pressable
                    accessibilityRole="button"
                    testID={`topology-room-${room.roomId}`}
                    onPress={() => feature.selectRoom(room.roomId)}
                    style={styles.itemBody}
                  >
                    <Text style={styles.itemTitle}>{room.name}</Text>
                    <Text style={styles.muted}>{`Chi nhánh: ${room.branchName}`}</Text>
                  </Pressable>
                  {isAdmin && (
                    <View style={styles.rowActions}>
                      <Action label="Sửa" secondary disabled={busy} onPress={() => startEditRoom(room)} />
                      <Action
                        label="Xóa"
                        secondary
                        pending={state.busyAction === 'delete-room'}
                        disabled={busy || !state.online}
                        onPress={() => void feature.deleteRoom(room.roomId)}
                      />
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        )}
      </View>

      {/* Admin compact CRUD (referencing Web Admin) */}
      {isAdmin && (
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.heading}>Quản trị cơ sở · Admin (tham chiếu Web Admin)</Text>
          <View style={styles.metaRow}>
            <Pressable onPress={() => setAdminTab('branch')} style={[styles.chip, adminTab === 'branch' && styles.chipSelected]}>
              <Text style={styles.chipText}>Chi nhánh</Text>
            </Pressable>
            <Pressable onPress={() => setAdminTab('room')} style={[styles.chip, adminTab === 'room' && styles.chipSelected]}>
              <Text style={styles.chipText}>Phòng khám</Text>
            </Pressable>
            {state.source === 'mock' && (
              <Pressable onPress={() => setAdminTab('department')} style={[styles.chip, adminTab === 'department' && styles.chipSelected]}>
                <Text style={styles.chipText}>Khoa</Text>
              </Pressable>
            )}
          </View>

          {adminTab === 'branch' && (
            <View style={styles.form}>
              <Text style={styles.label}>{editingBranchId ? `Sửa chi nhánh #${editingBranchId}` : 'Tạo chi nhánh mới'}</Text>
              <FocusedInput
                accessibilityLabel="Tên chi nhánh"
                placeholder="Tên chi nhánh *"
                editable={!busy}
                value={branchName}
                onChangeText={setBranchName}
                style={[styles.input, state.fieldErrors.name && styles.invalid]}
              />
              {state.fieldErrors.name && <Feedback error>{state.fieldErrors.name}</Feedback>}
              <FocusedInput
                accessibilityLabel="Địa chỉ chi nhánh"
                placeholder="Địa chỉ chi nhánh *"
                editable={!busy}
                value={branchAddress}
                onChangeText={setBranchAddress}
                style={[styles.input, state.fieldErrors.address && styles.invalid]}
              />
              {state.fieldErrors.address && <Feedback error>{state.fieldErrors.address}</Feedback>}
              <FocusedInput
                accessibilityLabel="Số điện thoại chi nhánh"
                placeholder="Số điện thoại (tùy chọn)"
                keyboardType="phone-pad"
                editable={!busy}
                value={branchPhone}
                onChangeText={setBranchPhone}
                style={[styles.input, state.fieldErrors.phone && styles.invalid]}
              />
              {state.fieldErrors.phone && <Feedback error>{state.fieldErrors.phone}</Feedback>}
              {editingBranchId && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setBranchStatus((prev) => !prev)}
                  style={[styles.chip, branchStatus && styles.chipSelected]}
                >
                  <Text style={styles.chipText}>{`Trạng thái: ${branchStatus ? 'Đang hoạt động' : 'Ngừng hoạt động'}`}</Text>
                </Pressable>
              )}
              <Action
                label={editingBranchId ? 'Lưu chi nhánh' : 'Tạo chi nhánh'}
                onPress={() => void submitBranch()}
                pending={state.busyAction === 'create-branch' || state.busyAction === 'edit-branch'}
                disabled={busy || !state.online}
              />
              {editingBranchId && <Action label="Hủy sửa" secondary disabled={busy} onPress={resetBranchForm} />}
            </View>
          )}

          {adminTab === 'room' && (
            <View style={styles.form}>
              <Text style={styles.label}>{editingRoomId ? `Sửa phòng khám #${editingRoomId}` : 'Tạo phòng khám mới'}</Text>
              <FocusedInput
                accessibilityLabel="Tên phòng khám"
                placeholder="Tên phòng khám *"
                editable={!busy}
                value={roomName}
                onChangeText={setRoomName}
                style={[styles.input, state.fieldErrors.name && styles.invalid]}
              />
              {state.fieldErrors.name && <Feedback error>{state.fieldErrors.name}</Feedback>}
              <Text style={styles.muted}>Chọn chi nhánh đang hoạt động:</Text>
              <View style={styles.metaRow}>
                {activeBranches.map((branch) => (
                  <Pressable
                    key={branch.branchId}
                    disabled={state.source === 'remote' && Boolean(editingRoomId)}
                    onPress={() => {
                      setRoomBranchId(branch.branchId);
                      setRoomDepartmentId('');
                    }}
                    style={[styles.chip, roomBranchId === branch.branchId && styles.chipSelected]}
                  >
                    <Text style={styles.chipText}>{branch.name}</Text>
                  </Pressable>
                ))}
              </View>
              {state.fieldErrors.branchId && <Feedback error>{state.fieldErrors.branchId}</Feedback>}
              <Action
                label={editingRoomId ? 'Lưu phòng khám' : 'Tạo phòng khám'}
                onPress={() => void submitRoom()}
                pending={state.busyAction === 'create-room' || state.busyAction === 'edit-room'}
                disabled={busy || !state.online}
              />
              {editingRoomId && <Action label="Hủy sửa" secondary disabled={busy} onPress={resetRoomForm} />}
            </View>
          )}

          {adminTab === 'department' && state.source === 'mock' && (
            <View style={styles.form}>
              <Text style={styles.label}>{editingDeptId ? `Sửa khoa #${editingDeptId}` : 'Tạo khoa mới'}</Text>
              <FocusedInput
                accessibilityLabel="Tên khoa"
                placeholder="Tên khoa *"
                editable={!busy}
                value={deptName}
                onChangeText={setDeptName}
                style={[styles.input, state.fieldErrors.name && styles.invalid]}
              />
              {state.fieldErrors.name && <Feedback error>{state.fieldErrors.name}</Feedback>}
              <FocusedInput
                accessibilityLabel="Mô tả khoa"
                placeholder="Mô tả khoa"
                editable={!busy}
                value={deptDesc}
                onChangeText={setDeptDesc}
                style={styles.input}
              />
              <Text style={styles.muted}>Chọn chi nhánh đang hoạt động:</Text>
              <View style={styles.metaRow}>
                {activeBranches.map((branch) => (
                  <Pressable
                    key={branch.branchId}
                    onPress={() => setDeptBranchId(branch.branchId)}
                    style={[styles.chip, deptBranchId === branch.branchId && styles.chipSelected]}
                  >
                    <Text style={styles.chipText}>{branch.name}</Text>
                  </Pressable>
                ))}
              </View>
              {state.fieldErrors.branchId && <Feedback error>{state.fieldErrors.branchId}</Feedback>}
              <Action
                label={editingDeptId ? 'Lưu khoa' : 'Tạo khoa'}
                onPress={() => void submitDepartment()}
                pending={state.busyAction === 'create-department' || state.busyAction === 'edit-department'}
                disabled={busy || !state.online}
              />
              {editingDeptId && <Action label="Hủy sửa" secondary disabled={busy} onPress={resetDeptForm} />}
            </View>
          )}
        </View>
      )}

      {state.online && (
        <Action
          label="Tải lại danh mục"
          secondary
          disabled={loading || busy}
          onPress={() => void feature.refresh(true)}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.ink, fontSize: 30, fontWeight: '800' },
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
  itemSelected: { borderColor: colors.accent, backgroundColor: '#E5F3EC' },
  itemBody: { gap: 4 },
  itemTitle: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  value: { color: colors.ink, fontSize: 15 },
  muted: { color: colors.muted, fontSize: 14 },
  chip: {
    borderWidth: 1, borderColor: colors.border, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 12,
    backgroundColor: colors.surface,
  },
  chipSelected: { borderColor: colors.accent, backgroundColor: colors.accentTint },
  chipText: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  rowActions: { flexDirection: 'row', gap: 8 },
  form: { gap: 10 },
  label: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  input: {
    color: colors.ink, borderColor: colors.border, borderWidth: 1, borderRadius: 10,
    minHeight: 48, paddingHorizontal: 12, fontSize: 16, backgroundColor: colors.surface,
  },
  invalid: { borderColor: colors.error },
});
