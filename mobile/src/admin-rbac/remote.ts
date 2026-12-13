import { AuthError } from '../auth/issues.ts';
import { apiOrigin, requestApi } from '../auth/remote.ts';
import { isObject } from '../auth/contracts.ts';
import { collectApiPages } from '../auth/pagination.ts';
import { AdminRbacError } from './contracts.ts';
import type {
  AdminRbacAccess, AdminRbacScope, AdminRbacSource, CreatePatientWireBody,
  CreatePersonWireBody, CreateRoleWireBody, CreateStaffWireBody,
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

  catalog(access: AdminRbacAccess, request: import('./contracts.ts').CatalogRequest, signal: AbortSignal) {
    const { kind, method } = request;
    const base = kind === 'roles' || kind === 'permissions' ? '/api/v1/' : '/api/v1/admin/';
    const suffix = 'id' in request ? '/' + encodeURIComponent(request.id)
      : '?page=' + request.page + '&page_size=15' + (request.keyword ? '&keyword=' + encodeURIComponent(request.keyword) : '');
    return this.send(access, base + kind + suffix, method, signal, 'body' in request ? request.body : undefined);
  }

  // 1–7: Real /api/v1/admin/* endpoints
  listUsers(access: AdminRbacAccess, _scope: AdminRbacScope, page: number, limit: number, signal: AbortSignal) {
    const query = `?page=${encodeURIComponent(String(page))}&page_size=${encodeURIComponent(String(limit))}`;
    return this.send(access, `/api/v1/admin/users${query}`, 'GET', signal);
  }

  getUserDetails(access: AdminRbacAccess, _scope: AdminRbacScope, id: string, signal: AbortSignal) {
    return this.send(access, `/api/v1/admin/users/${encodeURIComponent(id)}`, 'GET', signal);
  }

  createPerson(access: AdminRbacAccess, _scope: AdminRbacScope, body: CreatePersonWireBody, signal: AbortSignal) {
    const { address_line, ...person } = body;
    return this.send(access, '/api/v1/admin/persons', 'POST', signal, { ...person, street_address: address_line });
  }

  createUser(access: AdminRbacAccess, _scope: AdminRbacScope, body: CreateUserWireBody, signal: AbortSignal) {
    return this.send(access, '/api/v1/admin/users', 'POST', signal, body);
  }

  createPatient(access: AdminRbacAccess, _scope: AdminRbacScope, body: CreatePatientWireBody, signal: AbortSignal) {
    const { his_code: _, emergency_contact_name_address, emergency_contact_phone, ...patient } = body;
    return this.send(access, '/api/v1/admin/patients', 'POST', signal, {
      ...patient, emergency_contact_name_and_address: emergency_contact_name_address,
      emergency_contact_phone_number: emergency_contact_phone,
    });
  }

  createStaff(access: AdminRbacAccess, _scope: AdminRbacScope, body: CreateStaffWireBody, signal: AbortSignal) {
    return this.send(access, '/api/v1/admin/staff', 'POST', signal, body);
  }

  updateStaffBranch(access: AdminRbacAccess, personId: string, branchId: number, signal: AbortSignal) {
    return this.send(access, `/api/v1/admin/staff/${encodeURIComponent(personId)}`, 'PUT', signal, { branch_id: branchId });
  }

  async editUser(access: AdminRbacAccess, scope: AdminRbacScope, id: string, body: EditUserWireBody, signal: AbortSignal) {
    const path = `/api/v1/admin/users/${encodeURIComponent(id)}`;
    if (body.role_id !== undefined) {
      const reply = await this.send(access, path + '/role', 'PUT', signal, { role_id: Number(body.role_id) });
      if (reply.status !== 200 || !isObject(reply.body) || reply.body.code !== '1000') return reply;
    }
    if (body.is_active !== undefined || body.username !== undefined) {
      const reply = await this.send(access, path, 'PUT', signal, {
        username: body.username, is_active: body.is_active === undefined ? undefined : body.is_active === '1',
      });
      if (reply.status !== 200 || !isObject(reply.body) || reply.body.code !== '1000') return reply;
    }
    return this.getUserDetails(access, scope, id, signal);
  }

  deleteUser(access: AdminRbacAccess, _scope: AdminRbacScope, id: string, signal: AbortSignal) {
    return this.send(access, `/api/v1/admin/users/${encodeURIComponent(id)}`, 'DELETE', signal);
  }

  // Real RBAC endpoints
  editPermission(access: AdminRbacAccess, _scope: AdminRbacScope, id: string, body: EditPermissionWireBody, signal: AbortSignal) {
    const wire: EditPermissionWireBody = {
      ...(body.permission_group !== undefined ? { permission_group: body.permission_group } : {}),
      ...(body.description !== undefined ? { description: body.description } : {}),
    };
    return this.send(access, `/api/v1/permissions/${encodeURIComponent(id)}`, 'PUT', signal, wire);
  }

  setRolePermissions(
    access: AdminRbacAccess,
    _scope: AdminRbacScope,
    roleId: string,
    body: SetRolePermissionsWireBody,
    signal: AbortSignal,
  ) {
    return this.send(access, `/api/v1/roles/${encodeURIComponent(roleId)}/permissions`, 'PUT', signal, {
      permission_ids: body.permission_ids.map((id) => Number(id)),
    });
  }

  getRolePermissions(access: AdminRbacAccess, _scope: AdminRbacScope, roleId: string, signal: AbortSignal) {
    return this.send(access, `/api/v1/roles/${encodeURIComponent(roleId)}/permissions`, 'GET', signal);
  }

  getOwnPermissions(access: AdminRbacAccess, scope: AdminRbacScope, signal: AbortSignal) {
    if (!scope.roleId) throw new AdminRbacError('forbidden');
    return this.getRolePermissions(access, scope, scope.roleId, signal);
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

  createRole(access: AdminRbacAccess, _scope: AdminRbacScope, body: CreateRoleWireBody, signal: AbortSignal) {
    return this.send(access, '/api/v1/roles', 'POST', signal, {
      role_name: body.role_name, display_name: body.role_name, role_description: body.description,
    });
  }

  listRoles(access: AdminRbacAccess, _scope: AdminRbacScope, signal: AbortSignal) {
    return collectApiPages(page => this.send(access, `/api/v1/roles?page=${page}`, 'GET', signal));
  }

  listPermissions(access: AdminRbacAccess, _scope: AdminRbacScope, signal: AbortSignal) {
    return collectApiPages(page => this.send(access, `/api/v1/permissions?page=${page}`, 'GET', signal));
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
