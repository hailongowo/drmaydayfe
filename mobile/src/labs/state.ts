import {
  buildUpsertWireBody, canCreateLabRequests, canReadLabs, canWriteLabResults, draftFromResult,
  emptyLabDraft, labsFreshness, validateLabDraft, validateLabRequestInput, validPositiveId,
} from './contracts.ts';
import type {
  CreateLabRequestInput, LabDraft, LabIssue, LabProof, LabRequest, LabResult, LabsAccess,
  LabsScope, LabSubtype, LabTarget,
} from './contracts.ts';
import { pruneLabsCache } from './cache.ts';
import type { LabCacheEntry, LabsCache, LabsCacheData, PendingOrder, PendingUpsert } from './cache.ts';
import { issueFromError, matchesOrderRequest, matchesUpsertPayload, sameLabProof } from './repository.ts';
import type { LabsRepository } from './repository.ts';

export type LabsSnapshot = {
  online: boolean;
  role: string;
  source: 'remote' | 'mock';
  target?: LabTarget;
  proof?: LabProof;
  result?: LabResult | null;
  fetchedAt?: number;
  cached: boolean;
  requests: LabRequest[];
  requestsFetchedAt?: number;
  draft: LabDraft;
  fieldErrors: Record<string, string>;
  loading: boolean;
  busyAction?: 'upsert' | 'order';
  issue?: LabIssue;
  writeIssue?: LabIssue;
  notice?: string;
  pendingUpsert?: PendingUpsert;
  pendingOrder?: PendingOrder;
};

type Active = {
  access: LabsAccess;
  key: string;
  scope: LabsScope;
  data: LabsCacheData;
  ready: Promise<void>;
};

const initial = (source: 'remote' | 'mock', role = '', online = true): LabsSnapshot => ({
  online,
  role,
  source,
  cached: false,
  requests: [],
  draft: emptyLabDraft(),
  fieldErrors: {},
  loading: false,
});

export class LabsFeature {
  private state: LabsSnapshot;
  private active?: Active;
  private request?: AbortController;
  private generation = 0;
  private readonly listeners = new Set<() => void>();
  private readonly source: 'remote' | 'mock';
  private readonly environment: string;
  private readonly repo: LabsRepository;
  private readonly cache: LabsCache;

  constructor(source: 'remote' | 'mock', environment: string, repo: LabsRepository, cache: LabsCache) {
    this.source = source;
    this.environment = environment;
    this.repo = repo;
    this.cache = cache;
    this.state = initial(source);
  }

  getSnapshot = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private update(changes: Partial<LabsSnapshot>) {
    this.state = { ...this.state, ...changes };
    this.listeners.forEach((listener) => listener());
  }

  private replace(next: LabsSnapshot) {
    this.state = next;
    this.listeners.forEach((listener) => listener());
  }

  activate(access: LabsAccess, key: string, online: boolean) {
    this.stop();
    const now = access.now();
    if (now === undefined || !canReadLabs(access.owner.role)) return;
    const scope: LabsScope = {
      accountId: access.owner.accountId,
      role: access.owner.role,
      source: this.source,
      environment: this.environment,
    };
    const active: Active = { access, key, scope, data: {}, ready: Promise.resolve() };
    this.active = active;
    active.ready = this.cache.load(key, scope, now)
      .then((data) => { if (this.active === active) active.data = data; })
      .catch(() => undefined);
    this.replace(initial(this.source, scope.role, online));
  }

  setPersonId(personId: string) {
    if (!this.active || !validPositiveId(personId)) return;
    this.active.scope = { ...this.active.scope, personId };
  }

  stop() {
    this.generation += 1;
    this.request?.abort();
    this.request = undefined;
    this.active = undefined;
    this.replace(initial(this.source));
  }

  leave() {
    this.generation += 1;
    this.request?.abort();
    this.request = undefined;
    this.replace(initial(this.source, this.state.role, this.state.online));
  }

  setOnline(online: boolean) {
    if (!this.active || this.state.online === online) return;
    this.update({ online });
    if (!online) {
      this.request?.abort();
      this.request = undefined;
      this.update({ loading: false, busyAction: undefined });
    } else if (this.state.target && !this.state.pendingUpsert && !this.state.pendingOrder) {
      void this.refresh(false);
    }
  }

  tick() {
    const active = this.active;
    const target = this.state.target;
    const now = active?.access.now();
    if (!active || !target || now === undefined || this.state.loading || this.state.busyAction) return;
    active.data = pruneLabsCache(active.data, now);
    const entry = active.data[target.examId];
    if (!entry) {
      this.update({
        proof: undefined,
        result: undefined,
        fetchedAt: undefined,
        cached: false,
        requests: [],
        requestsFetchedAt: undefined,
        pendingUpsert: undefined,
        pendingOrder: undefined,
      });
    }
  }

  async open(target: LabTarget) {
    const active = this.active;
    if (!active || !canReadLabs(active.scope.role)) return;
    if (!validPositiveId(target.examId) || (target.recordId !== undefined && !validPositiveId(target.recordId))) {
      this.leave();
      this.update({ target, issue: 'validation' });
      return;
    }
    this.leave();
    this.update({ target });
    await this.refresh(true);
  }

  async refresh(force = false) {
    const active = this.active;
    const target = this.state.target;
    if (!active || !target || this.state.busyAction) return;
    this.request?.abort();
    const controller = new AbortController();
    this.request = controller;
    const gen = ++this.generation;
    const current = () => this.active === active && this.request === controller &&
      this.generation === gen && !controller.signal.aborted && active.access.now() !== undefined;

    this.update({ loading: this.state.online, issue: undefined, notice: undefined });
    try {
      await active.ready;
      const now = active.access.now();
      if (!current() || now === undefined) return;
      active.data = pruneLabsCache(active.data, now);
      let entry = active.data[target.examId];

      // Guard cache against mismatched recordId or unverified patient ownership
      if (entry && target.recordId && entry.proof.recordId && entry.proof.recordId !== target.recordId) {
        entry = undefined;
      }
      if (entry && active.scope.role === 'benh_nhan' && active.scope.personId &&
          entry.proof.personId && entry.proof.personId !== active.scope.personId) {
        entry = undefined;
      }

      if (!this.state.online) {
        if (entry) {
          this.applyEntry(entry, true);
        } else {
          this.update({ loading: false, cached: false, result: undefined, fetchedAt: undefined });
        }
        return;
      }

      // Show stale cache immediately while revalidating online (only after proof check or same owner)
      const proof = await this.repo.verify(active.access, active.scope, target, controller.signal);
      if (!current()) return;
      if (entry && !sameLabProof(entry.proof, proof)) {
        await this.purgeExam(active, target.examId);
        entry = undefined;
      }
      if (entry) {
        entry = { ...entry, proof };
        active.data[target.examId] = entry;
        this.applyEntry(entry, true);
      } else {
        this.update({ proof });
      }

      const staleResult = !entry?.result || force || (now - entry.result.fetchedAt >= labsFreshness);
      let latestProof = proof;
      if (staleResult) {
        const fetched = await this.repo.getResult(active.access, active.scope, target, controller.signal, proof);
        if (!current()) return;
        latestProof = fetched.proof;
        const fetchedAt = active.access.now()!;
        entry = {
          ...(entry ?? { proof: latestProof }),
          proof: latestProof,
          result: { value: fetched.result, fetchedAt },
        };
        active.data[target.examId] = entry;
        this.applyEntry(entry, false);
        await this.persist(active);
      }

      if (this.source === 'mock' && latestProof.recordId) {
        const staleReq = !entry?.requests || force || (now - entry.requests.fetchedAt >= labsFreshness);
        if (staleReq) {
          const orders = await this.repo.listRequests(active.access, active.scope, latestProof.recordId, controller.signal);
          if (!current()) return;
          const fetchedAt = active.access.now()!;
          entry = {
            ...(entry ?? { proof: latestProof }),
            proof: latestProof,
            requests: { value: orders, fetchedAt },
          };
          active.data[target.examId] = entry;
          this.update({ requests: orders, requestsFetchedAt: fetchedAt });
          await this.persist(active);
        }
      }
    } catch (error) {
      if (!current()) return;
      await this.handleError(active, target.examId, error, false);
    } finally {
      if (current()) this.update({ loading: false });
    }
  }

  updateDraft(patch: Partial<LabDraft>) {
    const active = this.active;
    const target = this.state.target;
    if (!active || !target || !canWriteLabResults(active.scope.role)) return;
    const next: LabDraft = { ...this.state.draft, ...patch };
    // Switching ASST away from 'Duong tinh' clears asstDuongKinhMm immediately to prevent 8105
    if ('testHuyetThanhTuThan' in patch && next.testHuyetThanhTuThan !== 'Duong tinh') {
      next.asstDuongKinhMm = '';
    }
    this.update({ draft: next, fieldErrors: {}, writeIssue: undefined, notice: undefined });
    const now = active.access.now();
    if (now !== undefined && this.state.proof) {
      const entry = active.data[target.examId] ?? { proof: this.state.proof };
      active.data[target.examId] = { ...entry, draft: { value: next, savedAt: now } };
      void this.persist(active);
    }
  }

  async saveResult(): Promise<boolean> {
    const active = this.active;
    const target = this.state.target;
    const proof = this.state.proof;
    if (!active || !target || !proof || this.state.busyAction || this.state.pendingUpsert) return false;
    if (!canWriteLabResults(active.scope.role)) {
      this.update({ writeIssue: 'forbidden' });
      return false;
    }
    const recordId = proof.recordId ?? target.recordId;
    const subtype: LabSubtype | undefined = proof.subtype ?? target.subtype ?? this.state.result?.loai;
    if (!recordId || !subtype) {
      this.update({ writeIssue: 'validation' });
      return false;
    }
    const checked = validateLabDraft(subtype, this.state.draft);
    if (!checked.ok) {
      this.update({ writeIssue: 'validation', fieldErrors: checked.fieldErrors });
      return false;
    }
    if (!this.state.online) {
      this.update({ writeIssue: 'offline' });
      return false;
    }

    const payload = buildUpsertWireBody(recordId, proof.examId, subtype, this.state.draft, this.state.result);
    const before = this.state.result ?? null;
    const controller = new AbortController();
    this.request?.abort();
    this.request = controller;
    const gen = ++this.generation;
    const current = () => this.active === active && this.request === controller &&
      this.generation === gen && !controller.signal.aborted && active.access.now() !== undefined;

    this.update({ busyAction: 'upsert', writeIssue: undefined, fieldErrors: {}, notice: undefined });
    try {
      const saved = await this.repo.upsertResult(active.access, active.scope, target, payload, controller.signal, proof);
      if (!current()) return false;
      const now = active.access.now()!;
      const existing = active.data[proof.examId] ?? { proof: saved.proof };
      const updatedEntry: LabCacheEntry = {
        ...existing,
        proof: saved.proof,
        result: { value: saved.result, fetchedAt: now },
        draft: undefined,
        pendingUpsert: undefined,
      };
      active.data[proof.examId] = updatedEntry;
      this.update({
        proof: saved.proof,
        result: saved.result,
        fetchedAt: now,
        cached: false,
        draft: draftFromResult(saved.result),
        pendingUpsert: undefined,
        notice: saved.created ? 'Đã lưu kết quả cận lâm sàng lần đầu (201).' : 'Đã cập nhật kết quả cận lâm sàng (200).',
      });
      await this.persist(active);
      return true;
    } catch (error) {
      if (!current()) return false;
      const err = issueFromError(error);
      if (err.issue === 'offline-after' || err.issue === 'timeout') {
        const now = active.access.now()!;
        const pendingUpsert: PendingUpsert = { payload, before, sentAt: now };
        const existing = active.data[proof.examId] ?? { proof };
        active.data[proof.examId] = { ...existing, pendingUpsert };
        this.update({ pendingUpsert, writeIssue: 'offline-after' });
        await this.persist(active);
        return false;
      }
      await this.handleError(active, proof.examId, err, true);
      return false;
    } finally {
      if (current()) this.update({ busyAction: undefined });
    }
  }

  async reconcileUpsert(): Promise<boolean> {
    const active = this.active;
    const target = this.state.target;
    const proof = this.state.proof;
    const pending = this.state.pendingUpsert;
    if (!active || !target || !proof || !pending || this.state.busyAction) return false;
    if (!this.state.online) {
      this.update({ writeIssue: 'offline' });
      return false;
    }
    const controller = new AbortController();
    this.request?.abort();
    this.request = controller;
    const gen = ++this.generation;
    const current = () => this.active === active && this.request === controller &&
      this.generation === gen && !controller.signal.aborted && active.access.now() !== undefined;

    this.update({ busyAction: 'upsert', writeIssue: undefined, notice: undefined });
    try {
      const fetched = await this.repo.getResult(active.access, active.scope, target, controller.signal, proof);
      if (!current()) return false;
      const now = active.access.now()!;
      const confirmed = matchesUpsertPayload(fetched.result, pending.payload);
      const existing = active.data[proof.examId] ?? { proof: fetched.proof };
      active.data[proof.examId] = {
        ...existing,
        proof: fetched.proof,
        result: { value: fetched.result, fetchedAt: now },
        pendingUpsert: undefined,
        ...(confirmed ? { draft: undefined } : {}),
      };
      this.update({
        proof: fetched.proof,
        result: fetched.result,
        fetchedAt: now,
        cached: false,
        pendingUpsert: undefined,
        ...(confirmed ? { draft: draftFromResult(fetched.result) } : {}),
        notice: confirmed
          ? 'Đối soát thành công: máy chủ đã ghi nhận kết quả.'
          : 'Máy chủ chưa ghi nhận thay đổi. Bạn có thể gửi lại.',
      });
      await this.persist(active);
      return confirmed;
    } catch (error) {
      if (!current()) return false;
      await this.handleError(active, proof.examId, error, true);
      return false;
    } finally {
      if (current()) this.update({ busyAction: undefined });
    }
  }

  async createOrder(input: CreateLabRequestInput): Promise<boolean> {
    const active = this.active;
    const proof = this.state.proof;
    if (!active || !proof || this.state.busyAction || this.state.pendingOrder) return false;
    if (!canCreateLabRequests(active.scope.role, this.source)) {
      this.update({ writeIssue: this.source === 'remote' ? 'unsupported' : 'forbidden' });
      return false;
    }
    let body;
    try {
      body = validateLabRequestInput(input);
    } catch (error) {
      this.update({ writeIssue: issueFromError(error).issue });
      return false;
    }
    if (!this.state.online) {
      this.update({ writeIssue: 'offline' });
      return false;
    }

    const existingIds = this.state.requests.map((item) => item.id);
    const controller = new AbortController();
    this.request?.abort();
    this.request = controller;
    const gen = ++this.generation;
    const current = () => this.active === active && this.request === controller &&
      this.generation === gen && !controller.signal.aborted && active.access.now() !== undefined;

    this.update({ busyAction: 'order', writeIssue: undefined, notice: undefined });
    try {
      const createdOrder = await this.repo.createRequest(active.access, active.scope, input, controller.signal);
      if (!current()) return false;
      const now = active.access.now()!;
      const nextRequests = [createdOrder, ...this.state.requests];
      const existing = active.data[proof.examId] ?? { proof };
      active.data[proof.examId] = {
        ...existing,
        requests: { value: nextRequests, fetchedAt: now },
        pendingOrder: undefined,
      };
      this.update({
        requests: nextRequests,
        requestsFetchedAt: now,
        pendingOrder: undefined,
        notice: `Đã tạo chỉ định xét nghiệm #${createdOrder.id} (${createdOrder.items.length} hạng mục).`,
      });
      await this.persist(active);
      return true;
    } catch (error) {
      if (!current()) return false;
      const err = issueFromError(error);
      if (err.issue === 'offline-after' || err.issue === 'timeout') {
        const now = active.access.now()!;
        const pendingOrder: PendingOrder = { body, existingIds, sentAt: now };
        const existing = active.data[proof.examId] ?? { proof };
        active.data[proof.examId] = { ...existing, pendingOrder };
        this.update({ pendingOrder, writeIssue: 'offline-after' });
        await this.persist(active);
        return false;
      }
      await this.handleError(active, proof.examId, err, true);
      return false;
    } finally {
      if (current()) this.update({ busyAction: undefined });
    }
  }

  async reconcileOrder(): Promise<boolean> {
    const active = this.active;
    const proof = this.state.proof;
    const pending = this.state.pendingOrder;
    if (!active || !proof || !pending || this.state.busyAction) return false;
    if (!this.state.online) {
      this.update({ writeIssue: 'offline' });
      return false;
    }
    const controller = new AbortController();
    this.request?.abort();
    this.request = controller;
    const gen = ++this.generation;
    const current = () => this.active === active && this.request === controller &&
      this.generation === gen && !controller.signal.aborted && active.access.now() !== undefined;

    this.update({ busyAction: 'order', writeIssue: undefined, notice: undefined });
    try {
      const orders = await this.repo.listRequests(active.access, active.scope, pending.body.medical_record_id, controller.signal);
      if (!current()) return false;
      const now = active.access.now()!;
      const confirmed = matchesOrderRequest(orders, pending);
      const existing = active.data[proof.examId] ?? { proof };
      active.data[proof.examId] = {
        ...existing,
        requests: { value: orders, fetchedAt: now },
        pendingOrder: undefined,
      };
      this.update({
        requests: orders,
        requestsFetchedAt: now,
        pendingOrder: undefined,
        notice: confirmed
          ? 'Đối soát thành công: chỉ định đã được ghi nhận, không tạo trùng.'
          : 'Chưa thấy chỉ định trên máy chủ. Bạn có thể tạo lại.',
      });
      await this.persist(active);
      return confirmed;
    } catch (error) {
      if (!current()) return false;
      await this.handleError(active, proof.examId, error, true);
      return false;
    } finally {
      if (current()) this.update({ busyAction: undefined });
    }
  }

  private applyEntry(entry: LabCacheEntry, cached: boolean) {
    const result = entry.result?.value;
    const draft = entry.draft?.value ?? draftFromResult(result);
    this.update({
      proof: entry.proof,
      result,
      fetchedAt: entry.result?.fetchedAt,
      cached,
      requests: entry.requests?.value ?? [],
      requestsFetchedAt: entry.requests?.fetchedAt,
      draft,
      pendingUpsert: entry.pendingUpsert,
      pendingOrder: entry.pendingOrder,
    });
  }

  private async handleError(active: Active, examId: string, error: unknown, isWrite: boolean) {
    const err = issueFromError(error);
    if (err.issue === 'scope') return;
    if (err.issue === 'expired') {
      active.access.invalidate('expired');
      return;
    }
    if (err.issue === 'forbidden' || err.issue === 'missing') {
      await this.purgeExam(active, examId);
      if (this.active !== active) return;
      this.update({
        proof: undefined,
        result: undefined,
        fetchedAt: undefined,
        cached: false,
        requests: [],
        pendingUpsert: undefined,
        pendingOrder: undefined,
        ...(isWrite ? { writeIssue: err.issue } : { issue: err.issue }),
      });
      return;
    }
    this.update(isWrite ? { writeIssue: err.issue } : { issue: err.issue });
  }

  private async purgeExam(active: Active, examId: string) {
    if (examId in active.data) {
      delete active.data[examId];
      await this.persist(active);
    }
  }

  private async persist(active: Active) {
    try {
      await this.cache.save(active.key, active.scope, active.data, () => this.active === active);
    } catch {
      if (this.active === active) this.update({ writeIssue: 'storage' });
    }
  }
}
