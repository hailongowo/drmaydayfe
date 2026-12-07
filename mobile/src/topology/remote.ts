import { AuthError } from '../auth/issues.ts';
import { ProfileError } from '../profile/contracts.ts';
import { apiOrigin, requestApi } from '../auth/remote.ts';
import { collectApiPages } from '../auth/pagination.ts';
import { TopologyError } from './contracts.ts';
import type {
  CreateBranchWireBody, CreateRoomWireBody, EditBranchWireBody,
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
    return this.send(access, '/api/v1/branches', 'POST', signal, {
      branch_name: body.name, address: body.address, phone_number: body.phone,
    });
  }

  listBranches(access: TopologyAccess, _scope: TopologyScope, signal: AbortSignal) {
    return collectApiPages(page => this.send(access, `/api/v1/branches?page=${page}`, 'GET', signal));
  }

  getBranchDetail(access: TopologyAccess, _scope: TopologyScope, id: string, signal: AbortSignal) {
    return this.send(access, `/api/v1/branches/${encodeURIComponent(id)}`, 'GET', signal);
  }

  editBranch(access: TopologyAccess, _scope: TopologyScope, id: string, body: EditBranchWireBody, signal: AbortSignal) {
    return this.send(access, `/api/v1/branches/${encodeURIComponent(id)}`, 'PUT', signal, {
      branch_name: body.name, address: body.address, phone_number: body.phone, is_active: body.status,
    });
  }

  deleteBranch(access: TopologyAccess, _scope: TopologyScope, id: string, signal: AbortSignal) {
    return this.send(access, `/api/v1/branches/${encodeURIComponent(id)}`, 'DELETE', signal);
  }

  // Rooms
  createRoom(access: TopologyAccess, _scope: TopologyScope, body: CreateRoomWireBody, signal: AbortSignal) {
    return this.send(access, `/api/v1/branches/${encodeURIComponent(body.branch_id)}/clinics`, 'POST', signal, {
      clinic_name: body.name,
    });
  }

  listRooms(access: TopologyAccess, _scope: TopologyScope, branchId: string | undefined, signal: AbortSignal) {
    if (!branchId) throw new TopologyError('validation');
    return this.send(access, `/api/v1/branches/${encodeURIComponent(branchId)}/clinics`, 'GET', signal);
  }

  getRoomDetail(access: TopologyAccess, _scope: TopologyScope, id: string, signal: AbortSignal) {
    return this.send(access, `/api/v1/clinics/${encodeURIComponent(id)}`, 'GET', signal);
  }

  editRoom(access: TopologyAccess, _scope: TopologyScope, id: string, body: EditRoomWireBody, signal: AbortSignal) {
    return this.send(access, `/api/v1/clinics/${encodeURIComponent(id)}`, 'PUT', signal, { clinic_name: body.name });
  }

  deleteRoom(access: TopologyAccess, _scope: TopologyScope, id: string, signal: AbortSignal) {
    return this.send(access, `/api/v1/clinics/${encodeURIComponent(id)}`, 'DELETE', signal);
  }

  async createDepartment(): Promise<never> {
    throw new TopologyError('forbidden');
  }

  async listDepartments(): Promise<never> {
    throw new TopologyError('forbidden');
  }

  async getDepartmentDetail(): Promise<never> {
    throw new TopologyError('forbidden');
  }

  async editDepartment(): Promise<never> {
    throw new TopologyError('forbidden');
  }

  async deleteDepartment(): Promise<never> {
    throw new TopologyError('forbidden');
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
