import {
  buildCreateMedicineBody, buildCreatePrescriptionBody, buildUpdateMedicineBody,
  buildUpdatePrescriptionBody, buildUpsertStopBody, canManageMedicines, canReadPrescriptions,
  canWritePrescriptions, defaultTwoStopRows, draftFromPrescription, draftFromStopMedication,
  emptyItemDraft, emptyMedicineDraft, emptyPrescriptionDraft, emptyStopDraft,
  emptyStopInstructionDraft, medicineGroupPlanCodes, medicinesFreshness, prescriptionsFreshness,
  validateMedicineDraft, validatePrescriptionDraft, validateStopDraft, validPositiveId,
} from './contracts.ts';
import type {
  Medicine, MedicineDraft, MedicineGroup, Prescription, PrescriptionDraft, PrescriptionIssue,
  PrescriptionItemDraft, PrescriptionProof, PrescriptionsAccess, PrescriptionsScope,
  PrescriptionTarget, StopDraft, StopInstructionDraft, StopMedication,
} from './contracts.ts';
import { prunePrescriptionsCache, targetCacheKey } from './cache.ts';
import type {
  PendingCreate, PendingStop, PendingUpdate, PrescriptionCacheEntry, PrescriptionsCache,
  PrescriptionsCacheData,
} from './cache.ts';
import {
  issueFromError, matchesPendingCreate, matchesPendingStop, matchesPendingUpdate,
  samePrescriptionProof,
} from './repository.ts';
import type { PrescriptionsRepository } from './repository.ts';

export type BusyAction = 'create' | 'update' | 'stop' | 'reconcile' | 'med-save' | 'med-delete';

export type PrescriptionsSnapshot = {
  online: boolean;
  role: string;
  source: 'remote' | 'mock';
  target?: PrescriptionTarget;
  proof?: PrescriptionProof;
  prescriptions?: Prescription[];
  selectedId?: string;
  creatingNew?: boolean;
  stops: Partial<Record<string, StopMedication>>;
  fetchedAt?: number;
  cached: boolean;
  medicines: Medicine[];
  medicinesFetchedAt?: number;
  medicinesUnsupported: boolean;
  medicineFilter?: MedicineGroup;
  draft: PrescriptionDraft;
  stopDraft: StopDraft;
  medicineDraft: MedicineDraft;
  editingMedicineCode?: string;
  fieldErrors: Record<string, string>;
  stopFieldErrors: Record<string, string>;
  medicineFieldErrors: Record<string, string>;
  loading: boolean;
  busyAction?: BusyAction;
  issue?: PrescriptionIssue;
  writeIssue?: PrescriptionIssue;
  notice?: string;
  pendingCreate?: PendingCreate;
  pendingUpdate?: PendingUpdate;
  pendingStop?: PendingStop;
};

type Active = {
  access: PrescriptionsAccess;
  key: string;
  scope: PrescriptionsScope;
  data: PrescriptionsCacheData;
  ready: Promise<void>;
};

const initial = (source: 'remote' | 'mock', role = '', online = true): PrescriptionsSnapshot => ({
  online,
  role,
  source,
  stops: {},
  cached: false,
  medicines: [],
  medicinesUnsupported: source === 'remote',
  draft: emptyPrescriptionDraft(source === 'remote' ? 'custom' : 'catalog'),
  stopDraft: emptyStopDraft(),
  medicineDraft: emptyMedicineDraft(),
  fieldErrors: {},
  stopFieldErrors: {},
  medicineFieldErrors: {},
  loading: false,
});

export class PrescriptionsFeature {
  private state: PrescriptionsSnapshot;
  private active?: Active;
  private request?: AbortController;
  private generation = 0;
  private readonly listeners = new Set<() => void>();
  private readonly source: 'remote' | 'mock';
  private readonly environment: string;
  private readonly repo: PrescriptionsRepository;
  private readonly cache: PrescriptionsCache;

  constructor(
    source: 'remote' | 'mock',
    environment: string,
    repo: PrescriptionsRepository,
    cache: PrescriptionsCache,
  ) {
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

  private update(changes: Partial<PrescriptionsSnapshot>) {
    this.state = { ...this.state, ...changes };
    this.listeners.forEach((listener) => listener());
  }

  private replace(next: PrescriptionsSnapshot) {
    this.state = next;
    this.listeners.forEach((listener) => listener());
  }

  activate(access: PrescriptionsAccess, key: string, online: boolean) {
    this.stop();
    const now = access.now();
    if (now === undefined || !canReadPrescriptions(access.owner.role)) return;
    const scope: PrescriptionsScope = {
      accountId: access.owner.accountId,
      role: access.owner.role,
      source: this.source,
      environment: this.environment,
    };
    const active: Active = { access, key, scope, data: { entries: {} }, ready: Promise.resolve() };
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
    } else if (this.state.target && !this.hasPending()) {
      void this.refresh(false);
    }
  }

  private hasPending(): boolean {
    return Boolean(this.state.pendingCreate || this.state.pendingUpdate || this.state.pendingStop);
  }

  tick() {
    const active = this.active;
    const target = this.state.target;
    const now = active?.access.now();
    if (!active || !target || now === undefined || this.state.loading || this.state.busyAction) return;
    active.data = prunePrescriptionsCache(active.data, now);
    const key = targetCacheKey(target);
    const entry = active.data.entries[key];
    if (!entry) {
      this.update({
        proof: undefined,
        prescriptions: undefined,
        selectedId: undefined,
        stops: {},
        fetchedAt: undefined,
        cached: false,
        pendingCreate: undefined,
        pendingUpdate: undefined,
        pendingStop: undefined,
      });
    }
  }

  async open(target: PrescriptionTarget) {
    const active = this.active;
    if (!active || !canReadPrescriptions(active.scope.role)) return;
    if ((!target.examId && !target.recordId) ||
        (target.examId !== undefined && !validPositiveId(target.examId)) ||
        (target.recordId !== undefined && !validPositiveId(target.recordId))) {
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
    const cacheKey = targetCacheKey(target);

    try {
      await active.ready;
      const now = active.access.now();
      if (!current() || now === undefined) return;
      active.data = prunePrescriptionsCache(active.data, now);
      let entry = active.data.entries[cacheKey];

      if (entry && target.recordId && entry.proof.recordId && entry.proof.recordId !== target.recordId) {
        entry = undefined;
      }
      if (entry && active.scope.role === 'benh_nhan' && active.scope.personId &&
          entry.proof.personId && entry.proof.personId !== active.scope.personId) {
        entry = undefined;
      }

      if (!this.state.online) {
        if (entry) {
          this.applyEntry(entry, active.data.medicines, true);
        } else {
          this.update({
            loading: false,
            cached: false,
            prescriptions: undefined,
            fetchedAt: undefined,
            medicines: active.data.medicines?.value ?? [],
            medicinesFetchedAt: active.data.medicines?.fetchedAt,
          });
        }
        return;
      }

      const proof = await this.repo.verify(active.access, active.scope, target, controller.signal);
      if (!current()) return;
      if (entry && !samePrescriptionProof(entry.proof, proof)) {
        await this.purgeTarget(active, cacheKey);
        entry = undefined;
      }
      if (entry) {
        entry = { ...entry, proof };
        active.data.entries[cacheKey] = entry;
        this.applyEntry(entry, active.data.medicines, true);
      } else {
        this.update({ proof });
      }

      const staleList = !entry?.list || force || (now - entry.list.fetchedAt >= prescriptionsFreshness);
      if (staleList) {
        const fetched = await this.repo.listPrescriptions(active.access, active.scope, target, controller.signal, proof);
        if (!current()) return;
        const fetchedAt = active.access.now()!;
        entry = {
          ...(entry ?? { proof: fetched.proof }),
          proof: fetched.proof,
          list: { value: fetched.list, fetchedAt },
        };
        active.data.entries[cacheKey] = entry;
        this.applyEntry(entry, active.data.medicines, false);
        await this.persist(active);
      }

      // Load stop instructions for the active prescription(s)
      const list = entry?.list?.value ?? [];
      const selectedId = this.pickSelectedId(list, this.state.selectedId);
      if (selectedId) {
        const existingStop = entry?.stops?.[selectedId];
        const staleStop = !existingStop || force || (now - existingStop.fetchedAt >= prescriptionsFreshness);
        if (staleStop) {
          const stop = await this.repo.getStopMedication(active.access, active.scope, selectedId, controller.signal);
          if (!current()) return;
          const fetchedAt = active.access.now()!;
          entry = {
            ...entry!,
            stops: { ...(entry!.stops ?? {}), [selectedId]: { value: stop, fetchedAt } },
          };
          active.data.entries[cacheKey] = entry;
          this.applyEntry(entry, active.data.medicines, false, selectedId);
          await this.persist(active);
        }
      }

      const staleMeds = !active.data.medicines || force || (now - active.data.medicines.fetchedAt >= medicinesFreshness);
      if (staleMeds) {
        try {
          const meds = await this.repo.listMedicines(active.access, active.scope, this.state.medicineFilter, controller.signal);
          if (!current()) return;
          const fetchedAt = active.access.now()!;
          active.data.medicines = { value: meds, fetchedAt };
          this.update({ medicines: meds, medicinesFetchedAt: fetchedAt, medicinesUnsupported: false });
          await this.persist(active);
        } catch (medError) {
          if (!current()) return;
          const mapped = issueFromError(medError);
          if (mapped.issue === 'unsupported') {
            this.update({ medicines: [], medicinesUnsupported: true });
          } else {
            throw mapped;
          }
        }
      }

      if (current()) this.update({ loading: false });
    } catch (error) {
      if (!current()) return;
      const mapped = issueFromError(error);
      if (mapped.issue === 'expired') {
        this.update({ loading: false, issue: 'expired' });
        return;
      }
      if (mapped.issue === 'forbidden' || mapped.issue === 'missing') {
        await this.purgeTarget(active, cacheKey);
        this.update({
          loading: false,
          proof: undefined,
          prescriptions: undefined,
          selectedId: undefined,
          stops: {},
          fetchedAt: undefined,
          cached: false,
          issue: mapped.issue,
        });
        return;
      }
      this.update({ loading: false, issue: mapped.issue });
    }
  }

  async selectPrescription(prescriptionId: string) {
    const active = this.active;
    const target = this.state.target;
    const list = this.state.prescriptions;
    if (!active || !target || !list || this.hasPending()) return;
    const found = list.find((item) => item.prescriptionId === prescriptionId);
    if (!found) return;
    const cacheKey = targetCacheKey(target);
    const entry = active.data.entries[cacheKey];
    if (entry?.draft?.creatingNew) {
      delete entry.draft;
      void this.persist(active);
    }
    const cachedStop = entry?.stops?.[prescriptionId]?.value;
    const stopDraft = entry?.stopDrafts?.[prescriptionId]?.value
      ?? (cachedStop ? draftFromStopMedication(cachedStop) : emptyStopDraft());
    this.update({
      selectedId: prescriptionId,
      creatingNew: false,
      draft: draftFromPrescription(found),
      stopDraft,
      fieldErrors: {},
      stopFieldErrors: {},
      writeIssue: undefined,
      notice: undefined,
    });
    if (!this.state.online || cachedStop) return;
    const controller = new AbortController();
    this.request = controller;
    const gen = ++this.generation;
    const current = () => this.active === active && this.request === controller &&
      this.generation === gen && !controller.signal.aborted && active.access.now() !== undefined;
    try {
      const stop = await this.repo.getStopMedication(active.access, active.scope, prescriptionId, controller.signal);
      if (!current()) return;
      const fetchedAt = active.access.now()!;
      const nextEntry: PrescriptionCacheEntry = {
        ...(entry ?? { proof: this.state.proof! }),
        stops: { ...(entry?.stops ?? {}), [prescriptionId]: { value: stop, fetchedAt } },
      };
      active.data.entries[cacheKey] = nextEntry;
      this.update({
        stops: { ...this.state.stops, [prescriptionId]: stop },
        stopDraft: nextEntry.stopDrafts?.[prescriptionId]?.value ?? draftFromStopMedication(stop),
      });
      await this.persist(active);
    } catch (error) {
      if (!current()) return;
      this.update({ issue: issueFromError(error).issue });
    }
  }

  // ── Draft Editing (STT 161–179) ──

  beginNewPrescription() {
    if (!this.state.proof || this.state.loading || this.state.busyAction || this.hasPending() ||
        !canWritePrescriptions(this.state.role)) return;
    this.update({ creatingNew: true, notice: undefined });
    this.updateDraft(emptyPrescriptionDraft(this.state.medicinesUnsupported || this.source === 'remote' ? 'custom' : 'catalog'));
  }

  updateDraft(patch: Partial<PrescriptionDraft>) {
    const next = { ...this.state.draft, ...patch };
    this.update({ draft: next, fieldErrors: {}, writeIssue: undefined });
    this.saveDraftToCache(next);
  }

  toggleGroup(group: MedicineGroup) {
    const exists = this.state.draft.selectedGroups.includes(group);
    const selectedGroups = exists
      ? this.state.draft.selectedGroups.filter((g) => g !== group)
      : [...this.state.draft.selectedGroups, group];
    this.updateDraft({ selectedGroups });
  }

  addQuickDrug(group: MedicineGroup, name: string, maThuoc?: string) {
    const planCode = medicineGroupPlanCodes[group];
    const selectedGroups = this.state.draft.selectedGroups.includes(group)
      ? this.state.draft.selectedGroups
      : [...this.state.draft.selectedGroups, group];
    const newItem: PrescriptionItemDraft = maThuoc
      ? { mode: 'catalog', maThuoc, tenThuocBoSung: '', lieuDung: '', thoiGianDung: '', maKeHoachDieuTri: planCode }
      : { mode: 'custom', maThuoc: '', tenThuocBoSung: name, lieuDung: '', thoiGianDung: '', maKeHoachDieuTri: planCode };
    const existing = this.state.draft.items;
    const isSingleBlank = existing.length === 1 && !existing[0].maThuoc && !existing[0].tenThuocBoSung &&
      !existing[0].lieuDung && !existing[0].thoiGianDung && !existing[0].maKeHoachDieuTri;
    const items = isSingleBlank ? [newItem] : [...existing, newItem];
    this.updateDraft({ selectedGroups, items });
    return items.length - 1;
  }

  addItem(mode?: 'catalog' | 'custom') {
    const defaultMode = mode ?? (this.state.medicinesUnsupported ? 'custom' : 'catalog');
    this.updateDraft({ items: [...this.state.draft.items, emptyItemDraft(defaultMode)] });
  }

  updateItem(index: number, patch: Partial<PrescriptionItemDraft>) {
    const items = this.state.draft.items.map((item, idx) => {
      if (idx !== index) return item;
      const next = { ...item, ...patch };
      if (patch.mode === 'catalog') next.tenThuocBoSung = '';
      if (patch.mode === 'custom') next.maThuoc = '';
      return next;
    });
    this.updateDraft({ items });
  }

  removeItem(index: number) {
    const items = this.state.draft.items.filter((_, idx) => idx !== index);
    this.updateDraft({ items });
  }

  setStopEnabled(enabled: boolean) {
    const instructions = enabled
      ? (this.state.stopDraft.instructions.length > 0 ? this.state.stopDraft.instructions : defaultTwoStopRows())
      : [];
    const next: StopDraft = { ngungThuocLanSau: enabled, instructions };
    this.update({ stopDraft: next, stopFieldErrors: {}, writeIssue: undefined });
    this.saveStopDraftToCache(next);
  }

  addStopRow() {
    const next: StopDraft = {
      ngungThuocLanSau: true,
      instructions: [...this.state.stopDraft.instructions, emptyStopInstructionDraft()],
    };
    this.update({ stopDraft: next, stopFieldErrors: {}, writeIssue: undefined });
    this.saveStopDraftToCache(next);
  }

  updateStopRow(index: number, patch: Partial<StopInstructionDraft>) {
    const instructions = this.state.stopDraft.instructions.map((row, idx) => {
      if (idx !== index) return row;
      const next = { ...row, ...patch };
      // Biconditional ck_ngung_mucdich_detail: auto-clear mucDichKhacGhiRo when mucDich !== 'Khac'.
      if (patch.mucDich !== undefined && patch.mucDich !== 'Khac') {
        next.mucDichKhacGhiRo = '';
      }
      return next;
    });
    const next: StopDraft = { ngungThuocLanSau: this.state.stopDraft.ngungThuocLanSau, instructions };
    this.update({ stopDraft: next, stopFieldErrors: {}, writeIssue: undefined });
    this.saveStopDraftToCache(next);
  }

  removeStopRow(index: number) {
    const instructions = this.state.stopDraft.instructions.filter((_, idx) => idx !== index);
    const next: StopDraft = { ngungThuocLanSau: this.state.stopDraft.ngungThuocLanSau, instructions };
    this.update({ stopDraft: next, stopFieldErrors: {}, writeIssue: undefined });
    this.saveStopDraftToCache(next);
  }

  // ── Write Actions (double-submit guard + offline-after reconciliation) ──

  async createPrescription() {
    const active = this.active;
    const target = this.state.target;
    const proof = this.state.proof;
    if (!active || !target || !proof || this.state.busyAction || this.hasPending()) return;
    if (!canWritePrescriptions(active.scope.role)) {
      this.update({ writeIssue: 'forbidden' });
      return;
    }
    const validation = validatePrescriptionDraft(this.state.draft, { requireItems: true });
    if (!validation.ok) {
      this.update({ fieldErrors: validation.fieldErrors, writeIssue: 'validation', notice: validation.message });
      return;
    }
    const recordId = proof.recordId ?? target.recordId;
    const examId = proof.examId ?? target.examId;
    if (!recordId || !examId) {
      this.update({ writeIssue: 'validation', notice: 'Thiếu mã hồ sơ hoặc mã phiên khám để kê đơn.' });
      return;
    }
    if (!this.state.online) {
      this.saveDraftToCache(this.state.draft);
      this.update({ writeIssue: 'unsent', notice: 'Đang mất mạng. Đã lưu nháp cục bộ, không tự gửi đơn thuốc.' });
      return;
    }

    const body = buildCreatePrescriptionBody(recordId, examId, this.state.draft);
    const existingIds = (this.state.prescriptions ?? []).map((p) => p.prescriptionId);
    const cacheKey = targetCacheKey(target);

    const controller = new AbortController();
    this.request = controller;
    const gen = ++this.generation;
    const current = () => this.active === active && this.request === controller &&
      this.generation === gen && !controller.signal.aborted && active.access.now() !== undefined;

    this.update({ busyAction: 'create', writeIssue: undefined, fieldErrors: {}, notice: undefined });
    try {
      const created = await this.repo.createPrescription(active.access, active.scope, body, controller.signal);
      if (!current()) return;
      const fetchedAt = active.access.now()!;
      const nextList = [...(this.state.prescriptions ?? []), created];
      const entry = active.data.entries[cacheKey];
      const nextEntry: PrescriptionCacheEntry = {
        ...(entry ?? { proof }),
        proof,
        list: { value: nextList, fetchedAt },
        stops: {
          ...(entry?.stops ?? {}),
          [created.prescriptionId]: {
            value: { donThuocId: created.prescriptionId, ngungThuocLanSau: false, instructions: [] },
            fetchedAt,
          },
        },
      };
      delete nextEntry.draft;
      delete nextEntry.pendingCreate;
      active.data.entries[cacheKey] = nextEntry;
      this.update({
        busyAction: undefined,
        prescriptions: nextList,
        selectedId: created.prescriptionId,
        creatingNew: false,
        stops: {
          ...this.state.stops,
          [created.prescriptionId]: { donThuocId: created.prescriptionId, ngungThuocLanSau: false, instructions: [] },
        },
        draft: draftFromPrescription(created),
        stopDraft: emptyStopDraft(),
        fetchedAt,
        cached: false,
        pendingCreate: undefined,
        notice: 'Đã kê đơn thuốc mới.',
      });
      await this.persist(active);
    } catch (error) {
      if (!current()) return;
      const mapped = issueFromError(error);
      if (mapped.issue === 'offline-after' || mapped.issue === 'timeout') {
        const pendingCreate: PendingCreate = { body, existingIds, sentAt: active.access.now()! };
        const entry = active.data.entries[cacheKey];
        active.data.entries[cacheKey] = { ...(entry ?? { proof }), proof, pendingCreate };
        this.update({
          busyAction: undefined,
          writeIssue: 'uncertain',
          pendingCreate,
          notice: 'Chưa xác nhận đơn thuốc đã được lưu. Kiểm tra trạng thái trước khi gửi lại.',
        });
        await this.persist(active);
        return;
      }
      this.update({ busyAction: undefined, writeIssue: mapped.issue });
    }
  }

  async updatePrescription(includeItems: boolean) {
    const active = this.active;
    const target = this.state.target;
    const proof = this.state.proof;
    const prescriptionId = this.state.selectedId;
    if (!active || !target || !proof || !prescriptionId || this.state.busyAction || this.hasPending()) return;
    if (!canWritePrescriptions(active.scope.role)) {
      this.update({ writeIssue: 'forbidden' });
      return;
    }
    const validation = validatePrescriptionDraft(this.state.draft, { requireItems: includeItems });
    if (!validation.ok) {
      this.update({ fieldErrors: validation.fieldErrors, writeIssue: 'validation', notice: validation.message });
      return;
    }
    if (!this.state.online) {
      this.saveDraftToCache(this.state.draft);
      this.update({ writeIssue: 'unsent', notice: 'Đang mất mạng. Đã lưu nháp cục bộ, không tự gửi đơn thuốc.' });
      return;
    }

    const body = buildUpdatePrescriptionBody(this.state.draft, includeItems);
    const cacheKey = targetCacheKey(target);

    const controller = new AbortController();
    this.request = controller;
    const gen = ++this.generation;
    const current = () => this.active === active && this.request === controller &&
      this.generation === gen && !controller.signal.aborted && active.access.now() !== undefined;

    this.update({ busyAction: 'update', writeIssue: undefined, fieldErrors: {}, notice: undefined });
    try {
      const updated = await this.repo.updatePrescription(active.access, active.scope, prescriptionId, body, controller.signal);
      if (!current()) return;
      const fetchedAt = active.access.now()!;
      const nextList = (this.state.prescriptions ?? []).map((p) =>
        p.prescriptionId === prescriptionId ? updated : p);
      const entry = active.data.entries[cacheKey];
      const nextEntry: PrescriptionCacheEntry = {
        ...(entry ?? { proof }),
        proof,
        list: { value: nextList, fetchedAt },
      };
      delete nextEntry.draft;
      delete nextEntry.pendingUpdate;
      active.data.entries[cacheKey] = nextEntry;
      this.update({
        busyAction: undefined,
        prescriptions: nextList,
        draft: draftFromPrescription(updated),
        fetchedAt,
        cached: false,
        pendingUpdate: undefined,
        notice: includeItems ? 'Đã cập nhật toàn bộ đơn thuốc.' : 'Đã cập nhật trạng thái/ghi chú đơn (giữ nguyên danh sách thuốc).',
      });
      await this.persist(active);
    } catch (error) {
      if (!current()) return;
      const mapped = issueFromError(error);
      if (mapped.issue === 'offline-after' || mapped.issue === 'timeout') {
        const pendingUpdate: PendingUpdate = { prescriptionId, body, sentAt: active.access.now()! };
        const entry = active.data.entries[cacheKey];
        active.data.entries[cacheKey] = { ...(entry ?? { proof }), proof, pendingUpdate };
        this.update({
          busyAction: undefined,
          writeIssue: 'uncertain',
          pendingUpdate,
          notice: 'Chưa xác nhận thay đổi đơn thuốc. Kiểm tra trạng thái trước khi gửi lại.',
        });
        await this.persist(active);
        return;
      }
      this.update({ busyAction: undefined, writeIssue: mapped.issue });
    }
  }

  async saveStopInstructions() {
    const active = this.active;
    const target = this.state.target;
    const proof = this.state.proof;
    const prescriptionId = this.state.selectedId;
    if (!active || !target || !proof || !prescriptionId || this.state.busyAction || this.hasPending()) return;
    if (!canWritePrescriptions(active.scope.role)) {
      this.update({ writeIssue: 'forbidden' });
      return;
    }
    const validation = validateStopDraft(this.state.stopDraft);
    if (!validation.ok) {
      this.update({ stopFieldErrors: validation.fieldErrors, writeIssue: 'validation', notice: validation.message });
      return;
    }
    if (!this.state.online) {
      this.saveStopDraftToCache(this.state.stopDraft);
      this.update({ writeIssue: 'unsent', notice: 'Đang mất mạng. Đã lưu nháp chỉ dẫn ngừng cục bộ.' });
      return;
    }

    const body = buildUpsertStopBody(prescriptionId, this.state.stopDraft);
    const cacheKey = targetCacheKey(target);

    const controller = new AbortController();
    this.request = controller;
    const gen = ++this.generation;
    const current = () => this.active === active && this.request === controller &&
      this.generation === gen && !controller.signal.aborted && active.access.now() !== undefined;

    this.update({ busyAction: 'stop', writeIssue: undefined, stopFieldErrors: {}, notice: undefined });
    try {
      const saved = await this.repo.upsertStopMedication(active.access, active.scope, body, controller.signal);
      if (!current()) return;
      const fetchedAt = active.access.now()!;
      const nextList = (this.state.prescriptions ?? []).map((p) =>
        p.prescriptionId === prescriptionId ? { ...p, ngungThuocLanSau: saved.ngungThuocLanSau } : p);
      const entry = active.data.entries[cacheKey];
      const nextStopDrafts = { ...(entry?.stopDrafts ?? {}) };
      delete nextStopDrafts[prescriptionId];
      const nextEntry: PrescriptionCacheEntry = {
        ...(entry ?? { proof }),
        proof,
        list: { value: nextList, fetchedAt },
        stops: { ...(entry?.stops ?? {}), [prescriptionId]: { value: saved, fetchedAt } },
        stopDrafts: nextStopDrafts,
      };
      delete nextEntry.pendingStop;
      active.data.entries[cacheKey] = nextEntry;
      this.update({
        busyAction: undefined,
        prescriptions: nextList,
        stops: { ...this.state.stops, [prescriptionId]: saved },
        stopDraft: draftFromStopMedication(saved),
        fetchedAt,
        cached: false,
        pendingStop: undefined,
        notice: saved.instructions.length === 0
          ? 'Đã xóa toàn bộ chỉ dẫn ngừng thuốc (danh sách thuốc giữ nguyên).'
          : 'Đã lưu chỉ dẫn ngừng thuốc.',
      });
      await this.persist(active);
    } catch (error) {
      if (!current()) return;
      const mapped = issueFromError(error);
      if (mapped.issue === 'offline-after' || mapped.issue === 'timeout') {
        const pendingStop: PendingStop = { prescriptionId, body, sentAt: active.access.now()! };
        const entry = active.data.entries[cacheKey];
        active.data.entries[cacheKey] = { ...(entry ?? { proof }), proof, pendingStop };
        this.update({
          busyAction: undefined,
          writeIssue: 'uncertain',
          pendingStop,
          notice: 'Chưa xác nhận chỉ dẫn ngừng thuốc. Kiểm tra trạng thái trước khi gửi lại.',
        });
        await this.persist(active);
        return;
      }
      this.update({ busyAction: undefined, writeIssue: mapped.issue });
    }
  }

  /** Reconciles unconfirmed writes using GET only — never auto-replays POST/PUT. */
  async reconcilePending() {
    const active = this.active;
    const target = this.state.target;
    const proof = this.state.proof;
    if (!active || !target || !proof || this.state.busyAction || !this.hasPending()) return;
    if (!this.state.online) {
      this.update({ writeIssue: 'offline', notice: 'Cần kết nối mạng để kiểm tra trạng thái.' });
      return;
    }

    const cacheKey = targetCacheKey(target);
    const pendingCreate = this.state.pendingCreate;
    const pendingUpdate = this.state.pendingUpdate;
    const pendingStop = this.state.pendingStop;

    const controller = new AbortController();
    this.request = controller;
    const gen = ++this.generation;
    const current = () => this.active === active && this.request === controller &&
      this.generation === gen && !controller.signal.aborted && active.access.now() !== undefined;

    this.update({ busyAction: 'reconcile', writeIssue: undefined, notice: undefined });
    try {
      const fetched = await this.repo.listPrescriptions(active.access, active.scope, target, controller.signal, proof);
      if (!current()) return;
      const fetchedAt = active.access.now()!;
      const entry = active.data.entries[cacheKey];
      const nextStops = { ...(entry?.stops ?? {}) };

      let confirmed = false;
      if (pendingCreate && matchesPendingCreate(fetched.list, pendingCreate)) {
        confirmed = true;
      } else if (pendingUpdate && matchesPendingUpdate(fetched.list, pendingUpdate)) {
        confirmed = true;
      } else if (pendingStop) {
        const stop = await this.repo.getStopMedication(active.access, active.scope, pendingStop.prescriptionId, controller.signal);
        if (!current()) return;
        nextStops[pendingStop.prescriptionId] = { value: stop, fetchedAt };
        if (matchesPendingStop(stop, pendingStop)) confirmed = true;
      }

      const nextEntry: PrescriptionCacheEntry = {
        ...(entry ?? { proof: fetched.proof }),
        proof: fetched.proof,
        list: { value: fetched.list, fetchedAt },
        stops: nextStops,
      };
      delete nextEntry.pendingCreate;
      delete nextEntry.pendingUpdate;
      delete nextEntry.pendingStop;
      if (confirmed) delete nextEntry.draft;
      active.data.entries[cacheKey] = nextEntry;

      const confirmedNew = confirmed && pendingCreate
        ? fetched.list.find((item) => matchesPendingCreate([item], pendingCreate))
        : undefined;
      const selectedId = confirmedNew?.prescriptionId ?? this.pickSelectedId(fetched.list, this.state.selectedId);
      const stopsMap: Partial<Record<string, StopMedication>> = {};
      for (const [pid, timed] of Object.entries(nextStops)) {
        if (timed) stopsMap[pid] = timed.value;
      }
      const activeRx = fetched.list.find((p) => p.prescriptionId === selectedId);
      this.update({
        busyAction: undefined,
        prescriptions: fetched.list,
        selectedId,
        ...(confirmed && pendingCreate ? { creatingNew: false } : {}),
        stops: stopsMap,
        fetchedAt,
        cached: false,
        pendingCreate: undefined,
        pendingUpdate: undefined,
        pendingStop: undefined,
        ...(confirmed && activeRx ? { draft: draftFromPrescription(activeRx) } : {}),
        ...(confirmed && selectedId && stopsMap[selectedId] ? { stopDraft: draftFromStopMedication(stopsMap[selectedId]!) } : {}),
        notice: confirmed
          ? 'Máy chủ đã ghi nhận thay đổi trước đó.'
          : 'Máy chủ chưa ghi nhận thay đổi. Kiểm tra lại và tự bấm gửi lại nếu cần.',
      });
      await this.persist(active);
    } catch (error) {
      if (!current()) return;
      this.update({ busyAction: undefined, writeIssue: issueFromError(error).issue });
    }
  }

  // ── Admin Medicine Catalog ──

  async filterMedicines(group?: MedicineGroup) {
    const active = this.active;
    if (!active) return;
    this.update({ medicineFilter: group });
    if (!this.state.online || this.state.medicinesUnsupported) return;
    const controller = new AbortController();
    this.request = controller;
    const gen = ++this.generation;
    const current = () => this.active === active && this.request === controller &&
      this.generation === gen && !controller.signal.aborted && active.access.now() !== undefined;
    try {
      const meds = await this.repo.listMedicines(active.access, active.scope, group, controller.signal);
      if (!current()) return;
      this.update({ medicines: meds, medicinesFetchedAt: active.access.now() });
    } catch (error) {
      if (!current()) return;
      const mapped = issueFromError(error);
      if (mapped.issue === 'unsupported') this.update({ medicines: [], medicinesUnsupported: true });
      else this.update({ writeIssue: mapped.issue });
    }
  }

  updateMedicineDraft(patch: Partial<MedicineDraft>) {
    this.update({
      medicineDraft: { ...this.state.medicineDraft, ...patch },
      medicineFieldErrors: {},
      writeIssue: undefined,
    });
  }

  startEditMedicine(med: Medicine) {
    this.update({
      editingMedicineCode: med.maThuoc,
      medicineDraft: {
        maThuoc: med.maThuoc,
        tenThuoc: med.tenThuoc,
        hoatChat: med.hoatChat ?? '',
        nhomDieuTri: med.nhomDieuTri ?? '',
      },
      medicineFieldErrors: {},
      writeIssue: undefined,
    });
  }

  resetMedicineDraft() {
    this.update({
      editingMedicineCode: undefined,
      medicineDraft: emptyMedicineDraft(),
      medicineFieldErrors: {},
      writeIssue: undefined,
    });
  }

  async saveMedicine() {
    const active = this.active;
    if (!active || this.state.busyAction) return;
    if (!canManageMedicines(active.scope.role, this.source)) {
      this.update({ writeIssue: 'forbidden' });
      return;
    }
    const isCreate = !this.state.editingMedicineCode;
    const validation = validateMedicineDraft(this.state.medicineDraft, isCreate);
    if (!validation.ok) {
      this.update({ medicineFieldErrors: validation.fieldErrors, writeIssue: 'validation', notice: validation.message });
      return;
    }
    if (!this.state.online) {
      this.update({ writeIssue: 'unsent', notice: 'Cần kết nối mạng để cập nhật danh mục thuốc.' });
      return;
    }

    const controller = new AbortController();
    this.request = controller;
    const gen = ++this.generation;
    const current = () => this.active === active && this.request === controller &&
      this.generation === gen && !controller.signal.aborted && active.access.now() !== undefined;

    this.update({ busyAction: 'med-save', writeIssue: undefined, medicineFieldErrors: {}, notice: undefined });
    try {
      if (isCreate) {
        await this.repo.createMedicine(active.access, active.scope, buildCreateMedicineBody(this.state.medicineDraft), controller.signal);
      } else {
        await this.repo.updateMedicine(
          active.access,
          active.scope,
          this.state.editingMedicineCode!,
          buildUpdateMedicineBody(this.state.medicineDraft),
          controller.signal,
        );
      }
      if (!current()) return;
      const meds = await this.repo.listMedicines(active.access, active.scope, this.state.medicineFilter, controller.signal);
      if (!current()) return;
      const fetchedAt = active.access.now()!;
      active.data.medicines = { value: meds, fetchedAt };
      this.update({
        busyAction: undefined,
        medicines: meds,
        medicinesFetchedAt: fetchedAt,
        editingMedicineCode: undefined,
        medicineDraft: emptyMedicineDraft(),
        notice: isCreate ? 'Đã thêm thuốc vào danh mục QA.' : 'Đã cập nhật thông tin thuốc QA.',
      });
      await this.persist(active);
    } catch (error) {
      if (!current()) return;
      this.update({ busyAction: undefined, writeIssue: issueFromError(error).issue });
    }
  }

  async deleteMedicine(maThuoc: string) {
    const active = this.active;
    if (!active || this.state.busyAction) return;
    if (!canManageMedicines(active.scope.role, this.source)) {
      this.update({ writeIssue: 'forbidden' });
      return;
    }
    if (!this.state.online) {
      this.update({ writeIssue: 'unsent', notice: 'Cần kết nối mạng để xóa thuốc khỏi danh mục.' });
      return;
    }

    const controller = new AbortController();
    this.request = controller;
    const gen = ++this.generation;
    const current = () => this.active === active && this.request === controller &&
      this.generation === gen && !controller.signal.aborted && active.access.now() !== undefined;

    this.update({ busyAction: 'med-delete', writeIssue: undefined, notice: undefined });
    try {
      await this.repo.deleteMedicine(active.access, active.scope, maThuoc, controller.signal);
      if (!current()) return;
      const meds = await this.repo.listMedicines(active.access, active.scope, this.state.medicineFilter, controller.signal);
      if (!current()) return;
      const fetchedAt = active.access.now()!;
      active.data.medicines = { value: meds, fetchedAt };
      this.update({
        busyAction: undefined,
        medicines: meds,
        medicinesFetchedAt: fetchedAt,
        notice: `Đã xóa thuốc ${maThuoc} khỏi danh mục QA.`,
      });
      await this.persist(active);
    } catch (error) {
      if (!current()) return;
      this.update({ busyAction: undefined, writeIssue: issueFromError(error).issue });
    }
  }

  // ── Internal helpers ──

  private pickSelectedId(list: Prescription[], currentId?: string): string | undefined {
    if (currentId && list.some((p) => p.prescriptionId === currentId)) return currentId;
    return list[0]?.prescriptionId;
  }

  private applyEntry(
    entry: PrescriptionCacheEntry,
    medicinesTimed: PrescriptionsCacheData['medicines'],
    cached: boolean,
    explicitSelectedId?: string,
  ) {
    const list = entry.list?.value;
    const selectedId = list ? this.pickSelectedId(list, explicitSelectedId ?? this.state.selectedId) : undefined;
    const stops: Partial<Record<string, StopMedication>> = {};
    for (const [pid, timed] of Object.entries(entry.stops ?? {})) {
      if (timed) stops[pid] = timed.value;
    }
    const activeRx = list?.find((p) => p.prescriptionId === selectedId);
    const draft = entry.draft?.value
      ?? (activeRx ? draftFromPrescription(activeRx) : emptyPrescriptionDraft(this.source === 'remote' ? 'custom' : 'catalog'));
    const stopDraft = (selectedId ? entry.stopDrafts?.[selectedId]?.value : undefined)
      ?? (selectedId && stops[selectedId] ? draftFromStopMedication(stops[selectedId]!) : emptyStopDraft());
    this.update({
      proof: entry.proof,
      prescriptions: list,
      selectedId,
      creatingNew: Boolean(entry.draft?.creatingNew || entry.pendingCreate),
      stops,
      fetchedAt: entry.list?.fetchedAt,
      cached,
      medicines: medicinesTimed?.value ?? this.state.medicines,
      medicinesFetchedAt: medicinesTimed?.fetchedAt ?? this.state.medicinesFetchedAt,
      draft,
      stopDraft,
      pendingCreate: entry.pendingCreate,
      pendingUpdate: entry.pendingUpdate,
      pendingStop: entry.pendingStop,
      ...(cached ? { loading: false } : {}),
    });
  }

  private saveDraftToCache(draft: PrescriptionDraft) {
    const active = this.active;
    const target = this.state.target;
    const proof = this.state.proof;
    const now = active?.access.now();
    if (!active || !target || !proof || now === undefined) return;
    const key = targetCacheKey(target);
    const entry = active.data.entries[key];
    active.data.entries[key] = { ...(entry ?? { proof }), proof,
      draft: { value: draft, savedAt: now, creatingNew: this.state.creatingNew } };
    void this.persist(active);
  }

  private saveStopDraftToCache(stopDraft: StopDraft) {
    const active = this.active;
    const target = this.state.target;
    const proof = this.state.proof;
    const pid = this.state.selectedId;
    const now = active?.access.now();
    if (!active || !target || !proof || !pid || now === undefined) return;
    const key = targetCacheKey(target);
    const entry = active.data.entries[key];
    active.data.entries[key] = {
      ...(entry ?? { proof }),
      proof,
      stopDrafts: { ...(entry?.stopDrafts ?? {}), [pid]: { value: stopDraft, savedAt: now } },
    };
    void this.persist(active);
  }

  private async purgeTarget(active: Active, cacheKey: string) {
    delete active.data.entries[cacheKey];
    await this.persist(active);
  }

  private async persist(active: Active) {
    try {
      await this.cache.save(active.key, active.scope, active.data, () => this.active === active);
    } catch {
      if (this.active === active) this.update({ issue: 'storage' });
    }
  }
}
