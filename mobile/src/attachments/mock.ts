import type { Reply } from '../auth/contracts.ts';
import type { ProfileAccess } from '../profile/contracts.ts';
import {
  AttachmentsError,
  canUseAttachments,
  MAX_FILE_BYTES,
  validAnswerId,
  validPositiveId,
} from './contracts.ts';
import type { AttachmentsOperation, AttachmentsSource, AttachmentsVerifier } from './contracts.ts';
import { initialAnswerImages, initialAttachments } from './fixtures.ts';
import type { StoredAnswerImage, StoredAttachment } from './fixtures.ts';

const ok = (data: unknown = {}): Reply => ({
  status: 200,
  body: { code: '1000', message: 'Thành công', data },
});
const created = (data: unknown): Reply => ({
  status: 201,
  body: { code: '1001', message: 'Tạo thành công', data },
});
const fail = (status: number, code: string, message: string): Reply => ({
  status,
  body: { code, message },
});

const scenarioFailures: Record<string, Reply> = {
  'bad-request': fail(400, '2003', 'Chọn tệp hợp lệ và đúng bệnh án.'),
  unauthorized: fail(401, '3002', 'Phiên hết hạn'),
  forbidden: fail(403, '3106', 'Không có quyền'),
  'not-found': fail(404, '4001', 'Không tìm thấy hồ sơ bệnh án'),
  'file-required': fail(400, '6001', 'Image file is required'),
  'file-too-large': fail(413, '6003', 'File size exceeds limit'),
  'attachment-not-found': fail(404, '6005', 'Attachment not found'),
  'in-use': fail(409, '6007', 'Attachment is in use'),
  'server-error': fail(500, '9999', 'Lỗi hệ thống nội bộ'),
  malformed: { status: 200, body: { code: '1000', message: 'Thành công', data: 'bad-payload' } },
};

function defaultWait(signal: AbortSignal, ms: number): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) { reject(new AttachmentsError('scope')); return; }
    const stop = () => { clearTimeout(timer); reject(new AttachmentsError('scope')); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', stop); resolve(); }, ms);
    signal.addEventListener('abort', stop, { once: true });
  });
}

function toWireAttachment(item: StoredAttachment) {
  return {
    attachment_id: item.attachment_id,
    record_id: item.record_id,
    ten_tep_goc: item.ten_tep_goc,
    duong_dan_url: item.duong_dan_url,
    dinh_dang_tep: item.dinh_dang_tep,
    loai_phuong_tien: item.loai_phuong_tien,
    dung_luong_byte: item.dung_luong_byte,
    ...(item.phan_loai_muc_dich ? { phan_loai_muc_dich: item.phan_loai_muc_dich } : {}),
    ...(item.mo_ta_tep ? { mo_ta_tep: item.mo_ta_tep } : {}),
    thoi_diem_tao: item.thoi_diem_tao,
  };
}

export class MockAttachmentsSource implements AttachmentsSource {
  private readonly attachments = new Map<string, StoredAttachment>();
  private readonly answerImages = new Map<string, StoredAnswerImage>();
  private readonly verify: AttachmentsVerifier;
  private scenario: string;
  private readonly wait: (signal: AbortSignal, ms: number) => Promise<void>;
  private readonly now: () => number;
  private nextAttachmentId = 100;
  private nextLinkId = 10;
  private uploadCount = 0;
  private partialFailedOnce = false;
  private offlineAfterTwoOnce = false;

  constructor(
    verify: AttachmentsVerifier,
    scenario = 'happy',
    wait = defaultWait,
    now = Date.now,
  ) {
    this.verify = verify;
    this.scenario = scenario;
    this.wait = wait;
    this.now = now;
    for (const item of initialAttachments()) this.attachments.set(item.attachment_id, { ...item });
    for (const link of initialAnswerImages()) this.answerImages.set(link.id, { ...link });
  }

  setScenario(scenario: string) {
    this.scenario = scenario;
    this.uploadCount = 0;
    this.partialFailedOnce = false;
    this.offlineAfterTwoOnce = false;
  }

  getStoredAttachment(id: string): { attachmentId: string; recordId: string; duongDanUrl: string } | undefined {
    const item = this.attachments.get(id);
    if (!item) return undefined;
    return {
      attachmentId: item.attachment_id,
      recordId: item.record_id,
      duongDanUrl: item.duong_dan_url,
    };
  }

  async request(access: ProfileAccess, operation: AttachmentsOperation, signal: AbortSignal): Promise<Reply> {
    if (!canUseAttachments(access.owner.role)) {
      return fail(403, '3106', 'Không có quyền');
    }
    if (this.scenario === 'offline-before') {
      throw new AttachmentsError('offline');
    }

    await this.wait(signal, this.scenario === 'slow' ? 2_000 : 250);
    if (signal.aborted) throw new AttachmentsError('scope');

    const isMutation = operation.kind === 'upload' || operation.kind === 'deleteAttachment'
      || operation.kind === 'linkAnswer' || operation.kind === 'unlinkAnswer';

    if (Object.hasOwn(scenarioFailures, this.scenario)) {
      // Allow read-only scenarios to fail on reads too; error-code scenarios like 6001/6003/6007 apply on matching ops.
      const mutationOnly = this.scenario === 'file-required' || this.scenario === 'file-too-large'
        || this.scenario === 'in-use';
      if (!mutationOnly || isMutation) {
        return scenarioFailures[this.scenario];
      }
    }

    if (this.scenario === 'empty' && (operation.kind === 'list' || operation.kind === 'listAnswerImages')) {
      if (operation.kind === 'list') await this.verifyRecord(access, operation.recordId, signal);
      return ok([]);
    }

    let reply: Reply;
    switch (operation.kind) {
      case 'upload':
        reply = await this.handleUpload(access, operation, signal);
        break;
      case 'list':
        reply = await this.handleList(access, operation.recordId, signal);
        break;
      case 'deleteAttachment':
        reply = await this.handleDeleteAttachment(access, operation.id, signal);
        break;
      case 'linkAnswer':
        reply = await this.handleLinkAnswer(access, operation, signal);
        break;
      case 'listAnswerImages':
        reply = await this.handleListAnswerImages(access, operation.answerId, signal);
        break;
      case 'unlinkAnswer':
        reply = await this.handleUnlinkAnswer(access, operation.id, signal);
        break;
    }

    if (isMutation && this.scenario === 'offline-after' && reply.status >= 200 && reply.status < 300) {
      throw new AttachmentsError('offline-after');
    }
    return reply;
  }

  private async verifyRecord(access: ProfileAccess, recordId: string, signal: AbortSignal) {
    if (!validPositiveId(recordId)) {
      return fail(400, '2001', 'Thiếu tham số bắt buộc');
    }
    try {
      await this.verify(access, recordId, signal);
      return undefined;
    } catch (error) {
      if (error instanceof AttachmentsError) {
        if (error.issue === 'forbidden') return fail(403, error.code ?? '3106', 'Không có quyền');
        if (error.issue === 'missing') return fail(404, error.code ?? '4001', 'Không tìm thấy hồ sơ bệnh án');
        if (error.issue === 'expired') return fail(401, error.code ?? '3002', 'Phiên hết hạn');
        throw error;
      }
      return fail(500, '9999', 'Lỗi hệ thống nội bộ');
    }
  }

  private async handleUpload(
    access: ProfileAccess,
    operation: Extract<AttachmentsOperation, { kind: 'upload' }>,
    signal: AbortSignal,
  ): Promise<Reply> {
    if (!operation.recordId?.trim()) return fail(400, '2001', 'Thiếu record_id');
    const denied = await this.verifyRecord(access, operation.recordId, signal);
    if (denied) return denied;

    if (!operation.file || !operation.file.readable || !operation.file.fileName.trim() || operation.file.sizeBytes <= 0) {
      return fail(400, '6001', 'Image file is required');
    }
    if (operation.file.sizeBytes > MAX_FILE_BYTES) {
      return fail(413, '6003', 'File size exceeds limit');
    }

    this.uploadCount += 1;
    // Simulate 1 failing file in a 3-file batch (2nd file fails once, succeeds on retry).
    if (this.scenario === 'partial-fail' && !this.partialFailedOnce && this.uploadCount === 2) {
      this.partialFailedOnce = true;
      return fail(500, '9999', 'Tải tệp thất bại tạm thời');
    }
    // Simulate network loss right after the 2nd file succeeded (3rd file fails before write).
    if (this.scenario === 'offline-after-2' && !this.offlineAfterTwoOnce && this.uploadCount === 3) {
      this.offlineAfterTwoOnce = true;
      throw new AttachmentsError('offline');
    }

    const id = String(++this.nextAttachmentId);
    const createdItem: StoredAttachment = {
      attachment_id: id,
      record_id: operation.recordId,
      ten_tep_goc: operation.file.fileName.trim(),
      duong_dan_url: `https://example.invalid/records/${operation.recordId}/${id}-${encodeURIComponent(operation.file.fileName.trim())}`,
      dinh_dang_tep: operation.file.mimeType || 'image/jpeg',
      loai_phuong_tien: 'IMAGE',
      dung_luong_byte: Math.floor(operation.file.sizeBytes),
      ...(operation.phanLoaiMucDich ? { phan_loai_muc_dich: operation.phanLoaiMucDich } : {}),
      ...(operation.moTaTep ? { mo_ta_tep: operation.moTaTep } : {}),
      thoi_diem_tao: new Date(this.now()).toISOString(),
    };
    this.attachments.set(id, createdItem);
    return created(toWireAttachment(createdItem));
  }

  private async handleList(access: ProfileAccess, recordId: string, signal: AbortSignal): Promise<Reply> {
    const denied = await this.verifyRecord(access, recordId, signal);
    if (denied) return denied;
    const rows = [...this.attachments.values()]
      .filter((item) => item.record_id === recordId)
      .map(toWireAttachment);
    return ok(rows);
  }

  private async handleDeleteAttachment(access: ProfileAccess, id: string, signal: AbortSignal): Promise<Reply> {
    if (!validPositiveId(id)) return fail(404, '6005', 'Attachment not found');
    const existing = this.attachments.get(id);
    if (!existing) return fail(404, '6005', 'Attachment not found');
    const denied = await this.verifyRecord(access, existing.record_id, signal);
    if (denied) return denied;

    const linkedToAnswer = [...this.answerImages.values()].some((link) => link.attachment_id === id);
    if (existing.referencedByLesionPhoto || linkedToAnswer) {
      return fail(409, '6007', 'Attachment is in use');
    }
    this.attachments.delete(id);
    return ok({});
  }

  private async handleLinkAnswer(
    access: ProfileAccess,
    operation: Extract<AttachmentsOperation, { kind: 'linkAnswer' }>,
    signal: AbortSignal,
  ): Promise<Reply> {
    if (!validAnswerId(operation.answerId) || !validPositiveId(operation.attachmentId) || !operation.optionValue.trim()) {
      return fail(400, '2001', 'Thiếu tham số bắt buộc');
    }
    const attachment = this.attachments.get(operation.attachmentId);
    if (!attachment) return fail(404, '6005', 'Attachment not found');
    const denied = await this.verifyRecord(access, attachment.record_id, signal);
    if (denied) return denied;

    const duplicate = [...this.answerImages.values()].find(
      (link) => link.answer_id === operation.answerId && link.attachment_id === operation.attachmentId,
    );
    if (duplicate) return created({ ...duplicate });

    const link: StoredAnswerImage = {
      id: String(++this.nextLinkId),
      answer_id: operation.answerId.trim(),
      attachment_id: operation.attachmentId,
      option_value: operation.optionValue.trim(),
    };
    this.answerImages.set(link.id, link);
    return created({ ...link });
  }

  private async handleListAnswerImages(access: ProfileAccess, answerId: string, signal: AbortSignal): Promise<Reply> {
    if (!validAnswerId(answerId)) return fail(400, '2001', 'Thiếu answer_id');
    const links = [...this.answerImages.values()].filter((link) => link.answer_id === answerId.trim());
    const allowed: StoredAnswerImage[] = [];
    for (const link of links) {
      const attachment = this.attachments.get(link.attachment_id);
      if (!attachment) continue;
      const denied = await this.verifyRecord(access, attachment.record_id, signal);
      if (!denied) allowed.push({ ...link });
    }
    return ok(allowed);
  }

  private async handleUnlinkAnswer(access: ProfileAccess, id: string, signal: AbortSignal): Promise<Reply> {
    if (!validPositiveId(id)) return fail(404, '2006', 'Không tìm thấy liên kết ảnh');
    const link = this.answerImages.get(id);
    if (!link) return fail(404, '2006', 'Không tìm thấy liên kết ảnh');
    const attachment = this.attachments.get(link.attachment_id);
    if (attachment) {
      const denied = await this.verifyRecord(access, attachment.record_id, signal);
      if (denied) return denied;
    }
    // Only remove the link; never delete the underlying attachment file.
    this.answerImages.delete(id);
    return ok({});
  }
}
