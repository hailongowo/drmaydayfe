import { ProfileError } from '../profile/contracts.ts';
import {
  canManageTopology, selectBranchClean, toCreateBranchWire, toCreateRoomWire, toDepartmentWire,
  toEditBranchWire, toEditRoomWire, TopologyError, topologyErrorMessage, topologyFreshness,
  validateBranchInput, validateDepartmentInput, validateRoomInput,
} from './contracts.ts';
import type {
  Branch, Department, Room, TopologyAccess, TopologyIssue, TopologyScope, TopologySelection,
  TopologyTarget,
} from './contracts.ts';
import { filterKey, pruneTopologyCache, TopologyCache } from './cache.ts';
import type { PendingTopologyMutation, TopologyCacheData } from './cache.ts';
import { matchesPendingMutation, TopologyRepository } from './repository.ts';

export type TopologyState = {
  source: 'remote' | 'mock';
  online: boolean;
  role: string;
  target?: TopologyTarget;
  restoring: boolean;
  loadingBranches: boolean;
  loadingRooms: boolean;
  loadingDepartments: boolean;
  busyAction?: string;
  branches?: Branch[];
  branchesFetchedAt?: number;
  rooms?: Room[];
  roomsFetchedAt?: number;
  roomsFilterBranchId?: string;
  departments?: Department[];
  departmentsFetchedAt?: number;
  selection: TopologySelection;
  detailBranch?: Branch;
  detailRoom?: Room;
  detailDepartment?: Department;
  pendingMutation?: PendingTopologyMutation;
  error?: string;
  fieldErrors: Record<string, string>;
  notice?: string;
  storageIssue: boolean;
};

function initialState(source: 'remote' | 'mock'): TopologyState {
  return {
    source,
    online: true,
    role: '',
    restoring: false,
    loadingBranches: false,
    loadingRooms: false,
    loadingDepartments: false,
    selection: {},
    fieldErrors: {},
    storageIssue: false,
  };
}

function toTopologyError(error: unknown, online: boolean): TopologyError {
  if (error instanceof TopologyError) {
    if ((error.issue === 'offline' || error.issue === 'timeout') && !online) {
      return new TopologyError('offline');
    }
    return error;
  }
  if (error instanceof ProfileError) {
    if (error.kind === 'scope') return new TopologyError('scope');
    if (error.kind === 'offline') return new TopologyError('offline');
    if (error.kind === 'timeout') return new TopologyError('timeout');
    return new TopologyError('server');
  }
  return new TopologyError(online ? 'server' : 'offline');
}

export class TopologyFeature {
  private readonly source: 'remote' | 'mock';
  private readonly environment: string;
  private readonly repository: TopologyRepository;
  private readonly cache: TopologyCache;
  private readonly listeners = new Set<() => void>();
  private state: TopologyState;
  private access?: TopologyAccess;
  private key?: string;
  private cacheData: TopologyCacheData = {};
  private generation = 0;
  private opened = false;
  private departmentsRequest = 0;
  private roomsRequest = 0;
  private controllers = new Set<AbortController>();

  constructor(
    source: 'remote' | 'mock',
    environment: string,
    repository: TopologyRepository,
    cache: TopologyCache,
  ) {
    this.source = source;
    this.environment = environment;
    this.repository = repository;
    this.cache = cache;
    this.state = initialState(source);
  }

  getSnapshot = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private emit(patch: Partial<TopologyState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  private scope(): TopologyScope | undefined {
    if (!this.access) return undefined;
    return {
      environment: this.environment,
      source: this.source,
      accountId: this.access.owner.accountId,
      role: this.access.owner.role,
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

  private applyCachedView(filterBranchId: string | undefined) {
    const fKey = filterKey(filterBranchId);
    const roomsTimed = this.cacheData.roomsByFilter?.[fKey];
    const deptsTimed = this.cacheData.departmentsByFilter?.[fKey];
    this.emit({
      branches: this.cacheData.branches?.value,
      branchesFetchedAt: this.cacheData.branches?.fetchedAt,
      rooms: roomsTimed?.value,
      roomsFetchedAt: roomsTimed?.fetchedAt,
      roomsFilterBranchId: filterBranchId,
      departments: deptsTimed?.value,
      departmentsFetchedAt: deptsTimed?.fetchedAt,
      pendingMutation: this.cacheData.pendingMutation,
    });
  }

  activate(access: TopologyAccess, key: string, online: boolean) {
    this.abortAll();
    this.generation += 1;
    this.access = access;
    this.key = key;
    this.cacheData = {};
    this.opened = false;
    this.state = {
      ...initialState(this.source),
      online,
      role: access.owner.role,
    };
    this.listeners.forEach((listener) => listener());
  }

  setOnline(online: boolean) {
    if (online === this.state.online) return;
    this.emit({ online });
    if (online && this.opened) {
      void this.refresh(false);
    }
  }

  async open(target?: TopologyTarget): Promise<void> {
    if (!this.access || !this.key) return;
    const gen = this.generation;
    const scope = this.scope();
    const now = this.access.now();
    if (!scope || now === undefined) return;
    this.opened = true;

    const initialBranchId = target?.branchId?.trim() || undefined;
    this.emit({
      target,
      restoring: true,
      error: undefined,
      fieldErrors: {},
      notice: undefined,
    });

    try {
      const loaded = await this.cache.load(this.key, scope, now);
      if (!this.isActive(gen)) return;
      this.cacheData = loaded;
      const nextSelection = initialBranchId
        ? selectBranchClean(loaded.selection ?? {}, initialBranchId)
        : (loaded.selection ?? {});
      this.cacheData.selection = nextSelection;
      this.emit({
        restoring: false,
        selection: nextSelection,
        storageIssue: false,
      });
      this.applyCachedView(nextSelection.branchId);
    } catch {
      if (!this.isActive(gen)) return;
      this.cacheData = {};
      const nextSelection = initialBranchId ? { branchId: initialBranchId } : {};
      this.emit({
        restoring: false,
        selection: nextSelection,
        storageIssue: true,
      });
      this.applyCachedView(nextSelection.branchId);
    }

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
    const beforeBranches = this.cacheData.branches;
    const fKey = filterKey(this.state.selection.branchId);
    const beforeRooms = this.cacheData.roomsByFilter?.[fKey];
    const beforeDepartments = this.cacheData.departmentsByFilter?.[fKey];
    this.cacheData = pruneTopologyCache(this.cacheData, now);
    if (beforeBranches !== this.cacheData.branches || beforeRooms !== this.cacheData.roomsByFilter?.[fKey] ||
        beforeDepartments !== this.cacheData.departmentsByFilter?.[fKey]) {
      this.applyCachedView(this.state.selection.branchId);
    }
  }

  stop() {
    this.generation += 1;
    this.abortAll();
    this.access = undefined;
    this.key = undefined;
    this.cacheData = {};
    this.opened = false;
    this.state = initialState(this.source);
    this.listeners.forEach((listener) => listener());
  }

  async refresh(force = true): Promise<void> {
    if (!this.access || !this.state.online) return;
    const gen = this.generation;
    const now = this.access.now();
    if (now === undefined) return;

    const branchId = this.state.selection.branchId;
    const fKey = filterKey(branchId);

    const needBranches = force || !this.cacheData.branches || now - this.cacheData.branches.fetchedAt >= topologyFreshness;
    const cachedRooms = this.cacheData.roomsByFilter?.[fKey];
    const needRooms = force || !cachedRooms || now - cachedRooms.fetchedAt >= topologyFreshness;
    const cachedDepts = this.cacheData.departmentsByFilter?.[fKey];
    const needDepts = force || !cachedDepts || now - cachedDepts.fetchedAt >= topologyFreshness;

    const tasks: Promise<void>[] = [];
    if (needBranches) tasks.push(this.fetchBranches(gen));
    if (needRooms) tasks.push(this.fetchRooms(gen, branchId));
    if (needDepts) tasks.push(this.fetchDepartments(gen, branchId));
    await Promise.all(tasks);
  }

  private handleCatalogDenial(gen: number, error: TopologyError): boolean {
    if (this.source !== 'remote' || error.issue !== 'forbidden') return false;
    this.abortAll();
    this.cacheData = {};
    this.applyCachedView(undefined);
    this.emit({
      selection: {},
      detailBranch: undefined,
      detailRoom: undefined,
      detailDepartment: undefined,
      loadingBranches: false,
      loadingRooms: false,
      loadingDepartments: false,
      error: topologyErrorMessage(error.issue, error.code),
    });
    this.persistCache(gen);
    return true;
  }

  private async fetchBranches(gen: number): Promise<void> {
    const access = this.access;
    const scope = this.scope();
    if (!access || !scope) return;
    const controller = this.trackController();
    this.emit({ loadingBranches: true, error: undefined });
    try {
      const branches = await this.repository.listBranches(access, scope, controller.signal);
      if (!this.isActive(gen) || controller.signal.aborted) return;
      const fetchedAt = access.now() ?? Date.now();
      this.cacheData = { ...this.cacheData, branches: { value: branches, fetchedAt } };
      this.emit({
        branches,
        branchesFetchedAt: fetchedAt,
        loadingBranches: false,
      });
      this.persistCache(gen);
    } catch (error) {
      if (!this.isActive(gen) || controller.signal.aborted) return;
      const mapped = toTopologyError(error, this.state.online);
      if (this.handleCatalogDenial(gen, mapped)) return;
      if (mapped.issue === 'scope' || mapped.issue === 'expired') {
        this.emit({ loadingBranches: false });
        return;
      }
      this.emit({
        loadingBranches: false,
        error: topologyErrorMessage(mapped.issue, mapped.code),
      });
    } finally {
      this.releaseController(controller);
    }
  }

  private async fetchRooms(gen: number, branchId: string | undefined): Promise<void> {
    const access = this.access;
    const scope = this.scope();
    if (!access || !scope) return;
    const request = ++this.roomsRequest;
    const controller = this.trackController();
    this.emit({ loadingRooms: true, error: undefined });
    try {
      const rooms = await this.repository.listRooms(access, scope, branchId, controller.signal);
      if (!this.isActive(gen) || controller.signal.aborted || request !== this.roomsRequest) return;
      const fetchedAt = access.now() ?? Date.now();
      const fKey = filterKey(branchId);
      this.cacheData = {
        ...this.cacheData,
        roomsByFilter: { ...this.cacheData.roomsByFilter, [fKey]: { value: rooms, fetchedAt } },
      };
      if (this.state.selection.branchId === branchId) {
        const selection = { ...this.state.selection };
        if (selection.roomId && !rooms.some((room) => room.roomId === selection.roomId &&
          (!selection.departmentId || room.departmentId === selection.departmentId))) {
          delete selection.roomId;
          this.cacheData.selection = selection;
        }
        this.emit({
          selection,
          rooms,
          roomsFetchedAt: fetchedAt,
          roomsFilterBranchId: branchId,
          loadingRooms: false,
        });
      } else {
        this.emit({ loadingRooms: false });
      }
      this.persistCache(gen);
    } catch (error) {
      if (!this.isActive(gen) || controller.signal.aborted || request !== this.roomsRequest) return;
      const mapped = toTopologyError(error, this.state.online);
      if (this.handleCatalogDenial(gen, mapped)) return;
      if (mapped.issue === 'scope' || mapped.issue === 'expired') {
        this.emit({ loadingRooms: false });
        return;
      }
      this.emit({
        loadingRooms: false,
        error: topologyErrorMessage(mapped.issue, mapped.code),
      });
    } finally {
      this.releaseController(controller);
    }
  }

  private async fetchDepartments(gen: number, branchId: string | undefined): Promise<void> {
    if (this.source === 'remote') return;
    const access = this.access;
    const scope = this.scope();
    if (!access || !scope) return;
    const request = ++this.departmentsRequest;
    const controller = this.trackController();
    this.emit({ loadingDepartments: true });
    try {
      const departments = await this.repository.listDepartments(access, scope, branchId, controller.signal);
      if (!this.isActive(gen) || controller.signal.aborted || request !== this.departmentsRequest) return;
      const fetchedAt = access.now() ?? Date.now();
      const fKey = filterKey(branchId);
      this.cacheData = {
        ...this.cacheData,
        departmentsByFilter: { ...this.cacheData.departmentsByFilter, [fKey]: { value: departments, fetchedAt } },
      };
      if (this.state.selection.branchId === branchId) {
        const selection = { ...this.state.selection };
        if (selection.departmentId && !departments.some((dept) => dept.departmentId === selection.departmentId)) {
          delete selection.departmentId;
          delete selection.roomId;
          this.cacheData.selection = selection;
        }
        this.emit({
          selection,
          departments,
          departmentsFetchedAt: fetchedAt,
          loadingDepartments: false,
        });
      } else {
        this.emit({ loadingDepartments: false });
      }
      this.persistCache(gen);
    } catch (error) {
      if (!this.isActive(gen) || controller.signal.aborted || request !== this.departmentsRequest) return;
      const mapped = toTopologyError(error, this.state.online);
      if (this.handleCatalogDenial(gen, mapped)) return;
      if (mapped.issue === 'scope' || mapped.issue === 'expired') {
        this.emit({ loadingDepartments: false });
        return;
      }
      this.emit({
        loadingDepartments: false,
        error: topologyErrorMessage(mapped.issue, mapped.code),
      });
    } finally {
      this.releaseController(controller);
    }
  }

  /** Switching branch always clears stale room & department selection and switches room filter. */
  async selectBranch(branchId: string | undefined): Promise<void> {
    const gen = this.generation;
    const nextSelection = selectBranchClean(this.state.selection, branchId);
    this.cacheData = { ...this.cacheData, selection: nextSelection };
    this.emit({
      selection: nextSelection,
      error: undefined,
      notice: undefined,
    });
    this.applyCachedView(nextSelection.branchId);
    this.persistCache(gen);

    if (this.state.online && this.access) {
      await Promise.all([
        this.fetchRooms(gen, nextSelection.branchId),
        this.fetchDepartments(gen, nextSelection.branchId),
      ]);
    }
  }

  selectDepartment(departmentId: string | undefined) {
    const gen = this.generation;
    const normalized = departmentId?.trim() || undefined;
    if (normalized && !this.state.departments?.some((dept) => dept.departmentId === normalized)) return;
    const currentRoom = this.state.rooms?.find((room) => room.roomId === this.state.selection.roomId);
    const keepRoom = Boolean(
      currentRoom && (!normalized || currentRoom.departmentId === normalized),
    );
    const nextSelection: TopologySelection = {
      ...(this.state.selection.branchId ? { branchId: this.state.selection.branchId } : {}),
      ...(normalized ? { departmentId: normalized } : {}),
      ...(keepRoom && this.state.selection.roomId ? { roomId: this.state.selection.roomId } : {}),
    };
    this.cacheData = { ...this.cacheData, selection: nextSelection };
    this.emit({ selection: nextSelection, error: undefined, notice: undefined });
    this.persistCache(gen);
  }

  selectRoom(roomId: string | undefined) {
    const gen = this.generation;
    const normalized = roomId?.trim() || undefined;
    const departmentId = this.state.selection.departmentId;
    const room = this.state.rooms?.find((item) => item.roomId === normalized &&
      (!departmentId || item.departmentId === departmentId));
    const nextSelection: TopologySelection = {
      ...(this.state.selection.branchId ? { branchId: this.state.selection.branchId } : {}),
      ...(this.state.selection.departmentId ? { departmentId: this.state.selection.departmentId } : {}),
      ...(room ? { roomId: room.roomId } : {}),
    };
    this.cacheData = { ...this.cacheData, selection: nextSelection };
    this.emit({ selection: nextSelection, error: undefined, notice: undefined });
    this.persistCache(gen);
  }

  async inspectBranch(id: string): Promise<Branch | undefined> {
    const access = this.access;
    const scope = this.scope();
    if (!access || !scope) return undefined;
    const gen = this.generation;
    const controller = this.trackController();
    try {
      const detail = await this.repository.getBranchDetail(access, scope, id, controller.signal);
      if (!this.isActive(gen)) return undefined;
      this.emit({ detailBranch: detail, error: undefined });
      return detail;
    } catch (error) {
      if (!this.isActive(gen)) return undefined;
      const mapped = toTopologyError(error, this.state.online);
      if (mapped.issue !== 'scope' && mapped.issue !== 'expired') {
        this.emit({ error: topologyErrorMessage(mapped.issue, mapped.code) });
      }
      return undefined;
    } finally {
      this.releaseController(controller);
    }
  }

  async inspectRoom(id: string): Promise<Room | undefined> {
    const access = this.access;
    const scope = this.scope();
    if (!access || !scope) return undefined;
    const gen = this.generation;
    const controller = this.trackController();
    try {
      const detail = await this.repository.getRoomDetail(access, scope, id, controller.signal);
      if (!this.isActive(gen)) return undefined;
      this.emit({ detailRoom: detail, error: undefined });
      return detail;
    } catch (error) {
      if (!this.isActive(gen)) return undefined;
      const mapped = toTopologyError(error, this.state.online);
      if (mapped.issue !== 'scope' && mapped.issue !== 'expired') {
        this.emit({ error: topologyErrorMessage(mapped.issue, mapped.code) });
      }
      return undefined;
    } finally {
      this.releaseController(controller);
    }
  }

  async inspectDepartment(id: string): Promise<Department | undefined> {
    const access = this.access;
    const scope = this.scope();
    if (!access || !scope) return undefined;
    const gen = this.generation;
    const controller = this.trackController();
    try {
      const detail = await this.repository.getDepartmentDetail(access, scope, id, controller.signal);
      if (!this.isActive(gen)) return undefined;
      this.emit({ detailDepartment: detail, error: undefined });
      return detail;
    } catch (error) {
      if (!this.isActive(gen)) return undefined;
      const mapped = toTopologyError(error, this.state.online);
      if (mapped.issue !== 'scope' && mapped.issue !== 'expired') {
        this.emit({ error: topologyErrorMessage(mapped.issue, mapped.code) });
      }
      return undefined;
    } finally {
      this.releaseController(controller);
    }
  }

  private guardAdminWrite(actionName: string): { access: TopologyAccess; scope: TopologyScope; gen: number } | undefined {
    if (this.state.busyAction) return undefined;
    if (!this.access) return undefined;
    const scope = this.scope();
    if (!scope) return undefined;
    if (!canManageTopology(this.access.owner.role) ||
      (this.source === 'remote' && actionName.endsWith('-department'))) {
      this.emit({ error: topologyErrorMessage('forbidden'), fieldErrors: {}, notice: undefined });
      return undefined;
    }
    if (!this.state.online) {
      this.emit({ error: topologyErrorMessage('unsent'), fieldErrors: {}, notice: undefined });
      return undefined;
    }
    this.emit({ busyAction: actionName, error: undefined, fieldErrors: {}, notice: undefined });
    return { access: this.access, scope, gen: this.generation };
  }

  private handleMutationError(
    gen: number,
    error: unknown,
    pending: PendingTopologyMutation,
  ): { ok: false; issue: TopologyIssue } {
    const mapped = toTopologyError(error, this.state.online);
    if (!this.isActive(gen)) return { ok: false, issue: 'scope' };
    if (mapped.issue === 'scope' || mapped.issue === 'expired') {
      this.emit({ busyAction: undefined });
      return { ok: false, issue: mapped.issue };
    }
    if (mapped.issue === 'timeout' || mapped.issue === 'offline-after') {
      this.cacheData = { ...this.cacheData, pendingMutation: pending };
      this.emit({
        busyAction: undefined,
        pendingMutation: pending,
        error: topologyErrorMessage('offline-after'),
      });
      this.persistCache(gen);
      return { ok: false, issue: 'offline-after' };
    }
    this.emit({
      busyAction: undefined,
      error: topologyErrorMessage(mapped.issue, mapped.code),
    });
    return { ok: false, issue: mapped.issue };
  }

  async createBranch(input: { name: string; address: string; phone?: string }): Promise<{ ok: boolean; branch?: Branch; issue?: TopologyIssue }> {
    const check = validateBranchInput(input);
    if (!check.ok) {
      this.emit({ error: check.message, fieldErrors: check.fieldErrors, notice: undefined });
      return { ok: false, issue: 'validation' };
    }
    const ctx = this.guardAdminWrite('create-branch');
    if (!ctx) return { ok: false, issue: this.state.busyAction ? 'scope' : 'forbidden' };
    const controller = this.trackController();
    const wire = toCreateBranchWire(input);
    const pending: PendingTopologyMutation = {
      kind: 'create-branch',
      name: wire.name,
      address: wire.address,
      existingIds: (this.state.branches ?? []).map((b) => b.branchId),
      sentAt: ctx.access.now() ?? Date.now(),
    };
    try {
      const created = await this.repository.createBranch(ctx.access, ctx.scope, wire, controller.signal);
      if (!this.isActive(ctx.gen)) return { ok: false, issue: 'scope' };
      const fetchedAt = ctx.access.now() ?? Date.now();
      const nextBranches = [...(this.state.branches ?? []), created];
      this.cacheData = {
        ...this.cacheData,
        branches: { value: nextBranches, fetchedAt },
        pendingMutation: undefined,
      };
      this.emit({
        branches: nextBranches,
        branchesFetchedAt: fetchedAt,
        pendingMutation: undefined,
        busyAction: undefined,
        notice: `Đã tạo chi nhánh "${created.name}".`,
      });
      this.persistCache(ctx.gen);
      return { ok: true, branch: created };
    } catch (error) {
      return this.handleMutationError(ctx.gen, error, pending);
    } finally {
      this.releaseController(controller);
    }
  }

  async editBranch(
    id: string,
    input: { name: string; address: string; phone?: string; status?: boolean },
  ): Promise<{ ok: boolean; branch?: Branch; issue?: TopologyIssue }> {
    const check = validateBranchInput(input);
    if (!check.ok) {
      this.emit({ error: check.message, fieldErrors: check.fieldErrors, notice: undefined });
      return { ok: false, issue: 'validation' };
    }
    const ctx = this.guardAdminWrite('edit-branch');
    if (!ctx) return { ok: false, issue: this.state.busyAction ? 'scope' : 'forbidden' };
    const controller = this.trackController();
    const wire = toEditBranchWire(input);
    const pending: PendingTopologyMutation = {
      kind: 'edit-branch',
      branchId: id,
      name: wire.name,
      address: wire.address,
      phone: wire.phone ? wire.phone : null,
      status: wire.status,
      sentAt: ctx.access.now() ?? Date.now(),
    };
    try {
      const updated = await this.repository.editBranch(ctx.access, ctx.scope, id, wire, controller.signal);
      if (!this.isActive(ctx.gen)) return { ok: false, issue: 'scope' };
      const fetchedAt = ctx.access.now() ?? Date.now();
      const nextBranches = (this.state.branches ?? []).map((b) => (b.branchId === id ? updated : b));
      this.cacheData = {
        ...this.cacheData,
        branches: { value: nextBranches, fetchedAt },
        pendingMutation: undefined,
      };
      this.emit({
        branches: nextBranches,
        branchesFetchedAt: fetchedAt,
        pendingMutation: undefined,
        busyAction: undefined,
        notice: `Đã cập nhật chi nhánh "${updated.name}".`,
      });
      this.persistCache(ctx.gen);
      return { ok: true, branch: updated };
    } catch (error) {
      return this.handleMutationError(ctx.gen, error, pending);
    } finally {
      this.releaseController(controller);
    }
  }

  async deleteBranch(id: string): Promise<{ ok: boolean; issue?: TopologyIssue }> {
    const ctx = this.guardAdminWrite('delete-branch');
    if (!ctx) return { ok: false, issue: this.state.busyAction ? 'scope' : 'forbidden' };
    const controller = this.trackController();
    const pending: PendingTopologyMutation = {
      kind: 'delete-branch',
      branchId: id,
      sentAt: ctx.access.now() ?? Date.now(),
    };
    try {
      await this.repository.deleteBranch(ctx.access, ctx.scope, id, controller.signal);
      if (!this.isActive(ctx.gen)) return { ok: false, issue: 'scope' };
      const fetchedAt = ctx.access.now() ?? Date.now();
      const nextBranches = (this.state.branches ?? []).filter((b) => b.branchId !== id);
      const nextSelection = this.state.selection.branchId === id ? {} : this.state.selection;
      this.cacheData = {
        ...this.cacheData,
        branches: { value: nextBranches, fetchedAt },
        selection: nextSelection,
        pendingMutation: undefined,
      };
      this.emit({
        branches: nextBranches,
        branchesFetchedAt: fetchedAt,
        selection: nextSelection,
        pendingMutation: undefined,
        busyAction: undefined,
        notice: 'Đã xóa chi nhánh.',
      });
      this.persistCache(ctx.gen);
      return { ok: true };
    } catch (error) {
      return this.handleMutationError(ctx.gen, error, pending);
    } finally {
      this.releaseController(controller);
    }
  }

  async createRoom(
    input: { name: string; branchId: string; departmentId?: string },
  ): Promise<{ ok: boolean; room?: Room; issue?: TopologyIssue }> {
    const check = validateRoomInput(input, this.state.branches ?? []);
    if (!check.ok) {
      this.emit({ error: check.message, fieldErrors: check.fieldErrors, notice: undefined });
      return { ok: false, issue: 'validation' };
    }
    const ctx = this.guardAdminWrite('create-room');
    if (!ctx) return { ok: false, issue: this.state.busyAction ? 'scope' : 'forbidden' };
    const controller = this.trackController();
    const wire = toCreateRoomWire(input, this.source === 'mock');
    const pending: PendingTopologyMutation = {
      kind: 'create-room',
      branchId: wire.branch_id,
      name: wire.name,
      existingIds: (this.state.rooms ?? []).map((r) => r.roomId),
      sentAt: ctx.access.now() ?? Date.now(),
    };
    try {
      const created = await this.repository.createRoom(ctx.access, ctx.scope, wire, controller.signal);
      if (!this.isActive(ctx.gen)) return { ok: false, issue: 'scope' };
      const fetchedAt = ctx.access.now() ?? Date.now();
      const activeFilter = this.state.selection.branchId;
      const matchesFilter = !activeFilter || activeFilter === created.branchId;
      const nextRooms = matchesFilter ? [...(this.state.rooms ?? []), created] : this.state.rooms;
      const nextRoomsByFilter = { ...this.cacheData.roomsByFilter };
      if (matchesFilter && nextRooms) {
        nextRoomsByFilter[filterKey(activeFilter)] = { value: nextRooms, fetchedAt };
      }
      this.cacheData = {
        ...this.cacheData,
        roomsByFilter: nextRoomsByFilter,
        pendingMutation: undefined,
      };
      this.emit({
        rooms: nextRooms,
        roomsFetchedAt: matchesFilter ? fetchedAt : this.state.roomsFetchedAt,
        pendingMutation: undefined,
        busyAction: undefined,
        notice: `Đã tạo phòng khám "${created.name}".`,
      });
      this.persistCache(ctx.gen);
      return { ok: true, room: created };
    } catch (error) {
      return this.handleMutationError(ctx.gen, error, pending);
    } finally {
      this.releaseController(controller);
    }
  }

  async editRoom(
    id: string,
    input: { name: string; branchId: string; departmentId?: string },
  ): Promise<{ ok: boolean; room?: Room; issue?: TopologyIssue }> {
    const check = validateRoomInput(input, this.state.branches ?? []);
    if (!check.ok) {
      this.emit({ error: check.message, fieldErrors: check.fieldErrors, notice: undefined });
      return { ok: false, issue: 'validation' };
    }
    const ctx = this.guardAdminWrite('edit-room');
    if (!ctx) return { ok: false, issue: this.state.busyAction ? 'scope' : 'forbidden' };
    const controller = this.trackController();
    const wire = toEditRoomWire(input, this.source === 'mock');
    const pending: PendingTopologyMutation = {
      kind: 'edit-room',
      roomId: id,
      branchId: input.branchId.trim(),
      name: input.name.trim(),
      sentAt: ctx.access.now() ?? Date.now(),
    };
    try {
      const updated = await this.repository.editRoom(ctx.access, ctx.scope, id, wire, controller.signal);
      if (!this.isActive(ctx.gen)) return { ok: false, issue: 'scope' };
      const fetchedAt = ctx.access.now() ?? Date.now();
      const activeFilter = this.state.selection.branchId;
      const nextRooms = (this.state.rooms ?? [])
        .map((r) => (r.roomId === id ? updated : r))
        .filter((r) => (!activeFilter ? true : r.branchId === activeFilter));
      this.cacheData = {
        ...this.cacheData,
        roomsByFilter: {
          ...this.cacheData.roomsByFilter,
          [filterKey(activeFilter)]: { value: nextRooms, fetchedAt },
        },
        pendingMutation: undefined,
      };
      this.emit({
        rooms: nextRooms,
        roomsFetchedAt: fetchedAt,
        pendingMutation: undefined,
        busyAction: undefined,
        notice: `Đã cập nhật phòng khám "${updated.name}".`,
      });
      this.persistCache(ctx.gen);
      return { ok: true, room: updated };
    } catch (error) {
      return this.handleMutationError(ctx.gen, error, pending);
    } finally {
      this.releaseController(controller);
    }
  }

  async deleteRoom(id: string): Promise<{ ok: boolean; issue?: TopologyIssue }> {
    const ctx = this.guardAdminWrite('delete-room');
    if (!ctx) return { ok: false, issue: this.state.busyAction ? 'scope' : 'forbidden' };
    const controller = this.trackController();
    const pending: PendingTopologyMutation = {
      kind: 'delete-room',
      roomId: id,
      branchId: this.state.selection.branchId,
      sentAt: ctx.access.now() ?? Date.now(),
    };
    try {
      await this.repository.deleteRoom(ctx.access, ctx.scope, id, controller.signal);
      if (!this.isActive(ctx.gen)) return { ok: false, issue: 'scope' };
      const fetchedAt = ctx.access.now() ?? Date.now();
      const activeFilter = this.state.selection.branchId;
      const nextRooms = (this.state.rooms ?? []).filter((r) => r.roomId !== id);
      const nextSelection = this.state.selection.roomId === id
        ? {
            ...(this.state.selection.branchId ? { branchId: this.state.selection.branchId } : {}),
            ...(this.state.selection.departmentId ? { departmentId: this.state.selection.departmentId } : {}),
          }
        : this.state.selection;
      this.cacheData = {
        ...this.cacheData,
        roomsByFilter: {
          ...this.cacheData.roomsByFilter,
          [filterKey(activeFilter)]: { value: nextRooms, fetchedAt },
        },
        selection: nextSelection,
        pendingMutation: undefined,
      };
      this.emit({
        rooms: nextRooms,
        roomsFetchedAt: fetchedAt,
        selection: nextSelection,
        pendingMutation: undefined,
        busyAction: undefined,
        notice: 'Đã xóa phòng khám.',
      });
      this.persistCache(ctx.gen);
      return { ok: true };
    } catch (error) {
      return this.handleMutationError(ctx.gen, error, pending);
    } finally {
      this.releaseController(controller);
    }
  }

  async createDepartment(
    input: { branchId: string; name: string; description: string },
  ): Promise<{ ok: boolean; department?: Department; issue?: TopologyIssue }> {
    const check = validateDepartmentInput(input, this.state.branches ?? []);
    if (!check.ok) {
      this.emit({ error: check.message, fieldErrors: check.fieldErrors, notice: undefined });
      return { ok: false, issue: 'validation' };
    }
    const ctx = this.guardAdminWrite('create-department');
    if (!ctx) return { ok: false, issue: this.state.busyAction ? 'scope' : 'forbidden' };
    const controller = this.trackController();
    const wire = toDepartmentWire(input);
    const pending: PendingTopologyMutation = {
      kind: 'create-department',
      branchId: wire.branch_id,
      name: wire.name,
      existingIds: (this.state.departments ?? []).map((d) => d.departmentId),
      sentAt: ctx.access.now() ?? Date.now(),
    };
    try {
      const created = await this.repository.createDepartment(ctx.access, ctx.scope, wire, controller.signal);
      if (!this.isActive(ctx.gen)) return { ok: false, issue: 'scope' };
      const fetchedAt = ctx.access.now() ?? Date.now();
      const activeFilter = this.state.selection.branchId;
      const matchesFilter = !activeFilter || activeFilter === created.branchId;
      const nextDepts = matchesFilter ? [...(this.state.departments ?? []), created] : this.state.departments;
      const nextDeptsByFilter = { ...this.cacheData.departmentsByFilter };
      if (matchesFilter && nextDepts) {
        nextDeptsByFilter[filterKey(activeFilter)] = { value: nextDepts, fetchedAt };
      }
      this.cacheData = {
        ...this.cacheData,
        departmentsByFilter: nextDeptsByFilter,
        pendingMutation: undefined,
      };
      this.emit({
        departments: nextDepts,
        departmentsFetchedAt: matchesFilter ? fetchedAt : this.state.departmentsFetchedAt,
        pendingMutation: undefined,
        busyAction: undefined,
        notice: `Đã tạo khoa "${created.name}".`,
      });
      this.persistCache(ctx.gen);
      return { ok: true, department: created };
    } catch (error) {
      return this.handleMutationError(ctx.gen, error, pending);
    } finally {
      this.releaseController(controller);
    }
  }

  async editDepartment(
    id: string,
    input: { branchId: string; name: string; description: string },
  ): Promise<{ ok: boolean; department?: Department; issue?: TopologyIssue }> {
    const check = validateDepartmentInput(input, this.state.branches ?? []);
    if (!check.ok) {
      this.emit({ error: check.message, fieldErrors: check.fieldErrors, notice: undefined });
      return { ok: false, issue: 'validation' };
    }
    const ctx = this.guardAdminWrite('edit-department');
    if (!ctx) return { ok: false, issue: this.state.busyAction ? 'scope' : 'forbidden' };
    const controller = this.trackController();
    const wire = toDepartmentWire(input);
    const pending: PendingTopologyMutation = {
      kind: 'edit-department',
      departmentId: id,
      branchId: wire.branch_id,
      name: wire.name,
      description: wire.description,
      sentAt: ctx.access.now() ?? Date.now(),
    };
    try {
      const updated = await this.repository.editDepartment(ctx.access, ctx.scope, id, wire, controller.signal);
      if (!this.isActive(ctx.gen)) return { ok: false, issue: 'scope' };
      const fetchedAt = ctx.access.now() ?? Date.now();
      const activeFilter = this.state.selection.branchId;
      const nextDepts = (this.state.departments ?? [])
        .map((d) => (d.departmentId === id ? updated : d))
        .filter((d) => (!activeFilter ? true : d.branchId === activeFilter));
      this.cacheData = {
        ...this.cacheData,
        departmentsByFilter: {
          ...this.cacheData.departmentsByFilter,
          [filterKey(activeFilter)]: { value: nextDepts, fetchedAt },
        },
        pendingMutation: undefined,
      };
      this.emit({
        departments: nextDepts,
        departmentsFetchedAt: fetchedAt,
        pendingMutation: undefined,
        busyAction: undefined,
        notice: `Đã cập nhật khoa "${updated.name}".`,
      });
      this.persistCache(ctx.gen);
      return { ok: true, department: updated };
    } catch (error) {
      return this.handleMutationError(ctx.gen, error, pending);
    } finally {
      this.releaseController(controller);
    }
  }

  async deleteDepartment(id: string): Promise<{ ok: boolean; issue?: TopologyIssue }> {
    const ctx = this.guardAdminWrite('delete-department');
    if (!ctx) return { ok: false, issue: this.state.busyAction ? 'scope' : 'forbidden' };
    const controller = this.trackController();
    const pending: PendingTopologyMutation = {
      kind: 'delete-department',
      departmentId: id,
      branchId: this.state.selection.branchId,
      sentAt: ctx.access.now() ?? Date.now(),
    };
    try {
      await this.repository.deleteDepartment(ctx.access, ctx.scope, id, controller.signal);
      if (!this.isActive(ctx.gen)) return { ok: false, issue: 'scope' };
      const fetchedAt = ctx.access.now() ?? Date.now();
      const activeFilter = this.state.selection.branchId;
      const nextDepts = (this.state.departments ?? []).filter((d) => d.departmentId !== id);
      const nextSelection = this.state.selection.departmentId === id
        ? { ...(this.state.selection.branchId ? { branchId: this.state.selection.branchId } : {}) }
        : this.state.selection;
      this.cacheData = {
        ...this.cacheData,
        departmentsByFilter: {
          ...this.cacheData.departmentsByFilter,
          [filterKey(activeFilter)]: { value: nextDepts, fetchedAt },
        },
        selection: nextSelection,
        pendingMutation: undefined,
      };
      this.emit({
        departments: nextDepts,
        departmentsFetchedAt: fetchedAt,
        selection: nextSelection,
        pendingMutation: undefined,
        busyAction: undefined,
        notice: 'Đã xóa khoa.',
      });
      this.persistCache(ctx.gen);
      return { ok: true };
    } catch (error) {
      return this.handleMutationError(ctx.gen, error, pending);
    } finally {
      this.releaseController(controller);
    }
  }

  /** Reconciles an unconfirmed offline-after mutation strictly via GET (never replays POST/PUT/DELETE). */
  async reconcilePending(): Promise<'confirmed' | 'not-applied' | 'failed'> {
    const pending = this.state.pendingMutation;
    if (!pending || !this.access || !this.state.online) return 'failed';
    const gen = this.generation;
    await this.refresh(true);
    if (!this.isActive(gen)) return 'failed';
    if (this.state.error) return 'failed';

    const confirmed = matchesPendingMutation(pending, {
      branches: this.state.branches,
      rooms: this.state.rooms,
      departments: this.state.departments,
    });
    this.cacheData = { ...this.cacheData, pendingMutation: undefined };
    this.emit({
      pendingMutation: undefined,
      error: undefined,
      notice: confirmed
        ? 'Đối soát GET thành công: máy chủ đã ghi nhận thay đổi trước đó.'
        : 'Đối soát GET: thay đổi chưa được ghi nhận trên máy chủ, bạn có thể thử lại.',
    });
    this.persistCache(gen);
    return confirmed ? 'confirmed' : 'not-applied';
  }
}
