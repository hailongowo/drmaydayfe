import type { Reply } from '../auth/contracts.ts';
import {
  branchPhonePattern, canManageTopology, canReadTopology, TopologyError, topologyValidationMessage,
} from './contracts.ts';
import type {
  CreateBranchWireBody, CreateRoomWireBody, EditBranchWireBody,
  EditRoomWireBody, TopologyAccess, TopologyScope, TopologySource,
} from './contracts.ts';

type StoredBranch = {
  branchId: string;
  name: string;
  address: string;
  phone: string | null;
  status: boolean;
  hasEmployees?: boolean;
};

type StoredRoom = {
  roomId: string;
  branchId: string;
  name: string;
  hasExamSessions?: boolean;
};

const ok = (data: unknown): Reply => ({ status: 200, body: { code: '1000', message: 'Thành công', data } });
const okVoid = (): Reply => ({ status: 200, body: { code: '1000', message: 'Thành công' } });
const created = (data: unknown): Reply => ({ status: 201, body: { code: '1000', message: 'Tạo thành công', data } });
const fail = (status: number, code: string, message: string): Reply => ({
  status,
  body: { code, message },
});

const scenarioReplies: Record<string, Reply> = {
  'bad-request': fail(400, '2003', topologyValidationMessage),
  unauthorized: fail(401, '3002', 'Phiên hết hạn'),
  forbidden: fail(403, '3102', 'Yêu cầu quyền quản trị viên'),
  'not-found': fail(404, '2006', 'Không tìm thấy tài nguyên'),
  'server-error': fail(500, '9999', 'Lỗi hệ thống nội bộ'),
  malformed: { status: 200, body: { code: '1000', message: 'Thành công', data: 'invalid-payload' } },
};

function defaultDelay(signal: AbortSignal, ms: number): Promise<void> {
  if (ms <= 0) return signal.aborted ? Promise.reject(new TopologyError('scope')) : Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new TopologyError('scope'));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(new TopologyError('scope'));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

function seedBranches(scenario: string): Map<string, StoredBranch> {
  if (scenario === 'empty') return new Map();
  if (scenario === 'last-branch') {
    return new Map([
      ['1', {
        branchId: '1',
        name: 'Cơ sở 1 · Trung tâm Da liễu (QA)',
        address: 'Số 15A Phương Mai, Đống Đa, Hà Nội',
        phone: '02438221100',
        status: true,
        hasEmployees: false,
      }],
    ]);
  }
  return new Map([
    ['1', {
      branchId: '1',
      name: 'Cơ sở 1 · Trung tâm Da liễu (QA)',
      address: 'Số 15A Phương Mai, Đống Đa, Hà Nội',
      phone: '02438221100',
      status: true,
      hasEmployees: true,
    }],
    ['2', {
      branchId: '2',
      name: 'Cơ sở 2 · Phòng khám Cầu Giấy (QA)',
      address: 'Số 88 Trần Thái Tông, Cầu Giấy, Hà Nội',
      phone: '02439112200',
      status: true,
    }],
    ['3', {
      branchId: '3',
      name: 'Cơ sở 3 · Điểm tiếp nhận mới (QA)',
      address: 'Số 12 Nguyễn Trãi, Thanh Xuân, Hà Nội',
      phone: null,
      status: true,
    }],
    ['4', {
      branchId: '4',
      name: 'Cơ sở 4 · Tạm ngưng hoạt động (QA)',
      address: 'Số 99 Giải Phóng, Hai Bà Trưng, Hà Nội',
      phone: '02437778899',
      status: false,
    }],
  ]);
}

function seedRooms(scenario: string): Map<string, StoredRoom> {
  if (scenario === 'empty' || scenario === 'last-branch') return new Map();
  return new Map([
    ['11', {
      roomId: '11',
      branchId: '1',
      name: 'Phòng khám 101 · Có phiên khám',
      hasExamSessions: true,
    }],
    ['12', {
      roomId: '12',
      branchId: '1',
      name: 'Phòng khám 102 · Nghiệm pháp',
      hasExamSessions: false,
    }],
    ['21', {
      roomId: '21',
      branchId: '2',
      name: 'Phòng khám 201 · Tái khám',
      hasExamSessions: false,
    }],
  ]);
}

export class MockTopologySource implements TopologySource {
  private readonly scenario: string;
  private readonly delayMs?: number;
  private readonly branches: Map<string, StoredBranch>;
  private readonly rooms: Map<string, StoredRoom>;
  private nextBranchId = 10;
  private nextRoomId = 30;
  private appliedOfflineAfter = false;

  constructor(scenario = 'happy', delayMs?: number) {
    this.scenario = scenario;
    this.delayMs = delayMs;
    this.branches = seedBranches(scenario);
    this.rooms = seedRooms(scenario);
  }

  private async gate(access: TopologyAccess, signal: AbortSignal, requireAdmin: boolean): Promise<Reply | undefined> {
    const ms = this.delayMs !== undefined ? this.delayMs : (this.scenario === 'slow' ? 2000 : 250);
    await defaultDelay(signal, ms);
    if (signal.aborted || access.now() === undefined) throw new TopologyError('scope');
    if (this.scenario === 'offline-before') throw new TopologyError('offline');
    if (Object.hasOwn(scenarioReplies, this.scenario)) return scenarioReplies[this.scenario];
    if (!canReadTopology(access.owner.role)) return fail(403, '3106', 'Không có quyền');
    if (requireAdmin && !canManageTopology(access.owner.role)) {
      return fail(403, '3102', 'Yêu cầu quyền quản trị viên');
    }
    return undefined;
  }

  private maybeOfflineAfter() {
    if (this.scenario === 'offline-after' && !this.appliedOfflineAfter) {
      this.appliedOfflineAfter = true;
      throw new TopologyError('timeout');
    }
  }

  private toBranchWire(branch: StoredBranch) {
    return {
      branch_id: branch.branchId,
      name: branch.name,
      address: branch.address,
      ...(branch.phone !== null ? { phone: branch.phone } : { phone: null }),
      status: branch.status,
    };
  }

  private toRoomWire(room: StoredRoom) {
    const branch = this.branches.get(room.branchId);
    return {
      room_id: room.roomId,
      branch_id: room.branchId,
      branch_name: branch?.name ?? '',
      name: room.name,
    };
  }

  // 1. POST /api/v1/branches
  async createBranch(
    access: TopologyAccess,
    _scope: TopologyScope,
    body: CreateBranchWireBody,
    signal: AbortSignal,
  ): Promise<Reply> {
    const blocked = await this.gate(access, signal, true);
    if (blocked) return blocked;
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const address = typeof body.address === 'string' ? body.address.trim() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    if (!name || !address) return fail(400, '2001', 'Thiếu tham số bắt buộc');
    if (name.length > 150 || address.length > 500) return fail(400, '2003', 'Giá trị tham số không hợp lệ');
    if (phone && !branchPhonePattern.test(phone)) return fail(400, '2004', 'Định dạng số điện thoại không hợp lệ');

    const branch: StoredBranch = {
      branchId: String(this.nextBranchId++),
      name,
      address,
      phone: phone || null,
      status: true,
    };
    this.branches.set(branch.branchId, branch);
    this.maybeOfflineAfter();
    return created(this.toBranchWire(branch));
  }

  // 2. GET /api/v1/branches
  async listBranches(access: TopologyAccess, _scope: TopologyScope, signal: AbortSignal): Promise<Reply> {
    const blocked = await this.gate(access, signal, false);
    if (blocked) return blocked;
    const list = [...this.branches.values()]
      .sort((a, b) => Number(a.branchId) - Number(b.branchId))
      .map((branch) => this.toBranchWire(branch));
    return ok(list);
  }

  // 3. GET /api/v1/branches/{id}
  async getBranchDetail(
    access: TopologyAccess,
    _scope: TopologyScope,
    id: string,
    signal: AbortSignal,
  ): Promise<Reply> {
    const blocked = await this.gate(access, signal, false);
    if (blocked) return blocked;
    const branch = this.branches.get(id);
    if (!branch) return fail(404, '2101', 'Không tìm thấy chi nhánh');
    return ok(this.toBranchWire(branch));
  }

  // 4. PUT /api/v1/branches/{id}
  async editBranch(
    access: TopologyAccess,
    _scope: TopologyScope,
    id: string,
    body: EditBranchWireBody,
    signal: AbortSignal,
  ): Promise<Reply> {
    const blocked = await this.gate(access, signal, true);
    if (blocked) return blocked;
    const branch = this.branches.get(id);
    if (!branch) return fail(404, '2101', 'Không tìm thấy chi nhánh');

    if (body.name !== undefined) {
      const name = body.name.trim();
      if (!name || name.length > 150) return fail(400, '2003', 'Giá trị tham số không hợp lệ');
      branch.name = name;
    }
    if (body.address !== undefined) {
      const address = body.address.trim();
      if (!address || address.length > 500) return fail(400, '2003', 'Giá trị tham số không hợp lệ');
      branch.address = address;
    }
    if (body.phone !== undefined) {
      const phone = body.phone.trim();
      if (phone && !branchPhonePattern.test(phone)) return fail(400, '2004', 'Định dạng số điện thoại không hợp lệ');
      branch.phone = phone || null;
    }
    if (body.status !== undefined) {
      branch.status = Boolean(body.status);
    }

    this.maybeOfflineAfter();
    return ok(this.toBranchWire(branch));
  }

  // 5. DELETE /api/v1/branches/{id}
  async deleteBranch(
    access: TopologyAccess,
    _scope: TopologyScope,
    id: string,
    signal: AbortSignal,
  ): Promise<Reply> {
    const blocked = await this.gate(access, signal, true);
    if (blocked) return blocked;
    const branch = this.branches.get(id);
    if (!branch) return fail(404, '2101', 'Không tìm thấy chi nhánh');

    // Check last branch BEFORE dependencies, matching BranchServiceImpl.java
    if (this.branches.size <= 1) {
      return fail(400, '2107', 'Không thể xóa chi nhánh cuối cùng');
    }
    const hasRooms = [...this.rooms.values()].some((room) => room.branchId === id);
    if (hasRooms || branch.hasEmployees) {
      return fail(400, '2102', 'Chi nhánh vẫn còn phòng khám hoặc nhân viên');
    }

    this.branches.delete(id);
    this.maybeOfflineAfter();
    return okVoid();
  }

  // 6. POST /api/v1/rooms
  async createRoom(
    access: TopologyAccess,
    _scope: TopologyScope,
    body: CreateRoomWireBody,
    signal: AbortSignal,
  ): Promise<Reply> {
    const blocked = await this.gate(access, signal, true);
    if (blocked) return blocked;
    const branchId = typeof body.branch_id === 'string' ? body.branch_id.trim() : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (!branchId || !name) return fail(400, '2001', 'Thiếu tham số bắt buộc');
    if (!/^[1-9][0-9]*$/.test(branchId)) return fail(400, '2002', 'Kiểu tham số không hợp lệ');
    if (name.length > 150) return fail(400, '2003', 'Giá trị tham số không hợp lệ');

    const branch = this.branches.get(branchId);
    if (!branch) return fail(404, '2101', 'Không tìm thấy chi nhánh');
    if (!branch.status) return fail(400, '2106', 'Chi nhánh không hoạt động');

    const duplicate = [...this.rooms.values()].some(
      (room) => room.branchId === branchId && room.name.toLowerCase() === name.toLowerCase(),
    );
    if (duplicate) return fail(409, '2104', 'Tên phòng khám đã tồn tại trong chi nhánh này');

    const room: StoredRoom = {
      roomId: String(this.nextRoomId++),
      branchId,
      name,
      hasExamSessions: false,
    };
    this.rooms.set(room.roomId, room);
    this.maybeOfflineAfter();
    return created(this.toRoomWire(room));
  }

  // 7. GET /api/v1/rooms
  async listRooms(
    access: TopologyAccess,
    _scope: TopologyScope,
    branchId: string | undefined,
    signal: AbortSignal,
  ): Promise<Reply> {
    const blocked = await this.gate(access, signal, false);
    if (blocked) return blocked;
    if (branchId !== undefined) {
      if (!/^[1-9][0-9]*$/.test(branchId)) return fail(400, '2002', 'Kiểu tham số không hợp lệ');
      if (!this.branches.has(branchId)) return fail(404, '2101', 'Không tìm thấy chi nhánh');
    }
    const list = [...this.rooms.values()]
      .filter((room) => (branchId ? room.branchId === branchId : true))
      .sort((a, b) => Number(a.roomId) - Number(b.roomId))
      .map((room) => this.toRoomWire(room));
    return ok(list);
  }

  // 8. GET /api/v1/rooms/{id}
  async getRoomDetail(
    access: TopologyAccess,
    _scope: TopologyScope,
    id: string,
    signal: AbortSignal,
  ): Promise<Reply> {
    const blocked = await this.gate(access, signal, false);
    if (blocked) return blocked;
    const room = this.rooms.get(id);
    if (!room) return fail(404, '2103', 'Không tìm thấy phòng khám');
    return ok(this.toRoomWire(room));
  }

  // 9. PUT /api/v1/rooms/{id}
  async editRoom(
    access: TopologyAccess,
    _scope: TopologyScope,
    id: string,
    body: EditRoomWireBody,
    signal: AbortSignal,
  ): Promise<Reply> {
    const blocked = await this.gate(access, signal, true);
    if (blocked) return blocked;
    const room = this.rooms.get(id);
    if (!room) return fail(404, '2103', 'Không tìm thấy phòng khám');

    if (body.name !== undefined && !body.name.trim()) {
      return fail(400, '2003', 'Giá trị tham số không hợp lệ');
    }
    const nextName = body.name !== undefined ? body.name.trim() : room.name;
    if (nextName.length > 150) return fail(400, '2003', 'Giá trị tham số không hợp lệ');

    let nextBranchId = room.branchId;
    if (body.branch_id !== undefined) {
      const targetId = body.branch_id.trim();
      if (!/^[1-9][0-9]*$/.test(targetId)) return fail(400, '2002', 'Kiểu tham số không hợp lệ');
      if (targetId !== room.branchId) {
        const targetBranch = this.branches.get(targetId);
        if (!targetBranch) return fail(404, '2101', 'Không tìm thấy chi nhánh');
        if (!targetBranch.status) return fail(400, '2106', 'Chi nhánh không hoạt động');
        if (room.hasExamSessions) return fail(400, '2105', 'Phòng khám đang có phiên khám');
        nextBranchId = targetId;
      }
    }

    const duplicate = [...this.rooms.values()].some(
      (item) =>
        item.roomId !== room.roomId &&
        item.branchId === nextBranchId &&
        item.name.toLowerCase() === nextName.toLowerCase(),
    );
    if (duplicate) return fail(409, '2104', 'Tên phòng khám đã tồn tại trong chi nhánh này');

    room.branchId = nextBranchId;
    room.name = nextName;

    this.maybeOfflineAfter();
    return ok(this.toRoomWire(room));
  }

  // 10. DELETE /api/v1/rooms/{id}
  async deleteRoom(
    access: TopologyAccess,
    _scope: TopologyScope,
    id: string,
    signal: AbortSignal,
  ): Promise<Reply> {
    const blocked = await this.gate(access, signal, true);
    if (blocked) return blocked;
    const room = this.rooms.get(id);
    if (!room) return fail(404, '2103', 'Không tìm thấy phòng khám');
    if (room.hasExamSessions) return fail(400, '2105', 'Phòng khám đang có phiên khám');

    this.rooms.delete(id);
    this.maybeOfflineAfter();
    return okVoid();
  }
}
