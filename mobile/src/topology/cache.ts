import { isObject } from '../auth/contracts.ts';
import type { ProfileStorage } from '../profile/cache.ts';
import { topologyRetention } from './contracts.ts';
import type { Branch, Department, Room, TopologyScope, TopologySelection } from './contracts.ts';

export type Timed<T> = { value: T; fetchedAt: number };

export type PendingTopologyMutation =
  | { kind: 'create-branch'; name: string; address: string; existingIds: string[]; sentAt: number }
  | { kind: 'edit-branch'; branchId: string; name?: string; address?: string; phone?: string | null; status?: boolean; sentAt: number }
  | { kind: 'delete-branch'; branchId: string; sentAt: number }
  | { kind: 'create-room'; branchId: string; name: string; existingIds: string[]; sentAt: number }
  | { kind: 'edit-room'; roomId: string; branchId: string; name: string; sentAt: number }
  | { kind: 'delete-room'; roomId: string; branchId?: string; sentAt: number }
  | { kind: 'create-department'; branchId: string; name: string; existingIds: string[]; sentAt: number }
  | { kind: 'edit-department'; departmentId: string; branchId: string; name: string; description: string; sentAt: number }
  | { kind: 'delete-department'; departmentId: string; branchId?: string; sentAt: number };

export type TopologyCacheData = {
  branches?: Timed<Branch[]>;
  roomsByFilter?: Partial<Record<string, Timed<Room[]>>>;
  departmentsByFilter?: Partial<Record<string, Timed<Department[]>>>;
  selection?: TopologySelection;
  pendingMutation?: PendingTopologyMutation;
};

export function filterKey(branchId?: string): string {
  return branchId?.trim() || 'ALL';
}

export function scopeKey(scope: TopologyScope): string {
  return JSON.stringify(['topology', 1, scope.environment, scope.source, scope.accountId, scope.role]);
}

function withinRetention(at: number, now: number): boolean {
  return Number.isFinite(at) && now - at < topologyRetention && at <= now + 60_000;
}

export function pruneTopologyCache(data: TopologyCacheData, now: number): TopologyCacheData {
  const next: TopologyCacheData = {};
  if (data.branches && withinRetention(data.branches.fetchedAt, now)) {
    next.branches = data.branches;
  }
  if (data.roomsByFilter && isObject(data.roomsByFilter)) {
    const roomsByFilter: Partial<Record<string, Timed<Room[]>>> = {};
    for (const [key, entry] of Object.entries(data.roomsByFilter)) {
      if (entry && withinRetention(entry.fetchedAt, now)) roomsByFilter[key] = entry;
    }
    if (Object.keys(roomsByFilter).length > 0) next.roomsByFilter = roomsByFilter;
  }
  if (data.departmentsByFilter && isObject(data.departmentsByFilter)) {
    const departmentsByFilter: Partial<Record<string, Timed<Department[]>>> = {};
    for (const [key, entry] of Object.entries(data.departmentsByFilter)) {
      if (entry && withinRetention(entry.fetchedAt, now)) departmentsByFilter[key] = entry;
    }
    if (Object.keys(departmentsByFilter).length > 0) next.departmentsByFilter = departmentsByFilter;
  }
  if (data.selection && (next.branches || next.roomsByFilter)) {
    next.selection = data.selection;
  }
  if (data.pendingMutation && withinRetention(data.pendingMutation.sentAt, now)) {
    next.pendingMutation = data.pendingMutation;
  }
  return next;
}

export class TopologyCache {
  private queue = Promise.resolve();
  private readonly storage: ProfileStorage;

  constructor(storage: ProfileStorage) {
    this.storage = storage;
  }

  async load(key: string, scope: TopologyScope, now: number): Promise<TopologyCacheData> {
    await this.queue;
    const aad = scopeKey(scope);
    const json = await this.storage.load(key, aad);
    if (!json) return {};
    const parsed: unknown = JSON.parse(json);
    if (!isObject(parsed) || parsed.version !== 1 || parsed.scope !== aad || !isObject(parsed.data)) {
      throw new Error('Invalid F23 topology cache');
    }
    return pruneTopologyCache(parsed.data as TopologyCacheData, now);
  }

  save(key: string, scope: TopologyScope, data: TopologyCacheData, isActive?: () => boolean): Promise<void> {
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
