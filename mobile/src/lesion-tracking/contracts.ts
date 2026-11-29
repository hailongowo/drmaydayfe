import type { Reply } from '../auth/contracts.ts';
import type { ProfileAccess } from '../profile/contracts.ts';

export const LESION_VALIDATION_MESSAGE = 'Chọn đợt hoặc vị trí và kiểm tra điểm.';
export const lesionTrackingFreshness = 5 * 60 * 1000;
export const lesionTrackingRetention = 24 * 60 * 60 * 1000;

export type ProgressionMilestone = 'start' | 'peak' | 'normal';
export const progressionMilestones: readonly ProgressionMilestone[] = ['start', 'peak', 'normal'];
export const progressionMilestoneLabels: Record<ProgressionMilestone, string> = {
  start: 'Khởi phát (start)',
  peak: 'Đỉnh (peak)',
  normal: 'Hồi phục (normal)',
};

// Explicitly separated from F19 research angles (toan_canh / trung_canh / can_canh).
const f19ResearchAngles = new Set(['toan_canh', 'trung_canh', 'can_canh']);

export type DurationUnit = 'hour' | 'day';
export const durationUnits: readonly DurationUnit[] = ['hour', 'day'];
export const durationUnitLabels: Record<DurationUnit, string> = {
  hour: 'Giờ',
  day: 'Ngày',
};

export const onsetContextOptions = [
  'Tự phát',
  'Sau ăn',
  'Sau dùng thuốc',
  'Gắng sức / Nhiệt',
  'Tiếp xúc / Áp lực',
  'Khác',
] as const;

export function isOtherOnsetContext(value?: string | null): boolean {
  if (!value) return false;
  const clean = value.trim();
  return clean === 'Khác' || clean === 'Khac';
}

export type LesionTrackingOrigin =
  | 'home'
  | 'medical-records'
  | 'encounters'
  | 'attachments'
  | 'link';

export type LesionTrackingTarget = {
  hoSoManId?: string;
  episodeId?: string;
  locationId?: string;
  attachmentId?: string;
  examId?: string;
  label?: string;
  origin?: LesionTrackingOrigin;
};

export type LesionEpisode = {
  episodeId: string;
  patientId: string;
  hoSoManId: string | null;
  tenDotTonThuongDa: string;
  thoiDiemXuatHien: string | null;
  hoanCanhXuatHien: string | null;
  hoanCanhXuatHienKhac: string | null;
  tenThuocDungGanThoiDiemXuatHien: string | null;
  thoiGianDungThuocTruocKhiXuatHien: string | null;
  donViThoiGian: DurationUnit | null;
  chiTietDotTonThuong: string | null;
  thoiDiemTao: string;
};

export type LesionLocation = {
  locationId: string;
  episodeId: string;
  viTriCoThe: string;
  thoiDiemXuatHien: string | null;
  tenThuocLienQuan: string | null;
  thoiGianDungThuocTruocKhiXuatHien: string | null;
  hoanCanhXuatHien: string | null;
  hoanCanhXuatHienKhac: string | null;
  donViThoiGian: DurationUnit | null;
  thoiDiemTao: string;
};

export type LesionPhotoAttachment = {
  attachmentId: string;
  duongDanUrl: string;
};

export type LesionPhoto = {
  photoId: string;
  attachmentId: string;
  episodeId: string | null;
  locationId: string | null;
  thoiDiemChup: string;
  mocTienTrien: ProgressionMilestone | null;
  diemNguaNrs: number | null;
  diemDauNrs: number | null;
  diemBongRatNrs: number | null;
  soLuongNotSan: number | null;
  chiSoAuasCucBo: number | null;
  urlAnh: string | null;
  thoiDiemTao: string | null;
  attachment?: LesionPhotoAttachment;
};

export type LesionAnalysisStatus = 'pending' | 'processing' | 'completed' | 'failed' | null;

export type LesionPhotoAnalysis = {
  photoId: string;
  status: LesionAnalysisStatus;
  soLuongNotSan: number | null;
  chiSoAuasCucBo: number | null;
};

export type CreateEpisodeInput = {
  hoSoManId?: string;
  tenDotTonThuongDa: string;
  thoiDiemXuatHien?: string;
  hoanCanhXuatHien?: string;
  hoanCanhXuatHienKhac?: string;
  tenThuocDungGanThoiDiemXuatHien?: string;
  thoiGianDungThuocTruocKhiXuatHien?: string;
  donViThoiGian?: DurationUnit;
  chiTietDotTonThuong?: string;
};

export type UpdateEpisodeInput = {
  tenDotTonThuongDa?: string;
  thoiDiemXuatHien?: string | null;
  hoanCanhXuatHien?: string | null;
  hoanCanhXuatHienKhac?: string | null;
  tenThuocDungGanThoiDiemXuatHien?: string | null;
  thoiGianDungThuocTruocKhiXuatHien?: string | null;
  donViThoiGian?: DurationUnit | null;
  chiTietDotTonThuong?: string | null;
};

export type CreateLocationInput = {
  episodeId: string;
  viTriCoThe: string;
  thoiDiemXuatHien?: string;
  tenThuocLienQuan?: string;
  thoiGianDungThuocTruocKhiXuatHien?: string;
  hoanCanhXuatHien?: string;
  hoanCanhXuatHienKhac?: string;
  donViThoiGian?: DurationUnit;
};

export type UpdateLocationInput = {
  viTriCoThe?: string;
  thoiDiemXuatHien?: string | null;
  tenThuocLienQuan?: string | null;
  thoiGianDungThuocTruocKhiXuatHien?: string | null;
  hoanCanhXuatHien?: string | null;
  hoanCanhXuatHienKhac?: string | null;
  donViThoiGian?: DurationUnit | null;
};

export type CreatePhotoInput = {
  attachmentId: string;
  episodeId?: string;
  locationId?: string;
  thoiDiemChup: string;
  mocTienTrien?: ProgressionMilestone;
  diemNguaNrs?: number | null;
  diemDauNrs?: number | null;
  diemBongRatNrs?: number | null;
  soLuongNotSan?: number | null;
  chiSoAuasCucBo?: number | null;
  urlAnh?: string | null;
};

export type UpdatePhotoInput = {
  thoiDiemChup?: string;
  mocTienTrien?: ProgressionMilestone | null;
  diemNguaNrs?: number | null;
  diemDauNrs?: number | null;
  diemBongRatNrs?: number | null;
  soLuongNotSan?: number | null;
  chiSoAuasCucBo?: number | null;
  urlAnh?: string | null;
};

export type LesionTrackingIssue =
  | 'validation'
  | 'episode-not-found'
  | 'location-not-found'
  | 'photo-not-found'
  | 'attachment-not-found'
  | 'record-not-found'
  | 'record-not-chronic'
  | 'has-children'
  | 'missing-parent'
  | 'invalid-milestone'
  | 'score-out-of-range'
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

export class LesionTrackingError extends Error {
  readonly issue: LesionTrackingIssue;
  readonly code?: string;
  readonly status?: number;

  constructor(issue: LesionTrackingIssue, code?: string, status?: number) {
    super(issue);
    this.issue = issue;
    this.code = code;
    this.status = status;
  }
}

export type LesionRecordScope = {
  recordId: string;
  patientId: string;
  loaiBenhAn: 'CAP' | 'MAN';
  assignedDoctorId?: string;
};

export type LesionActorScope = {
  role: string;
  accountId: string;
  personId?: string;
  assignedRecordIds: string[];
  assignedPatientIds: string[];
};

export type LesionTrackingOperation =
  | { kind: 'createEpisode'; input: CreateEpisodeInput }
  | { kind: 'listEpisodes'; hoSoManId?: string }
  | { kind: 'getEpisode'; id: string }
  | { kind: 'updateEpisode'; id: string; input: UpdateEpisodeInput }
  | { kind: 'deleteEpisode'; id: string }
  | { kind: 'createLocation'; input: CreateLocationInput }
  | { kind: 'listLocations'; episodeId: string }
  | { kind: 'updateLocation'; id: string; input: UpdateLocationInput }
  | { kind: 'deleteLocation'; id: string }
  | { kind: 'createPhoto'; input: CreatePhotoInput }
  | { kind: 'listPhotos'; locationId?: string; episodeId?: string }
  | { kind: 'updatePhoto'; id: string; input: UpdatePhotoInput }
  | { kind: 'deletePhoto'; id: string }
  | { kind: 'getPhotoAnalysis'; id: string };

export interface LesionTrackingSource {
  request(access: ProfileAccess, operation: LesionTrackingOperation, signal: AbortSignal): Promise<Reply>;
}

export type LesionAttachmentLookup = (attachmentId: string) => {
  attachmentId: string;
  recordId: string;
  duongDanUrl: string;
} | undefined;

export type LesionScopeVerifier = {
  resolveActor(access: ProfileAccess, signal: AbortSignal): Promise<LesionActorScope>;
  verifyRecord(access: ProfileAccess, recordId: string, signal: AbortSignal): Promise<LesionRecordScope>;
};

export function lesionTrackingEnabled(
  authSource: 'remote' | 'mock',
  medicalRecordsMode: 'remote' | 'mock' | 'off',
  attachmentsAvailable: boolean,
  qaFlag?: string,
): boolean {
  if (authSource === 'remote') return medicalRecordsMode === 'remote' && attachmentsAvailable;
  return medicalRecordsMode === 'mock' && attachmentsAvailable && qaFlag === '1';
}

export function canViewLesionTracking(role: string): boolean {
  return role === 'benh_nhan' || role === 'bac_si' || role === 'admin';
}

export function canWriteLesionTracking(role: string): boolean {
  return role === 'benh_nhan';
}

export function validPositiveId(value: unknown): value is string {
  if (typeof value !== 'string' || !/^[1-9][0-9]*$/.test(value)) return false;
  const num = Number(value);
  return Number.isSafeInteger(num) && num > 0;
}

export function validIsoTimestamp(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && Number.isFinite(Date.parse(value));
}

export function isProgressionMilestone(value: unknown): value is ProgressionMilestone {
  return typeof value === 'string' && progressionMilestones.includes(value as ProgressionMilestone);
}

export function isForbiddenF19Angle(value: string): boolean {
  return f19ResearchAngles.has(value.trim().toLowerCase());
}

export function isDurationUnit(value: unknown): value is DurationUnit {
  return value === 'hour' || value === 'day';
}

export function isValidNrs(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 10;
}

export function isValidWhealCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

export type ValidationResult = { ok: true } | { ok: false; message: string; fields: string[] };

export function validateCreateEpisodeInput(input: CreateEpisodeInput): ValidationResult {
  const fields: string[] = [];
  if (!input.tenDotTonThuongDa || !input.tenDotTonThuongDa.trim()) {
    fields.push('tenDotTonThuongDa');
  }
  if (input.hoSoManId !== undefined && input.hoSoManId.trim() !== '' && !validPositiveId(input.hoSoManId.trim())) {
    fields.push('hoSoManId');
  }
  if (input.thoiDiemXuatHien !== undefined && input.thoiDiemXuatHien.trim() !== '' && !validIsoTimestamp(input.thoiDiemXuatHien)) {
    fields.push('thoiDiemXuatHien');
  }
  if (isOtherOnsetContext(input.hoanCanhXuatHien) && !(input.hoanCanhXuatHienKhac?.trim())) {
    fields.push('hoanCanhXuatHienKhac');
  }
  if (input.donViThoiGian !== undefined && !isDurationUnit(input.donViThoiGian)) {
    fields.push('donViThoiGian');
  }
  return fields.length === 0 ? { ok: true } : { ok: false, message: LESION_VALIDATION_MESSAGE, fields };
}

export function validateUpdateEpisodeInput(input: UpdateEpisodeInput): ValidationResult {
  const fields: string[] = [];
  if (input.tenDotTonThuongDa !== undefined && !input.tenDotTonThuongDa.trim()) {
    fields.push('tenDotTonThuongDa');
  }
  if (input.thoiDiemXuatHien !== undefined && input.thoiDiemXuatHien !== null && input.thoiDiemXuatHien.trim() !== '' && !validIsoTimestamp(input.thoiDiemXuatHien)) {
    fields.push('thoiDiemXuatHien');
  }
  if (isOtherOnsetContext(input.hoanCanhXuatHien) && !(input.hoanCanhXuatHienKhac?.trim())) {
    fields.push('hoanCanhXuatHienKhac');
  }
  if (input.donViThoiGian !== undefined && input.donViThoiGian !== null && !isDurationUnit(input.donViThoiGian)) {
    fields.push('donViThoiGian');
  }
  return fields.length === 0 ? { ok: true } : { ok: false, message: LESION_VALIDATION_MESSAGE, fields };
}

export function validateCreateLocationInput(input: CreateLocationInput): ValidationResult {
  const fields: string[] = [];
  if (!validPositiveId(input.episodeId)) {
    fields.push('episodeId');
  }
  if (!input.viTriCoThe || !input.viTriCoThe.trim()) {
    fields.push('viTriCoThe');
  }
  if (input.thoiDiemXuatHien !== undefined && input.thoiDiemXuatHien.trim() !== '' && !validIsoTimestamp(input.thoiDiemXuatHien)) {
    fields.push('thoiDiemXuatHien');
  }
  if (isOtherOnsetContext(input.hoanCanhXuatHien) && !(input.hoanCanhXuatHienKhac?.trim())) {
    fields.push('hoanCanhXuatHienKhac');
  }
  if (input.donViThoiGian !== undefined && !isDurationUnit(input.donViThoiGian)) {
    fields.push('donViThoiGian');
  }
  return fields.length === 0 ? { ok: true } : { ok: false, message: LESION_VALIDATION_MESSAGE, fields };
}

export function validateUpdateLocationInput(input: UpdateLocationInput): ValidationResult {
  const fields: string[] = [];
  if (input.viTriCoThe !== undefined && !input.viTriCoThe.trim()) {
    fields.push('viTriCoThe');
  }
  if (input.thoiDiemXuatHien !== undefined && input.thoiDiemXuatHien !== null && input.thoiDiemXuatHien.trim() !== '' && !validIsoTimestamp(input.thoiDiemXuatHien)) {
    fields.push('thoiDiemXuatHien');
  }
  if (isOtherOnsetContext(input.hoanCanhXuatHien) && !(input.hoanCanhXuatHienKhac?.trim())) {
    fields.push('hoanCanhXuatHienKhac');
  }
  if (input.donViThoiGian !== undefined && input.donViThoiGian !== null && !isDurationUnit(input.donViThoiGian)) {
    fields.push('donViThoiGian');
  }
  return fields.length === 0 ? { ok: true } : { ok: false, message: LESION_VALIDATION_MESSAGE, fields };
}

export function validateCreatePhotoInput(input: CreatePhotoInput): ValidationResult {
  const fields: string[] = [];
  if (!validPositiveId(input.attachmentId)) {
    fields.push('attachmentId');
  }
  const hasEpisode = validPositiveId(input.episodeId);
  const hasLocation = validPositiveId(input.locationId);
  if (!hasEpisode && !hasLocation) {
    fields.push('parent');
  }
  if (!validIsoTimestamp(input.thoiDiemChup)) {
    fields.push('thoiDiemChup');
  }
  if (input.mocTienTrien !== undefined && (!isProgressionMilestone(input.mocTienTrien) || isForbiddenF19Angle(input.mocTienTrien))) {
    fields.push('mocTienTrien');
  }
  if (input.diemNguaNrs !== undefined && input.diemNguaNrs !== null && !isValidNrs(input.diemNguaNrs)) {
    fields.push('diemNguaNrs');
  }
  if (input.diemDauNrs !== undefined && input.diemDauNrs !== null && !isValidNrs(input.diemDauNrs)) {
    fields.push('diemDauNrs');
  }
  if (input.diemBongRatNrs !== undefined && input.diemBongRatNrs !== null && !isValidNrs(input.diemBongRatNrs)) {
    fields.push('diemBongRatNrs');
  }
  if (input.soLuongNotSan !== undefined && input.soLuongNotSan !== null && !isValidWhealCount(input.soLuongNotSan)) {
    fields.push('soLuongNotSan');
  }
  if (input.chiSoAuasCucBo !== undefined && input.chiSoAuasCucBo !== null && (typeof input.chiSoAuasCucBo !== 'number' || !Number.isFinite(input.chiSoAuasCucBo) || input.chiSoAuasCucBo < 0)) {
    fields.push('chiSoAuasCucBo');
  }
  return fields.length === 0 ? { ok: true } : { ok: false, message: LESION_VALIDATION_MESSAGE, fields };
}

export function validateUpdatePhotoInput(input: UpdatePhotoInput): ValidationResult {
  const fields: string[] = [];
  if (input.thoiDiemChup !== undefined && !validIsoTimestamp(input.thoiDiemChup)) {
    fields.push('thoiDiemChup');
  }
  if (input.mocTienTrien !== undefined && input.mocTienTrien !== null && (!isProgressionMilestone(input.mocTienTrien) || isForbiddenF19Angle(input.mocTienTrien))) {
    fields.push('mocTienTrien');
  }
  if (input.diemNguaNrs !== undefined && input.diemNguaNrs !== null && !isValidNrs(input.diemNguaNrs)) {
    fields.push('diemNguaNrs');
  }
  if (input.diemDauNrs !== undefined && input.diemDauNrs !== null && !isValidNrs(input.diemDauNrs)) {
    fields.push('diemDauNrs');
  }
  if (input.diemBongRatNrs !== undefined && input.diemBongRatNrs !== null && !isValidNrs(input.diemBongRatNrs)) {
    fields.push('diemBongRatNrs');
  }
  if (input.soLuongNotSan !== undefined && input.soLuongNotSan !== null && !isValidWhealCount(input.soLuongNotSan)) {
    fields.push('soLuongNotSan');
  }
  if (input.chiSoAuasCucBo !== undefined && input.chiSoAuasCucBo !== null && (typeof input.chiSoAuasCucBo !== 'number' || !Number.isFinite(input.chiSoAuasCucBo) || input.chiSoAuasCucBo < 0)) {
    fields.push('chiSoAuasCucBo');
  }
  return fields.length === 0 ? { ok: true } : { ok: false, message: LESION_VALIDATION_MESSAGE, fields };
}

export type MilestoneComparison = {
  start: LesionPhoto[];
  peak: LesionPhoto[];
  normal: LesionPhoto[];
  untagged: LesionPhoto[];
  timeline: LesionPhoto[];
};

export function comparePhotosByCaptureTime(a: LesionPhoto, b: LesionPhoto): number {
  const diff = Date.parse(a.thoiDiemChup) - Date.parse(b.thoiDiemChup);
  if (diff !== 0 && Number.isFinite(diff)) return diff;
  return Number(a.photoId) - Number(b.photoId);
}

export function groupPhotosForComparison(photos: readonly LesionPhoto[]): MilestoneComparison {
  const timeline = [...photos].sort(comparePhotosByCaptureTime);
  const start: LesionPhoto[] = [];
  const peak: LesionPhoto[] = [];
  const normal: LesionPhoto[] = [];
  const untagged: LesionPhoto[] = [];
  for (const photo of timeline) {
    if (photo.mocTienTrien === 'start') start.push(photo);
    else if (photo.mocTienTrien === 'peak') peak.push(photo);
    else if (photo.mocTienTrien === 'normal') normal.push(photo);
    else untagged.push(photo);
  }
  return { start, peak, normal, untagged, timeline };
}

export const lesionTrackingIssueMessages: Record<LesionTrackingIssue, string> = {
  validation: LESION_VALIDATION_MESSAGE,
  'episode-not-found': 'Không tìm thấy đợt tổn thương (7001).',
  'location-not-found': 'Không tìm thấy vị trí tổn thương (7002).',
  'photo-not-found': 'Không tìm thấy ảnh tổn thương (7003).',
  'attachment-not-found': 'Không tìm thấy tệp đính kèm từ F19 (6005).',
  'record-not-found': 'Không tìm thấy hồ sơ bệnh án (4001).',
  'record-not-chronic': 'Chỉ có thể gắn đợt tổn thương với hồ sơ mạn tính MAN (2003).',
  'has-children': 'Không thể xóa vì vẫn còn vị trí hoặc ảnh con (7009).',
  'missing-parent': 'Ảnh phải gắn với ít nhất một đợt hoặc vị trí tổn thương (7008).',
  'invalid-milestone': 'Mốc tiến triển chỉ chấp nhận start, peak hoặc normal (7006).',
  'score-out-of-range': 'Điểm NRS phải nằm trong khoảng 0–10 (7007).',
  forbidden: 'Bạn không có quyền thực hiện thao tác này.',
  expired: 'Phiên đăng nhập đã hết hạn.',
  offline: 'Bạn đang ngoại tuyến. Kết nối mạng để tiếp tục.',
  'offline-after': 'Mất kết nối sau khi gửi. Hãy đối soát trước khi thử lại.',
  uncertain: 'Trạng thái ghi chưa được xác nhận. Hãy đối soát với máy chủ.',
  timeout: 'Hết thời gian chờ phản hồi từ máy chủ.',
  server: 'Lỗi hệ thống nội bộ. Vui lòng thử lại.',
  data: 'Dữ liệu phản hồi không đúng định dạng.',
  unsupported: 'Nhật ký đợt tổn thương hiện chưa khả dụng trên nguồn máy chủ này.',
  storage: 'Không thể đọc hoặc ghi bộ nhớ cục bộ.',
  scope: 'Phiên làm việc đã thay đổi.',
};
