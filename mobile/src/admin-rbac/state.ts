import { ProfileError } from '../profile/contracts.ts';
import type { Branch, Department, Room } from '../topology/contracts.ts';
import {
  AdminRbacError, adminRbacErrorMessage, adminRbacFreshness, buildRoleTree, canAccessAdminRbac,
  parsePositiveIntId, resolveOwnRoleId, validateAssignUserInput, validateCreatePatientInput,
  validateCreateStaffInput, validateCreateUserInput, validateEditUserInput, validatePermissionInput,
  validatePersonInput, validateRoleInput, validateSetRolePermissionsInput,
} from './contracts.ts';
import type {
  AdminRbacAccess, AdminRbacIssue, AdminRbacScope, AdminUser, AdminUsersPage, CreatedUser,
  EmployeeProfile, PatientProfile, PermissionItem, PersonProfile, RoleItem, RoleTreeNode,
  StaffAssignment, TopologyCatalogReader,
} from './contracts.ts';
import { AdminRbacCache, pageCacheKey, pruneAdminRbacCache } from './cache.ts';
import type { AdminRbacCacheData, OnboardingProgress, PendingAdminRbacMutation } from './cache.ts';
import { AdminRbacRepository, matchesPendingMutation } from './repository.ts';

export type AdminRbacState = {
  source: 'remote' | 'mock';
  online: boolean;
  role: string;
  ownRoleId: string;
  restoring: boolean;
  loadingUsers: boolean;
  loadingRoles: boolean;
  loadingPermissions: boolean;
  loadingRolePermissions: boolean;
  loadingMyPermissions: boolean;
  ownPermissionsConfirmed: boolean;
  ownPermissionsError?: string;
  loadingTopology: boolean;
  busyAction?: string;
  usersPage?: AdminUsersPage;
  usersFetchedAt?: number;
  page: number;
  limit: number;
  selectedUser?: AdminUser;
  roles?: RoleItem[];
  roleTree: RoleTreeNode[];
  rolesUnsupported: boolean;
  permissions?: PermissionItem[];
  permissionsUnsupported: boolean;
  selectedRoleId: string;
  rolePermissions?: PermissionItem[];
  rolePermissionsFetchedAt?: number;
  myPermissions?: PermissionItem[];
  myPermissionsFetchedAt?: number;
  branches: Branch[];
  departments: Department[];
  rooms: Room[];
  onboarding: OnboardingProgress;
  pendingMutation?: PendingAdminRbacMutation;
  error?: string;
  fieldErrors: Record<string, string>;
  notice?: string;
  storageIssue: boolean;
};

function initialState(source: 'remote' | 'mock'): AdminRbacState {
  return {
    source,
    online: true,
    role: '',
    ownRoleId: '4',
    restoring: false,
    loadingUsers: false,
    loadingRoles: false,
    loadingPermissions: false,
    loadingRolePermissions: false,
    loadingMyPermissions: false,
    ownPermissionsConfirmed: false,
    loadingTopology: false,
    page: 1,
    limit: 20,
    roleTree: [],
    rolesUnsupported: false,
    permissionsUnsupported: false,
    selectedRoleId: '4',
    branches: [],
    departments: [],
    rooms: [],
    onboarding: {},
    fieldErrors: {},
    storageIssue: false,
  };
}

function toAdminRbacError(error: unknown, online: boolean): AdminRbacError {
  if (error instanceof AdminRbacError) {
    if ((error.issue === 'offline' || error.issue === 'timeout') && !online) {
      return new AdminRbacError('offline');
    }
    return error;
  }
  if (error instanceof ProfileError) {
    if (error.kind === 'scope') return new AdminRbacError('scope');
    if (error.kind === 'offline') return new AdminRbacError('offline');
    if (error.kind === 'timeout') return new AdminRbacError('timeout');
    return new AdminRbacError('server');
  }
  return new AdminRbacError(online ? 'server' : 'offline');
}

export class AdminRbacFeature {
  private readonly source: 'remote' | 'mock';
  private readonly environment: string;
  private readonly repository: AdminRbacRepository;
  private readonly cache: AdminRbacCache;
  private readonly topologyReader?: TopologyCatalogReader;
  private readonly listeners = new Set<() => void>();
  private state: AdminRbacState;
  private access?: AdminRbacAccess;
  private key?: string;
  private ownRoleId = '4';
  private cacheData: AdminRbacCacheData = {};
  private cacheLoaded = false;
  private generation = 0;
  private opened = false;
  private ownPermissionsRequest?: Promise<void>;
  private topologyRequest = 0;
  private controllers = new Set<AbortController>();

  constructor(
    source: 'remote' | 'mock',
    environment: string,
    repository: AdminRbacRepository,
    cache: AdminRbacCache,
    topologyReader?: TopologyCatalogReader,
  ) {
    this.source = source;
    this.environment = environment;
    this.repository = repository;
    this.cache = cache;
    this.topologyReader = topologyReader;
    this.state = initialState(source);
  }

  getSnapshot = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private emit(patch: Partial<AdminRbacState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  async catalog(request: import('./contracts.ts').CatalogRequest) {
    const scope = this.scope();
    if (!this.opened || !this.access || !scope || !this.state.online) throw new AdminRbacError('offline');
    const generation = this.generation;
    const controller = this.trackController();
    try {
      const result = await this.repository.catalog(this.access, scope, request, controller.signal);
      if (!this.isActive(generation) || controller.signal.aborted) throw new AdminRbacError('scope');
      if (request.method !== 'GET') void this.refresh();
      return result;
    } finally {
      this.releaseController(controller);
    }
  }

  private scope(): AdminRbacScope | undefined {
    if (!this.access) return undefined;
    return {
      environment: this.environment,
      source: this.source,
      accountId: this.access.owner.accountId,
      role: this.access.owner.role,
      roleId: this.ownRoleId,
    };
  }

  private isActive(gen: number): boolean {
    return this.generation === gen && Boolean(this.access && this.access.now() !== undefined);
  }

  private trackController(): AbortController {
    const controller = new AbortController();
    this.controllers.add(controller);
    return controller;
  }

  private releaseController(controller: AbortController) {
    this.controllers.delete(controller);
  }

  private abortAll() {
    for (const controller of this.controllers) controller.abort();
    this.controllers.clear();
  }

  private persistCache(gen: number) {
    const scope = this.scope();
    const key = this.key;
    if (!scope || !key || !this.isActive(gen)) return;
    void this.cache.save(key, scope, this.cacheData, () => this.isActive(gen)).catch(() => {
      if (this.isActive(gen)) this.emit({ storageIssue: true });
    });
  }

  private applyCachedView() {
    const pKey = pageCacheKey(this.state.page, this.state.limit);
    const pageTimed = this.cacheData.usersPages?.[pKey];
    const rolesTimed = this.cacheData.roles;
    const permsTimed = this.cacheData.permissions;
    const rpTimed = this.cacheData.rolePermissions?.[this.state.selectedRoleId];
    const myTimed = this.cacheData.myPermissions;
    this.emit({
      usersPage: pageTimed?.value,
      usersFetchedAt: pageTimed?.fetchedAt,
      roles: rolesTimed?.value,
      roleTree: rolesTimed?.value ? buildRoleTree(rolesTimed.value) : [],
      permissions: permsTimed?.value,
      rolePermissions: rpTimed?.value,
      rolePermissionsFetchedAt: rpTimed?.fetchedAt,
      myPermissions: myTimed?.value,
      myPermissionsFetchedAt: myTimed?.fetchedAt,
      onboarding: this.cacheData.onboarding ?? {},
      pendingMutation: this.cacheData.pendingMutation,
    });
  }

  activate(access: AdminRbacAccess, key: string, online: boolean, roleId?: number) {
    this.abortAll();
    this.generation += 1;
    this.access = access;
    this.key = key;
    this.ownRoleId = resolveOwnRoleId(access.owner.role, roleId);
    this.cacheData = {};
    this.cacheLoaded = false;
    this.opened = false;
    this.ownPermissionsRequest = undefined;
    this.state = {
      ...initialState(this.source),
      online,
      role: access.owner.role,
      ownRoleId: this.ownRoleId,
      selectedRoleId: this.ownRoleId,
    };
    this.listeners.forEach((listener) => listener());
    void this.loadMyPermissions(false);
  }

  setOnline(online: boolean) {
    if (online === this.state.online) return;
    this.emit({ online });
    if (online) {
      if (this.opened && canAccessAdminRbac(this.state.role)) {
        void this.refresh(false);
      } else {
        void this.loadMyPermissions(false);
      }
    }
  }

  private async ensureCacheRestored(gen: number): Promise<void> {
    if (this.cacheLoaded || !this.access || !this.key) return;
    const scope = this.scope();
    const now = this.access.now();
    if (!scope || now === undefined) return;
    this.emit({ restoring: true });
    try {
      const loaded = await this.cache.load(this.key, scope, now);
      if (!this.isActive(gen)) return;
      this.cacheData = loaded;
      this.cacheLoaded = true;
      this.emit({ restoring: false, storageIssue: false });
      this.applyCachedView();
    } catch {
      if (!this.isActive(gen)) return;
      this.cacheData = {};
      this.cacheLoaded = true;
      this.emit({ restoring: false, storageIssue: true });
      this.applyCachedView();
    }
  }

  loadMyPermissions(force = false): Promise<void> {
    if (!this.access) return Promise.resolve();
    if (this.ownPermissionsRequest) return this.ownPermissionsRequest;
    const request = this.fetchMyPermissions(force).finally(() => {
      if (this.ownPermissionsRequest === request) this.ownPermissionsRequest = undefined;
    });
    this.ownPermissionsRequest = request;
    return request;
  }

  private async fetchMyPermissions(force: boolean): Promise<void> {
    const gen = this.generation;
    await this.ensureCacheRestored(gen);
    if (!this.isActive(gen) || !this.access) return;
    const now = this.access.now();
    if (now === undefined || !this.state.online || this.state.loadingMyPermissions) return;
    const cached = this.cacheData.myPermissions;
    if (!force && cached && now - cached.fetchedAt < adminRbacFreshness &&
        (this.source === 'mock' || this.state.ownPermissionsConfirmed)) return;
    const scope = this.scope();
    if (!scope) return;
    const controller = this.trackController();
    this.emit({ loadingMyPermissions: true });
    try {
      const perms = await this.repository.getOwnPermissions(this.access, scope, controller.signal);
      if (!this.isActive(gen)) return;
      const fetchedAt = this.access.now() ?? Date.now();
      this.cacheData = { ...this.cacheData, myPermissions: { value: perms, fetchedAt } };
      this.emit({
        myPermissions: perms,
        myPermissionsFetchedAt: fetchedAt,
        loadingMyPermissions: false,
        ownPermissionsConfirmed: true,
        ownPermissionsError: undefined,
      });
      this.persistCache(gen);
    } catch (error) {
      if (!this.isActive(gen)) return;
      const mapped = toAdminRbacError(error, this.state.online);
      if (mapped.issue === 'forbidden') {
        this.cacheData = { ...this.cacheData, myPermissions: undefined };
        this.persistCache(gen);
      }
      const message = mapped.issue !== 'scope' && mapped.issue !== 'expired'
        ? adminRbacErrorMessage(mapped.issue, mapped.code)
        : undefined;
      this.emit({
        loadingMyPermissions: false,
        ...(mapped.issue === 'forbidden' ? { myPermissions: undefined, myPermissionsFetchedAt: undefined } : {}),
        ownPermissionsConfirmed: false,
        ownPermissionsError: message,
        ...(this.source === 'mock' && message ? { error: message } : {}),
      });
    } finally {
      this.releaseController(controller);
    }
  }

  async open(): Promise<void> {
    if (!this.access || !this.key) return;
    if (!canAccessAdminRbac(this.access.owner.role)) {
      this.emit({ error: adminRbacErrorMessage('forbidden'), fieldErrors: {}, notice: undefined });
      return;
    }
    const gen = this.generation;
    this.opened = true;
    this.emit({ error: undefined, fieldErrors: {}, notice: undefined });
    await this.ensureCacheRestored(gen);
    if (!this.isActive(gen)) return;
    if (this.state.online) {
      await this.refresh(false);
    }
  }

  leave() {
    this.opened = false;
  }

  tick() {
    const now = this.access?.now();
    if (now === undefined) return;
    const before = this.cacheData;
    const next = pruneAdminRbacCache(this.cacheData, now);
    if (
      before.usersPages !== next.usersPages ||
      before.rolePermissions !== next.rolePermissions ||
      before.myPermissions !== next.myPermissions
    ) {
      this.cacheData = next;
      this.applyCachedView();
    }
  }

  stop() {
    this.generation += 1;
    this.abortAll();
    this.access = undefined;
    this.key = undefined;
    this.cacheData = {};
    this.cacheLoaded = false;
    this.opened = false;
    this.ownPermissionsRequest = undefined;
    this.state = initialState(this.source);
    this.listeners.forEach((listener) => listener());
  }

  async refresh(force = true): Promise<void> {
    if (!this.access || !this.state.online) return;
    if (!this.opened || !canAccessAdminRbac(this.access.owner.role)) {
      await this.loadMyPermissions(force);
      return;
    }
    const gen = this.generation;
    const now = this.access.now();
    if (now === undefined) return;
    const pKey = pageCacheKey(this.state.page, this.state.limit);
    const needUsers = force || !this.cacheData.usersPages?.[pKey] || now - this.cacheData.usersPages[pKey]!.fetchedAt >= adminRbacFreshness;
    const needRolePerms = force || !this.cacheData.rolePermissions?.[this.state.selectedRoleId] ||
      now - this.cacheData.rolePermissions[this.state.selectedRoleId]!.fetchedAt >= adminRbacFreshness;
    const needRoles = force || !this.cacheData.roles || now - this.cacheData.roles.fetchedAt >= adminRbacFreshness;
    const needPerms = force || !this.cacheData.permissions || now - this.cacheData.permissions.fetchedAt >= adminRbacFreshness;

    const tasks: Promise<void>[] = [];
    if (needUsers) tasks.push(this.fetchUsers(gen, this.state.page, this.state.limit));
    if (needRolePerms) tasks.push(this.fetchRolePermissions(gen, this.state.selectedRoleId));
    if (needRoles) tasks.push(this.fetchRoles(gen));
    if (needPerms) tasks.push(this.fetchPermissions(gen));
    if (this.topologyReader) tasks.push(this.fetchTopologyCatalog(gen));
    await Promise.all(tasks);
  }

  private async fetchTopologyCatalog(gen: number, branchId?: string): Promise<void> {
    if (!this.access || !this.topologyReader) return;
    const request = ++this.topologyRequest;
    const controller = this.trackController();
    this.emit({ loadingTopology: true });
    try {
      const includePlacement = this.source === 'mock' || branchId !== undefined;
      const [branches, departments, rooms] = await Promise.all([
        this.topologyReader.listBranches(this.access, controller.signal),
        includePlacement && this.topologyReader.listDepartments
          ? this.topologyReader.listDepartments(this.access, branchId, controller.signal)
          : this.state.departments,
        includePlacement && this.topologyReader.listRooms
          ? this.topologyReader.listRooms(this.access, branchId, controller.signal)
          : this.state.rooms,
      ]);
      if (!this.isActive(gen) || this.topologyRequest !== request) return;
      this.emit({ branches, departments, rooms, loadingTopology: false });
    } catch (error) {
      if (!this.isActive(gen) || this.topologyRequest !== request) return;
      const mapped = toAdminRbacError(error, this.state.online);
      this.emit({ loadingTopology: false, error: adminRbacErrorMessage(mapped.issue, mapped.code) });
    } finally {
      this.releaseController(controller);
    }
  }

  async loadTopologyForBranch(branchId?: string): Promise<void> {
    if (!this.access || !this.state.online) return;
    await this.fetchTopologyCatalog(this.generation, branchId);
  }

  private async fetchUsers(gen: number, page: number, limit: number): Promise<void> {
    const access = this.access;
    const scope = this.scope();
    if (!access || !scope) return;
    const controller = this.trackController();
    this.emit({ loadingUsers: true, error: undefined });
    try {
      const result = await this.repository.listUsers(access, scope, page, limit, controller.signal);
      if (!this.isActive(gen)) return;
      const fetchedAt = access.now() ?? Date.now();
      const key = pageCacheKey(page, limit);
      this.cacheData = {
        ...this.cacheData,
        usersPages: { ...this.cacheData.usersPages, [key]: { value: result, fetchedAt } },
      };
      this.emit({
        usersPage: result,
        usersFetchedAt: fetchedAt,
        page,
        limit,
        loadingUsers: false,
      });
      this.persistCache(gen);
    } catch (error) {
      if (!this.isActive(gen)) return;
      const mapped = toAdminRbacError(error, this.state.online);
      this.emit({
        loadingUsers: false,
        ...(mapped.issue !== 'scope' && mapped.issue !== 'expired'
          ? { error: adminRbacErrorMessage(mapped.issue, mapped.code) }
          : {}),
      });
    } finally {
      this.releaseController(controller);
    }
  }

  async loadUsers(page: number, limit = this.state.limit): Promise<void> {
    if (!this.access) return;
    if (!canAccessAdminRbac(this.access.owner.role)) {
      this.emit({ error: adminRbacErrorMessage('forbidden') });
      return;
    }
    const safePage = Math.max(1, page);
    const safeLimit = Math.max(1, limit);
    this.emit({ page: safePage, limit: safeLimit });
    this.applyCachedView();
    if (this.state.online) {
      await this.fetchUsers(this.generation, safePage, safeLimit);
    }
  }

  async inspectUser(id: string): Promise<AdminUser | undefined> {
    const access = this.access;
    const scope = this.scope();
    if (!access || !scope) return undefined;
    if (!canAccessAdminRbac(scope.role)) {
      this.emit({ error: adminRbacErrorMessage('forbidden') });
      return undefined;
    }
    const gen = this.generation;
    const controller = this.trackController();
    try {
      const detail = await this.repository.getUserDetails(access, scope, id, controller.signal);
      if (!this.isActive(gen)) return undefined;
      const fetchedAt = access.now() ?? Date.now();
      this.cacheData = {
        ...this.cacheData,
        userDetails: { ...this.cacheData.userDetails, [id]: { value: detail, fetchedAt } },
      };
      this.emit({ selectedUser: detail, error: undefined });
      this.persistCache(gen);
      return detail;
    } catch (error) {
      if (!this.isActive(gen)) return undefined;
      const mapped = toAdminRbacError(error, this.state.online);
      if (mapped.issue !== 'scope' && mapped.issue !== 'expired') {
        this.emit({ error: adminRbacErrorMessage(mapped.issue, mapped.code) });
      }
      return undefined;
    } finally {
      this.releaseController(controller);
    }
  }

  private async fetchRoles(gen: number): Promise<void> {
    const access = this.access;
    const scope = this.scope();
    if (!access || !scope) return;
    const controller = this.trackController();
    this.emit({ loadingRoles: true });
    try {
      const roles = await this.repository.listRoles(access, scope, controller.signal);
      if (!this.isActive(gen)) return;
      const fetchedAt = access.now() ?? Date.now();
      this.cacheData = { ...this.cacheData, roles: { value: roles, fetchedAt } };
      this.emit({
        roles,
        roleTree: buildRoleTree(roles),
        rolesUnsupported: false,
        loadingRoles: false,
      });
      this.persistCache(gen);
    } catch (error) {
      if (!this.isActive(gen)) return;
      const mapped = toAdminRbacError(error, this.state.online);
      if (mapped.issue === 'unsupported') {
        this.emit({ loadingRoles: false, rolesUnsupported: true });
        return;
      }
      this.emit({
        loadingRoles: false,
        ...(mapped.issue !== 'scope' && mapped.issue !== 'expired'
          ? { error: adminRbacErrorMessage(mapped.issue, mapped.code) }
          : {}),
      });
    } finally {
      this.releaseController(controller);
    }
  }

  private async fetchPermissions(gen: number): Promise<void> {
    const access = this.access;
    const scope = this.scope();
    if (!access || !scope) return;
    const controller = this.trackController();
    this.emit({ loadingPermissions: true });
    try {
      const permissions = await this.repository.listPermissions(access, scope, controller.signal);
      if (!this.isActive(gen)) return;
      const fetchedAt = access.now() ?? Date.now();
      this.cacheData = { ...this.cacheData, permissions: { value: permissions, fetchedAt } };
      this.emit({
        permissions,
        permissionsUnsupported: false,
        loadingPermissions: false,
      });
      this.persistCache(gen);
    } catch (error) {
      if (!this.isActive(gen)) return;
      const mapped = toAdminRbacError(error, this.state.online);
      if (mapped.issue === 'unsupported') {
        this.emit({ loadingPermissions: false, permissionsUnsupported: true });
        return;
      }
      this.emit({
        loadingPermissions: false,
        ...(mapped.issue !== 'scope' && mapped.issue !== 'expired'
          ? { error: adminRbacErrorMessage(mapped.issue, mapped.code) }
          : {}),
      });
    } finally {
      this.releaseController(controller);
    }
  }

  private async fetchRolePermissions(gen: number, roleId: string): Promise<void> {
    const access = this.access;
    const scope = this.scope();
    if (!access || !scope) return;
    const controller = this.trackController();
    this.emit({ loadingRolePermissions: true });
    try {
      const list = await this.repository.getRolePermissions(access, scope, roleId, controller.signal);
      if (!this.isActive(gen)) return;
      const fetchedAt = access.now() ?? Date.now();
      this.cacheData = {
        ...this.cacheData,
        rolePermissions: { ...this.cacheData.rolePermissions, [roleId]: { value: list, fetchedAt } },
        ...(roleId === scope.roleId ? { myPermissions: { value: list, fetchedAt } } : {}),
      };
      if (this.state.selectedRoleId === roleId) {
        this.emit({
          rolePermissions: list,
          rolePermissionsFetchedAt: fetchedAt,
          ...(roleId === scope.roleId ? { myPermissions: list, myPermissionsFetchedAt: fetchedAt } : {}),
          loadingRolePermissions: false,
        });
      } else {
        this.emit({ loadingRolePermissions: false });
      }
      this.persistCache(gen);
    } catch (error) {
      if (!this.isActive(gen)) return;
      const mapped = toAdminRbacError(error, this.state.online);
      this.emit({
        loadingRolePermissions: false,
        ...(mapped.issue !== 'scope' && mapped.issue !== 'expired'
          ? { error: adminRbacErrorMessage(mapped.issue, mapped.code) }
          : {}),
      });
    } finally {
      this.releaseController(controller);
    }
  }

  async selectRole(roleId: string): Promise<void> {
    if (!this.access) return;
    if (!canAccessAdminRbac(this.access.owner.role) && roleId !== this.ownRoleId) {
      this.emit({ error: adminRbacErrorMessage('forbidden') });
      return;
    }
    this.emit({ selectedRoleId: roleId, error: undefined, notice: undefined });
    this.applyCachedView();
    if (this.state.online) {
      await this.fetchRolePermissions(this.generation, roleId);
    }
  }

  private guardAdminWrite(actionName: string): { access: AdminRbacAccess; scope: AdminRbacScope; gen: number } | undefined {
    if (this.state.busyAction) return undefined;
    if (!this.access) return undefined;
    const scope = this.scope();
    if (!scope) return undefined;
    if (!canAccessAdminRbac(scope.role)) {
      this.emit({ error: adminRbacErrorMessage('forbidden'), fieldErrors: {}, notice: undefined });
      return undefined;
    }
    if (!this.state.online) {
      this.emit({ error: adminRbacErrorMessage('unsent'), fieldErrors: {}, notice: undefined });
      return undefined;
    }
    this.emit({ busyAction: actionName, error: undefined, fieldErrors: {}, notice: undefined });
    return { access: this.access, scope, gen: this.generation };
  }

  private handleMutationError(
    gen: number,
    error: unknown,
    pending?: PendingAdminRbacMutation,
  ): { ok: false; issue: AdminRbacIssue } {
    const mapped = toAdminRbacError(error, this.state.online);
    if (!this.isActive(gen)) return { ok: false, issue: 'scope' };
    if (mapped.issue === 'scope' || mapped.issue === 'expired') {
      this.emit({ busyAction: undefined });
      return { ok: false, issue: mapped.issue };
    }
    if ((mapped.issue === 'timeout' || mapped.issue === 'offline-after') && pending) {
      this.cacheData = { ...this.cacheData, pendingMutation: pending };
      this.emit({
        busyAction: undefined,
        pendingMutation: pending,
        error: adminRbacErrorMessage('offline-after'),
      });
      this.persistCache(gen);
      return { ok: false, issue: 'offline-after' };
    }
    this.emit({
      busyAction: undefined,
      error: adminRbacErrorMessage(mapped.issue, mapped.code),
    });
    return { ok: false, issue: mapped.issue };
  }

  // Step 1: POST /api/v1/admin/persons
  async createPerson(input: {
    fullName: string;
    phoneNumber: string;
    dateOfBirth?: string;
    gender?: string;
    provinceCity?: string;
    wardCommune?: string;
    addressLine?: string;
  }): Promise<{ ok: boolean; person?: PersonProfile; issue?: AdminRbacIssue }> {
    const todayIso = new Date(this.access?.now() ?? Date.now()).toISOString().slice(0, 10);
    const check = validatePersonInput(input, todayIso);
    if (!check.ok) {
      this.emit({ error: check.message, fieldErrors: check.fieldErrors, notice: undefined });
      return { ok: false, issue: 'validation' };
    }
    const ctx = this.guardAdminWrite('create-person');
    if (!ctx) return { ok: false, issue: this.state.busyAction ? 'scope' : !this.state.online ? 'unsent' : 'forbidden' };
    const controller = this.trackController();
    try {
      const person = await this.repository.createPerson(
        ctx.access,
        ctx.scope,
        {
          full_name: input.fullName.trim(),
          phone_number: input.phoneNumber.trim(),
          ...(input.dateOfBirth?.trim() ? { date_of_birth: input.dateOfBirth.trim() } : {}),
          ...(input.gender === 'Nam' || input.gender === 'Nu' ? { gender: input.gender } : {}),
          ...(input.provinceCity?.trim() ? { province_city: input.provinceCity.trim() } : {}),
          ...(input.wardCommune?.trim() ? { ward_commune: input.wardCommune.trim() } : {}),
          ...(input.addressLine?.trim() ? { address_line: input.addressLine.trim() } : {}),
        },
        controller.signal,
      );
      if (!this.isActive(ctx.gen)) return { ok: false, issue: 'scope' };
      const onboarding: OnboardingProgress = { person };
      this.cacheData = { ...this.cacheData, onboarding };
      this.emit({
        onboarding,
        busyAction: undefined,
        notice: `Đã tạo hồ sơ người #${person.personId}. Tiếp tục tạo tài khoản.`,
      });
      this.persistCache(ctx.gen);
      return { ok: true, person };
    } catch (error) {
      return this.handleMutationError(ctx.gen, error);
    } finally {
      this.releaseController(controller);
    }
  }

  // Step 2: POST /api/v1/admin/users (preserves onboarding.person on error for safe retry)
  async createUser(input: {
    personId: string;
    roleId: string;
    username: string;
    password: string;
    isActive?: boolean;
  }): Promise<{ ok: boolean; user?: CreatedUser; issue?: AdminRbacIssue }> {
    const check = validateCreateUserInput(input, this.state.roles);
    if (!check.ok) {
      this.emit({ error: check.message, fieldErrors: check.fieldErrors, notice: undefined });
      return { ok: false, issue: 'validation' };
    }
    const ctx = this.guardAdminWrite('create-user');
    if (!ctx) return { ok: false, issue: this.state.busyAction ? 'scope' : !this.state.online ? 'unsent' : 'forbidden' };
    const controller = this.trackController();
    const personIdNum = parsePositiveIntId(input.personId)!;
    const roleIdNum = parsePositiveIntId(input.roleId)!;
    const pending: PendingAdminRbacMutation = {
      kind: 'create-user',
      personId: String(personIdNum),
      username: input.username.trim(),
      roleId: String(roleIdNum),
      existingUserIds: (this.state.usersPage?.content ?? []).map((u) => u.userId),
      sentAt: ctx.access.now() ?? Date.now(),
    };
    try {
      const created = await this.repository.createUser(
        ctx.access,
        ctx.scope,
        {
          person_id: personIdNum,
          role_id: roleIdNum,
          username: input.username.trim(),
          password: input.password,
          is_active: input.isActive ?? true,
        },
        controller.signal,
      );
      if (!this.isActive(ctx.gen)) return { ok: false, issue: 'scope' };
      const onboarding: OnboardingProgress = { ...this.state.onboarding, createdUser: created };
      this.cacheData = { ...this.cacheData, onboarding, pendingMutation: undefined };
      this.emit({
        onboarding,
        pendingMutation: undefined,
        busyAction: undefined,
        notice: `Đã tạo tài khoản #${created.userId} cho người #${created.personId}.`,
      });
      this.persistCache(ctx.gen);
      void this.fetchUsers(ctx.gen, this.state.page, this.state.limit);
      return { ok: true, user: created };
    } catch (error) {
      // Keep onboarding.person intact so retry only re-calls POST /admin/users.
      return this.handleMutationError(ctx.gen, error, pending);
    } finally {
      this.releaseController(controller);
    }
  }

  // Step 3a: POST /api/v1/admin/patients
  async createPatient(input: {
    personId: string;
    hisCode?: string;
    occupation?: string;
    ethnicity?: string;
    healthInsuranceNumber?: string;
    healthInsuranceValidUntil?: string;
    emergencyContactNameAddress?: string;
    emergencyContactPhone?: string;
  }): Promise<{ ok: boolean; patient?: PatientProfile; issue?: AdminRbacIssue }> {
    const check = validateCreatePatientInput(input);
    if (!check.ok) {
      this.emit({ error: check.message, fieldErrors: check.fieldErrors, notice: undefined });
      return { ok: false, issue: 'validation' };
    }
    const ctx = this.guardAdminWrite('create-patient');
    if (!ctx) return { ok: false, issue: this.state.busyAction ? 'scope' : !this.state.online ? 'unsent' : 'forbidden' };
    const controller = this.trackController();
    try {
      const patient = await this.repository.createPatient(
        ctx.access,
        ctx.scope,
        {
          person_id: parsePositiveIntId(input.personId)!,
          ...(input.hisCode?.trim() ? { his_code: input.hisCode.trim() } : {}),
          ...(input.occupation?.trim() ? { occupation: input.occupation.trim() } : {}),
          ...(input.ethnicity?.trim() ? { ethnicity: input.ethnicity.trim() } : {}),
          ...(input.healthInsuranceNumber?.trim() ? { health_insurance_number: input.healthInsuranceNumber.trim() } : {}),
          ...(input.healthInsuranceValidUntil?.trim() ? { health_insurance_valid_until: input.healthInsuranceValidUntil.trim() } : {}),
          ...(input.emergencyContactNameAddress?.trim() ? { emergency_contact_name_address: input.emergencyContactNameAddress.trim() } : {}),
          ...(input.emergencyContactPhone?.trim() ? { emergency_contact_phone: input.emergencyContactPhone.trim() } : {}),
        },
        controller.signal,
      );
      if (!this.isActive(ctx.gen)) return { ok: false, issue: 'scope' };
      const onboarding: OnboardingProgress = { ...this.state.onboarding, patientProfile: patient };
      this.cacheData = { ...this.cacheData, onboarding };
      this.emit({
        onboarding,
        busyAction: undefined,
        notice: `Đã tạo hồ sơ bệnh nhân cho người #${patient.personId}.`,
      });
      this.persistCache(ctx.gen);
      return { ok: true, patient };
    } catch (error) {
      return this.handleMutationError(ctx.gen, error);
    } finally {
      this.releaseController(controller);
    }
  }

  // Step 3b: POST /api/v1/admin/staff (branch_id selected from F23)
  async createStaff(input: {
    personId: string;
    branchId: string;
  }): Promise<{ ok: boolean; staff?: EmployeeProfile; issue?: AdminRbacIssue }> {
    const check = validateCreateStaffInput(input, this.state.branches);
    if (!check.ok) {
      this.emit({ error: check.message, fieldErrors: check.fieldErrors, notice: undefined });
      return { ok: false, issue: 'validation' };
    }
    const ctx = this.guardAdminWrite('create-staff');
    if (!ctx) return { ok: false, issue: this.state.busyAction ? 'scope' : !this.state.online ? 'unsent' : 'forbidden' };
    const controller = this.trackController();
    try {
      const staff = await this.repository.createStaff(
        ctx.access,
        ctx.scope,
        {
          person_id: parsePositiveIntId(input.personId)!,
          branch_id: parsePositiveIntId(input.branchId)!,
        },
        controller.signal,
      );
      if (!this.isActive(ctx.gen)) return { ok: false, issue: 'scope' };
      const onboarding: OnboardingProgress = { ...this.state.onboarding, staffProfile: staff };
      this.cacheData = { ...this.cacheData, onboarding };
      this.emit({
        onboarding,
        busyAction: undefined,
        notice: `Đã tạo hồ sơ nhân viên (chi nhánh #${staff.branchId}) cho người #${staff.personId}.`,
      });
      this.persistCache(ctx.gen);
      return { ok: true, staff };
    } catch (error) {
      return this.handleMutationError(ctx.gen, error);
    } finally {
      this.releaseController(controller);
    }
  }

  async updateStaffBranch(userId: string, branchId: string): Promise<boolean> {
    const personId = this.state.usersPage?.content.find(user => user.userId === userId)?.personId;
    if (this.source !== 'remote' || !personId) return false;
    const check = validateCreateStaffInput({ personId, branchId }, this.state.branches);
    if (!check.ok) {
      this.emit({ error: check.message, fieldErrors: check.fieldErrors, notice: undefined });
      return false;
    }
    const ctx = this.guardAdminWrite('update-staff-branch');
    if (!ctx) return false;
    const controller = this.trackController();
    try {
      const staff = await this.repository.updateStaffBranch(
        ctx.access, ctx.scope, personId, parsePositiveIntId(branchId)!, controller.signal,
      );
      if (!this.isActive(ctx.gen)) return false;
      const previous = this.state.onboarding;
      const onboarding = previous.staffProfile?.personId === staff.personId ? { ...previous, staffProfile: staff } : previous;
      this.cacheData = { ...this.cacheData, onboarding };
      this.emit({
        onboarding,
        busyAction: undefined,
        notice: `Đã chuyển nhân viên #${staff.personId} sang chi nhánh #${staff.branchId}.`,
      });
      this.persistCache(ctx.gen);
      return true;
    } catch (error) {
      this.handleMutationError(ctx.gen, error);
      return false;
    } finally {
      this.releaseController(controller);
    }
  }

  // Step 4: POST /api/v1/admin/users/assign (online-only)
  async assignUser(input: {
    userId: string;
    branchId: string;
    departmentId: string;
    roomId: string;
  }): Promise<{ ok: boolean; assignment?: StaffAssignment; issue?: AdminRbacIssue }> {
    const check = validateAssignUserInput(input);
    if (!check.ok) {
      this.emit({ error: check.message, fieldErrors: check.fieldErrors, notice: undefined });
      return { ok: false, issue: 'validation' };
    }
    const ctx = this.guardAdminWrite('assign-user');
    if (!ctx) return { ok: false, issue: this.state.busyAction ? 'scope' : !this.state.online ? 'unsent' : 'forbidden' };
    const controller = this.trackController();
    try {
      const assignment = await this.repository.assignUser(
        ctx.access,
        ctx.scope,
        {
          user_id: input.userId.trim(),
          branch_id: input.branchId.trim(),
          department_id: input.departmentId.trim(),
          room_id: input.roomId.trim(),
        },
        controller.signal,
      );
      if (!this.isActive(ctx.gen)) return { ok: false, issue: 'scope' };
      const onboarding: OnboardingProgress = { ...this.state.onboarding, assignment };
      this.cacheData = { ...this.cacheData, onboarding };
      this.emit({
        onboarding,
        busyAction: undefined,
        notice: `Đã điều chuyển/phân công tài khoản #${assignment.userId} (chi nhánh #${assignment.branchId}, phòng #${assignment.roomId}).`,
      });
      this.persistCache(ctx.gen);
      return { ok: true, assignment };
    } catch (error) {
      return this.handleMutationError(ctx.gen, error);
    } finally {
      this.releaseController(controller);
    }
  }

  resetOnboarding() {
    this.cacheData = { ...this.cacheData, onboarding: {} };
    this.emit({ onboarding: {}, error: undefined, fieldErrors: {}, notice: undefined });
    this.persistCache(this.generation);
  }

  // PUT /api/v1/admin/users/{id}
  async editUser(
    id: string,
    input: { username?: string; fullName?: string; roleId?: string; isActive?: string },
  ): Promise<{ ok: boolean; user?: AdminUser; issue?: AdminRbacIssue }> {
    const check = validateEditUserInput(input);
    if (!check.ok) {
      this.emit({ error: check.message, fieldErrors: check.fieldErrors, notice: undefined });
      return { ok: false, issue: 'validation' };
    }
    const ctx = this.guardAdminWrite('edit-user');
    if (!ctx) return { ok: false, issue: this.state.busyAction ? 'scope' : !this.state.online ? 'unsent' : 'forbidden' };
    const controller = this.trackController();
    const pending: PendingAdminRbacMutation = {
      kind: 'edit-user',
      userId: id,
      ...(input.username?.trim() ? { username: input.username.trim() } : {}),
      ...(input.fullName?.trim() ? { fullName: input.fullName.trim() } : {}),
      ...(input.roleId?.trim() ? { roleId: input.roleId.trim() } : {}),
      ...(input.isActive ? { isActive: input.isActive === '1' } : {}),
      sentAt: ctx.access.now() ?? Date.now(),
    };
    try {
      const updated = await this.repository.editUser(
        ctx.access,
        ctx.scope,
        id,
        {
          ...(input.username?.trim() ? { username: input.username.trim() } : {}),
          ...(input.fullName?.trim() ? { full_name: input.fullName.trim() } : {}),
          ...(input.roleId?.trim() ? { role_id: input.roleId.trim() } : {}),
          ...(input.isActive ? { is_active: input.isActive } : {}),
        },
        controller.signal,
      );
      if (!this.isActive(ctx.gen)) return { ok: false, issue: 'scope' };
      const fetchedAt = ctx.access.now() ?? Date.now();
      const currentPage = this.state.usersPage;
      const nextPage = currentPage
        ? { ...currentPage, content: currentPage.content.map((u) => (u.userId === id ? updated : u)) }
        : undefined;
      const pKey = pageCacheKey(this.state.page, this.state.limit);
      this.cacheData = {
        ...this.cacheData,
        ...(nextPage ? { usersPages: { ...this.cacheData.usersPages, [pKey]: { value: nextPage, fetchedAt } } } : {}),
        userDetails: { ...this.cacheData.userDetails, [id]: { value: updated, fetchedAt } },
        pendingMutation: undefined,
      };
      this.emit({
        ...(nextPage ? { usersPage: nextPage, usersFetchedAt: fetchedAt } : {}),
        selectedUser: this.state.selectedUser?.userId === id ? updated : this.state.selectedUser,
        pendingMutation: undefined,
        busyAction: undefined,
        notice: `Đã cập nhật tài khoản #${updated.userId}.`,
      });
      this.persistCache(ctx.gen);
      return { ok: true, user: updated };
    } catch (error) {
      return this.handleMutationError(ctx.gen, error, pending);
    } finally {
      this.releaseController(controller);
    }
  }

  // DELETE /api/v1/admin/users/{id}
  async deleteUser(id: string): Promise<{ ok: boolean; issue?: AdminRbacIssue }> {
    const ctx = this.guardAdminWrite('delete-user');
    if (!ctx) return { ok: false, issue: this.state.busyAction ? 'scope' : !this.state.online ? 'unsent' : 'forbidden' };
    const controller = this.trackController();
    const pending: PendingAdminRbacMutation = {
      kind: 'delete-user',
      userId: id,
      sentAt: ctx.access.now() ?? Date.now(),
    };
    try {
      await this.repository.deleteUser(ctx.access, ctx.scope, id, controller.signal);
      if (!this.isActive(ctx.gen)) return { ok: false, issue: 'scope' };
      const fetchedAt = ctx.access.now() ?? Date.now();
      const currentPage = this.state.usersPage;
      const nextPage = currentPage
        ? {
            ...currentPage,
            content: currentPage.content.filter((u) => u.userId !== id),
            totalElements: Math.max(0, currentPage.totalElements - 1),
          }
        : undefined;
      const pKey = pageCacheKey(this.state.page, this.state.limit);
      this.cacheData = {
        ...this.cacheData,
        ...(nextPage ? { usersPages: { ...this.cacheData.usersPages, [pKey]: { value: nextPage, fetchedAt } } } : {}),
        pendingMutation: undefined,
      };
      this.emit({
        ...(nextPage ? { usersPage: nextPage, usersFetchedAt: fetchedAt } : {}),
        selectedUser: this.state.selectedUser?.userId === id ? undefined : this.state.selectedUser,
        pendingMutation: undefined,
        busyAction: undefined,
        notice: `Đã xóa tài khoản #${id}.`,
      });
      this.persistCache(ctx.gen);
      return { ok: true };
    } catch (error) {
      return this.handleMutationError(ctx.gen, error, pending);
    } finally {
      this.releaseController(controller);
    }
  }

  // POST /api/v1/roles/{role_id}/permissions (replace entire permission set + reload via GET)
  async setRolePermissions(
    roleId: string,
    permissionIds: readonly string[],
  ): Promise<{ ok: boolean; permissions?: PermissionItem[]; issue?: AdminRbacIssue }> {
    const check = validateSetRolePermissionsInput({ roleId, permissionIds }, this.state.roles);
    if (!check.ok) {
      this.emit({ error: check.message, fieldErrors: check.fieldErrors, notice: undefined });
      return { ok: false, issue: 'validation' };
    }
    const ctx = this.guardAdminWrite('set-role-permissions');
    if (!ctx) return { ok: false, issue: this.state.busyAction ? 'scope' : !this.state.online ? 'unsent' : 'forbidden' };
    const controller = this.trackController();
    const cleaned = permissionIds.map((id) => id.trim());
    const pending: PendingAdminRbacMutation = {
      kind: 'set-role-permissions',
      roleId,
      permissionIds: cleaned,
      sentAt: ctx.access.now() ?? Date.now(),
    };
    try {
      await this.repository.setRolePermissions(ctx.access, ctx.scope, roleId, { permission_ids: cleaned }, controller.signal);
      if (!this.isActive(ctx.gen)) return { ok: false, issue: 'scope' };
      // Reload confirmed set via GET so removed permissions are verified gone.
      const confirmed = await this.repository.getRolePermissions(ctx.access, ctx.scope, roleId, controller.signal);
      if (!this.isActive(ctx.gen)) return { ok: false, issue: 'scope' };
      const fetchedAt = ctx.access.now() ?? Date.now();
      const onboarding: OnboardingProgress = { ...this.state.onboarding, permissionsApplied: true };
      this.cacheData = {
        ...this.cacheData,
        rolePermissions: { ...this.cacheData.rolePermissions, [roleId]: { value: confirmed, fetchedAt } },
        ...(roleId === ctx.scope.roleId ? { myPermissions: { value: confirmed, fetchedAt } } : {}),
        onboarding,
        pendingMutation: undefined,
      };
      this.emit({
        selectedRoleId: roleId,
        rolePermissions: confirmed,
        rolePermissionsFetchedAt: fetchedAt,
        ...(roleId === ctx.scope.roleId ? { myPermissions: confirmed, myPermissionsFetchedAt: fetchedAt } : {}),
        onboarding,
        pendingMutation: undefined,
        busyAction: undefined,
        notice: `Đã cập nhật toàn bộ tập quyền cho vai trò #${roleId} (${confirmed.length} quyền).`,
      });
      this.persistCache(ctx.gen);
      return { ok: true, permissions: confirmed };
    } catch (error) {
      return this.handleMutationError(ctx.gen, error, pending);
    } finally {
      this.releaseController(controller);
    }
  }

  // DELETE /api/v1/roles/{role_id}/permissions/{permission_id}
  async deleteRolePermission(roleId: string, permissionId: string): Promise<{ ok: boolean; issue?: AdminRbacIssue }> {
    const ctx = this.guardAdminWrite('delete-role-permission');
    if (!ctx) return { ok: false, issue: this.state.busyAction ? 'scope' : !this.state.online ? 'unsent' : 'forbidden' };
    const controller = this.trackController();
    const pending: PendingAdminRbacMutation = {
      kind: 'delete-role-permission',
      roleId,
      permissionId,
      sentAt: ctx.access.now() ?? Date.now(),
    };
    try {
      await this.repository.deleteRolePermission(ctx.access, ctx.scope, roleId, permissionId, controller.signal);
      if (!this.isActive(ctx.gen)) return { ok: false, issue: 'scope' };
      const confirmed = await this.repository.getRolePermissions(ctx.access, ctx.scope, roleId, controller.signal);
      if (!this.isActive(ctx.gen)) return { ok: false, issue: 'scope' };
      const fetchedAt = ctx.access.now() ?? Date.now();
      this.cacheData = {
        ...this.cacheData,
        rolePermissions: { ...this.cacheData.rolePermissions, [roleId]: { value: confirmed, fetchedAt } },
        pendingMutation: undefined,
      };
      this.emit({
        rolePermissions: confirmed,
        rolePermissionsFetchedAt: fetchedAt,
        pendingMutation: undefined,
        busyAction: undefined,
        notice: `Đã thu hồi quyền #${permissionId} khỏi vai trò #${roleId}.`,
      });
      this.persistCache(ctx.gen);
      return { ok: true };
    } catch (error) {
      return this.handleMutationError(ctx.gen, error, pending);
    } finally {
      this.releaseController(controller);
    }
  }

  // POST /api/v1/roles
  async createRole(input: {
    roleName: string;
    description?: string;
    parentRoleId?: string;
  }): Promise<{ ok: boolean; role?: RoleItem; issue?: AdminRbacIssue }> {
    const check = validateRoleInput(input, this.state.roles ?? []);
    if (!check.ok) {
      this.emit({ error: check.message, fieldErrors: check.fieldErrors, notice: undefined });
      return { ok: false, issue: 'validation' };
    }
    const ctx = this.guardAdminWrite('create-role');
    if (!ctx) return { ok: false, issue: this.state.busyAction ? 'scope' : !this.state.online ? 'unsent' : 'forbidden' };
    const controller = this.trackController();
    const pending: PendingAdminRbacMutation = {
      kind: 'create-role',
      roleName: input.roleName.trim(),
      existingRoleIds: (this.state.roles ?? []).map((r) => r.roleId),
      sentAt: ctx.access.now() ?? Date.now(),
    };
    try {
      const created = await this.repository.createRole(
        ctx.access,
        ctx.scope,
        {
          role_name: input.roleName.trim(),
          ...(input.description?.trim() ? { description: input.description.trim() } : {}),
          parent_role_id: input.parentRoleId?.trim() || null,
        },
        controller.signal,
      );
      if (!this.isActive(ctx.gen)) return { ok: false, issue: 'scope' };
      const fetchedAt = ctx.access.now() ?? Date.now();
      const nextRoles = [...(this.state.roles ?? []), created];
      this.cacheData = {
        ...this.cacheData,
        roles: { value: nextRoles, fetchedAt },
        pendingMutation: undefined,
      };
      this.emit({
        roles: nextRoles,
        roleTree: buildRoleTree(nextRoles),
        pendingMutation: undefined,
        busyAction: undefined,
        notice: `Đã tạo vai trò "${created.roleName}".`,
      });
      this.persistCache(ctx.gen);
      return { ok: true, role: created };
    } catch (error) {
      return this.handleMutationError(ctx.gen, error, pending);
    } finally {
      this.releaseController(controller);
    }
  }

  // POST /api/v1/permissions
  async createPermission(input: {
    permissionName: string;
    description?: string;
    groupName?: string;
  }): Promise<{ ok: boolean; permission?: PermissionItem; issue?: AdminRbacIssue }> {
    const check = validatePermissionInput(input);
    if (!check.ok) {
      this.emit({ error: check.message, fieldErrors: check.fieldErrors, notice: undefined });
      return { ok: false, issue: 'validation' };
    }
    const ctx = this.guardAdminWrite('create-permission');
    if (!ctx) return { ok: false, issue: this.state.busyAction ? 'scope' : !this.state.online ? 'unsent' : 'forbidden' };
    const controller = this.trackController();
    const pending: PendingAdminRbacMutation = {
      kind: 'create-permission',
      permissionName: input.permissionName.trim(),
      existingPermissionIds: (this.state.permissions ?? []).map((p) => p.permissionId),
      sentAt: ctx.access.now() ?? Date.now(),
    };
    try {
      const created = await this.repository.createPermission(
        ctx.access,
        ctx.scope,
        {
          permission_name: input.permissionName.trim(),
          ...(input.description?.trim() ? { description: input.description.trim() } : {}),
          ...(input.groupName?.trim() ? { group_name: input.groupName.trim() } : {}),
        },
        controller.signal,
      );
      if (!this.isActive(ctx.gen)) return { ok: false, issue: 'scope' };
      const fetchedAt = ctx.access.now() ?? Date.now();
      const nextPerms = [...(this.state.permissions ?? []), created];
      this.cacheData = {
        ...this.cacheData,
        permissions: { value: nextPerms, fetchedAt },
        pendingMutation: undefined,
      };
      this.emit({
        permissions: nextPerms,
        pendingMutation: undefined,
        busyAction: undefined,
        notice: `Đã tạo quyền "${created.permissionName}".`,
      });
      this.persistCache(ctx.gen);
      return { ok: true, permission: created };
    } catch (error) {
      return this.handleMutationError(ctx.gen, error, pending);
    } finally {
      this.releaseController(controller);
    }
  }

  // PUT /api/v1/permissions/{id}
  async editPermission(
    id: string,
    input: { permissionName: string; description?: string; groupName?: string },
  ): Promise<{ ok: boolean; permission?: PermissionItem; issue?: AdminRbacIssue }> {
    const check = validatePermissionInput(input);
    if (!check.ok) {
      this.emit({ error: check.message, fieldErrors: check.fieldErrors, notice: undefined });
      return { ok: false, issue: 'validation' };
    }
    const ctx = this.guardAdminWrite('edit-permission');
    if (!ctx) return { ok: false, issue: this.state.busyAction ? 'scope' : !this.state.online ? 'unsent' : 'forbidden' };
    const controller = this.trackController();
    const pending: PendingAdminRbacMutation = {
      kind: 'edit-permission',
      permissionId: id,
      permissionName: input.permissionName.trim(),
      sentAt: ctx.access.now() ?? Date.now(),
    };
    try {
      const updated = await this.repository.editPermission(
        ctx.access,
        ctx.scope,
        id,
        {
          permission_name: input.permissionName.trim(),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.groupName !== undefined ? { group_name: input.groupName } : {}),
        },
        controller.signal,
      );
      if (!this.isActive(ctx.gen)) return { ok: false, issue: 'scope' };
      const fetchedAt = ctx.access.now() ?? Date.now();
      const nextPerms = (this.state.permissions ?? []).map((p) => (p.permissionId === id ? updated : p));
      this.cacheData = {
        ...this.cacheData,
        ...(this.state.permissions ? { permissions: { value: nextPerms, fetchedAt } } : {}),
        pendingMutation: undefined,
      };
      this.emit({
        ...(this.state.permissions ? { permissions: nextPerms } : {}),
        pendingMutation: undefined,
        busyAction: undefined,
        notice: `Đã cập nhật quyền "${updated.permissionName}".`,
      });
      this.persistCache(ctx.gen);
      return { ok: true, permission: updated };
    } catch (error) {
      return this.handleMutationError(ctx.gen, error, pending);
    } finally {
      this.releaseController(controller);
    }
  }

  // DELETE /api/v1/permissions/{id}
  async deletePermission(id: string): Promise<{ ok: boolean; issue?: AdminRbacIssue }> {
    const ctx = this.guardAdminWrite('delete-permission');
    if (!ctx) return { ok: false, issue: this.state.busyAction ? 'scope' : !this.state.online ? 'unsent' : 'forbidden' };
    const controller = this.trackController();
    const pending: PendingAdminRbacMutation = {
      kind: 'delete-permission',
      permissionId: id,
      sentAt: ctx.access.now() ?? Date.now(),
    };
    try {
      await this.repository.deletePermission(ctx.access, ctx.scope, id, controller.signal);
      if (!this.isActive(ctx.gen)) return { ok: false, issue: 'scope' };
      const fetchedAt = ctx.access.now() ?? Date.now();
      const nextPerms = (this.state.permissions ?? []).filter((p) => p.permissionId !== id);
      const nextRolePerms = (this.state.rolePermissions ?? []).filter((p) => p.permissionId !== id);
      this.cacheData = {
        ...this.cacheData,
        ...(this.state.permissions ? { permissions: { value: nextPerms, fetchedAt } } : {}),
        pendingMutation: undefined,
      };
      this.emit({
        ...(this.state.permissions ? { permissions: nextPerms } : {}),
        ...(this.state.rolePermissions ? { rolePermissions: nextRolePerms } : {}),
        pendingMutation: undefined,
        busyAction: undefined,
        notice: `Đã xóa quyền #${id}.`,
      });
      this.persistCache(ctx.gen);
      return { ok: true };
    } catch (error) {
      return this.handleMutationError(ctx.gen, error, pending);
    } finally {
      this.releaseController(controller);
    }
  }

  // Reconcile offline-after strictly via GET (never replays mutations)
  async reconcilePending(): Promise<'confirmed' | 'not-applied' | 'error'> {
    const pending = this.state.pendingMutation;
    if (!pending || !this.access || !this.state.online) return 'error';
    const gen = this.generation;
    const scope = this.scope();
    if (!scope) return 'error';
    const controller = this.trackController();
    this.emit({ error: undefined, notice: undefined });
    try {
      let users: AdminUser[] | undefined;
      let userDetail: AdminUser | undefined;
      let roles: RoleItem[] | undefined;
      let permissions: PermissionItem[] | undefined;
      let rolePermissions: PermissionItem[] | undefined;

      if (pending.kind === 'create-user' || pending.kind === 'delete-user') {
        const page = await this.repository.listUsers(this.access, scope, this.state.page, this.state.limit, controller.signal);
        users = page.content;
      } else if (pending.kind === 'edit-user') {
        userDetail = await this.repository.getUserDetails(this.access, scope, pending.userId, controller.signal);
      } else if (pending.kind === 'set-role-permissions' || pending.kind === 'delete-role-permission') {
        rolePermissions = await this.repository.getRolePermissions(this.access, scope, pending.roleId, controller.signal);
      } else if (pending.kind === 'create-role') {
        roles = await this.repository.listRoles(this.access, scope, controller.signal);
      } else if (pending.kind === 'create-permission' || pending.kind === 'edit-permission' || pending.kind === 'delete-permission') {
        permissions = await this.repository.listPermissions(this.access, scope, controller.signal);
      }

      if (!this.isActive(gen)) return 'error';
      const confirmed = matchesPendingMutation(pending, { users, userDetail, roles, permissions, rolePermissions });
      const fetchedAt = this.access.now() ?? Date.now();
      this.cacheData = {
        ...this.cacheData,
        ...(rolePermissions && (pending.kind === 'set-role-permissions' || pending.kind === 'delete-role-permission')
          ? { rolePermissions: { ...this.cacheData.rolePermissions, [pending.roleId]: { value: rolePermissions, fetchedAt } } }
          : {}),
        ...(roles ? { roles: { value: roles, fetchedAt } } : {}),
        ...(permissions ? { permissions: { value: permissions, fetchedAt } } : {}),
        pendingMutation: undefined,
      };
      this.emit({
        ...(rolePermissions ? { rolePermissions, rolePermissionsFetchedAt: fetchedAt } : {}),
        ...(roles ? { roles, roleTree: buildRoleTree(roles) } : {}),
        ...(permissions ? { permissions } : {}),
        pendingMutation: undefined,
        notice: confirmed
          ? 'Đã đối soát bằng GET: thay đổi đã được máy chủ ghi nhận.'
          : 'Đã đối soát bằng GET: máy chủ chưa ghi nhận thay đổi. Bạn có thể thử lại.',
      });
      this.persistCache(gen);
      return confirmed ? 'confirmed' : 'not-applied';
    } catch (error) {
      if (!this.isActive(gen)) return 'error';
      const mapped = toAdminRbacError(error, this.state.online);
      this.emit({ error: adminRbacErrorMessage(mapped.issue, mapped.code) });
      return 'error';
    } finally {
      this.releaseController(controller);
    }
  }
}
