import { AuthError } from '../auth/issues.ts';
import { apiOrigin, requestApi } from '../auth/remote.ts';
import { AdminRbacError } from './contracts.ts';
import type {
  AdminRbacAccess, AdminRbacScope, AdminRbacSource, AssignUserWireBody, CreatePatientWireBody,
  CreatePermissionWireBody, CreatePersonWireBody, CreateRoleWireBody, CreateStaffWireBody,
  CreateUserWireBody, EditPermissionWireBody, EditUserWireBody, SetRolePermissionsWireBody,
} from './contracts.ts';

type FetchFn = Parameters<typeof requestApi>[0];

export class RemoteAdminRbacSource implements AdminRbacSource {
  private readonly origin: string | undefined;
  private readonly fetch: FetchFn;
  private readonly allowLocalHttp: boolean;

  constructor(origin: string | undefined, fetch: FetchFn, allowLocalHttp = false) {
    this.origin = origin;
    this.fetch = fetch;
    this.allowLocalHttp = allowLocalHttp;
  }

  // 1–7: Real /api/v1/admin/* endpoints
  listUsers(access: AdminRbacAccess, _scope: AdminRbacScope, page: number, limit: number, signal: AbortSignal) {
    const query = `?page=${encodeURIComponent(String(page))}&limit=${encodeURIComponent(String(limit))}`;
    return this.send(access, `/api/v1/admin/users${query}`, 'GET', signal);
  }

  getUserDetails(access: AdminRbacAccess, _scope: AdminRbacScope, id: string, signal: AbortSignal) {
    return this.send(access, `/api/v1/admin/users/${encodeURIComponent(id)}`, 'GET', signal);
  }

  createPerson(access: AdminRbacAccess, _scope: AdminRbacScope, body: CreatePersonWireBody, signal: AbortSignal) {
    return this.send(access, '/api/v1/admin/persons', 'POST', signal, body);
  }

  createUser(access: AdminRbacAccess, _scope: AdminRbacScope, body: CreateUserWireBody, signal: AbortSignal) {
    return this.send(access, '/api/v1/admin/users', 'POST', signal, body);
  }

  createPatient(access: AdminRbacAccess, _scope: AdminRbacScope, body: CreatePatientWireBody, signal: AbortSignal) {
    return this.send(access, '/api/v1/admin/patients', 'POST', signal, body);
  }

  createStaff(access: AdminRbacAccess, _scope: AdminRbacScope, body: CreateStaffWireBody, signal: AbortSignal) {
    return this.send(access, '/api/v1/admin/staff', 'POST', signal, body);
  }

  editUser(access: AdminRbacAccess, _scope: AdminRbacScope, id: string, body: EditUserWireBody, signal: AbortSignal) {
    return this.send(access, `/api/v1/admin/users/${encodeURIComponent(id)}`, 'PUT', signal, body);
  }

  // 8–9: [MISSING] admin user endpoints — return unsupported with 0 HTTP calls.
  deleteUser(_access: AdminRbacAccess, _scope: AdminRbacScope, _id: string, _signal: AbortSignal): Promise<never> {
    return Promise.reject(new AdminRbacError('unsupported'));
  }

  assignUser(_access: AdminRbacAccess, _scope: AdminRbacScope, _body: AssignUserWireBody, _signal: AbortSignal): Promise<never> {
    return Promise.reject(new AdminRbacError('unsupported'));
  }

  // 10–14: Real RBAC endpoints
  editPermission(access: AdminRbacAccess, _scope: AdminRbacScope, id: string, body: EditPermissionWireBody, signal: AbortSignal) {
    return this.send(access, `/api/v1/permissions/${encodeURIComponent(id)}`, 'PUT', signal, body);
  }

  deletePermission(access: AdminRbacAccess, _scope: AdminRbacScope, id: string, signal: AbortSignal) {
    return this.send(access, `/api/v1/permissions/${encodeURIComponent(id)}`, 'DELETE', signal);
  }

  setRolePermissions(
    access: AdminRbacAccess,
    _scope: AdminRbacScope,
    roleId: string,
    body: SetRolePermissionsWireBody,
    signal: AbortSignal,
  ) {
    return this.send(access, `/api/v1/roles/${encodeURIComponent(roleId)}/permissions`, 'POST', signal, body);
  }

  getRolePermissions(access: AdminRbacAccess, _scope: AdminRbacScope, roleId: string, signal: AbortSignal) {
    return this.send(access, `/api/v1/roles/${encodeURIComponent(roleId)}/permissions`, 'GET', signal);
  }

  deleteRolePermission(
    access: AdminRbacAccess,
    _scope: AdminRbacScope,
    roleId: string,
    permissionId: string,
    signal: AbortSignal,
  ) {
    return this.send(
      access,
      `/api/v1/roles/${encodeURIComponent(roleId)}/permissions/${encodeURIComponent(permissionId)}`,
      'DELETE',
      signal,
    );
  }

  // 15–18: [MISSING] RBAC endpoints — return unsupported with 0 HTTP calls.
  createRole(_access: AdminRbacAccess, _scope: AdminRbacScope, _body: CreateRoleWireBody, _signal: AbortSignal): Promise<never> {
    return Promise.reject(new AdminRbacError('unsupported'));
  }

  listRoles(_access: AdminRbacAccess, _scope: AdminRbacScope, _signal: AbortSignal): Promise<never> {
    return Promise.reject(new AdminRbacError('unsupported'));
  }

  createPermission(
    _access: AdminRbacAccess,
    _scope: AdminRbacScope,
    _body: CreatePermissionWireBody,
    _signal: AbortSignal,
  ): Promise<never> {
    return Promise.reject(new AdminRbacError('unsupported'));
  }

  listPermissions(_access: AdminRbacAccess, _scope: AdminRbacScope, _signal: AbortSignal): Promise<never> {
    return Promise.reject(new AdminRbacError('unsupported'));
  }

  private async send(
    access: AdminRbacAccess,
    path: string,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    signal: AbortSignal,
    body?: object,
  ) {
    try {
      const url = apiOrigin(this.origin, this.allowLocalHttp) + path;
      return await access.authorize((token) => requestApi(this.fetch, url, 10_000, {
        method, token, signal, body,
      }), signal);
    } catch (error) {
      if (error instanceof AdminRbacError) throw error;
      if (error instanceof AuthError) {
        if (error.issue === 'timeout') throw new AdminRbacError('timeout');
        if (error.issue === 'offline') throw new AdminRbacError('offline');
        throw new AdminRbacError('server');
      }
      throw new AdminRbacError('server');
    }
  }
}
