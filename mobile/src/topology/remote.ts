import { AuthError } from '../auth/issues.ts';
import { ProfileError } from '../profile/contracts.ts';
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

  // Rooms
  createRoom(access: TopologyAccess, _scope: TopologyScope, body: CreateRoomWireBody, signal: AbortSignal) {
    return this.send(access, '/api/v1/rooms', 'POST', signal, body);
  }

  listRooms(access: TopologyAccess, _scope: TopologyScope, branchId: string | undefined, signal: AbortSignal) {
    const suffix = branchId ? `?branch_id=${encodeURIComponent(branchId)}` : '';
    return this.send(access, `/api/v1/rooms${suffix}`, 'GET', signal);
  }

  getRoomDetail(access: TopologyAccess, _scope: TopologyScope, id: string, signal: AbortSignal) {
    return this.send(access, `/api/v1/rooms/${encodeURIComponent(id)}`, 'GET', signal);
  }

  editRoom(access: TopologyAccess, _scope: TopologyScope, id: string, body: EditRoomWireBody, signal: AbortSignal) {
    const wireBody = body.department_id === '' ? { ...body, department_id: null } : body;
    return this.send(access, `/api/v1/rooms/${encodeURIComponent(id)}`, 'PUT', signal, wireBody);
  }

  deleteRoom(access: TopologyAccess, _scope: TopologyScope, id: string, signal: AbortSignal) {
    return this.send(access, `/api/v1/rooms/${encodeURIComponent(id)}`, 'DELETE', signal);
  }

  createDepartment(access: TopologyAccess, _scope: TopologyScope, body: DepartmentWireBody, signal: AbortSignal) {
    return this.send(access, '/api/v1/departments', 'POST', signal, body);
  }

  listDepartments(access: TopologyAccess, _scope: TopologyScope, branchId: string | undefined, signal: AbortSignal) {
    const suffix = branchId ? `?branch_id=${encodeURIComponent(branchId)}` : '';
    return this.send(access, `/api/v1/departments${suffix}`, 'GET', signal);
  }

  getDepartmentDetail(access: TopologyAccess, _scope: TopologyScope, id: string, signal: AbortSignal) {
    return this.send(access, `/api/v1/departments/${encodeURIComponent(id)}`, 'GET', signal);
  }

  editDepartment(
    access: TopologyAccess, _scope: TopologyScope, id: string, body: DepartmentWireBody, signal: AbortSignal,
  ) {
    return this.send(access, `/api/v1/departments/${encodeURIComponent(id)}`, 'PUT', signal, body);
  }

  deleteDepartment(access: TopologyAccess, _scope: TopologyScope, id: string, signal: AbortSignal) {
    return this.send(access, `/api/v1/departments/${encodeURIComponent(id)}`, 'DELETE', signal);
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
      if (error instanceof TopologyError || error instanceof ProfileError) throw error;
      if (error instanceof AuthError) {
        if (error.issue === 'timeout') throw new TopologyError('timeout');
        if (error.issue === 'offline') throw new TopologyError('offline');
        throw new TopologyError('server');
      }
      throw new TopologyError('server');
    }
  }
}
