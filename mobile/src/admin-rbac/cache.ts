import { isObject } from '../auth/contracts.ts';
import type { ProfileStorage } from '../profile/cache.ts';
import { adminRbacRetention } from './contracts.ts';
import type {
  AdminRbacScope, AdminUser, AdminUsersPage, CreatedUser, EmployeeProfile, PatientProfile,
  PermissionItem, PersonProfile, RoleItem, StaffAssignment,
} from './contracts.ts';

export type Timed<T> = { value: T; fetchedAt: number };

export type OnboardingProgress = {
  person?: PersonProfile;
  createdUser?: CreatedUser;
  patientProfile?: PatientProfile;
  staffProfile?: EmployeeProfile;
  assignment?: StaffAssignment;
  permissionsApplied?: boolean;
};

export type PendingAdminRbacMutation =
  | { kind: 'create-user'; personId: string; username: string; roleId: string; existingUserIds: string[]; sentAt: number }
  | { kind: 'edit-user'; userId: string; username?: string; fullName?: string; roleId?: string; isActive?: boolean; sentAt: number }
  | { kind: 'delete-user'; userId: string; sentAt: number }
  | { kind: 'set-role-permissions'; roleId: string; permissionIds: string[]; sentAt: number }
  | { kind: 'delete-role-permission'; roleId: string; permissionId: string; sentAt: number }
  | { kind: 'create-role'; roleName: string; existingRoleIds: string[]; sentAt: number }
  | { kind: 'create-permission'; permissionName: string; existingPermissionIds: string[]; sentAt: number }
  | { kind: 'edit-permission'; permissionId: string; permissionName: string; sentAt: number }
  | { kind: 'delete-permission'; permissionId: string; sentAt: number };

export type AdminRbacCacheData = {
  usersPages?: Partial<Record<string, Timed<AdminUsersPage>>>;
  userDetails?: Partial<Record<string, Timed<AdminUser>>>;
  roles?: Timed<RoleItem[]>;
  permissions?: Timed<PermissionItem[]>;
  rolePermissions?: Partial<Record<string, Timed<PermissionItem[]>>>;
  myPermissions?: Timed<PermissionItem[]>;
  onboarding?: OnboardingProgress;
  pendingMutation?: PendingAdminRbacMutation;
};

export function pageCacheKey(page: number, limit: number): string {
  return `${page}:${limit}`;
}

export function scopeKey(scope: AdminRbacScope): string {
  return JSON.stringify(['admin-rbac', 1, scope.environment, scope.source, scope.accountId, scope.role]);
}

function withinRetention(at: number, now: number): boolean {
  return Number.isFinite(at) && now - at < adminRbacRetention && at <= now + 60_000;
}

export function pruneAdminRbacCache(data: AdminRbacCacheData, now: number): AdminRbacCacheData {
  const next: AdminRbacCacheData = {};
  if (data.usersPages && isObject(data.usersPages)) {
    const pages: Partial<Record<string, Timed<AdminUsersPage>>> = {};
    for (const [k, entry] of Object.entries(data.usersPages)) {
      if (entry && withinRetention(entry.fetchedAt, now)) pages[k] = entry;
    }
    if (Object.keys(pages).length > 0) next.usersPages = pages;
  }
  if (data.userDetails && isObject(data.userDetails)) {
    const details: Partial<Record<string, Timed<AdminUser>>> = {};
    for (const [k, entry] of Object.entries(data.userDetails)) {
      if (entry && withinRetention(entry.fetchedAt, now)) details[k] = entry;
    }
    if (Object.keys(details).length > 0) next.userDetails = details;
  }
  if (data.roles && withinRetention(data.roles.fetchedAt, now)) {
    next.roles = data.roles;
  }
  if (data.permissions && withinRetention(data.permissions.fetchedAt, now)) {
    next.permissions = data.permissions;
  }
  if (data.rolePermissions && isObject(data.rolePermissions)) {
    const map: Partial<Record<string, Timed<PermissionItem[]>>> = {};
    for (const [k, entry] of Object.entries(data.rolePermissions)) {
      if (entry && withinRetention(entry.fetchedAt, now)) map[k] = entry;
    }
    if (Object.keys(map).length > 0) next.rolePermissions = map;
  }
  if (data.myPermissions && withinRetention(data.myPermissions.fetchedAt, now)) {
    next.myPermissions = data.myPermissions;
  }
  if (data.onboarding) {
    next.onboarding = data.onboarding;
  }
  if (data.pendingMutation && withinRetention(data.pendingMutation.sentAt, now)) {
    next.pendingMutation = data.pendingMutation;
  }
  return next;
}

export class AdminRbacCache {
  private queue = Promise.resolve();
  private readonly storage: ProfileStorage;

  constructor(storage: ProfileStorage) {
    this.storage = storage;
  }

  async load(key: string, scope: AdminRbacScope, now: number): Promise<AdminRbacCacheData> {
    await this.queue;
    const aad = scopeKey(scope);
    const json = await this.storage.load(key, aad);
    if (!json) return {};
    const parsed: unknown = JSON.parse(json);
    if (!isObject(parsed) || parsed.version !== 1 || parsed.scope !== aad || !isObject(parsed.data)) {
      throw new Error('Invalid F24 admin-rbac cache');
    }
    return pruneAdminRbacCache(parsed.data as AdminRbacCacheData, now);
  }

  save(key: string, scope: AdminRbacScope, data: AdminRbacCacheData, isActive?: () => boolean): Promise<void> {
    const aad = scopeKey(scope);
    const json = JSON.stringify({ version: 1, scope: aad, data });
    return this.enqueue(async () => {
      if (isActive && !isActive()) return;
      await this.storage.save(key, aad, json);
    });
  }

  clear(): Promise<void> {
    return this.enqueue(() => this.storage.clear());
  }

  private enqueue(operation: () => Promise<void>): Promise<void> {
    const next = this.queue.then(operation);
    this.queue = next.catch(() => undefined);
    return next;
  }
}
