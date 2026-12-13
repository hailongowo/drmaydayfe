import type { Reply } from '../auth/contracts.ts';
import type { ProfileAccess } from '../profile/contracts.ts';

export const MAX_BATCH_FILES = 10;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const ATTACHMENT_VALIDATION_MESSAGE = 'Chọn tệp hợp lệ và đúng bệnh án.';
export const attachmentsFreshness = 5 * 60 * 1000;
export const attachmentsRetention = 24 * 60 * 60 * 1000;

export type ResearchAngle = 'toan_canh' | 'trung_canh' | 'can_canh';
export const researchAngles: readonly ResearchAngle[] = ['toan_canh', 'trung_canh', 'can_canh'];
export const researchAngleLabels: Record<ResearchAngle, string> = {
  toan_canh: 'Toàn cảnh',
  trung_canh: 'Trung cảnh',
  can_canh: 'Cận cảnh',
};

// Explicitly separated from F20 timeline axis (start / peak / normal).
const f20TimelineAxis = new Set(['start', 'peak', 'normal']);

export type AttachmentPurpose = 'Anh ton thuong' | 'Anh san phu' | 'Anh phu mach' | 'Anh tai kham';
export const attachmentPurposes: readonly AttachmentPurpose[] = [
  'Anh ton thuong',
  'Anh san phu',
  'Anh phu mach',
  'Anh tai kham',
];
export const attachmentPurposeLabels: Record<AttachmentPurpose, string> = {
  'Anh ton thuong': 'Ảnh tổn thương',
  'Anh san phu': 'Ảnh sẩn phù',
  'Anh phu mach': 'Ảnh phù mạch',
  'Anh tai kham': 'Ảnh tái khám',
};

export type AttachmentOrigin =
  | 'home'
  | 'medical-records'
  | 'encounters'
  | 'exam-findings'
  | 'patient-intake'
  | 'dynamic-forms'
  | 'lesion-tracking'
  | 'link';

export type AttachmentTarget = {
  recordId: string;
  answerId?: string;
  questionKey?: string;
  optionValue?: string;
  examId?: string;
  label?: string;
  origin?: AttachmentOrigin;
  purposeHint?: AttachmentPurpose;
};

export type Attachment = {
  attachmentId: string;
  recordId: string;
  tenTepGoc: string;
  duongDanUrl: string;
  dinhDangTep: string;
  loaiPhuongTien: string;
  dungLuongByte: number;
  phanLoaiMucDich?: string;
  moTaTep?: string;
  thoiDiemTao: string;
};

export type AnswerImageLink = {
  id: string;
  answerId: string;
  attachmentId: string;
  optionValue: string;
};

export type LocalMediaFile = {
  localId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  readable: boolean;
  uri?: string;
  contentBase64?: string;
  angle?: ResearchAngle;
  purpose?: AttachmentPurpose;
  description?: string;
};

export interface MediaPickerPort {
  pick(mode: 'camera' | 'library', count?: number): Promise<LocalMediaFile[]>;
}

export type BatchUploadStatus = 'queued' | 'uploading' | 'uploaded' | 'failed' | 'uncertain';

export type BatchUploadItem = {
  localId: string;
  file: LocalMediaFile;
  tempUri?: string;
  status: BatchUploadStatus;
  attachmentId?: string;
  issue?: AttachmentIssue;
  code?: string;
};

export type AttachmentIssue =
  | 'validation'
  | 'file-required'
  | 'media-type'
  | 'file-too-large'
  | 'attachment-not-found'
  | 'in-use'
  | 'missing'
  | 'forbidden'
  | 'expired'
  | 'offline'
  | 'offline-after'
  | 'uncertain'
  | 'timeout'
  | 'server'
  | 'data'
  | 'unsupported'
  | 'storage'
  | 'scope';

export class AttachmentsError extends Error {
  readonly issue: AttachmentIssue;
  readonly code?: string;
  readonly status?: number;

  constructor(issue: AttachmentIssue, code?: string, status?: number) {
    super(issue);
    this.issue = issue;
    this.code = code;
    this.status = status;
  }
}

export type AttachmentScopeProof = {
  recordId: string;
  patientId: string;
  personId?: string;
  assignedDoctorId?: string;
};

export type AttachmentsOperation =
  | {
      kind: 'upload';
      recordId: string;
      file: LocalMediaFile;
      phanLoaiMucDich?: string;
      moTaTep?: string;
    }
  | { kind: 'list'; recordId: string }
  | { kind: 'deleteAttachment'; id: string }
  | { kind: 'linkAnswer'; answerId: string; attachmentId: string; optionValue: string }
  | { kind: 'listAnswerImages'; answerId: string }
  | { kind: 'unlinkAnswer'; id: string };

export interface AttachmentsSource {
  request(access: ProfileAccess, operation: AttachmentsOperation, signal: AbortSignal): Promise<Reply>;
}

export type AttachmentsVerifier = (
  access: ProfileAccess,
  recordId: string,
  signal: AbortSignal,
) => Promise<AttachmentScopeProof>;

export function attachmentsEnabled(
  authSource: 'remote' | 'mock',
  medicalRecordsMode: 'remote' | 'mock' | 'off',
  qaFlag?: string,
): boolean {
  return (authSource === 'remote' && medicalRecordsMode === 'remote') ||
    (authSource === 'mock' && medicalRecordsMode === 'mock' && qaFlag === '1');
}

export function canUseAttachments(role: string): boolean {
  return role === 'benh_nhan' || role === 'bac_si' || role === 'admin';
}

export function validPositiveId(value: unknown): value is string {
  if (typeof value !== 'string' || !/^[1-9][0-9]*$/.test(value)) return false;
  const num = Number(value);
  return Number.isSafeInteger(num) && num > 0;
}

export function validAnswerId(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= 80;
}

export function isResearchAngle(value: unknown): value is ResearchAngle {
  return typeof value === 'string' && researchAngles.includes(value as ResearchAngle);
}

export function isForbiddenF20Axis(value: string): boolean {
  return f20TimelineAxis.has(value.trim().toLowerCase());
}

export function composeAttachmentDescription(angle?: ResearchAngle, description?: string): string | undefined {
  const cleanDesc = description?.trim() ?? '';
  if (angle && isResearchAngle(angle)) {
    const tag = `[Góc chụp: ${researchAngleLabels[angle]} (${angle})]`;
    return cleanDesc ? `${tag} ${cleanDesc}` : tag;
  }
  return cleanDesc || undefined;
}

export function validateBatchInput(
  recordId: string | undefined,
  files: readonly LocalMediaFile[],
): { ok: true } | { ok: false; message: string } {
  if (!validPositiveId(recordId)) {
    return { ok: false, message: ATTACHMENT_VALIDATION_MESSAGE };
  }
  if (files.length === 0 || files.length > MAX_BATCH_FILES) {
    return { ok: false, message: ATTACHMENT_VALIDATION_MESSAGE };
  }
  for (const file of files) {
    if (!file.readable || !file.fileName.trim() || !Number.isFinite(file.sizeBytes) || file.sizeBytes <= 0) {
      return { ok: false, message: ATTACHMENT_VALIDATION_MESSAGE };
    }
    if (file.angle !== undefined && !isResearchAngle(file.angle)) {
      return { ok: false, message: ATTACHMENT_VALIDATION_MESSAGE };
    }
    if (file.purpose !== undefined && isForbiddenF20Axis(file.purpose)) {
      return { ok: false, message: ATTACHMENT_VALIDATION_MESSAGE };
    }
  }
  return { ok: true };
}

export const attachmentIssueMessages: Record<AttachmentIssue, string> = {
  validation: ATTACHMENT_VALIDATION_MESSAGE,
  'file-required': 'Tệp ảnh là bắt buộc.',
  'media-type': 'Định dạng tệp không được hỗ trợ.',
  'file-too-large': 'Dung lượng tệp vượt quá giới hạn cho phép.',
  'attachment-not-found': 'Không tìm thấy tệp đính kèm.',
  'in-use': 'Không thể xóa vì tệp đang được tham chiếu.',
  missing: 'Không tìm thấy hồ sơ bệnh án hoặc tài nguyên.',
  forbidden: 'Bạn không có quyền thực hiện thao tác này.',
  expired: 'Phiên đăng nhập đã hết hạn.',
  offline: 'Bạn đang ngoại tuyến. Kết nối mạng để tiếp tục.',
  'offline-after': 'Mất kết nối sau khi gửi. Hãy đối soát trước khi thử lại.',
  uncertain: 'Trạng thái ghi chưa được xác nhận. Hãy đối soát với máy chủ.',
  timeout: 'Hết thời gian chờ phản hồi từ máy chủ.',
  server: 'Lỗi hệ thống nội bộ. Vui lòng thử lại.',
  data: 'Dữ liệu phản hồi không đúng định dạng.',
  unsupported: 'Kho ảnh hiện chưa khả dụng trên nguồn máy chủ này.',
  storage: 'Không thể đọc hoặc ghi bộ nhớ cục bộ.',
  scope: 'Phiên làm việc đã thay đổi.',
};
