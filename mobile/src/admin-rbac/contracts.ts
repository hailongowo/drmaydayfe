import { isObject, knownRole } from '../auth/contracts.ts';
import type { Reply } from '../auth/contracts.ts';
import type { ProfileAccess } from '../profile/contracts.ts';
import type { Branch, Department, Room } from '../topology/contracts.ts';

export type AdminRbacSourceMode = 'remote' | 'mock' | 'off';

export const adminRbacValidationMessage = 'Kiểm tra hồ sơ người và vai trò.';
export const adminRbacFreshness = 5 * 60 * 1000;
export const adminRbacRetention = 24 * 60 * 60 * 1000;

export const personPhonePattern = /^[0-9]{10}$/;
export const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;
export const allowedOccupations = [
  'Cong nhan',
  'Nong dan',
  'Hoc sinh - Sinh vien',
  'Can bo cong chuc',
  'Khac',
] as const;

export const defaultRoleIds: Record<string, string> = {
  admin: '1',
  bac_si: '2',
  dieu_duong: '3',
  benh_nhan: '4',
};

export function resolveAdminRbacSource(authSource: 'remote' | 'mock', explicit?: string): AdminRbacSourceMode {
  const normalized = explicit?.trim().toLowerCase();
  if (normalized === 'off') return 'off';
  if (normalized === 'remote' || normalized === 'mock') return normalized;
  return authSource;
}

export function canAccessAdminRbac(role: string): boolean {
  return role === 'admin';
}

export function hasMedicalRecordsPermission(permissions?: readonly PermissionItem[]): boolean {
  return permissions?.some(({ permissionName }) => permissionName === 'view_medical_records') ?? false;
}

export function canReadOwnPermissions(role: string): boolean {
  return knownRole(role);
}

export function resolveOwnRoleId(role: string, explicitRoleId?: number): string {
  if (typeof explicitRoleId === 'number' && Number.isSafeInteger(explicitRoleId) && explicitRoleId > 0) {
    return String(explicitRoleId);
  }
  return defaultRoleIds[role] ?? '4';
}

export type AdminUser = {
  username?: string;
  userId: string;
  personId?: string;
  fullName: string;
  phone: string;
  roleId: string;
  isActive: boolean;
  createdAt: string | null;
  updatedAt: string | null;
};

export type AdminUsersPage = {
  content: AdminUser[];
  page: number;
  number: number;
  totalElements: number;
  totalPages: number;
};

export type PersonProfile = {
  personId: string;
  fullName: string;
  phoneNumber: string;
  dateOfBirth: string | null;
  gender: 'Nam' | 'Nu' | null;
  provinceCity: string | null;
  wardCommune: string | null;
  addressLine: string | null;
  createdAt: string | null;
  updatedAt: string | null;
};

export type CreatedUser = {
  userId: string;
  personId: string;
  roleId: string;
  username: string;
  isActive: boolean;
  createdAt: string | null;
  updatedAt: string | null;
};

export type PatientProfile = {
  personId: string;
  hisCode: string | null;
  occupation: string | null;
  ethnicity: string | null;
  healthInsuranceNumber: string | null;
  healthInsuranceValidUntil: string | null;
  emergencyContactNameAddress: string | null;
  emergencyContactPhone: string | null;
};

export type EmployeeProfile = {
  personId: string;
  branchId: string;
};

export type StaffAssignment = {
  staffId: string;
  userId: string;
  branchId: string;
  departmentId: string;
  roomId: string;
};

export type RoleItem = {
  roleId: string;
  roleName: string;
  description: string;
  parentRoleId: string | null;
};

export type RoleTreeNode = {
  role: RoleItem;
  children: RoleTreeNode[];
};

export type PermissionItem = {
  permissionId: string;
  permissionName: string;
  description: string;
  groupName: string | null;
};

export type AdminRbacScope = {
  environment: string;
  source: 'remote' | 'mock';
  accountId: string;
  role: string;
  roleId: string;
};

export type AdminRbacAccess = ProfileAccess;

export type CreatePersonWireBody = {
  full_name: string;
  phone_number: string;
  date_of_birth?: string;
  gender?: 'Nam' | 'Nu';
  province_city?: string;
  ward_commune?: string;
  address_line?: string;
};

export type CreateUserWireBody = {
  person_id: number;
  role_id: number;
  username: string;
  password: string;
  is_active?: boolean;
};

export type CreatePatientWireBody = {
  person_id: number;
  his_code?: string;
  occupation?: string;
  ethnicity?: string;
  health_insurance_number?: string;
  health_insurance_valid_until?: string;
  emergency_contact_name_address?: string;
  emergency_contact_phone?: string;
};

export type CreateStaffWireBody = {
  person_id: number;
  branch_id: number;
};

export type EditUserWireBody = {
  username?: string;
  full_name?: string;
  role_id?: string;
  is_active?: string;
};

export type AssignUserWireBody = {
  user_id: string;
  branch_id: string;
  department_id: string;
  room_id: string;
};

export type CreateRoleWireBody = {
  role_name: string;
  description?: string;
  parent_role_id?: string | null;
};

export type CreatePermissionWireBody = {
  permission_name: string;
  description?: string;
  group_name?: string;
};

export type EditPermissionWireBody = {
  permission_name?: string;
  description?: string;
  group_name?: string;
};

export type SetRolePermissionsWireBody = {
  permission_ids: string[];
};

export type AdminRbacIssue =
  | 'validation'
  | 'user-not-found'
  | 'person-not-found'
  | 'person-has-user'
  | 'person-has-patient'
  | 'person-has-staff'
  | 'his-duplicate'
  | 'conflict'
  | 'not-found'
  | 'forbidden'
  | 'expired'
  | 'offline'
  | 'unsent'
  | 'offline-after'
  | 'timeout'
  | 'server'
  | 'data'
  | 'unsupported'
  | 'storage'
  | 'scope';

export class AdminRbacError extends Error {
  readonly issue: AdminRbacIssue;
  readonly code?: string;
  readonly status?: number;

  constructor(issue: AdminRbacIssue, code?: string, status?: number) {
    super(issue);
    this.issue = issue;
    this.code = code;
    this.status = status;
  }
}

export type Catalog = 'persons' | 'patients' | 'staff' | 'roles' | 'permissions';
export type CatalogRequest = { kind: Catalog } & (
  | { method: 'GET'; page: number; keyword: string }
  | { method: 'GET'; id: string }
  | { method: 'PUT'; id: string; body: Record<string, string | number> }
  | { method: 'DELETE'; kind: 'roles'; id: string }
);

export interface AdminRbacSource {
  catalog?(access: AdminRbacAccess, request: CatalogRequest, signal: AbortSignal): Promise<Reply>;
  // Admin Users on BE (7)
  listUsers(access: AdminRbacAccess, scope: AdminRbacScope, page: number, limit: number, signal: AbortSignal): Promise<Reply>;
  getUserDetails(access: AdminRbacAccess, scope: AdminRbacScope, id: string, signal: AbortSignal): Promise<Reply>;
  createPerson(access: AdminRbacAccess, scope: AdminRbacScope, body: CreatePersonWireBody, signal: AbortSignal): Promise<Reply>;
  createUser(access: AdminRbacAccess, scope: AdminRbacScope, body: CreateUserWireBody, signal: AbortSignal): Promise<Reply>;
  createPatient(access: AdminRbacAccess, scope: AdminRbacScope, body: CreatePatientWireBody, signal: AbortSignal): Promise<Reply>;
  createStaff(access: AdminRbacAccess, scope: AdminRbacScope, body: CreateStaffWireBody, signal: AbortSignal): Promise<Reply>;
  updateStaffBranch?(access: AdminRbacAccess, personId: string, branchId: number, signal: AbortSignal): Promise<Reply>;
  editUser(access: AdminRbacAccess, scope: AdminRbacScope, id: string, body: EditUserWireBody, signal: AbortSignal): Promise<Reply>;
  // Admin Users (2)
  deleteUser(access: AdminRbacAccess, scope: AdminRbacScope, id: string, signal: AbortSignal): Promise<Reply>;
  assignUser(access: AdminRbacAccess, scope: AdminRbacScope, body: AssignUserWireBody, signal: AbortSignal): Promise<Reply>;
  // RBAC on BE (5)
  editPermission(access: AdminRbacAccess, scope: AdminRbacScope, id: string, body: EditPermissionWireBody, signal: AbortSignal): Promise<Reply>;
  deletePermission(access: AdminRbacAccess, scope: AdminRbacScope, id: string, signal: AbortSignal): Promise<Reply>;
  setRolePermissions(access: AdminRbacAccess, scope: AdminRbacScope, roleId: string, body: SetRolePermissionsWireBody, signal: AbortSignal): Promise<Reply>;
  getRolePermissions(access: AdminRbacAccess, scope: AdminRbacScope, roleId: string, signal: AbortSignal): Promise<Reply>;
  getOwnPermissions(access: AdminRbacAccess, scope: AdminRbacScope, signal: AbortSignal): Promise<Reply>;
  deleteRolePermission(access: AdminRbacAccess, scope: AdminRbacScope, roleId: string, permissionId: string, signal: AbortSignal): Promise<Reply>;
  // RBAC (4)
  createRole(access: AdminRbacAccess, scope: AdminRbacScope, body: CreateRoleWireBody, signal: AbortSignal): Promise<Reply>;
  listRoles(access: AdminRbacAccess, scope: AdminRbacScope, signal: AbortSignal): Promise<Reply>;
  createPermission(access: AdminRbacAccess, scope: AdminRbacScope, body: CreatePermissionWireBody, signal: AbortSignal): Promise<Reply>;
  listPermissions(access: AdminRbacAccess, scope: AdminRbacScope, signal: AbortSignal): Promise<Reply>;
}

export type TopologyCatalogReader = {
  listBranches(access: AdminRbacAccess, signal: AbortSignal): Promise<Branch[]>;
  listDepartments?(access: AdminRbacAccess, branchId: string | undefined, signal: AbortSignal): Promise<Department[]>;
  listRooms?(access: AdminRbacAccess, branchId: string | undefined, signal: AbortSignal): Promise<Room[]>;
};

export type ValidationResult =
  | { ok: true }
  | { ok: false; message: string; fieldErrors: Record<string, string> };

export function parsePositiveIntId(value: string): number | undefined {
  const trimmed = value.trim();
  if (!/^[1-9][0-9]*$/.test(trimmed)) return undefined;
  const num = Number(trimmed);
  if (!Number.isSafeInteger(num) || num <= 0) return undefined;
  return num;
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

function readOptionalString(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw new AdminRbacError('data');
  return value;
}

function readActiveFlag(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === '1' || normalized === 'true') return true;
    if (normalized === '0' || normalized === 'false') return false;
  }
  throw new AdminRbacError('data');
}

export function validatePersonInput(
  input: {
    fullName: string;
    phoneNumber: string;
    dateOfBirth?: string;
    gender?: string;
    provinceCity?: string;
    wardCommune?: string;
    addressLine?: string;
  },
  todayIso?: string,
): ValidationResult {
  const fieldErrors: Record<string, string> = {};
  const fullName = input.fullName.trim();
  const phone = input.phoneNumber.trim();
  const dob = (input.dateOfBirth ?? '').trim();
  const gender = (input.gender ?? '').trim();

  if (!fullName) fieldErrors.fullName = 'Nhập họ tên.';
  else if (fullName.length > 150) fieldErrors.fullName = 'Họ tên tối đa 150 ký tự.';

  if (!phone || !personPhonePattern.test(phone)) {
    fieldErrors.phoneNumber = 'Số điện thoại phải gồm đúng 10 chữ số.';
  }

  if (dob) {
    if (!isoDatePattern.test(dob)) {
      fieldErrors.dateOfBirth = 'Ngày sinh dùng định dạng DD/MM/YYYY.';
    } else if (todayIso && dob > todayIso) {
      fieldErrors.dateOfBirth = 'Ngày sinh không được ở tương lai.';
    }
  }

  if (gender && gender !== 'Nam' && gender !== 'Nu') {
    fieldErrors.gender = 'Giới tính chỉ nhận Nam hoặc Nu.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, message: adminRbacValidationMessage, fieldErrors };
  }
  return { ok: true };
}

export function validateCreateUserInput(
  input: { personId: string; roleId: string; username: string; password: string },
  knownRoles?: readonly RoleItem[],
): ValidationResult {
  const fieldErrors: Record<string, string> = {};
  const personNum = parsePositiveIntId(input.personId);
  const roleNum = parsePositiveIntId(input.roleId);
  const username = input.username.trim();
  const password = input.password;

  if (!personNum) fieldErrors.personId = 'Cần person_id hợp lệ đã tạo.';
  if (!roleNum) {
    fieldErrors.roleId = 'Chọn vai trò hợp lệ.';
  } else if (knownRoles && knownRoles.length > 0 && !knownRoles.some((r) => r.roleId === String(roleNum))) {
    fieldErrors.roleId = 'Vai trò không tồn tại.';
  }
  if (!username) fieldErrors.username = 'Nhập tên đăng nhập.';
  else if (username.length > 100) fieldErrors.username = 'Tên đăng nhập tối đa 100 ký tự.';
  if (!password.trim()) fieldErrors.password = 'Nhập mật khẩu.';

  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, message: adminRbacValidationMessage, fieldErrors };
  }
  return { ok: true };
}

export function validateCreatePatientInput(input: {
  personId: string;
  hisCode?: string;
  occupation?: string;
  healthInsuranceNumber?: string;
  healthInsuranceValidUntil?: string;
  emergencyContactPhone?: string;
}): ValidationResult {
  const fieldErrors: Record<string, string> = {};
  if (!parsePositiveIntId(input.personId)) fieldErrors.personId = 'Cần person_id hợp lệ.';
  const occ = (input.occupation ?? '').trim();
  if (occ && !allowedOccupations.includes(occ as (typeof allowedOccupations)[number])) {
    fieldErrors.occupation = 'Nghề nghiệp không thuộc danh sách cho phép.';
  }
  const validUntil = (input.healthInsuranceValidUntil ?? '').trim();
  if (validUntil && !isoDatePattern.test(validUntil)) {
    fieldErrors.healthInsuranceValidUntil = 'Hạn BHYT dùng định dạng DD/MM/YYYY.';
  }
  const emPhone = (input.emergencyContactPhone ?? '').trim();
  if (emPhone && !personPhonePattern.test(emPhone)) {
    fieldErrors.emergencyContactPhone = 'SĐT liên hệ khẩn phải gồm 10 chữ số.';
  }
  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, message: adminRbacValidationMessage, fieldErrors };
  }
  return { ok: true };
}

export function validateCreateStaffInput(
  input: { personId: string; branchId: string },
  branches?: readonly Branch[],
): ValidationResult {
  const fieldErrors: Record<string, string> = {};
  if (!parsePositiveIntId(input.personId)) fieldErrors.personId = 'Cần person_id hợp lệ.';
  const branchNum = parsePositiveIntId(input.branchId);
  if (!branchNum) {
    fieldErrors.branchId = 'Chọn chi nhánh hợp lệ.';
  } else if (branches && branches.length > 0) {
    const branch = branches.find((b) => b.branchId === String(branchNum));
    if (!branch || !branch.status) fieldErrors.branchId = 'Chọn chi nhánh đang hoạt động.';
  }
  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, message: adminRbacValidationMessage, fieldErrors };
  }
  return { ok: true };
}

export function validateEditUserInput(input: {
  username?: string;
  fullName?: string;
  roleId?: string;
  isActive?: string;
}): ValidationResult {
  const fieldErrors: Record<string, string> = {};
  const hasFullName = Boolean(input.fullName?.trim());
  const hasRoleId = Boolean(input.roleId?.trim());
  const hasIsActive = Boolean(input.isActive?.trim());

  if (input.username !== undefined && (!input.username.trim() || input.username.trim().length > 100)) {
    fieldErrors.username = 'Tên đăng nhập phải có từ 1 đến 100 ký tự.';
  }
  if (!input.username && !hasFullName && !hasRoleId && !hasIsActive) {
    fieldErrors.fullName = 'Cần ít nhất một thông tin để cập nhật.';
  }
  if (hasRoleId && !parsePositiveIntId(input.roleId ?? '')) {
    fieldErrors.roleId = 'Mã vai trò không hợp lệ.';
  }
  if (hasIsActive && input.isActive !== '1' && input.isActive !== '0') {
    fieldErrors.isActive = 'Trạng thái chỉ nhận 1 hoặc 0.';
  }
  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, message: adminRbacValidationMessage, fieldErrors };
  }
  return { ok: true };
}

export function validateAssignUserInput(input: {
  userId: string;
  branchId: string;
  departmentId: string;
  roomId: string;
}): ValidationResult {
  const fieldErrors: Record<string, string> = {};
  if (!parsePositiveIntId(input.userId)) fieldErrors.userId = 'Cần user_id hợp lệ.';
  if (!parsePositiveIntId(input.branchId)) fieldErrors.branchId = 'Chọn chi nhánh.';
  if (!parsePositiveIntId(input.departmentId)) fieldErrors.departmentId = 'Chọn khoa.';
  if (!parsePositiveIntId(input.roomId)) fieldErrors.roomId = 'Chọn phòng khám.';
  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, message: adminRbacValidationMessage, fieldErrors };
  }
  return { ok: true };
}

export function validateRoleInput(
  input: { roleName: string; parentRoleId?: string },
  existingRoles: readonly RoleItem[],
): ValidationResult {
  const fieldErrors: Record<string, string> = {};
  if (!input.roleName.trim()) fieldErrors.roleName = 'Nhập tên vai trò.';
  const parentId = (input.parentRoleId ?? '').trim();
  if (parentId && !existingRoles.some((r) => r.roleId === parentId)) {
    fieldErrors.parentRoleId = 'Vai trò cha không tồn tại.';
  }
  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, message: adminRbacValidationMessage, fieldErrors };
  }
  return { ok: true };
}

export function validatePermissionInput(input: { permissionName: string }): ValidationResult {
  const fieldErrors: Record<string, string> = {};
  if (!input.permissionName.trim()) fieldErrors.permissionName = 'Nhập tên quyền.';
  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, message: adminRbacValidationMessage, fieldErrors };
  }
  return { ok: true };
}

export function validateSetRolePermissionsInput(
  input: { roleId: string; permissionIds: readonly string[] },
  knownRoles?: readonly RoleItem[],
): ValidationResult {
  const fieldErrors: Record<string, string> = {};
  const roleNum = parsePositiveIntId(input.roleId);
  if (!roleNum) {
    fieldErrors.roleId = 'Chọn vai trò hợp lệ.';
  } else if (knownRoles && knownRoles.length > 0 && !knownRoles.some((r) => r.roleId === String(roleNum))) {
    fieldErrors.roleId = 'Vai trò không tồn tại.';
  }
  const seen = new Set<string>();
  for (const raw of input.permissionIds) {
    const id = raw.trim();
    if (!parsePositiveIntId(id)) {
      fieldErrors.permissionIds = 'Danh sách quyền chứa mã không hợp lệ.';
      break;
    }
    if (seen.has(id)) {
      fieldErrors.permissionIds = 'Danh sách quyền được chọn không được trùng lặp.';
      break;
    }
    seen.add(id);
  }
  if (Object.keys(fieldErrors).length > 0) {
    return { ok: false, message: adminRbacValidationMessage, fieldErrors };
  }
  return { ok: true };
}

export function buildRoleTree(roles: readonly RoleItem[]): RoleTreeNode[] {
  const nodeMap = new Map<string, RoleTreeNode>();
  for (const role of roles) {
    nodeMap.set(role.roleId, { role, children: [] });
  }
  const roots: RoleTreeNode[] = [];
  for (const role of roles) {
    const node = nodeMap.get(role.roleId)!;
    const parentId = role.parentRoleId;
    if (!parentId || parentId === role.roleId || !nodeMap.has(parentId)) {
      roots.push(node);
      continue;
    }
    // Guard against cycles in malformed parent chains.
    let cursor: string | null = parentId;
    let cyclic = false;
    const visited = new Set<string>([role.roleId]);
    while (cursor) {
      if (visited.has(cursor)) {
        cyclic = true;
        break;
      }
      visited.add(cursor);
      cursor = nodeMap.get(cursor)?.role.parentRoleId ?? null;
    }
    if (cyclic) {
      roots.push(node);
    } else {
      nodeMap.get(parentId)!.children.push(node);
    }
  }
  return roots;
}

export function parseUser(raw: unknown): AdminUser {
  if (!isObject(raw)) throw new AdminRbacError('data');
  const userId = readIdString(raw.user_id);
  const roleId = readIdString(raw.role_id);
  const phone = raw.phone_number ?? raw.phone ?? '';
  if (!userId || !roleId || typeof raw.full_name !== 'string' || typeof phone !== 'string') {
    throw new AdminRbacError('data');
  }
  const personId = readIdString(raw.person_id);
  return {
    userId,
    ...(personId && { personId }),
    ...(typeof raw.username === 'string' && { username: raw.username }),
    fullName: raw.full_name,
    phone,
    roleId,
    isActive: readActiveFlag(raw.is_active),
    createdAt: readOptionalString(raw.created_at),
    updatedAt: readOptionalString(raw.updated_at),
  };
}

export function parseUsersPage(raw: unknown, requestedPage: number): AdminUsersPage {
  if (!isObject(raw)) throw new AdminRbacError('data');
  const items = raw.items ?? raw.content;
  const totalElements = raw.total_items ?? raw.totalElements;
  const totalPages = raw.total_pages ?? raw.totalPages;
  if (!Array.isArray(items) || typeof totalElements !== 'number' || typeof totalPages !== 'number') {
    throw new AdminRbacError('data');
  }
  const number = typeof raw.page === 'number' ? raw.page - 1
    : typeof raw.number === 'number' ? raw.number : Math.max(requestedPage - 1, 0);
  return {
    content: items.map(parseUser),
    page: number + 1,
    number,
    totalElements,
    totalPages,
  };
}

export function parsePersonProfile(raw: unknown): PersonProfile {
  if (!isObject(raw)) throw new AdminRbacError('data');
  const personId = readIdString(raw.person_id);
  if (!personId || typeof raw.full_name !== 'string' || typeof raw.phone_number !== 'string') {
    throw new AdminRbacError('data');
  }
  const genderRaw = readOptionalString(raw.gender);
  const gender = genderRaw === 'Nam' || genderRaw === 'Nu' ? genderRaw : null;
  return {
    personId,
    fullName: raw.full_name,
    phoneNumber: raw.phone_number,
    dateOfBirth: readOptionalString(raw.date_of_birth),
    gender,
    provinceCity: readOptionalString(raw.province_city),
    wardCommune: readOptionalString(raw.ward_commune),
    addressLine: readOptionalString(raw.street_address ?? raw.address_line),
    createdAt: readOptionalString(raw.created_at),
    updatedAt: readOptionalString(raw.updated_at),
  };
}

export function parseCreatedUser(raw: unknown): CreatedUser {
  if (!isObject(raw)) throw new AdminRbacError('data');
  const userId = readIdString(raw.user_id);
  const personId = readIdString(raw.person_id);
  const roleId = readIdString(raw.role_id);
  if (!userId || !personId || !roleId || typeof raw.username !== 'string') {
    throw new AdminRbacError('data');
  }
  return {
    userId,
    personId,
    roleId,
    username: raw.username,
    isActive: readActiveFlag(raw.is_active),
    createdAt: readOptionalString(raw.created_at),
    updatedAt: readOptionalString(raw.updated_at),
  };
}

export function parsePatientProfile(raw: unknown): PatientProfile {
  if (!isObject(raw)) throw new AdminRbacError('data');
  const personId = readIdString(raw.person_id);
  if (!personId) throw new AdminRbacError('data');
  return {
    personId,
    hisCode: readOptionalString(raw.his_code),
    occupation: readOptionalString(raw.occupation),
    ethnicity: readOptionalString(raw.ethnicity),
    healthInsuranceNumber: readOptionalString(raw.health_insurance_number),
    healthInsuranceValidUntil: readOptionalString(raw.health_insurance_valid_until),
    emergencyContactNameAddress: readOptionalString(raw.emergency_contact_name_and_address ?? raw.emergency_contact_name_address),
    emergencyContactPhone: readOptionalString(raw.emergency_contact_phone_number ?? raw.emergency_contact_phone),
  };
}

export function parseEmployeeProfile(raw: unknown): EmployeeProfile {
  if (!isObject(raw)) throw new AdminRbacError('data');
  const personId = readIdString(raw.person_id);
  const branchId = readIdString(raw.branch_id);
  if (!personId || !branchId) throw new AdminRbacError('data');
  return { personId, branchId };
}

export function parseAssignment(raw: unknown): StaffAssignment {
  if (!isObject(raw)) throw new AdminRbacError('data');
  const staffId = readIdString(raw.staff_id);
  const userId = readIdString(raw.user_id);
  const branchId = readIdString(raw.branch_id);
  const departmentId = readIdString(raw.department_id);
  const roomId = readIdString(raw.room_id);
  if (!staffId || !userId || !branchId || !departmentId || !roomId) {
    throw new AdminRbacError('data');
  }
  return { staffId, userId, branchId, departmentId, roomId };
}

export function parseRole(raw: unknown): RoleItem {
  if (!isObject(raw)) throw new AdminRbacError('data');
  const roleId = readIdString(raw.role_id);
  if (!roleId || typeof raw.role_name !== 'string') throw new AdminRbacError('data');
  const parentRaw = raw.parent_role_id;
  let parentRoleId: string | null = null;
  if (parentRaw !== undefined && parentRaw !== null && parentRaw !== '') {
    parentRoleId = readIdString(parentRaw) ?? null;
    if (!parentRoleId) throw new AdminRbacError('data');
  }
  return {
    roleId,
    roleName: raw.role_name,
    description: readOptionalString(raw.role_description ?? raw.description) ?? '',
    parentRoleId,
  };
}

export function parseRoleList(raw: unknown): RoleItem[] {
  if (!Array.isArray(raw)) throw new AdminRbacError('data');
  return raw.map(parseRole);
}

export function parsePermission(raw: unknown): PermissionItem {
  if (!isObject(raw)) throw new AdminRbacError('data');
  const permissionId = readIdString(raw.permission_id);
  if (!permissionId || typeof raw.permission_name !== 'string') throw new AdminRbacError('data');
  return {
    permissionId,
    permissionName: raw.permission_name,
    description: readOptionalString(raw.description) ?? '',
    groupName: readOptionalString(raw.permission_group ?? raw.group_name),
  };
}

export function parsePermissionList(raw: unknown): PermissionItem[] {
  const items = isObject(raw) ? raw.permissions : raw;
  if (!Array.isArray(items)) throw new AdminRbacError('data');
  return items.map(parsePermission);
}

export function adminRbacErrorMessage(issue: AdminRbacIssue, code?: string): string {
  switch (issue) {
    case 'validation':
      return adminRbacValidationMessage;
    case 'user-not-found':
      return 'Không tìm thấy tài khoản người dùng (3007).';
    case 'person-not-found':
      return 'Không tìm thấy hồ sơ người (3014).';
    case 'person-has-user':
      return 'Người này đã có tài khoản đăng nhập (3011).';
    case 'person-has-patient':
      return 'Người này đã có hồ sơ bệnh nhân (3012).';
    case 'person-has-staff':
      return 'Người này đã có hồ sơ nhân viên (3013).';
    case 'his-duplicate':
      return 'Mã HIS bệnh nhân đã tồn tại (3015).';
    case 'conflict':
      return 'Dữ liệu đã tồn tại hoặc xung đột (409).';
    case 'not-found':
      return code ? `Không tìm thấy tài nguyên (${code}).` : 'Không tìm thấy tài nguyên (2006).';
    case 'forbidden':
      return 'Bạn không có quyền thực hiện thao tác quản trị này (403/3102).';
    case 'expired':
      return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
    case 'offline':
      return 'Không có kết nối mạng. Thay quyền và điều chuyển chỉ thực hiện online.';
    case 'unsent':
      return 'Đang ngoại tuyến: thay quyền, điều chuyển và cập nhật quản trị chỉ thực hiện online.';
    case 'offline-after':
      return 'Mất phản hồi sau khi gửi. Nhấn "Kiểm tra lại (GET)" để đối soát trước khi thử lại.';
    case 'timeout':
      return 'Hết thời gian chờ phản hồi từ máy chủ.';
    case 'unsupported':
      return 'Thao tác này chưa được máy chủ hỗ trợ (chỉ khả dụng ở bản QA/mock).';
    case 'data':
      return 'Dữ liệu trả về không đúng định dạng. Đang giữ bản đã xác nhận.';
    case 'storage':
      return 'Không thể đọc hoặc cập nhật bản lưu trên thiết bị.';
    case 'server':
    default:
      return 'Lỗi dịch vụ. Giữ nguyên dữ liệu đã nhập để thử lại.';
  }
}
