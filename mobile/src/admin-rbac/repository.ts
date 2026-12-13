import { isObject } from '../auth/contracts.ts';
import type { Reply } from '../auth/contracts.ts';
import {
  AdminRbacError, canAccessAdminRbac, parseAssignment, parseCreatedUser, parseEmployeeProfile,
  parsePatientProfile, parsePermission, parsePermissionList, parsePersonProfile, parseRole,
  parseRoleList, parseUser, parseUsersPage,
} from './contracts.ts';
import type {
  AdminRbacAccess, AdminRbacScope, AdminRbacSource, AdminUser, AdminUsersPage, AssignUserWireBody,
  CreatedUser, CreatePatientWireBody, CreatePermissionWireBody, CreatePersonWireBody,
  CreateRoleWireBody, CreateStaffWireBody, CreateUserWireBody, EditPermissionWireBody,
  EditUserWireBody, EmployeeProfile, PatientProfile, PermissionItem, PersonProfile, RoleItem,
  SetRolePermissionsWireBody, StaffAssignment,
} from './contracts.ts';
import type { PendingAdminRbacMutation } from './cache.ts';

function ensureAdmin(scope: AdminRbacScope) {
  if (!canAccessAdminRbac(scope.role)) {
    throw new AdminRbacError('forbidden', '3102', 403);
  }
}

function readEnvelope(
  access: AdminRbacAccess,
  reply: Reply,
  expectedStatuses: readonly number[],
  expectedCodes: readonly string[],
): unknown {
  const body = isObject(reply.body) ? reply.body : undefined;
  const code = typeof body?.code === 'string' ? body.code : undefined;

  if (reply.status === 401 || code === '3001' || code === '3002' || code === '3003') {
    access.invalidate('expired');
    throw new AdminRbacError('expired', code ?? '3002', 401);
  }
  if (reply.status === 403 || code === '3102' || code === '3106') {
    throw new AdminRbacError('forbidden', code ?? '3102', 403);
  }
  if (code === '3007') throw new AdminRbacError('user-not-found', '3007', reply.status);
  if (code === '3014') throw new AdminRbacError('person-not-found', '3014', reply.status);
  if (code === '3011') throw new AdminRbacError('person-has-user', '3011', reply.status);
  if (code === '3012') throw new AdminRbacError('person-has-patient', '3012', reply.status);
  if (code === '3013') throw new AdminRbacError('person-has-staff', '3013', reply.status);
  if (code === '3015') throw new AdminRbacError('his-duplicate', '3015', reply.status);
  if (reply.status === 409) throw new AdminRbacError('conflict', code ?? '409', 409);
  if (reply.status === 404 || code === '2006') {
    throw new AdminRbacError('not-found', code ?? '2006', 404);
  }
  if (reply.status === 400 || code === '2001' || code === '2002' || code === '2003' || code === '2004' || code === '2005') {
    throw new AdminRbacError('validation', code ?? '2003', 400);
  }
  if (reply.status >= 500 || code === '9999') {
    throw new AdminRbacError('server', code ?? '9999', reply.status);
  }
  if (!body || !code || !expectedStatuses.includes(reply.status) || !expectedCodes.includes(code)) {
    throw new AdminRbacError('data', code, reply.status);
  }
  return body.data;
}

export function matchesPendingMutation(
  pending: PendingAdminRbacMutation,
  state: {
    users?: readonly AdminUser[];
    userDetail?: AdminUser;
    roles?: readonly RoleItem[];
    permissions?: readonly PermissionItem[];
    rolePermissions?: readonly PermissionItem[];
  },
): boolean {
  switch (pending.kind) {
    case 'create-user':
      return Boolean(state.users?.some(
        (u) => !pending.existingUserIds.includes(u.userId) &&
          u.phone.toLowerCase() === pending.username.toLowerCase() &&
          u.roleId === pending.roleId,
      ));
    case 'edit-user': {
      const target = state.userDetail?.userId === pending.userId
        ? state.userDetail
        : state.users?.find((u) => u.userId === pending.userId);
      if (!target) return false;
      if (pending.username !== undefined && target.username !== pending.username) return false;
      if (pending.fullName !== undefined && target.fullName !== pending.fullName) return false;
      if (pending.roleId !== undefined && target.roleId !== pending.roleId) return false;
      if (pending.isActive !== undefined && target.isActive !== pending.isActive) return false;
      return true;
    }
    case 'delete-user':
      return Boolean(state.users && !state.users.some((u) => u.userId === pending.userId));
    case 'set-role-permissions': {
      if (!state.rolePermissions) return false;
      const got = state.rolePermissions.map((p) => p.permissionId).sort();
      const expected = [...pending.permissionIds].sort();
      return got.length === expected.length && got.every((id, idx) => id === expected[idx]);
    }
    case 'delete-role-permission':
      return Boolean(state.rolePermissions && !state.rolePermissions.some((p) => p.permissionId === pending.permissionId));
    case 'create-role':
      return Boolean(state.roles?.some(
        (r) => !pending.existingRoleIds.includes(r.roleId) && r.roleName === pending.roleName,
      ));
    case 'create-permission':
      return Boolean(state.permissions?.some(
        (p) => !pending.existingPermissionIds.includes(p.permissionId) && p.permissionName === pending.permissionName,
      ));
    case 'edit-permission':
      return Boolean(state.permissions?.some(
        (p) => p.permissionId === pending.permissionId && p.permissionName === pending.permissionName,
      ));
    case 'delete-permission':
      return Boolean(state.permissions && !state.permissions.some((p) => p.permissionId === pending.permissionId));
  }
}

export class AdminRbacRepository {
  private readonly source: AdminRbacSource;

  constructor(source: AdminRbacSource) {
    this.source = source;
  }

  async catalog(access: AdminRbacAccess, scope: AdminRbacScope,
    request: import('./contracts.ts').CatalogRequest, signal: AbortSignal) {
    ensureAdmin(scope);
    if (!this.source.catalog || ('id' in request && !/^[1-9][0-9]*$/.test(request.id))) throw new AdminRbacError('validation');
    const reply = await this.source.catalog(access, request, signal);
    const data = readEnvelope(access, reply, [200], ['1000']);
    if (request.method === 'DELETE') return { items: [], pages: 0 };
    if (!isObject(data)) throw new AdminRbacError('data');
    if ('id' in request) return { items: [data], pages: 1 };
    if (!Array.isArray(data.items) || !data.items.every(isObject) || data.page !== request.page ||
        typeof data.total_pages !== 'number' || !Number.isSafeInteger(data.total_pages)) throw new AdminRbacError('data');
    return { items: data.items as Record<string, unknown>[], pages: data.total_pages };
  }

  // 1. GET /api/v1/admin/users
  async listUsers(
    access: AdminRbacAccess,
    scope: AdminRbacScope,
    page: number,
    limit: number,
    signal: AbortSignal,
  ): Promise<AdminUsersPage> {
    ensureAdmin(scope);
    const reply = await this.source.listUsers(access, scope, page, limit, signal);
    return parseUsersPage(readEnvelope(access, reply, [200], ['1000']), page);
  }

  // 2. GET /api/v1/admin/users/{id}
  async getUserDetails(
    access: AdminRbacAccess,
    scope: AdminRbacScope,
    id: string,
    signal: AbortSignal,
  ): Promise<AdminUser> {
    ensureAdmin(scope);
    const reply = await this.source.getUserDetails(access, scope, id, signal);
    return parseUser(readEnvelope(access, reply, [200], ['1000']));
  }

  // 3. POST /api/v1/admin/persons
  async createPerson(
    access: AdminRbacAccess,
    scope: AdminRbacScope,
    body: CreatePersonWireBody,
    signal: AbortSignal,
  ): Promise<PersonProfile> {
    ensureAdmin(scope);
    const reply = await this.source.createPerson(access, scope, body, signal);
    return parsePersonProfile(readEnvelope(access, reply, [201, 200], ['1000']));
  }

  // 4. POST /api/v1/admin/users
  async createUser(
    access: AdminRbacAccess,
    scope: AdminRbacScope,
    body: CreateUserWireBody,
    signal: AbortSignal,
  ): Promise<CreatedUser> {
    ensureAdmin(scope);
    const reply = await this.source.createUser(access, scope, body, signal);
    return parseCreatedUser(readEnvelope(access, reply, [201, 200], ['1000']));
  }

  // 5. POST /api/v1/admin/patients
  async createPatient(
    access: AdminRbacAccess,
    scope: AdminRbacScope,
    body: CreatePatientWireBody,
    signal: AbortSignal,
  ): Promise<PatientProfile> {
    ensureAdmin(scope);
    const reply = await this.source.createPatient(access, scope, body, signal);
    return parsePatientProfile(readEnvelope(access, reply, [201, 200], ['1000']));
  }

  // 6. POST /api/v1/admin/staff
  async createStaff(
    access: AdminRbacAccess,
    scope: AdminRbacScope,
    body: CreateStaffWireBody,
    signal: AbortSignal,
  ): Promise<EmployeeProfile> {
    ensureAdmin(scope);
    const reply = await this.source.createStaff(access, scope, body, signal);
    return parseEmployeeProfile(readEnvelope(access, reply, [201, 200], ['1000']));
  }

  async updateStaffBranch(
    access: AdminRbacAccess,
    scope: AdminRbacScope,
    personId: string,
    branchId: number,
    signal: AbortSignal,
  ): Promise<EmployeeProfile> {
    ensureAdmin(scope);
    if (!this.source.updateStaffBranch) throw new AdminRbacError('forbidden');
    const reply = await this.source.updateStaffBranch(access, personId, branchId, signal);
    const staff = parseEmployeeProfile(readEnvelope(access, reply, [200], ['1000']));
    if (staff.personId !== personId || staff.branchId !== String(branchId)) throw new AdminRbacError('data');
    return staff;
  }

  // 7. PUT /api/v1/admin/users/{id}
  async editUser(
    access: AdminRbacAccess,
    scope: AdminRbacScope,
    id: string,
    body: EditUserWireBody,
    signal: AbortSignal,
  ): Promise<AdminUser> {
    ensureAdmin(scope);
    const reply = await this.source.editUser(access, scope, id, body, signal);
    return parseUser(readEnvelope(access, reply, [200], ['1000']));
  }

  // 8. DELETE /api/v1/admin/users/{id}
  async deleteUser(
    access: AdminRbacAccess,
    scope: AdminRbacScope,
    id: string,
    signal: AbortSignal,
  ): Promise<void> {
    ensureAdmin(scope);
    const reply = await this.source.deleteUser(access, scope, id, signal);
    readEnvelope(access, reply, [200], ['1000']);
  }

  // 9. POST /api/v1/admin/users/assign
  async assignUser(
    access: AdminRbacAccess,
    scope: AdminRbacScope,
    body: AssignUserWireBody,
    signal: AbortSignal,
  ): Promise<StaffAssignment> {
    ensureAdmin(scope);
    const reply = await this.source.assignUser(access, scope, body, signal);
    return parseAssignment(readEnvelope(access, reply, [200, 201], ['1000']));
  }

  // 10. PUT /api/v1/permissions/{id}
  async editPermission(
    access: AdminRbacAccess,
    scope: AdminRbacScope,
    id: string,
    body: EditPermissionWireBody,
    signal: AbortSignal,
  ): Promise<PermissionItem> {
    ensureAdmin(scope);
    const reply = await this.source.editPermission(access, scope, id, body, signal);
    return parsePermission(readEnvelope(access, reply, [200], ['1000']));
  }

  // 11. DELETE /api/v1/permissions/{id}
  async deletePermission(
    access: AdminRbacAccess,
    scope: AdminRbacScope,
    id: string,
    signal: AbortSignal,
  ): Promise<void> {
    ensureAdmin(scope);
    const reply = await this.source.deletePermission(access, scope, id, signal);
    readEnvelope(access, reply, [200], ['1000']);
  }

  // 12. POST /api/v1/roles/{role_id}/permissions
  async setRolePermissions(
    access: AdminRbacAccess,
    scope: AdminRbacScope,
    roleId: string,
    body: SetRolePermissionsWireBody,
    signal: AbortSignal,
  ): Promise<void> {
    ensureAdmin(scope);
    const reply = await this.source.setRolePermissions(access, scope, roleId, body, signal);
    readEnvelope(access, reply, [200], ['1000']);
  }

  // 13. GET /api/v1/roles/{role_id}/permissions (non-admin strictly restricted to own roleId)
  async getRolePermissions(
    access: AdminRbacAccess,
    scope: AdminRbacScope,
    roleId: string,
    signal: AbortSignal,
  ): Promise<PermissionItem[]> {
    if (!canAccessAdminRbac(scope.role) && scope.roleId !== roleId) {
      throw new AdminRbacError('forbidden', '3102', 403);
    }
    const reply = await this.source.getRolePermissions(access, scope, roleId, signal);
    return parsePermissionList(readEnvelope(access, reply, [200], ['1000']));
  }

  async getOwnPermissions(
    access: AdminRbacAccess,
    scope: AdminRbacScope,
    signal: AbortSignal,
  ): Promise<PermissionItem[]> {
    const reply = await this.source.getOwnPermissions(access, scope, signal);
    return parsePermissionList(readEnvelope(access, reply, [200], ['1000']));
  }

  // 14. DELETE /api/v1/roles/{role_id}/permissions/{permission_id}
  async deleteRolePermission(
    access: AdminRbacAccess,
    scope: AdminRbacScope,
    roleId: string,
    permissionId: string,
    signal: AbortSignal,
  ): Promise<void> {
    ensureAdmin(scope);
    const reply = await this.source.deleteRolePermission(access, scope, roleId, permissionId, signal);
    readEnvelope(access, reply, [200], ['1000']);
  }

  // 15. POST /api/v1/roles
  async createRole(
    access: AdminRbacAccess,
    scope: AdminRbacScope,
    body: CreateRoleWireBody,
    signal: AbortSignal,
  ): Promise<RoleItem> {
    ensureAdmin(scope);
    const reply = await this.source.createRole(access, scope, body, signal);
    return parseRole(readEnvelope(access, reply, [201, 200], ['1000']));
  }

  // 16. GET /api/v1/roles
  async listRoles(
    access: AdminRbacAccess,
    scope: AdminRbacScope,
    signal: AbortSignal,
  ): Promise<RoleItem[]> {
    ensureAdmin(scope);
    const reply = await this.source.listRoles(access, scope, signal);
    return parseRoleList(readEnvelope(access, reply, [200], ['1000']));
  }

  // 17. POST /api/v1/permissions
  async createPermission(
    access: AdminRbacAccess,
    scope: AdminRbacScope,
    body: CreatePermissionWireBody,
    signal: AbortSignal,
  ): Promise<PermissionItem> {
    ensureAdmin(scope);
    const reply = await this.source.createPermission(access, scope, body, signal);
    return parsePermission(readEnvelope(access, reply, [201, 200], ['1000']));
  }

  // 18. GET /api/v1/permissions
  async listPermissions(
    access: AdminRbacAccess,
    scope: AdminRbacScope,
    signal: AbortSignal,
  ): Promise<PermissionItem[]> {
    ensureAdmin(scope);
    const reply = await this.source.listPermissions(access, scope, signal);
    return parsePermissionList(readEnvelope(access, reply, [200], ['1000']));
  }
}
