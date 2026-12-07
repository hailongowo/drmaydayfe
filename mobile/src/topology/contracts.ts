import { isObject, knownRole } from '../auth/contracts.ts';
import type { Reply } from '../auth/contracts.ts';
import type { ProfileAccess } from '../profile/contracts.ts';

export type TopologySourceMode = 'remote' | 'mock' | 'off';

export const topologyValidationMessage = 'Nhập tên và chọn chi nhánh đang hoạt động.';
export const topologyFreshness = 5 * 60 * 1000;
export const topologyRetention = 24 * 60 * 60 * 1000;
export const branchPhonePattern = /^\+?[0-9]{8,15}$/;

export function resolveTopologySource(authSource: 'remote' | 'mock', explicit?: string): TopologySourceMode {
  const normalized = explicit?.trim().toLowerCase();
  if (normalized === 'off') return 'off';
  if (normalized === 'remote' || normalized === 'mock') return normalized;
  return authSource;
}

export function canReadTopology(role: string): boolean {
  return knownRole(role);
}

export function canManageTopology(role: string): boolean {
  return role === 'admin';
}

export type Branch = {
  branchId: string;
  name: string;
  address: string;
  phone: string | null;
  status: boolean;
};

export type Department = {
  departmentId: string;
  branchId: string;
  name: string;
  description: string;
};

export type Room = {
  roomId: string;
  branchId: string;
  branchName: string;
  name: string;
  /** Optional mock-only field for 3-tier tree (Chi nhánh → Khoa → Phòng); never present/sent on remote. */
  departmentId?: string;
};

export type TopologySelection = {
  branchId?: string;
  departmentId?: string;
  roomId?: string;
};

export type TopologyTarget = {
  branchId?: string;
  origin?: 'home' | 'profile' | 'link';
};

export type TopologyScope = {
  environment: string;
  source: 'remote' | 'mock';
  accountId: string;
  role: string;
};

export type TopologyAccess = ProfileAccess;

export type CreateBranchWireBody = {
  name: string;
  address: string;
  phone?: string;
};

export type EditBranchWireBody = {
  name?: string;
  address?: string;
  phone?: string;
  status?: boolean;
};

export type CreateRoomWireBody = {
  branch_id: string;
  name: string;
  department_id?: string;
};

export type EditRoomWireBody = {
  branch_id?: string;
  name?: string;
  department_id?: string;
};

export type DepartmentWireBody = {
  branch_id: string;
  name: string;
  description: string;
};

export type TopologyIssue =
  | 'validation'
  | 'last-branch'
  | 'branch-dependencies'
  | 'branch-inactive'
  | 'room-has-exams'
  | 'department-duplicate'
  | 'department-has-rooms'
  | 'department-branch-mismatch'
  | 'room-duplicate'
  | 'not-found'
  | 'forbidden'
  | 'expired'
  | 'offline'
  | 'unsent'
  | 'offline-after'
  | 'uncertain'
  | 'timeout'
  | 'server'
  | 'data'
  | 'storage'
  | 'scope';

export class TopologyError extends Error {
  readonly issue: TopologyIssue;
  readonly code?: string;
  readonly status?: number;

  constructor(issue: TopologyIssue, code?: string, status?: number) {
    super(issue);
    this.issue = issue;
    this.code = code;
    this.status = status;
  }
}

export interface TopologySource {
  // Branches (5 · [MATCH])
  createBranch(access: TopologyAccess, scope: TopologyScope, body: CreateBranchWireBody, signal: AbortSignal): Promise<Reply>;
  listBranches(access: TopologyAccess, scope: TopologyScope, signal: AbortSignal): Promise<Reply>;
  getBranchDetail(access: TopologyAccess, scope: TopologyScope, id: string, signal: AbortSignal): Promise<Reply>;
  editBranch(access: TopologyAccess, scope: TopologyScope, id: string, body: EditBranchWireBody, signal: AbortSignal): Promise<Reply>;
  deleteBranch(access: TopologyAccess, scope: TopologyScope, id: string, signal: AbortSignal): Promise<Reply>;
  // Rooms (5 · [MATCH])
  createRoom(access: TopologyAccess, scope: TopologyScope, body: CreateRoomWireBody, signal: AbortSignal): Promise<Reply>;
  listRooms(access: TopologyAccess, scope: TopologyScope, branchId: string | undefined, signal: AbortSignal): Promise<Reply>;
  getRoomDetail(access: TopologyAccess, scope: TopologyScope, id: string, signal: AbortSignal): Promise<Reply>;
  editRoom(access: TopologyAccess, scope: TopologyScope, id: string, body: EditRoomWireBody, signal: AbortSignal): Promise<Reply>;
  deleteRoom(access: TopologyAccess, scope: TopologyScope, id: string, signal: AbortSignal): Promise<Reply>;
  // Departments (5 · [MISSING] on remote)
  createDepartment(access: TopologyAccess, scope: TopologyScope, body: DepartmentWireBody, signal: AbortSignal): Promise<Reply>;
  listDepartments(access: TopologyAccess, scope: TopologyScope, branchId: string | undefined, signal: AbortSignal): Promise<Reply>;
  getDepartmentDetail(access: TopologyAccess, scope: TopologyScope, id: string, signal: AbortSignal): Promise<Reply>;
  editDepartment(access: TopologyAccess, scope: TopologyScope, id: string, body: DepartmentWireBody, signal: AbortSignal): Promise<Reply>;
  deleteDepartment(access: TopologyAccess, scope: TopologyScope, id: string, signal: AbortSignal): Promise<Reply>;
}

export type ValidationResult =
  | { ok: true }
  | { ok: false; message: string; fieldErrors: Record<string, string> };

export function validateBranchInput(input: { name: string; address: string; phone?: string }): ValidationResult {
  const fieldErrors: Record<string, string> = {};
  const name = input.name.trim();
  const address = input.address.trim();
  const phone = (input.phone ?? '').trim();

  if (!name) fieldErrors.name = 'Nhập tên chi nhánh.';
  else if (name.length > 150) fieldErrors.name = 'Tên chi nhánh tối đa 150 ký tự.';

  if (!address) fieldErrors.address = 'Nhập địa chỉ chi nhánh.';
  else if (address.length > 500) fieldErrors.address = 'Địa chỉ chi nhánh tối đa 500 ký tự.';

  if (phone && !branchPhonePattern.test(phone)) {
    fieldErrors.phone = 'Số điện thoại gồm 8–15 chữ số (có thể bắt đầu bằng +).';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, message: topologyValidationMessage, fieldErrors };
  }
  return { ok: true };
}

export function validateRoomInput(
  input: { name: string; branchId: string },
  branches: readonly Branch[],
): ValidationResult {
  const fieldErrors: Record<string, string> = {};
  const name = input.name.trim();
  const branchId = input.branchId.trim();

  if (!name) fieldErrors.name = 'Nhập tên phòng khám.';
  else if (name.length > 150) fieldErrors.name = 'Tên phòng khám tối đa 150 ký tự.';

  const branch = branches.find((item) => item.branchId === branchId);
  if (!branchId || !branch || !branch.status) {
    fieldErrors.branchId = 'Chọn chi nhánh đang hoạt động.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, message: topologyValidationMessage, fieldErrors };
  }
  return { ok: true };
}

export function validateDepartmentInput(
  input: { name: string; branchId: string; description?: string },
  branches: readonly Branch[],
): ValidationResult {
  const fieldErrors: Record<string, string> = {};
  const name = input.name.trim();
  const branchId = input.branchId.trim();

  if (!name) fieldErrors.name = 'Nhập tên khoa.';
  else if (name.length > 150) fieldErrors.name = 'Tên khoa tối đa 150 ký tự.';

  const branch = branches.find((item) => item.branchId === branchId);
  if (!branchId || !branch || !branch.status) {
    fieldErrors.branchId = 'Chọn chi nhánh đang hoạt động.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, message: topologyValidationMessage, fieldErrors };
  }
  return { ok: true };
}

/** Switching branch in the filter/selection form always clears stale room and department choices. */
export function selectBranchClean(
  current: TopologySelection,
  nextBranchId: string | undefined,
): TopologySelection {
  const normalized = nextBranchId?.trim() || undefined;
  if (normalized === current.branchId) return current;
  return normalized ? { branchId: normalized } : {};
}

export function toCreateBranchWire(input: { name: string; address: string; phone?: string }): CreateBranchWireBody {
  const body: CreateBranchWireBody = {
    name: input.name.trim(),
    address: input.address.trim(),
  };
  const phone = (input.phone ?? '').trim();
  if (phone) body.phone = phone;
  return body;
}

export function toEditBranchWire(
  input: { name?: string; address?: string; phone?: string; status?: boolean },
): EditBranchWireBody {
  const body: EditBranchWireBody = {};
  if (input.name !== undefined) body.name = input.name.trim();
  if (input.address !== undefined) body.address = input.address.trim();
  if (input.phone !== undefined) body.phone = input.phone.trim();
  if (input.status !== undefined) body.status = input.status;
  return body;
}

export function toCreateRoomWire(
  input: { name: string; branchId: string; departmentId?: string },
  includeDepartment: boolean,
): CreateRoomWireBody {
  const body: CreateRoomWireBody = {
    branch_id: input.branchId.trim(),
    name: input.name.trim(),
  };
  if (includeDepartment && input.departmentId?.trim()) {
    body.department_id = input.departmentId.trim();
  }
  return body;
}

export function toEditRoomWire(
  input: { name?: string; branchId?: string; departmentId?: string },
  includeDepartment: boolean,
): EditRoomWireBody {
  const body: EditRoomWireBody = {};
  if (input.name !== undefined) body.name = input.name.trim();
  if (input.branchId !== undefined) body.branch_id = input.branchId.trim();
  if (includeDepartment && input.departmentId !== undefined) {
    body.department_id = input.departmentId.trim();
  }
  return body;
}

export function toDepartmentWire(
  input: { branchId: string; name: string; description: string },
): DepartmentWireBody {
  return {
    branch_id: input.branchId.trim(),
    name: input.name.trim(),
    description: input.description.trim(),
  };
}

function readIdString(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) {
    return String(value);
  }
  return undefined;
}

export function parseBranch(raw: unknown): Branch {
  if (!isObject(raw)) throw new TopologyError('data');
  const branchId = readIdString(raw.branch_id);
  const name = raw.branch_name ?? raw.name;
  const status = raw.is_active ?? raw.status;
  if (!branchId || typeof name !== 'string' || typeof raw.address !== 'string' || typeof status !== 'boolean') {
    throw new TopologyError('data');
  }
  const phoneRaw = raw.phone_number ?? raw.phone;
  if (phoneRaw !== undefined && phoneRaw !== null && typeof phoneRaw !== 'string') {
    throw new TopologyError('data');
  }
  return {
    branchId,
    name,
    address: raw.address,
    phone: typeof phoneRaw === 'string' && phoneRaw.trim() ? phoneRaw.trim() : null,
    status,
  };
}

export function parseBranchList(raw: unknown): Branch[] {
  if (!Array.isArray(raw)) throw new TopologyError('data');
  return raw.map(parseBranch);
}

export function parseRoom(raw: unknown): Room {
  if (!isObject(raw)) throw new TopologyError('data');
  const roomId = readIdString(raw.clinic_id ?? raw.room_id);
  const branchId = readIdString(raw.branch_id);
  const name = raw.clinic_name ?? raw.name;
  if (!roomId || !branchId || typeof name !== 'string') {
    throw new TopologyError('data');
  }
  const deptRaw = raw.department_id;
  let departmentId: string | undefined;
  if (deptRaw !== undefined && deptRaw !== null && deptRaw !== '') {
    departmentId = readIdString(deptRaw);
    if (!departmentId) throw new TopologyError('data');
  }
  return {
    roomId,
    branchId,
    branchName: typeof raw.branch_name === 'string' ? raw.branch_name : '',
    name,
    ...(departmentId ? { departmentId } : {}),
  };
}

export function parseRoomList(raw: unknown): Room[] {
  if (!Array.isArray(raw)) throw new TopologyError('data');
  return raw.map(parseRoom);
}

export function parseDepartment(raw: unknown): Department {
  if (!isObject(raw)) throw new TopologyError('data');
  const departmentId = readIdString(raw.department_id);
  const branchId = readIdString(raw.branch_id);
  if (!departmentId || !branchId || typeof raw.name !== 'string') {
    throw new TopologyError('data');
  }
  const descRaw = raw.description;
  if (descRaw !== undefined && descRaw !== null && typeof descRaw !== 'string') {
    throw new TopologyError('data');
  }
  return {
    departmentId,
    branchId,
    name: raw.name,
    description: typeof descRaw === 'string' ? descRaw : '',
  };
}

export function parseDepartmentList(raw: unknown): Department[] {
  if (!Array.isArray(raw)) throw new TopologyError('data');
  return raw.map(parseDepartment);
}

export function topologyErrorMessage(issue: TopologyIssue, code?: string): string {
  switch (issue) {
    case 'validation':
      return topologyValidationMessage;
    case 'last-branch':
      return 'Không thể xóa chi nhánh cuối cùng (2107).';
    case 'branch-dependencies':
      return 'Chi nhánh vẫn còn phòng khám, khoa hoặc nhân viên phụ thuộc (2102).';
    case 'branch-inactive':
      return 'Chi nhánh đang ngừng hoạt động, không thể gắn phòng khám (2106).';
    case 'room-has-exams':
      return 'Phòng khám đã có phiên khám, không thể xóa hoặc đổi chi nhánh (2105).';
    case 'department-duplicate':
      return 'Tên khoa đã tồn tại trong chi nhánh này (2109).';
    case 'department-has-rooms':
      return 'Khoa vẫn còn phòng khám (2110).';
    case 'department-branch-mismatch':
      return 'Khoa không thuộc chi nhánh đã chọn (2111).';
    case 'room-duplicate':
      return 'Tên phòng khám đã tồn tại trong chi nhánh này (2104).';
    case 'not-found':
      return code === '2101'
        ? 'Không tìm thấy chi nhánh (2101).'
        : code === '2103'
          ? 'Không tìm thấy phòng khám (2103).'
          : 'Không tìm thấy tài nguyên (2006).';
    case 'forbidden':
      return 'Bạn không có quyền thực hiện thao tác này (chỉ quản trị viên).';
    case 'expired':
      return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
    case 'offline':
      return 'Không có kết nối mạng. Đang giữ dữ liệu đã tải.';
    case 'unsent':
      return 'Chưa gửi được yêu cầu do mất kết nối. Giữ nguyên biểu mẫu để thử lại.';
    case 'offline-after':
    case 'uncertain':
      return 'Mất phản hồi sau khi gửi. Nhấn "Kiểm tra lại" để đối soát bằng GET trước khi thử lại.';
    case 'timeout':
      return 'Hết thời gian chờ phản hồi từ máy chủ.';
    case 'data':
      return 'Dữ liệu trả về không đúng định dạng. Đang giữ bản đã xác nhận.';
    case 'storage':
      return 'Không thể đọc hoặc cập nhật bản lưu trên thiết bị.';
    case 'server':
    default:
      return 'Lỗi dịch vụ. Vui lòng thử lại sau.';
  }
}
