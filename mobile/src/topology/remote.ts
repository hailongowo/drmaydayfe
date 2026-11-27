import { AuthError } from '../auth/issues.ts';
import { apiOrigin, requestApi } from '../auth/remote.ts';
import { TopologyError } from './contracts.ts';
import type {
  CreateBranchWireBody, CreateRoomWireBody, DepartmentWireBody, EditBranchWireBody,
  EditRoomWireBody, TopologyAccess, TopologyScope, TopologySource,
} from './contracts.ts';

type FetchFn = Parameters<typeof requestApi>[0];

export class RemoteTopologySource implements TopologySource {
  private readonly origin: string | undefined;
  private readonly fetch: FetchFn;
  private readonly allowLocalHttp: boolean;

  constructor(origin: string | undefined, fetch: FetchFn, allowLocalHttp = false) {
    this.origin = origin;
    this.fetch = fetch;
    this.allowLocalHttp = allowLocalHttp;
  }

  // 1–5: Real /api/v1/branches endpoints
  createBranch(access: TopologyAccess, _scope: TopologyScope, body: CreateBranchWireBody, signal: AbortSignal) {
    return this.send(access, '/api/v1/branches', 'POST', signal, body);
  }

  listBranches(access: TopologyAccess, _scope: TopologyScope, signal: AbortSignal) {
    return this.send(access, '/api/v1/branches', 'GET', signal);
  }

  getBranchDetail(access: TopologyAccess, _scope: TopologyScope, id: string, signal: AbortSignal) {
    return this.send(access, `/api/v1/branches/${encodeURIComponent(id)}`, 'GET', signal);
  }

  editBranch(access: TopologyAccess, _scope: TopologyScope, id: string, body: EditBranchWireBody, signal: AbortSignal) {
    return this.send(access, `/api/v1/branches/${encodeURIComponent(id)}`, 'PUT', signal, body);
  }

  deleteBranch(access: TopologyAccess, _scope: TopologyScope, id: string, signal: AbortSignal) {
    return this.send(access, `/api/v1/branches/${encodeURIComponent(id)}`, 'DELETE', signal);
  }

  // 6–10: Real /api/v1/rooms endpoints (strip mock-only department_id before sending)
  createRoom(access: TopologyAccess, _scope: TopologyScope, body: CreateRoomWireBody, signal: AbortSignal) {
    const wireBody = { branch_id: body.branch_id, name: body.name };
    return this.send(access, '/api/v1/rooms', 'POST', signal, wireBody);
  }

  listRooms(access: TopologyAccess, _scope: TopologyScope, branchId: string | undefined, signal: AbortSignal) {
    const suffix = branchId ? `?branch_id=${encodeURIComponent(branchId)}` : '';
    return this.send(access, `/api/v1/rooms${suffix}`, 'GET', signal);
  }

  getRoomDetail(access: TopologyAccess, _scope: TopologyScope, id: string, signal: AbortSignal) {
    return this.send(access, `/api/v1/rooms/${encodeURIComponent(id)}`, 'GET', signal);
  }

  editRoom(access: TopologyAccess, _scope: TopologyScope, id: string, body: EditRoomWireBody, signal: AbortSignal) {
    const wireBody: { branch_id?: string; name?: string } = {};
    if (body.branch_id !== undefined) wireBody.branch_id = body.branch_id;
    if (body.name !== undefined) wireBody.name = body.name;
    return this.send(access, `/api/v1/rooms/${encodeURIComponent(id)}`, 'PUT', signal, wireBody);
  }

  deleteRoom(access: TopologyAccess, _scope: TopologyScope, id: string, signal: AbortSignal) {
    return this.send(access, `/api/v1/rooms/${encodeURIComponent(id)}`, 'DELETE', signal);
  }

  // 11–15: [MISSING] /api/v1/departments endpoints — return unsupported with 0 HTTP calls.
  createDepartment(
    _access: TopologyAccess,
    _scope: TopologyScope,
    _body: DepartmentWireBody,
    _signal: AbortSignal,
  ): Promise<never> {
    return Promise.reject(new TopologyError('unsupported'));
  }

  listDepartments(
    _access: TopologyAccess,
    _scope: TopologyScope,
    _branchId: string | undefined,
    _signal: AbortSignal,
  ): Promise<never> {
    return Promise.reject(new TopologyError('unsupported'));
  }

  getDepartmentDetail(
    _access: TopologyAccess,
    _scope: TopologyScope,
    _id: string,
    _signal: AbortSignal,
  ): Promise<never> {
    return Promise.reject(new TopologyError('unsupported'));
  }

  editDepartment(
    _access: TopologyAccess,
    _scope: TopologyScope,
    _id: string,
    _body: DepartmentWireBody,
    _signal: AbortSignal,
  ): Promise<never> {
    return Promise.reject(new TopologyError('unsupported'));
  }

  deleteDepartment(
    _access: TopologyAccess,
    _scope: TopologyScope,
    _id: string,
    _signal: AbortSignal,
  ): Promise<never> {
    return Promise.reject(new TopologyError('unsupported'));
  }

  private async send(
    access: TopologyAccess,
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
      if (error instanceof TopologyError) throw error;
      if (error instanceof AuthError) {
        if (error.issue === 'timeout') throw new TopologyError('timeout');
        if (error.issue === 'offline') throw new TopologyError('offline');
        throw new TopologyError('server');
      }
      throw new TopologyError('server');
    }
  }
}
