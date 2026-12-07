import { isObject } from '../auth/contracts.ts';
import type { Reply } from '../auth/contracts.ts';
import {
  parseBranch, parseBranchList, parseDepartment, parseDepartmentList, parseRoom, parseRoomList,
  TopologyError,
} from './contracts.ts';
import type {
  Branch, CreateBranchWireBody, CreateRoomWireBody, Department, DepartmentWireBody,
  EditBranchWireBody, EditRoomWireBody, Room, TopologyAccess, TopologyScope, TopologySource,
} from './contracts.ts';
import type { PendingTopologyMutation } from './cache.ts';

function readEnvelope(
  access: TopologyAccess,
  reply: Reply,
  expectedStatuses: readonly number[],
  expectedCodes: readonly string[],
): unknown {
  const body = isObject(reply.body) ? reply.body : undefined;
  const code = typeof body?.code === 'string' ? body.code : undefined;

  if (reply.status === 401 || code === '3001' || code === '3002' || code === '3003') {
    access.invalidate('expired');
    throw new TopologyError('expired', code ?? '3002', 401);
  }
  if (reply.status === 403 || code === '3102' || code === '3106') {
    throw new TopologyError('forbidden', code ?? '3102', 403);
  }
  if (code === '2107') throw new TopologyError('last-branch', '2107', reply.status);
  if (code === '2102') throw new TopologyError('branch-dependencies', '2102', reply.status);
  if (code === '2105') throw new TopologyError('room-has-exams', '2105', reply.status);
  if (code === '2106') throw new TopologyError('branch-inactive', '2106', reply.status);
  if (code === '2109') throw new TopologyError('department-duplicate', code, reply.status);
  if (code === '2110') throw new TopologyError('department-has-rooms', code, reply.status);
  if (code === '2111') throw new TopologyError('department-branch-mismatch', code, reply.status);
  if (reply.status === 409 || code === '2104') throw new TopologyError('room-duplicate', code ?? '2104', 409);
  if (reply.status === 404 || code === '2006' || code === '2101' || code === '2103') {
    throw new TopologyError('not-found', code ?? '2006', 404);
  }
  if (reply.status === 400 || code === '2001' || code === '2002' || code === '2003' || code === '2004') {
    throw new TopologyError('validation', code ?? '2003', 400);
  }
  if (reply.status >= 500 || code === '9999') {
    throw new TopologyError('server', code ?? '9999', reply.status);
  }
  if (!body || !code || !expectedStatuses.includes(reply.status) || !expectedCodes.includes(code)) {
    throw new TopologyError('data', code, reply.status);
  }
  return body.data;
}

export function matchesPendingMutation(
  pending: PendingTopologyMutation,
  state: { branches?: readonly Branch[]; rooms?: readonly Room[]; departments?: readonly Department[] },
): boolean {
  switch (pending.kind) {
    case 'create-branch':
      return Boolean(state.branches?.some(
        (b) => !pending.existingIds.includes(b.branchId) &&
          b.name === pending.name && b.address === pending.address,
      ));
    case 'edit-branch': {
      const target = state.branches?.find((b) => b.branchId === pending.branchId);
      if (!target) return false;
      if (pending.name !== undefined && target.name !== pending.name) return false;
      if (pending.address !== undefined && target.address !== pending.address) return false;
      if (pending.phone !== undefined && target.phone !== pending.phone) return false;
      if (pending.status !== undefined && target.status !== pending.status) return false;
      return true;
    }
    case 'delete-branch':
      return Boolean(state.branches && !state.branches.some((b) => b.branchId === pending.branchId));
    case 'create-room':
      return Boolean(state.rooms?.some(
        (r) => !pending.existingIds.includes(r.roomId) &&
          r.branchId === pending.branchId && r.name === pending.name,
      ));
    case 'edit-room': {
      const target = state.rooms?.find((r) => r.roomId === pending.roomId);
      return Boolean(target && target.branchId === pending.branchId && target.name === pending.name);
    }
    case 'delete-room':
      return Boolean(state.rooms && !state.rooms.some((r) => r.roomId === pending.roomId));
    case 'create-department':
      return Boolean(state.departments?.some(
        (d) => !pending.existingIds.includes(d.departmentId) &&
          d.branchId === pending.branchId && d.name === pending.name,
      ));
    case 'edit-department': {
      const target = state.departments?.find((d) => d.departmentId === pending.departmentId);
      return Boolean(
        target && target.branchId === pending.branchId &&
        target.name === pending.name && target.description === pending.description,
      );
    }
    case 'delete-department':
      return Boolean(state.departments && !state.departments.some((d) => d.departmentId === pending.departmentId));
  }
}

export class TopologyRepository {
  private readonly source: TopologySource;

  constructor(source: TopologySource) {
    this.source = source;
  }

  // Branches (5)
  async createBranch(
    access: TopologyAccess,
    scope: TopologyScope,
    body: CreateBranchWireBody,
    signal: AbortSignal,
  ): Promise<Branch> {
    const reply = await this.source.createBranch(access, scope, body, signal);
    return parseBranch(readEnvelope(access, reply, [201, 200], ['1001', '1000']));
  }

  async listBranches(access: TopologyAccess, scope: TopologyScope, signal: AbortSignal): Promise<Branch[]> {
    const reply = await this.source.listBranches(access, scope, signal);
    return parseBranchList(readEnvelope(access, reply, [200], ['1000']));
  }

  async getBranchDetail(
    access: TopologyAccess,
    scope: TopologyScope,
    id: string,
    signal: AbortSignal,
  ): Promise<Branch> {
    const reply = await this.source.getBranchDetail(access, scope, id, signal);
    return parseBranch(readEnvelope(access, reply, [200], ['1000']));
  }

  async editBranch(
    access: TopologyAccess,
    scope: TopologyScope,
    id: string,
    body: EditBranchWireBody,
    signal: AbortSignal,
  ): Promise<Branch> {
    const reply = await this.source.editBranch(access, scope, id, body, signal);
    return parseBranch(readEnvelope(access, reply, [200], ['1000']));
  }

  async deleteBranch(
    access: TopologyAccess,
    scope: TopologyScope,
    id: string,
    signal: AbortSignal,
  ): Promise<void> {
    const reply = await this.source.deleteBranch(access, scope, id, signal);
    readEnvelope(access, reply, [200], ['1000']);
  }

  // Rooms (5)
  async createRoom(
    access: TopologyAccess,
    scope: TopologyScope,
    body: CreateRoomWireBody,
    signal: AbortSignal,
  ): Promise<Room> {
    const reply = await this.source.createRoom(access, scope, body, signal);
    return parseRoom(readEnvelope(access, reply, [201, 200], ['1001', '1000']));
  }

  async listRooms(
    access: TopologyAccess,
    scope: TopologyScope,
    branchId: string | undefined,
    signal: AbortSignal,
  ): Promise<Room[]> {
    if (scope.source === 'remote' && !branchId) return [];
    const reply = await this.source.listRooms(access, scope, branchId, signal);
    const entries = parseRoomList(readEnvelope(access, reply, [200], ['1000']));
    if (branchId && entries.some((entry) => entry.branchId !== branchId)) {
      throw new TopologyError('data');
    }
    return entries;
  }

  async getRoomDetail(
    access: TopologyAccess,
    scope: TopologyScope,
    id: string,
    signal: AbortSignal,
  ): Promise<Room> {
    const reply = await this.source.getRoomDetail(access, scope, id, signal);
    return parseRoom(readEnvelope(access, reply, [200], ['1000']));
  }

  async editRoom(
    access: TopologyAccess,
    scope: TopologyScope,
    id: string,
    body: EditRoomWireBody,
    signal: AbortSignal,
  ): Promise<Room> {
    const reply = await this.source.editRoom(access, scope, id, body, signal);
    return parseRoom(readEnvelope(access, reply, [200], ['1000']));
  }

  async deleteRoom(
    access: TopologyAccess,
    scope: TopologyScope,
    id: string,
    signal: AbortSignal,
  ): Promise<void> {
    const reply = await this.source.deleteRoom(access, scope, id, signal);
    readEnvelope(access, reply, [200], ['1000']);
  }

  // Departments
  async createDepartment(
    access: TopologyAccess,
    scope: TopologyScope,
    body: DepartmentWireBody,
    signal: AbortSignal,
  ): Promise<Department> {
    const reply = await this.source.createDepartment(access, scope, body, signal);
    return parseDepartment(readEnvelope(access, reply, [201, 200], ['1001', '1000']));
  }

  async listDepartments(
    access: TopologyAccess,
    scope: TopologyScope,
    branchId: string | undefined,
    signal: AbortSignal,
  ): Promise<Department[]> {
    const reply = await this.source.listDepartments(access, scope, branchId, signal);
    const entries = parseDepartmentList(readEnvelope(access, reply, [200], ['1000']));
    if (branchId && entries.some((entry) => entry.branchId !== branchId)) {
      throw new TopologyError('data');
    }
    return entries;
  }

  async getDepartmentDetail(
    access: TopologyAccess,
    scope: TopologyScope,
    id: string,
    signal: AbortSignal,
  ): Promise<Department> {
    const reply = await this.source.getDepartmentDetail(access, scope, id, signal);
    return parseDepartment(readEnvelope(access, reply, [200], ['1000']));
  }

  async editDepartment(
    access: TopologyAccess,
    scope: TopologyScope,
    id: string,
    body: DepartmentWireBody,
    signal: AbortSignal,
  ): Promise<Department> {
    const reply = await this.source.editDepartment(access, scope, id, body, signal);
    return parseDepartment(readEnvelope(access, reply, [200], ['1000']));
  }

  async deleteDepartment(
    access: TopologyAccess,
    scope: TopologyScope,
    id: string,
    signal: AbortSignal,
  ): Promise<void> {
    const reply = await this.source.deleteDepartment(access, scope, id, signal);
    readEnvelope(access, reply, [200], ['1000']);
  }
}
