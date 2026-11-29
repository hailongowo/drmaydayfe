import type { Reply } from '../auth/contracts.ts';
import {
  AdminRbacError, allowedOccupations, personPhonePattern,
} from './contracts.ts';
import type {
  AdminRbacAccess, AdminRbacScope, AdminRbacSource, AssignUserWireBody, CreatePatientWireBody,
  CreatePermissionWireBody, CreatePersonWireBody, CreateRoleWireBody, CreateStaffWireBody,
  CreateUserWireBody, EditPermissionWireBody, EditUserWireBody, SetRolePermissionsWireBody,
} from './contracts.ts';

type StoredPerson = {
  person_id: number;
  full_name: string;
  phone_number: string;
  date_of_birth?: string;
  gender?: string;
  province_city?: string;
  ward_commune?: string;
  address_line?: string;
  created_at: string;
  updated_at: string;
};

type StoredUser = {
  user_id: string;
  person_id: number;
  full_name: string;
  phone: string;
  role_id: string;
  is_active: '1' | '0';
  created_at: string;
  updated_at: string;
};

type StoredPatient = {
  person_id: number;
  his_code?: string;
  occupation?: string;
  ethnicity?: string;
  health_insurance_number?: string;
  health_insurance_valid_until?: string;
  emergency_contact_name_address?: string;
  emergency_contact_phone?: string;
};

type StoredStaff = {
  staff_id: string;
  person_id: number;
  branch_id: number;
};

type StoredRole = {
  role_id: string;
  role_name: string;
  description: string;
  parent_role_id: string | null;
};

type StoredPermission = {
  permission_id: string;
  permission_name: string;
  description: string;
  group_name?: string;
};

const defaultBranches = new Set(['1', '2', '3']);
const defaultDepartmentsByBranch: Record<string, string[]> = {
  '1': ['101', '102'],
  '2': ['201'],
};
const defaultRoomsByDept: Record<string, string[]> = {
  '101': ['11'],
  '102': ['12'],
  '201': ['21'],
};

function ok(data?: unknown): Reply {
  return data === undefined
    ? { status: 200, body: { code: '1000', message: 'Thành công' } }
    : { status: 200, body: { code: '1000', message: 'Thành công', data } };
}

function created(data: unknown): Reply {
  return { status: 201, body: { code: '1001', message: 'Tạo thành công', data } };
}

function fail(status: number, code: string, message: string): Reply {
  return { status, body: { code, message } };
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  if (ms <= 0) {
    return signal.aborted ? Promise.reject(new AdminRbacError('scope')) : Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      reject(new AdminRbacError('scope'));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    if (signal.aborted) onAbort();
    else signal.addEventListener('abort', onAbort);
  });
}

export class MockAdminRbacSource implements AdminRbacSource {
  private scenario: string;
  private readonly delayOverride?: number;
  private failCreateUserRemaining: number;
  private nextPersonId = 52;
  private nextUserId = 43;
  private nextStaffId = 10;
  private nextRoleId = 5;
  private nextPermissionId = 4;

  private readonly persons = new Map<number, StoredPerson>();
  private readonly users = new Map<string, StoredUser>();
  private readonly patients = new Map<number, StoredPatient>();
  private readonly staff = new Map<number, StoredStaff>();
  private readonly assignments = new Map<string, { staff_id: string; user_id: string; branch_id: string; department_id: string; room_id: string }>();
  private readonly roles = new Map<string, StoredRole>();
  private readonly permissions = new Map<string, StoredPermission>();
  private readonly rolePermissions = new Map<string, string[]>();

  constructor(scenario = 'happy', delayOverride?: number) {
    this.scenario = scenario;
    this.delayOverride = delayOverride;
    this.failCreateUserRemaining = scenario === 'user-create-fail' ? 1 : 0;
    this.seed();
  }

  setScenario(next: string) {
    this.scenario = next;
    this.failCreateUserRemaining = next === 'user-create-fail' ? 1 : 0;
  }

  private seed() {
    const now = '2026-11-25T02:00:00Z';
    this.persons.set(1041, {
      person_id: 1041,
      full_name: 'Nguyễn An (QA)',
      phone_number: '0900000041',
      date_of_birth: '1998-03-12',
      gender: 'Nam',
      created_at: now,
      updated_at: now,
    });
    this.persons.set(1042, {
      person_id: 1042,
      full_name: 'Bác sĩ (QA)',
      phone_number: '0900000042',
      date_of_birth: '1988-06-15',
      gender: 'Nam',
      created_at: now,
      updated_at: now,
    });

    this.users.set('41', {
      user_id: '41',
      person_id: 1041,
      full_name: 'Nguyễn An (QA)',
      phone: '0900000041',
      role_id: '4',
      is_active: '1',
      created_at: now,
      updated_at: now,
    });
    this.users.set('42', {
      user_id: '42',
      person_id: 1042,
      full_name: 'Bác sĩ (QA)',
      phone: '0900000042',
      role_id: '2',
      is_active: '1',
      created_at: now,
      updated_at: now,
    });

    this.patients.set(1041, {
      person_id: 1041,
      his_code: 'HIS-QA-1041',
      occupation: 'Khac',
    });
    this.staff.set(1042, {
      staff_id: '1',
      person_id: 1042,
      branch_id: 1,
    });

    this.roles.set('1', { role_id: '1', role_name: 'admin', description: 'Quản trị hệ thống', parent_role_id: null });
    this.roles.set('2', { role_id: '2', role_name: 'bac_si', description: 'Bác sĩ điều trị', parent_role_id: '1' });
    this.roles.set('3', { role_id: '3', role_name: 'dieu_duong', description: 'Điều dưỡng hỗ trợ', parent_role_id: '1' });
    this.roles.set('4', { role_id: '4', role_name: 'benh_nhan', description: 'Bệnh nhân sử dụng ứng dụng', parent_role_id: null });

    this.permissions.set('1', {
      permission_id: '1',
      permission_name: 'view_medical_records',
      description: 'Xem hồ sơ bệnh án',
      group_name: 'CLINICAL',
    });
    this.permissions.set('2', {
      permission_id: '2',
      permission_name: 'manage_clinical',
      description: 'Quản lý khám lâm sàng',
      group_name: 'CLINICAL',
    });
    this.permissions.set('3', {
      permission_id: '3',
      permission_name: 'manage_users_v1',
      description: 'Quản trị người dùng và phân quyền',
      group_name: 'USER_MANAGEMENT',
    });

    this.rolePermissions.set('1', ['1', '2', '3']);
    this.rolePermissions.set('2', ['1', '2']);
    this.rolePermissions.set('3', ['1']);
    this.rolePermissions.set('4', ['1']);
  }

  private delayMs(): number {
    if (this.delayOverride !== undefined) return this.delayOverride;
    return this.scenario === 'slow' ? 2_000 : 250;
  }

  private async run(
    scope: AdminRbacScope,
    kind: 'read' | 'write',
    requireAdmin: boolean,
    signal: AbortSignal,
    handler: () => Reply,
  ): Promise<Reply> {
    if (this.scenario === 'offline-before') {
      throw new AdminRbacError(kind === 'write' ? 'unsent' : 'offline');
    }
    await wait(this.delayMs(), signal);
    if (signal.aborted) throw new AdminRbacError('scope');

    if (this.scenario === 'unauthorized') return fail(401, '3002', 'Phiên hết hạn');
    if (this.scenario === 'forbidden') return fail(403, '3102', 'Yêu cầu quyền quản trị viên');
    if (this.scenario === 'bad-request') return fail(400, '2003', 'Kiểm tra hồ sơ người và vai trò.');
    if (this.scenario === 'not-found') return fail(404, '2006', 'Không tìm thấy tài nguyên');
    if (this.scenario === 'server-error') return fail(500, '9999', 'Lỗi hệ thống nội bộ');
    if (this.scenario === 'malformed') return ok('malformed-payload');

    if (requireAdmin && scope.role !== 'admin') {
      return fail(403, '3102', 'Yêu cầu quyền quản trị viên');
    }

    const result = handler();
    if (this.scenario === 'offline-after' && kind === 'write') {
      throw new AdminRbacError('offline-after');
    }
    return result;
  }

  // 1. GET /api/v1/admin/users
  listUsers(_access: AdminRbacAccess, scope: AdminRbacScope, page: number, limit: number, signal: AbortSignal) {
    return this.run(scope, 'read', true, signal, () => {
      if (this.scenario === 'empty') {
        return ok({ content: [], number: 0, totalElements: 0, totalPages: 0 });
      }
      const all = Array.from(this.users.values()).map(({ person_id: _p, ...wire }) => wire);
      const safePage = Math.max(page, 1);
      const safeLimit = limit > 0 ? limit : 20;
      const start = (safePage - 1) * safeLimit;
      const content = all.slice(start, start + safeLimit);
      const totalElements = all.length;
      const totalPages = totalElements === 0 ? 0 : Math.ceil(totalElements / safeLimit);
      return ok({
        content,
        number: safePage - 1,
        totalElements,
        totalPages,
      });
    });
  }

  // 2. GET /api/v1/admin/users/{id}
  getUserDetails(_access: AdminRbacAccess, scope: AdminRbacScope, id: string, signal: AbortSignal) {
    return this.run(scope, 'read', true, signal, () => {
      const user = this.users.get(id);
      if (!user) return fail(404, '3007', 'Không tìm thấy tài khoản người dùng');
      const { person_id: _p, ...wire } = user;
      return ok(wire);
    });
  }

  // 3. POST /api/v1/admin/persons
  createPerson(_access: AdminRbacAccess, scope: AdminRbacScope, body: CreatePersonWireBody, signal: AbortSignal) {
    return this.run(scope, 'write', true, signal, () => {
      if (!body.full_name?.trim() || !body.phone_number?.trim()) {
        return fail(400, '2001', 'Thiếu tham số bắt buộc');
      }
      if (!personPhonePattern.test(body.phone_number.trim())) {
        return fail(400, '2004', 'Định dạng số điện thoại không hợp lệ');
      }
      const id = this.nextPersonId++;
      const now = '2026-11-27T10:00:00Z';
      const person: StoredPerson = {
        person_id: id,
        full_name: body.full_name.trim(),
        phone_number: body.phone_number.trim(),
        ...(body.date_of_birth ? { date_of_birth: body.date_of_birth } : {}),
        ...(body.gender ? { gender: body.gender } : {}),
        ...(body.province_city ? { province_city: body.province_city } : {}),
        ...(body.ward_commune ? { ward_commune: body.ward_commune } : {}),
        ...(body.address_line ? { address_line: body.address_line } : {}),
        created_at: now,
        updated_at: now,
      };
      this.persons.set(id, person);
      return created(person);
    });
  }

  // 4. POST /api/v1/admin/users
  createUser(_access: AdminRbacAccess, scope: AdminRbacScope, body: CreateUserWireBody, signal: AbortSignal) {
    return this.run(scope, 'write', true, signal, () => {
      if (this.failCreateUserRemaining > 0) {
        this.failCreateUserRemaining -= 1;
        return fail(500, '9999', 'Lỗi hệ thống nội bộ');
      }
      const person = this.persons.get(body.person_id);
      if (!person) return fail(404, '3014', 'Không tìm thấy người');
      if (Array.from(this.users.values()).some((u) => u.person_id === body.person_id)) {
        return fail(409, '3011', 'Người đã có tài khoản');
      }
      if (!this.roles.has(String(body.role_id))) {
        return fail(400, '2003', 'Vai trò không tồn tại');
      }
      const username = body.username?.trim();
      if (!username || !body.password?.trim()) {
        return fail(400, '2001', 'Thiếu tham số bắt buộc');
      }
      if (Array.from(this.users.values()).some((u) => u.phone.toLowerCase() === username.toLowerCase())) {
        return fail(400, '2003', 'Tên đăng nhập không hợp lệ');
      }
      const userIdNum = this.nextUserId++;
      const now = '2026-11-27T10:05:00Z';
      const isActive = body.is_active ?? true;
      this.users.set(String(userIdNum), {
        user_id: String(userIdNum),
        person_id: person.person_id,
        full_name: person.full_name,
        phone: username,
        role_id: String(body.role_id),
        is_active: isActive ? '1' : '0',
        created_at: now,
        updated_at: now,
      });
      return created({
        user_id: userIdNum,
        person_id: person.person_id,
        role_id: body.role_id,
        username,
        is_active: isActive,
        created_at: now,
        updated_at: now,
      });
    });
  }

  // 5. POST /api/v1/admin/patients
  createPatient(_access: AdminRbacAccess, scope: AdminRbacScope, body: CreatePatientWireBody, signal: AbortSignal) {
    return this.run(scope, 'write', true, signal, () => {
      if (!this.persons.has(body.person_id)) return fail(404, '3014', 'Không tìm thấy người');
      if (this.patients.has(body.person_id)) return fail(409, '3012', 'Người đã có hồ sơ bệnh nhân');
      if (body.his_code && Array.from(this.patients.values()).some((p) => p.his_code === body.his_code)) {
        return fail(409, '3015', 'Mã HIS bệnh nhân đã tồn tại');
      }
      if (body.occupation && !allowedOccupations.includes(body.occupation as (typeof allowedOccupations)[number])) {
        return fail(400, '2003', 'Giá trị tham số không hợp lệ');
      }
      if (body.emergency_contact_phone && !personPhonePattern.test(body.emergency_contact_phone)) {
        return fail(400, '2004', 'Định dạng số điện thoại không hợp lệ');
      }
      const record: StoredPatient = { ...body };
      this.patients.set(body.person_id, record);
      return created(record);
    });
  }

  // 6. POST /api/v1/admin/staff
  createStaff(_access: AdminRbacAccess, scope: AdminRbacScope, body: CreateStaffWireBody, signal: AbortSignal) {
    return this.run(scope, 'write', true, signal, () => {
      if (!this.persons.has(body.person_id)) return fail(404, '3014', 'Không tìm thấy người');
      if (!defaultBranches.has(String(body.branch_id))) {
        return fail(400, '2003', 'Chi nhánh không tồn tại');
      }
      if (this.staff.has(body.person_id)) return fail(409, '3013', 'Người đã có hồ sơ nhân viên');
      const staffId = String(this.nextStaffId++);
      this.staff.set(body.person_id, { staff_id: staffId, person_id: body.person_id, branch_id: body.branch_id });
      return created({ person_id: body.person_id, branch_id: body.branch_id });
    });
  }

  // 7. PUT /api/v1/admin/users/{id}
  editUser(_access: AdminRbacAccess, scope: AdminRbacScope, id: string, body: EditUserWireBody, signal: AbortSignal) {
    return this.run(scope, 'write', true, signal, () => {
      const user = this.users.get(id);
      if (!user) return fail(404, '3007', 'Không tìm thấy tài khoản người dùng');
      if (body.role_id !== undefined && !this.roles.has(body.role_id)) {
        return fail(400, '2003', 'Vai trò không tồn tại');
      }
      const updated: StoredUser = {
        ...user,
        full_name: body.full_name?.trim() || user.full_name,
        role_id: body.role_id ?? user.role_id,
        is_active: body.is_active !== undefined
          ? (body.is_active === '1' || body.is_active.toLowerCase() === 'true' ? '1' : '0')
          : user.is_active,
        updated_at: '2026-11-27T10:15:00Z',
      };
      this.users.set(id, updated);
      const { person_id: _p, ...wire } = updated;
      return ok(wire);
    });
  }

  // 8. DELETE /api/v1/admin/users/{id}
  deleteUser(_access: AdminRbacAccess, scope: AdminRbacScope, id: string, signal: AbortSignal) {
    return this.run(scope, 'write', true, signal, () => {
      if (!this.users.has(id)) return fail(404, '3007', 'Không tìm thấy tài khoản người dùng');
      this.users.delete(id);
      this.assignments.delete(id);
      return ok({});
    });
  }

  // 9. POST /api/v1/admin/users/assign
  assignUser(_access: AdminRbacAccess, scope: AdminRbacScope, body: AssignUserWireBody, signal: AbortSignal) {
    return this.run(scope, 'write', true, signal, () => {
      const user = this.users.get(body.user_id);
      if (!user) return fail(404, '3007', 'Không tìm thấy tài khoản người dùng');
      const validDepts = defaultDepartmentsByBranch[body.branch_id] ?? [];
      const validRooms = defaultRoomsByDept[body.department_id] ?? [];
      if (!defaultBranches.has(body.branch_id) || !validDepts.includes(body.department_id) || !validRooms.includes(body.room_id)) {
        return fail(400, '2003', 'Phòng hoặc khoa không hợp lệ');
      }
      const staffId = this.staff.get(user.person_id)?.staff_id ?? String(this.nextStaffId++);
      const assigned = {
        staff_id: staffId,
        user_id: body.user_id,
        branch_id: body.branch_id,
        department_id: body.department_id,
        room_id: body.room_id,
      };
      this.assignments.set(body.user_id, assigned);
      return ok(assigned);
    });
  }

  // 10. PUT /api/v1/permissions/{id}
  editPermission(_access: AdminRbacAccess, scope: AdminRbacScope, id: string, body: EditPermissionWireBody, signal: AbortSignal) {
    return this.run(scope, 'write', true, signal, () => {
      const current = this.permissions.get(id);
      if (!current) return fail(404, '2006', 'Không tìm thấy quyền hạn');
      const nextName = body.permission_name?.trim() || current.permission_name;
      if (Array.from(this.permissions.values()).some((p) => p.permission_id !== id && p.permission_name === nextName)) {
        return fail(400, '2005', 'Tên quyền hạn đã tồn tại');
      }
      const updated: StoredPermission = {
        ...current,
        permission_name: nextName,
        description: body.description !== undefined ? body.description : current.description,
        group_name: body.group_name !== undefined ? body.group_name : current.group_name,
      };
      this.permissions.set(id, updated);
      return ok(updated);
    });
  }

  // 11. DELETE /api/v1/permissions/{id}
  deletePermission(_access: AdminRbacAccess, scope: AdminRbacScope, id: string, signal: AbortSignal) {
    return this.run(scope, 'write', true, signal, () => {
      if (!this.permissions.has(id)) return fail(404, '2006', 'Không tìm thấy quyền hạn');
      this.permissions.delete(id);
      for (const [roleId, permIds] of this.rolePermissions.entries()) {
        this.rolePermissions.set(roleId, permIds.filter((pid) => pid !== id));
      }
      return ok();
    });
  }

  // 12. POST /api/v1/roles/{role_id}/permissions
  setRolePermissions(
    _access: AdminRbacAccess,
    scope: AdminRbacScope,
    roleId: string,
    body: SetRolePermissionsWireBody,
    signal: AbortSignal,
  ) {
    return this.run(scope, 'write', true, signal, () => {
      if (!this.roles.has(roleId)) return fail(404, '2006', 'Không tìm thấy vai trò');
      if (!Array.isArray(body.permission_ids)) return fail(400, '2005', 'Danh sách permission_ids không hợp lệ');
      const uniqueIds: string[] = [];
      for (const id of body.permission_ids) {
        if (!this.permissions.has(id)) return fail(400, '2005', 'Quyền hạn không tồn tại');
        if (!uniqueIds.includes(id)) uniqueIds.push(id);
      }
      this.rolePermissions.set(roleId, uniqueIds);
      return ok();
    });
  }

  // 13. GET /api/v1/roles/{role_id}/permissions
  getRolePermissions(_access: AdminRbacAccess, scope: AdminRbacScope, roleId: string, signal: AbortSignal) {
    return this.run(scope, 'read', false, signal, () => {
      if (scope.role !== 'admin' && scope.roleId !== roleId) {
        return fail(403, '3102', 'Yêu cầu quyền quản trị viên');
      }
      if (!this.roles.has(roleId)) return fail(404, '2006', 'Không tìm thấy vai trò');
      if (this.scenario === 'empty') return ok([]);
      const permIds = this.rolePermissions.get(roleId) ?? [];
      const list = permIds
        .map((id) => this.permissions.get(id))
        .filter((item): item is StoredPermission => Boolean(item));
      return ok(list);
    });
  }

  getOwnPermissions(access: AdminRbacAccess, scope: AdminRbacScope, signal: AbortSignal) {
    return this.getRolePermissions(access, scope, scope.roleId, signal);
  }

  // 14. DELETE /api/v1/roles/{role_id}/permissions/{permission_id}
  deleteRolePermission(
    _access: AdminRbacAccess,
    scope: AdminRbacScope,
    roleId: string,
    permissionId: string,
    signal: AbortSignal,
  ) {
    return this.run(scope, 'write', true, signal, () => {
      if (!this.roles.has(roleId)) return fail(404, '2006', 'Không tìm thấy vai trò');
      if (!this.permissions.has(permissionId)) return fail(404, '2006', 'Không tìm thấy quyền hạn');
      const current = this.rolePermissions.get(roleId) ?? [];
      if (!current.includes(permissionId)) return fail(404, '2006', 'Vai trò chưa được gán quyền này');
      this.rolePermissions.set(roleId, current.filter((id) => id !== permissionId));
      return ok();
    });
  }

  // 15. POST /api/v1/roles
  createRole(_access: AdminRbacAccess, scope: AdminRbacScope, body: CreateRoleWireBody, signal: AbortSignal) {
    return this.run(scope, 'write', true, signal, () => {
      const name = body.role_name?.trim();
      if (!name) return fail(400, '2001', 'Thiếu tên vai trò');
      if (Array.from(this.roles.values()).some((r) => r.role_name.toLowerCase() === name.toLowerCase())) {
        return fail(409, '2005', 'Vai trò đã tồn tại');
      }
      const parentId = body.parent_role_id ? body.parent_role_id.trim() : null;
      if (parentId && !this.roles.has(parentId)) {
        return fail(400, '2003', 'Vai trò cha không tồn tại');
      }
      const id = String(this.nextRoleId++);
      const role: StoredRole = {
        role_id: id,
        role_name: name,
        description: body.description?.trim() ?? '',
        parent_role_id: parentId,
      };
      this.roles.set(id, role);
      this.rolePermissions.set(id, []);
      return created(role);
    });
  }

  // 16. GET /api/v1/roles
  listRoles(_access: AdminRbacAccess, scope: AdminRbacScope, signal: AbortSignal) {
    return this.run(scope, 'read', true, signal, () => {
      if (this.scenario === 'empty') return ok([]);
      return ok(Array.from(this.roles.values()));
    });
  }

  // 17. POST /api/v1/permissions
  createPermission(_access: AdminRbacAccess, scope: AdminRbacScope, body: CreatePermissionWireBody, signal: AbortSignal) {
    return this.run(scope, 'write', true, signal, () => {
      const name = body.permission_name?.trim();
      if (!name) return fail(400, '2001', 'Thiếu tên quyền');
      if (Array.from(this.permissions.values()).some((p) => p.permission_name.toLowerCase() === name.toLowerCase())) {
        return fail(409, '2005', 'Quyền đã tồn tại');
      }
      const id = String(this.nextPermissionId++);
      const perm: StoredPermission = {
        permission_id: id,
        permission_name: name,
        description: body.description?.trim() ?? '',
        ...(body.group_name?.trim() ? { group_name: body.group_name.trim() } : {}),
      };
      this.permissions.set(id, perm);
      return created(perm);
    });
  }

  // 18. GET /api/v1/permissions
  listPermissions(_access: AdminRbacAccess, scope: AdminRbacScope, signal: AbortSignal) {
    return this.run(scope, 'read', true, signal, () => {
      if (this.scenario === 'empty') return ok([]);
      return ok(Array.from(this.permissions.values()));
    });
  }
}
