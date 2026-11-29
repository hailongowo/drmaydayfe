import type { ProfileAccess } from '../profile/contracts.ts';
import {
  attachmentsFreshness,
  AttachmentsError,
  canUseAttachments,
  composeAttachmentDescription,
  isForbiddenF20Axis,
  isResearchAngle,
  MAX_BATCH_FILES,
  validateBatchInput,
  validAnswerId,
  validPositiveId,
} from './contracts.ts';
import type {
  AnswerImageLink,
  Attachment,
  AttachmentIssue,
  AttachmentPurpose,
  AttachmentTarget,
  BatchUploadItem,
  LocalMediaFile,
  MediaPickerPort,
  ResearchAngle,
} from './contracts.ts';
import { emptyCacheData, pruneAttachmentsCache } from './cache.ts';
import type { AttachmentsCache, AttachmentsCacheData } from './cache.ts';
import { issueFromError } from './repository.ts';
import type { AttachmentsRepository } from './repository.ts';
import type { TempMediaStore } from './tempStorage.ts';

export type UnconfirmedAction =
  | { kind: 'upload'; localId: string; fileName: string; sizeBytes: number }
  | { kind: 'delete'; attachmentId: string }
  | { kind: 'link'; answerId: string; attachmentId: string }
  | { kind: 'unlink'; answerId: string; linkId: string };

export type AttachmentsSnapshot = {
  online: boolean;
  role: string;
  target?: AttachmentTarget;
  recordId: string;
  answerId?: string;
  optionValue: string;
  attachments: Attachment[];
  answerLinks: AnswerImageLink[];
  fetchedAt?: number;
  cached: boolean;
  loading: boolean;
  busy?: 'upload' | 'delete' | 'link' | 'unlink' | 'reconcile';
  issue?: AttachmentIssue;
  issueCode?: string;
  notice?: string;
  batch: BatchUploadItem[];
  unconfirmed?: UnconfirmedAction;
};

type Active = {
  access: ProfileAccess;
  key: string;
  scope: string;
  data: AttachmentsCacheData;
  ready: Promise<void>;
  generation: number;
};

const defaultRecordId = '63';

function initialSnapshot(role = '', online = true, recordId = ''): AttachmentsSnapshot {
  return {
    online,
    role,
    recordId,
    optionValue: 'co',
    attachments: [],
    answerLinks: [],
    cached: false,
    loading: false,
    batch: [],
  };
}

export class AttachmentsFeature {
  private state: AttachmentsSnapshot = initialSnapshot();
  private active?: Active;
  private generation = 0;
  private request?: AbortController;
  private readonly listeners = new Set<() => void>();
  private readonly repo: AttachmentsRepository;
  private readonly cache: AttachmentsCache;
  private readonly tempStore: TempMediaStore;
  private readonly picker: MediaPickerPort;
  private opening = 0;
  private readonly onSelectForCaller?: (target: AttachmentTarget, attachmentId: string) => void;

  constructor(
    repo: AttachmentsRepository,
    cache: AttachmentsCache,
    tempStore: TempMediaStore,
    picker: MediaPickerPort,
    onSelectForCaller?: (target: AttachmentTarget, attachmentId: string) => void,
    mode: 'mock' | 'remote' = 'mock',
  ) {
    this.repo = repo;
    this.cache = cache;
    this.tempStore = tempStore;
    this.picker = picker;
    this.onSelectForCaller = onSelectForCaller;
    this.mode = mode;
  }

  readonly mode: 'mock' | 'remote';

  getSnapshot = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private update(patch: Partial<AttachmentsSnapshot>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  private replace(next: AttachmentsSnapshot) {
    this.state = next;
    this.listeners.forEach((listener) => listener());
  }

  private isCurrent(active: Active | undefined): active is Active {
    return Boolean(active && this.active === active && active.generation === this.generation && active.access.now() !== undefined);
  }

  activate(access: ProfileAccess, key: string, online: boolean) {
    this.stop();
    const now = access.now();
    if (now === undefined || !canUseAttachments(access.owner.role)) return;
    this.generation += 1;
    const scope = JSON.stringify(['attachments', 1, 'qa', 'mock', access.owner.accountId, access.owner.role]);
    const active: Active = {
      access,
      key,
      scope,
      data: emptyCacheData(),
      ready: Promise.resolve(),
      generation: this.generation,
    };
    this.active = active;
    active.ready = this.cache.load(key, scope, now)
      .then((data) => {
        if (this.isCurrent(active)) active.data = data;
      })
      .catch(() => undefined);
    this.replace(initialSnapshot(access.owner.role, online, this.mode === 'mock' ? defaultRecordId : ''));
  }

  stop() {
    this.generation += 1;
    this.cancel();
    this.active = undefined;
    void this.tempStore.clearAll().catch(() => undefined);
    this.replace(initialSnapshot());
  }

  leave() {
    this.opening += 1;
    this.cancel();
    this.replace(initialSnapshot(this.state.role, this.state.online, this.mode === 'mock' ? defaultRecordId : ''));
  }

  setOnline(online: boolean) {
    if (online === this.state.online) return;
    this.update({ online });
    if (!online) {
      this.cancel();
      this.update({ loading: false, busy: undefined });
    } else if (this.state.target) {
      void this.refresh(false);
    }
  }

  tick() {
    const active = this.active;
    const now = active?.access.now();
    if (!active || now === undefined || this.state.loading || this.state.busy) return;
    active.data = pruneAttachmentsCache(active.data, now);
    const cachedRecord = active.data.records[this.state.recordId];
    if (!cachedRecord && this.state.cached && !this.state.online) {
      this.update({ attachments: [], answerLinks: [], fetchedAt: undefined, cached: false });
    }
  }

  async open(target?: AttachmentTarget) {
    const active = this.active;
    if (!this.isCurrent(active)) return;
    const recordId = validPositiveId(target?.recordId) ? target.recordId : this.mode === 'mock' ? defaultRecordId : '';
    const answerId = target?.answerId && validAnswerId(target.answerId) ? target.answerId.trim() : undefined;
    const optionValue = target?.optionValue?.trim() || 'co';
    const nextTarget: AttachmentTarget = {
      ...target,
      recordId,
      ...(answerId ? { answerId } : {}),
      optionValue,
    };
    const opening = ++this.opening;
    this.cancel();
    await active.ready;
    if (!this.isCurrent(active) || opening !== this.opening) return;

    const now = active.access.now();
    if (now !== undefined) {
      active.data = pruneAttachmentsCache(active.data, now);
    }
    const cachedRecord = active.data.records[recordId]?.attachments;
    const cachedLinks = answerId ? active.data.answerImages[answerId] : undefined;

    this.replace({
      online: this.state.online,
      role: active.access.owner.role,
      target: nextTarget,
      recordId,
      answerId,
      optionValue,
      attachments: cachedRecord ? [...cachedRecord.items] : [],
      answerLinks: cachedLinks ? [...cachedLinks.items] : [],
      fetchedAt: cachedRecord?.fetchedAt,
      cached: Boolean(cachedRecord),
      loading: false,
      batch: [],
    });

    if (recordId) await this.refresh(false);
  }

  async selectRecord(recordId: string, answerId?: string, optionValue?: string) {
    if (!validPositiveId(recordId)) {
      this.update({ issue: 'validation', issueCode: '2003', notice: undefined });
      return;
    }
    await this.open({
      ...this.state.target,
      recordId,
      answerId: answerId !== undefined ? (answerId.trim() || undefined) : this.state.answerId,
      optionValue: optionValue ?? this.state.optionValue,
    });
  }

  setAnswerContext(answerId: string, optionValue = 'co') {
    const clean = answerId.trim();
    const nextAnswerId = clean || undefined;
    const cachedLinks = nextAnswerId && this.active ? this.active.data.answerImages[nextAnswerId] : undefined;
    this.update({
      answerId: nextAnswerId,
      optionValue: optionValue.trim() || 'co',
      answerLinks: cachedLinks ? [...cachedLinks.items] : [],
      issue: undefined,
      issueCode: undefined,
      notice: undefined,
    });
    if (nextAnswerId && this.state.online) {
      void this.refresh(true);
    }
  }

  async refresh(force = false) {
    const active = this.active;
    if (!this.isCurrent(active) || this.state.busy || !this.state.recordId) return;
    await active.ready;
    if (!this.isCurrent(active)) return;

    const now = active.access.now();
    if (now === undefined) return;
    active.data = pruneAttachmentsCache(active.data, now);
    const cachedRec = active.data.records[this.state.recordId]?.attachments;
    const cachedLinks = this.state.answerId ? active.data.answerImages[this.state.answerId] : undefined;

    if (!this.state.online) {
      this.update({
        loading: false,
        attachments: cachedRec ? [...cachedRec.items] : [],
        answerLinks: cachedLinks ? [...cachedLinks.items] : [],
        fetchedAt: cachedRec?.fetchedAt,
        cached: Boolean(cachedRec),
        issue: undefined,
        issueCode: undefined,
      });
      return;
    }

    if (!force && cachedRec && now - cachedRec.fetchedAt < attachmentsFreshness) {
      if (!this.state.answerId || (cachedLinks && now - cachedLinks.fetchedAt < attachmentsFreshness)) {
        this.update({
          attachments: [...cachedRec.items],
          answerLinks: cachedLinks ? [...cachedLinks.items] : [],
          fetchedAt: cachedRec.fetchedAt,
          cached: false,
          loading: false,
        });
        return;
      }
    }

    this.cancel();
    const controller = new AbortController();
    this.request = controller;
    this.update({ loading: true, issue: undefined, issueCode: undefined });

    try {
      const recordId = this.state.recordId;
      const answerId = this.state.answerId;
      const proof = await this.repo.verifyScope(active.access, recordId, controller.signal);
      const attachments = await this.repo.listAttachments(active.access, recordId, controller.signal);
      const answerLinks = answerId
        ? await this.repo.listAnswerImages(active.access, answerId, controller.signal)
        : [];
      if (!this.isCurrent(active) || controller.signal.aborted) return;

      const fetchedAt = active.access.now() ?? now;
      active.data.records[recordId] = {
        proof,
        verifiedAt: fetchedAt,
        attachments: { items: attachments, fetchedAt },
      };
      if (answerId) {
        active.data.answerImages[answerId] = { items: answerLinks, fetchedAt };
      }
      await this.persist(active);
      if (!this.isCurrent(active)) return;

      this.update({
        attachments,
        answerLinks,
        fetchedAt,
        cached: false,
        loading: false,
        issue: undefined,
        issueCode: undefined,
      });
    } catch (error) {
      if (!this.isCurrent(active) || controller.signal.aborted) return;
      await this.handleError(active, error, { invalidateRecord: this.state.recordId });
    } finally {
      if (this.request === controller) this.request = undefined;
    }
  }

  async pickFiles(mode: 'camera' | 'library', count = 1) {
    const active = this.active;
    if (!this.isCurrent(active) || this.state.busy) return false;
    let files: LocalMediaFile[];
    try {
      files = await this.picker.pick(mode, count);
    } catch (error) {
      if (this.isCurrent(active)) this.update({ issue: issueFromError(error).issue });
      return false;
    }
    return files.length > 0 && this.stageFiles(files);
  }

  async stageFiles(files: readonly LocalMediaFile[]): Promise<boolean> {
    const active = this.active;
    if (!this.isCurrent(active) || this.state.busy) return false;

    const pendingCount = this.state.batch.filter((item) => item.status !== 'uploaded').length;
    if (files.length === 0 || pendingCount + files.length > MAX_BATCH_FILES) {
      this.update({ issue: 'validation', issueCode: '2003', notice: undefined });
      return false;
    }

    const combined = [...this.state.batch.filter((item) => item.status !== 'uploaded').map((b) => b.file), ...files];
    const check = validateBatchInput(this.state.recordId, combined);
    if (!check.ok) {
      this.update({ issue: 'validation', issueCode: '2003', notice: undefined });
      return false;
    }

    const purposeHint = this.state.target?.purposeHint;
    const staged: BatchUploadItem[] = [];
    try {
      for (const file of files) {
        const normalized: LocalMediaFile = {
          ...file,
          purpose: file.purpose ?? purposeHint ?? 'Anh ton thuong',
          angle: file.angle ?? 'toan_canh',
        };
        const tempUri = await this.tempStore.saveTemp(active.scope, normalized);
        if (!this.isCurrent(active)) {
          await this.tempStore.removeTemp(tempUri).catch(() => undefined);
          return false;
        }
        staged.push({
          localId: normalized.localId,
          file: normalized.uri ? { ...normalized, uri: tempUri } : normalized,
          tempUri,
          status: 'queued',
        });
      }
    } catch {
      this.update({ issue: 'storage', notice: undefined });
      return false;
    }

    this.update({
      batch: [...this.state.batch, ...staged],
      issue: undefined,
      issueCode: undefined,
      notice: `Đã chuẩn bị ${staged.length} ảnh trong kho tạm trên máy.`,
    });
    return true;
  }

  updateStagedMetadata(
    localId: string,
    patch: { angle?: ResearchAngle; purpose?: AttachmentPurpose; description?: string },
  ) {
    if (patch.angle !== undefined && !isResearchAngle(patch.angle)) {
      this.update({ issue: 'validation', issueCode: '2003' });
      return;
    }
    if (patch.purpose !== undefined && isForbiddenF20Axis(patch.purpose)) {
      this.update({ issue: 'validation', issueCode: '2003' });
      return;
    }
    this.update({
      batch: this.state.batch.map((item) =>
        item.localId === localId && item.status !== 'uploaded'
          ? { ...item, file: { ...item.file, ...patch } }
          : item,
      ),
      issue: undefined,
      issueCode: undefined,
    });
  }

  async removeStagedFile(localId: string) {
    if (this.state.busy) return;
    const target = this.state.batch.find((item) => item.localId === localId);
    if (target?.tempUri) {
      await this.tempStore.removeTemp(target.tempUri).catch(() => undefined);
    }
    this.update({
      batch: this.state.batch.filter((item) => item.localId !== localId),
    });
  }

  async uploadBatch(retryFailedOnly = false) {
    const active = this.active;
    if (!this.isCurrent(active) || this.state.busy) return;

    const toUpload = this.state.batch.filter((item) =>
      retryFailedOnly ? (item.status === 'failed' || item.status === 'queued') : item.status === 'queued',
    );
    if (toUpload.length === 0) return;

    const check = validateBatchInput(this.state.recordId, toUpload.map((item) => item.file));
    if (!check.ok) {
      this.update({ issue: 'validation', issueCode: '2003', notice: undefined });
      return;
    }

    if (!this.state.online) {
      this.update({ issue: 'offline', notice: undefined });
      return;
    }

    this.cancel();
    const controller = new AbortController();
    this.request = controller;
    this.update({ busy: 'upload', issue: undefined, issueCode: undefined, notice: undefined });

    let succeeded = 0;
    let failed = 0;
    let lastError: AttachmentsError | undefined;
    let stoppedEarly = false;

    try {
      for (const item of toUpload) {
        if (!this.isCurrent(active) || controller.signal.aborted) return;
        this.patchBatchItem(item.localId, { status: 'uploading', issue: undefined, code: undefined });

        try {
          const uploaded = await this.repo.uploadAttachment(
            active.access,
            {
              recordId: this.state.recordId,
              file: item.file,
              phanLoaiMucDich: item.file.purpose,
              moTaTep: composeAttachmentDescription(item.file.angle, item.file.description),
            },
            controller.signal,
          );
          if (!this.isCurrent(active) || controller.signal.aborted) return;

          if (item.tempUri) {
            await this.tempStore.removeTemp(item.tempUri).catch(() => undefined);
          }

          succeeded += 1;
          this.patchBatchItem(item.localId, {
            status: 'uploaded',
            attachmentId: uploaded.attachmentId,
            tempUri: undefined,
            issue: undefined,
            code: undefined,
          });

          const nextAttachments = [
            uploaded,
            ...this.state.attachments.filter((a) => a.attachmentId !== uploaded.attachmentId),
          ];
          const fetchedAt = active.access.now() ?? Date.now();
          const existingRecord = active.data.records[this.state.recordId];
          active.data.records[this.state.recordId] = {
            proof: existingRecord?.proof ?? { recordId: this.state.recordId, patientId: '' },
            verifiedAt: existingRecord?.verifiedAt ?? fetchedAt,
            attachments: { items: nextAttachments, fetchedAt },
          };
          this.update({ attachments: nextAttachments, fetchedAt, cached: false });
          await this.persist(active);
        } catch (error) {
          if (!this.isCurrent(active) || controller.signal.aborted) return;
          const mapped = issueFromError(error);
          lastError = mapped;

          if (mapped.issue === 'expired') {
            active.access.invalidate('expired');
            return;
          }
          if (mapped.issue === 'offline-after') {
            this.patchBatchItem(item.localId, { status: 'uncertain', issue: 'offline-after', code: mapped.code });
            this.update({
              unconfirmed: {
                kind: 'upload',
                localId: item.localId,
                fileName: item.file.fileName,
                sizeBytes: item.file.sizeBytes,
              },
              issue: 'offline-after',
              issueCode: mapped.code,
            });
            stoppedEarly = true;
            break;
          }
          if (mapped.issue === 'offline') {
            failed += 1;
            this.patchBatchItem(item.localId, { status: 'failed', issue: 'offline', code: mapped.code });
            this.update({ issue: 'offline', issueCode: mapped.code });
            stoppedEarly = true;
            break;
          }
          if (mapped.issue === 'forbidden' || mapped.issue === 'missing') {
            delete active.data.records[this.state.recordId];
            await this.persist(active);
            this.patchBatchItem(item.localId, { status: 'failed', issue: mapped.issue, code: mapped.code });
            this.update({ issue: mapped.issue, issueCode: mapped.code });
            stoppedEarly = true;
            break;
          }

          failed += 1;
          this.patchBatchItem(item.localId, { status: 'failed', issue: mapped.issue, code: mapped.code });
        }
      }

      if (!this.isCurrent(active)) return;
      if (!stoppedEarly) {
        if (failed > 0) {
          this.update({
            issue: lastError?.issue ?? 'server',
            issueCode: lastError?.code,
            notice: succeeded > 0
              ? `Đã tải xong ${succeeded} ảnh, ${failed} ảnh lỗi. Bấm "Tải lại tệp lỗi" để gửi riêng phần chưa xong.`
              : undefined,
          });
        } else if (succeeded > 0) {
          this.update({
            issue: undefined,
            issueCode: undefined,
            notice: `Đã tải lên thành công ${succeeded} ảnh và xóa ảnh tạm.`,
          });
        }
      }
    } finally {
      if (this.request === controller) this.request = undefined;
      if (this.isCurrent(active)) this.update({ busy: undefined });
    }
  }

  async linkAttachment(attachmentId: string, answerId = this.state.answerId, optionValue = this.state.optionValue) {
    const active = this.active;
    if (!this.isCurrent(active) || this.state.busy) return;
    if (!answerId || !validAnswerId(answerId) || !validPositiveId(attachmentId) || !optionValue.trim()) {
      this.update({ issue: 'validation', issueCode: '2001' });
      return;
    }
    if (!this.state.online) {
      this.update({ issue: 'offline' });
      return;
    }

    this.cancel();
    const controller = new AbortController();
    this.request = controller;
    this.update({ busy: 'link', issue: undefined, issueCode: undefined, notice: undefined });

    try {
      const link = await this.repo.linkAnswerImage(
        active.access,
        { answerId: answerId.trim(), attachmentId, optionValue: optionValue.trim() },
        controller.signal,
      );
      if (!this.isCurrent(active) || controller.signal.aborted) return;

      const nextLinks = [
        link,
        ...this.state.answerLinks.filter((item) => item.id !== link.id),
      ];
      const fetchedAt = active.access.now() ?? Date.now();
      active.data.answerImages[answerId.trim()] = { items: nextLinks, fetchedAt };
      await this.persist(active);
      if (!this.isCurrent(active)) return;

      this.update({
        answerId: answerId.trim(),
        answerLinks: nextLinks,
        busy: undefined,
        notice: `Đã gắn ảnh #${attachmentId} vào câu trả lời ${answerId.trim()}.`,
      });
      if (this.state.target && this.onSelectForCaller) {
        this.onSelectForCaller(this.state.target, attachmentId);
      }
    } catch (error) {
      if (!this.isCurrent(active) || controller.signal.aborted) return;
      const mapped = issueFromError(error);
      if (mapped.issue === 'offline-after') {
        this.update({
          busy: undefined,
          issue: 'offline-after',
          unconfirmed: { kind: 'link', answerId: answerId.trim(), attachmentId },
        });
        return;
      }
      await this.handleError(active, error);
    } finally {
      if (this.request === controller) this.request = undefined;
    }
  }

  async unlinkAnswerImage(linkId: string) {
    const active = this.active;
    if (!this.isCurrent(active) || this.state.busy) return;
    if (!this.state.online) {
      this.update({ issue: 'offline' });
      return;
    }

    this.cancel();
    const controller = new AbortController();
    this.request = controller;
    this.update({ busy: 'unlink', issue: undefined, issueCode: undefined, notice: undefined });

    try {
      await this.repo.unlinkAnswerImage(active.access, linkId, controller.signal);
      if (!this.isCurrent(active) || controller.signal.aborted) return;

      const nextLinks = this.state.answerLinks.filter((item) => item.id !== linkId);
      const fetchedAt = active.access.now() ?? Date.now();
      if (this.state.answerId) {
        active.data.answerImages[this.state.answerId] = { items: nextLinks, fetchedAt };
        await this.persist(active);
      }
      if (!this.isCurrent(active)) return;

      // Underlying attachment remains intact in this.state.attachments.
      this.update({
        answerLinks: nextLinks,
        busy: undefined,
        notice: 'Đã gỡ liên kết ảnh khỏi câu trả lời (tệp gốc vẫn được giữ nguyên).',
      });
    } catch (error) {
      if (!this.isCurrent(active) || controller.signal.aborted) return;
      const mapped = issueFromError(error);
      if (mapped.issue === 'offline-after' && this.state.answerId) {
        this.update({
          busy: undefined,
          issue: 'offline-after',
          unconfirmed: { kind: 'unlink', answerId: this.state.answerId, linkId },
        });
        return;
      }
      await this.handleError(active, error);
    } finally {
      if (this.request === controller) this.request = undefined;
    }
  }

  async deleteAttachment(attachmentId: string) {
    const active = this.active;
    if (!this.isCurrent(active) || this.state.busy) return;
    if (!this.state.online) {
      this.update({ issue: 'offline' });
      return;
    }

    this.cancel();
    const controller = new AbortController();
    this.request = controller;
    this.update({ busy: 'delete', issue: undefined, issueCode: undefined, notice: undefined });

    try {
      await this.repo.deleteAttachment(active.access, attachmentId, controller.signal);
      if (!this.isCurrent(active) || controller.signal.aborted) return;

      const nextAttachments = this.state.attachments.filter((item) => item.attachmentId !== attachmentId);
      const fetchedAt = active.access.now() ?? Date.now();
      const existingRecord = active.data.records[this.state.recordId];
      if (existingRecord) {
        active.data.records[this.state.recordId] = {
          ...existingRecord,
          attachments: { items: nextAttachments, fetchedAt },
        };
        await this.persist(active);
      }
      if (!this.isCurrent(active)) return;

      this.update({
        attachments: nextAttachments,
        busy: undefined,
        notice: `Đã xóa tệp gốc #${attachmentId}.`,
      });
    } catch (error) {
      if (!this.isCurrent(active) || controller.signal.aborted) return;
      const mapped = issueFromError(error);
      if (mapped.issue === 'offline-after') {
        this.update({
          busy: undefined,
          issue: 'offline-after',
          unconfirmed: { kind: 'delete', attachmentId },
        });
        return;
      }
      await this.handleError(active, error);
    } finally {
      if (this.request === controller) this.request = undefined;
    }
  }

  async reconcile() {
    const active = this.active;
    const pending = this.state.unconfirmed;
    if (!this.isCurrent(active) || !pending || this.state.busy) return;
    if (!this.state.online) {
      this.update({ issue: 'offline' });
      return;
    }

    this.cancel();
    const controller = new AbortController();
    this.request = controller;
    this.update({ busy: 'reconcile', issue: undefined, issueCode: undefined });

    try {
      const recordId = this.state.recordId;
      const attachments = await this.repo.listAttachments(active.access, recordId, controller.signal);
      const answerId = this.state.answerId;
      const answerLinks = answerId
        ? await this.repo.listAnswerImages(active.access, answerId, controller.signal)
        : this.state.answerLinks;
      if (!this.isCurrent(active) || controller.signal.aborted) return;

      let notice = 'Đã đối soát dữ liệu với máy chủ.';
      let batch = this.state.batch;

      if (pending.kind === 'upload') {
        const matched = attachments.find(
          (item) => item.tenTepGoc === pending.fileName && item.dungLuongByte === pending.sizeBytes,
        );
        const batchItem = batch.find((b) => b.localId === pending.localId);
        if (matched) {
          if (batchItem?.tempUri) {
            await this.tempStore.removeTemp(batchItem.tempUri).catch(() => undefined);
          }
          batch = batch.map((b) =>
            b.localId === pending.localId
              ? { ...b, status: 'uploaded', attachmentId: matched.attachmentId, tempUri: undefined, issue: undefined }
              : b,
          );
          notice = `Đối soát xác nhận ảnh #${matched.attachmentId} đã được lưu trên máy chủ.`;
        } else {
          batch = batch.map((b) =>
            b.localId === pending.localId
              ? { ...b, status: 'failed', issue: 'offline' }
              : b,
          );
          notice = 'Chưa thấy ảnh trên máy chủ. Bạn có thể bấm "Tải lại tệp lỗi".';
        }
      } else if (pending.kind === 'delete') {
        const stillThere = attachments.some((item) => item.attachmentId === pending.attachmentId);
        notice = stillThere
          ? `Tệp #${pending.attachmentId} vẫn còn trên máy chủ.`
          : `Đối soát xác nhận tệp #${pending.attachmentId} đã được xóa.`;
      } else if (pending.kind === 'link') {
        const linked = answerLinks.some(
          (l) => l.answerId === pending.answerId && l.attachmentId === pending.attachmentId,
        );
        notice = linked
          ? `Đối soát xác nhận ảnh #${pending.attachmentId} đã được gắn.`
          : 'Chưa thấy liên kết trên máy chủ. Bạn có thể thử gắn lại.';
      } else if (pending.kind === 'unlink') {
        const stillLinked = answerLinks.some((l) => l.id === pending.linkId);
        notice = stillLinked
          ? 'Liên kết ảnh vẫn còn trên máy chủ.'
          : 'Đối soát xác nhận đã gỡ liên kết ảnh.';
      }

      const fetchedAt = active.access.now() ?? Date.now();
      const existingRecord = active.data.records[recordId];
      active.data.records[recordId] = {
        proof: existingRecord?.proof ?? { recordId, patientId: '' },
        verifiedAt: existingRecord?.verifiedAt ?? fetchedAt,
        attachments: { items: attachments, fetchedAt },
      };
      if (answerId) {
        active.data.answerImages[answerId] = { items: answerLinks, fetchedAt };
      }
      await this.persist(active);
      if (!this.isCurrent(active)) return;

      this.update({
        attachments,
        answerLinks,
        fetchedAt,
        cached: false,
        batch,
        unconfirmed: undefined,
        busy: undefined,
        issue: undefined,
        issueCode: undefined,
        notice,
      });
    } catch (error) {
      if (!this.isCurrent(active) || controller.signal.aborted) return;
      await this.handleError(active, error);
    } finally {
      if (this.request === controller) this.request = undefined;
    }
  }

  selectForCaller(attachmentId: string) {
    if (this.state.target && this.onSelectForCaller) {
      this.onSelectForCaller(this.state.target, attachmentId);
      this.update({ notice: `Đã chọn ảnh #${attachmentId} cho biểu mẫu/tái khám.` });
    }
  }

  private patchBatchItem(localId: string, patch: Partial<BatchUploadItem>) {
    this.update({
      batch: this.state.batch.map((item) => (item.localId === localId ? { ...item, ...patch } : item)),
    });
  }

  private async persist(active: Active) {
    if (!this.isCurrent(active)) return;
    await this.cache.save(active.key, active.scope, active.data).catch(() => undefined);
  }

  private async handleError(
    active: Active,
    error: unknown,
    options: { invalidateRecord?: string } = {},
  ) {
    const mapped = issueFromError(error);
    if (mapped.issue === 'scope') return;
    if (mapped.issue === 'expired') {
      active.access.invalidate('expired');
      return;
    }
    if ((mapped.issue === 'forbidden' || mapped.issue === 'missing') && options.invalidateRecord) {
      delete active.data.records[options.invalidateRecord];
      await this.persist(active);
      this.update({
        attachments: [],
        answerLinks: [],
        fetchedAt: undefined,
        cached: false,
        loading: false,
        busy: undefined,
        issue: mapped.issue,
        issueCode: mapped.code,
      });
      return;
    }
    this.update({
      loading: false,
      busy: undefined,
      issue: mapped.issue,
      issueCode: mapped.code,
    });
  }

  private cancel() {
    this.request?.abort();
    this.request = undefined;
  }
}
