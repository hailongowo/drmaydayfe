import { isObject } from '../auth/contracts.ts';
import type { Reply } from '../auth/contracts.ts';
import type { ProfileAccess } from '../profile/contracts.ts';

export type PrescriptionsSourceMode = 'remote' | 'mock' | 'off';

export type PrescriptionStatus = 'DANG_DIEU_TRI' | 'HOAN_THANH' | 'HUY';
export const prescriptionStatuses: readonly PrescriptionStatus[] = ['DANG_DIEU_TRI', 'HOAN_THANH', 'HUY'];
export const prescriptionStatusLabels: Record<PrescriptionStatus, string> = {
  DANG_DIEU_TRI: 'Đang điều trị',
  HOAN_THANH: 'Hoàn thành',
  HUY: 'Đã hủy',
};

export type StopPurpose = 'Test huyet thanh tu than' | 'Test kich thich' | 'Khac';
export const stopPurposes: readonly StopPurpose[] = [
  'Test huyet thanh tu than',
  'Test kich thich',
  'Khac',
];
export const stopPurposeLabels: Record<StopPurpose, string> = {
  'Test huyet thanh tu than': 'Test huyết thanh tự thân',
  'Test kich thich': 'Test kích thích',
  Khac: 'Khác (ghi rõ)',
};

export type MedicineGroup =
  | 'Khang histamine H1 TH2'
  | 'Sinh hoc/dich'
  | 'Uc che mien dich'
  | 'Corticosteroid toan than'
  | 'Khac';

export const medicineGroups: readonly MedicineGroup[] = [
  'Khang histamine H1 TH2',
  'Sinh hoc/dich',
  'Uc che mien dich',
  'Corticosteroid toan than',
  'Khac',
];

export const medicineGroupLabels: Record<MedicineGroup, string> = {
  'Khang histamine H1 TH2': 'Thuốc kháng histamine H1 thế hệ 2',
  'Sinh hoc/dich': 'Điều trị sinh học/điều trị đích',
  'Uc che mien dich': 'Thuốc ức chế miễn dịch',
  'Corticosteroid toan than': 'Corticosteroid toàn thân',
  Khac: 'Điều trị khác',
};

export const medicineGroupPlanCodes: Record<MedicineGroup, string> = {
  'Khang histamine H1 TH2': 'NHOM_H1',
  'Sinh hoc/dich': 'NHOM_SINH_HOC',
  'Uc che mien dich': 'NHOM_UCMD',
  'Corticosteroid toan than': 'NHOM_CORTICOID',
  Khac: 'NHOM_KHAC',
};

export const biologicPresetOptions: readonly string[] = [
  'Omalizumab',
  'Dupilumab',
  'Remibrutinib',
  'Khác (ghi rõ)',
];

export const immunosuppressantPresetOptions: readonly string[] = [
  'Cyclosporin A',
  'Khác (ghi rõ)',
];

export const validationErrorMessage = 'Kiểm tra thuốc và mục đích ngừng.';
export const prescriptionsFreshness = 5 * 60 * 1000;
export const prescriptionsRetention = 24 * 60 * 60 * 1000;
export const medicinesFreshness = 24 * 60 * 60 * 1000;
export const medicinesRetention = 7 * 24 * 60 * 60 * 1000;

export const MEDICATION_ID_MAX = 50;
export const ADDITIONAL_NAME_MAX = 255;
export const DOSAGE_MAX = 100;
export const DURATION_MAX = 100;
export const TREATMENT_PLAN_ID_MAX = 50;
export const MEDICATION_TO_STOP_MAX = 255;
export const OTHER_PURPOSE_MAX = 255;
export const MEDICINE_NAME_MAX = 255;
export const ACTIVE_INGREDIENT_MAX = 255;

export function resolvePrescriptionsSource(
  authSource: 'remote' | 'mock',
  explicit?: string,
): PrescriptionsSourceMode {
  const normalized = explicit?.trim().toLowerCase();
  if (normalized === 'off') return 'off';
  if (normalized === 'remote' || normalized === 'mock') return normalized;
  return authSource;
}

export function canReadPrescriptions(role: string): boolean {
  return role === 'bac_si' || role === 'admin' || role === 'benh_nhan';
}

export function canWritePrescriptions(role: string): boolean {
  return role === 'bac_si' || role === 'admin';
}

export function canManageMedicines(role: string, _source: 'remote' | 'mock'): boolean {
  return role === 'admin';
}

export function validPositiveId(value: unknown): value is string {
  if (typeof value !== 'string' || !/^[1-9][0-9]*$/.test(value)) return false;
  const num = Number(value);
  return Number.isSafeInteger(num) && num > 0;
}

export function normalizeId(value: unknown): string | undefined {
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value) || value <= 0) return undefined;
    return String(value);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return validPositiveId(trimmed) ? trimmed : undefined;
  }
  return undefined;
}

export function toSafeIntId(id: string): number {
  if (!validPositiveId(id)) throw new PrescriptionsError('validation', '2003');
  return Number(id);
}

/** Preserves leading zeros (e.g. "001", "00123") — never coerces to number. */
export function normalizeMedicineCode(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > MEDICATION_ID_MAX) return undefined;
  return trimmed;
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

export function isPrescriptionStatus(value: unknown): value is PrescriptionStatus {
  return typeof value === 'string' && (prescriptionStatuses as readonly string[]).includes(value);
}

export function isStopPurpose(value: unknown): value is StopPurpose {
  return typeof value === 'string' && (stopPurposes as readonly string[]).includes(value);
}

export function isMedicineGroup(value: unknown): value is MedicineGroup {
  return typeof value === 'string' && (medicineGroups as readonly string[]).includes(value);
}

export type PrescriptionIssue =
  | 'validation'
  | 'items-empty'
  | 'item-conflict'
  | 'med-not-found'
  | 'stop-purpose-invalid'
  | 'stop-other-required'
  | 'conflict'
  | 'missing'
  | 'forbidden'
  | 'expired'
  | 'offline'
  | 'unsent'
  | 'offline-after'
  | 'uncertain'
  | 'timeout'
  | 'server'
  | 'data'
  | 'unsupported'
  | 'storage'
  | 'scope';

export class PrescriptionsError extends Error {
  readonly issue: PrescriptionIssue;
  readonly code?: string;
  readonly status?: number;

  constructor(issue: PrescriptionIssue, code?: string, status?: number) {
    super(issue);
    this.issue = issue;
    this.code = code;
    this.status = status;
  }
}

export type PrescriptionsAccess = ProfileAccess;

export type PrescriptionsScope = {
  accountId: string;
  role: string;
  personId?: string;
  source: 'remote' | 'mock';
  environment: string;
};

export type PrescriptionTarget = {
  examId?: string;
  recordId?: string;
  patientId?: string;
  assignedDoctorId?: string;
  origin: 'records' | 'encounters' | 'notifications' | 'link';
};

export type PrescriptionProof = {
  examId?: string;
  recordId?: string;
  patientId?: string;
  personId?: string;
  assignedDoctorId?: string;
  verifiedAt: number;
};

export type PrescriptionItem = {
  chiTietId: string;
  maThuoc: string | null;
  tenThuocBoSung: string | null;
  lieuDung: string;
  thoiGianDung: string;
  maKeHoachDieuTri: string | null;
};

export type Prescription = {
  prescriptionId: string;
  recordId: string;
  phienKhamId?: string;
  ngayKeDon: string;
  trangThaiDon: PrescriptionStatus;
  ghiChuDieuTri: string | null;
  ngungThuocLanSau: boolean;
  items: PrescriptionItem[];
};

export type StopInstruction = {
  chiDanId: string;
  thuocCanNgung: string;
  ngungTuNgay: string | null;
  thoiGianNgungNgay: number | null;
  mucDich: StopPurpose | null;
  mucDichKhacGhiRo: string | null;
};

export type StopMedication = {
  donThuocId: string;
  ngungThuocLanSau: boolean;
  instructions: StopInstruction[];
};

export type Medicine = {
  maThuoc: string;
  tenThuoc: string;
  hoatChat: string | null;
  nhomDieuTri: MedicineGroup | null;
  thoiDiemTao: string;
  thoiDiemCapNhat: string;
};

export type PrescriptionItemDraft = {
  mode: 'catalog' | 'custom';
  maThuoc: string;
  tenThuocBoSung: string;
  lieuDung: string;
  thoiGianDung: string;
  maKeHoachDieuTri: string;
};

export type PrescriptionDraft = {
  ngayKeDon: string;
  trangThaiDon: PrescriptionStatus;
  ghiChuDieuTri: string;
  selectedGroups: MedicineGroup[];
  items: PrescriptionItemDraft[];
};

export type StopInstructionDraft = {
  thuocCanNgung: string;
  ngungTuNgay: string;
  thoiGianNgungNgay: string;
  mucDich: StopPurpose | '';
  mucDichKhacGhiRo: string;
};

export type StopDraft = {
  ngungThuocLanSau: boolean;
  instructions: StopInstructionDraft[];
};

export type MedicineDraft = {
  maThuoc: string;
  tenThuoc: string;
  hoatChat: string;
  nhomDieuTri: MedicineGroup | '';
};

export type PrescriptionItemWireBody = {
  ma_thuoc?: string;
  ten_thuoc_bo_sung?: string;
  lieu_dung: string;
  thoi_gian_dung: string;
  ma_ke_hoach_dieu_tri?: string;
};

export type CreatePrescriptionWireBody = {
  record_id: number;
  phien_kham_id: number;
  ngay_ke_don?: string;
  trang_thai_don?: PrescriptionStatus;
  ghi_chu_dieu_tri?: string;
  items: PrescriptionItemWireBody[];
};

export type UpdatePrescriptionWireBody = {
  trang_thai_don?: PrescriptionStatus;
  ghi_chu_dieu_tri?: string;
  items?: PrescriptionItemWireBody[];
};

export type StopInstructionWireBody = {
  thuoc_can_ngung: string;
  ngung_tu_ngay?: string;
  thoi_gian_ngung_ngay?: number;
  muc_dich?: StopPurpose;
  muc_dich_khac_ghi_ro?: string;
};

export type UpsertStopMedicationWireBody = {
  don_thuoc_id: number;
  instructions: StopInstructionWireBody[];
};

export type CreateMedicineWireBody = {
  ma_thuoc: string;
  ten_thuoc: string;
  hoat_chat?: string;
  nhom_dieu_tri?: MedicineGroup;
};

export type UpdateMedicineWireBody = {
  ten_thuoc: string;
  hoat_chat?: string;
  nhom_dieu_tri?: MedicineGroup;
};

export interface PrescriptionsSource {
  createPrescription(
    access: PrescriptionsAccess,
    scope: PrescriptionsScope,
    body: CreatePrescriptionWireBody,
    signal: AbortSignal,
  ): Promise<Reply>;
  listPrescriptions(
    access: PrescriptionsAccess,
    scope: PrescriptionsScope,
    query: { examId?: string; recordId?: string },
    signal: AbortSignal,
  ): Promise<Reply>;
  updatePrescription(
    access: PrescriptionsAccess,
    scope: PrescriptionsScope,
    id: string,
    body: UpdatePrescriptionWireBody,
    signal: AbortSignal,
  ): Promise<Reply>;
  upsertStopMedication(
    access: PrescriptionsAccess,
    scope: PrescriptionsScope,
    body: UpsertStopMedicationWireBody,
    signal: AbortSignal,
  ): Promise<Reply>;
  getStopMedication(
    access: PrescriptionsAccess,
    scope: PrescriptionsScope,
    prescriptionId: string,
    signal: AbortSignal,
  ): Promise<Reply>;
  createMedicine(
    access: PrescriptionsAccess,
    scope: PrescriptionsScope,
    body: CreateMedicineWireBody,
    signal: AbortSignal,
  ): Promise<Reply>;
  listMedicines(
    access: PrescriptionsAccess,
    scope: PrescriptionsScope,
    group: MedicineGroup | undefined,
    signal: AbortSignal,
  ): Promise<Reply>;
  getMedicine(
    access: PrescriptionsAccess,
    scope: PrescriptionsScope,
    maThuoc: string,
    signal: AbortSignal,
  ): Promise<Reply>;
  updateMedicine(
    access: PrescriptionsAccess,
    scope: PrescriptionsScope,
    maThuoc: string,
    body: UpdateMedicineWireBody,
    signal: AbortSignal,
  ): Promise<Reply>;
  deleteMedicine(
    access: PrescriptionsAccess,
    scope: PrescriptionsScope,
    maThuoc: string,
    signal: AbortSignal,
  ): Promise<Reply>;
}

export function emptyItemDraft(mode: 'catalog' | 'custom' = 'catalog', planCode = ''): PrescriptionItemDraft {
  return {
    mode,
    maThuoc: '',
    tenThuocBoSung: '',
    lieuDung: '',
    thoiGianDung: '',
    maKeHoachDieuTri: planCode,
  };
}

export function emptyPrescriptionDraft(defaultMode: 'catalog' | 'custom' = 'catalog'): PrescriptionDraft {
  return {
    ngayKeDon: '',
    trangThaiDon: 'DANG_DIEU_TRI',
    ghiChuDieuTri: '',
    selectedGroups: [],
    items: [emptyItemDraft(defaultMode)],
  };
}

export function draftFromPrescription(prescription: Prescription): PrescriptionDraft {
  const groups = new Set<MedicineGroup>();
  for (const item of prescription.items) {
    if (!item.maKeHoachDieuTri) continue;
    for (const group of medicineGroups) {
      if (medicineGroupPlanCodes[group] === item.maKeHoachDieuTri) groups.add(group);
    }
  }
  return {
    ngayKeDon: prescription.ngayKeDon,
    trangThaiDon: prescription.trangThaiDon,
    ghiChuDieuTri: prescription.ghiChuDieuTri ?? '',
    selectedGroups: [...groups],
    items: prescription.items.map((item) => ({
      mode: item.maThuoc ? 'catalog' : 'custom',
      maThuoc: item.maThuoc ?? '',
      tenThuocBoSung: item.tenThuocBoSung ?? '',
      lieuDung: item.lieuDung,
      thoiGianDung: item.thoiGianDung,
      maKeHoachDieuTri: item.maKeHoachDieuTri ?? '',
    })),
  };
}

export function emptyStopInstructionDraft(): StopInstructionDraft {
  return {
    thuocCanNgung: '',
    ngungTuNgay: '',
    thoiGianNgungNgay: '',
    mucDich: '',
    mucDichKhacGhiRo: '',
  };
}

/** STT 179: defaults to 2 rows when toggling "Có" with no existing instructions. */
export function defaultTwoStopRows(): StopInstructionDraft[] {
  return [emptyStopInstructionDraft(), emptyStopInstructionDraft()];
}

export function emptyStopDraft(): StopDraft {
  return {
    ngungThuocLanSau: false,
    instructions: [],
  };
}

export function draftFromStopMedication(stop: StopMedication): StopDraft {
  return {
    ngungThuocLanSau: stop.ngungThuocLanSau,
    instructions: stop.instructions.map((row) => ({
      thuocCanNgung: row.thuocCanNgung,
      ngungTuNgay: row.ngungTuNgay ?? '',
      thoiGianNgungNgay: row.thoiGianNgungNgay === null ? '' : String(row.thoiGianNgungNgay),
      mucDich: row.mucDich ?? '',
      mucDichKhacGhiRo: row.mucDich === 'Khac' ? (row.mucDichKhacGhiRo ?? '') : '',
    })),
  };
}

export function emptyMedicineDraft(): MedicineDraft {
  return {
    maThuoc: '',
    tenThuoc: '',
    hoatChat: '',
    nhomDieuTri: '',
  };
}

export type ValidationResult = {
  ok: boolean;
  message?: string;
  fieldErrors: Record<string, string>;
};

export function validatePrescriptionDraft(
  draft: PrescriptionDraft,
  options: { requireItems: boolean },
): ValidationResult {
  const fieldErrors: Record<string, string> = {};
  if (draft.ngayKeDon.trim() !== '' && !isIsoDate(draft.ngayKeDon.trim())) {
    fieldErrors.ngayKeDon = 'Ngày kê đơn phải theo định dạng DD/MM/YYYY.';
  }
  if (!isPrescriptionStatus(draft.trangThaiDon)) {
    fieldErrors.trangThaiDon = 'Trạng thái đơn không hợp lệ.';
  }
  if (options.requireItems) {
    if (draft.items.length === 0) {
      fieldErrors.items = 'Đơn thuốc phải có ít nhất một dòng thuốc (8001).';
    }
    draft.items.forEach((item, index) => {
      const maThuoc = item.maThuoc.trim();
      const tenBoSung = item.tenThuocBoSung.trim();
      const hasCode = maThuoc.length > 0;
      const hasName = tenBoSung.length > 0;
      if (hasCode === hasName) {
        fieldErrors[`item.${index}.medication`] = hasCode
          ? 'Chỉ chọn đúng một trong mã thuốc hoặc tên thuốc bổ sung (8004).'
          : 'Nhập mã thuốc hoặc tên thuốc bổ sung (8004).';
      } else if (hasCode && maThuoc.length > MEDICATION_ID_MAX) {
        fieldErrors[`item.${index}.maThuoc`] = `Mã thuốc tối đa ${MEDICATION_ID_MAX} ký tự.`;
      } else if (hasName && tenBoSung.length > ADDITIONAL_NAME_MAX) {
        fieldErrors[`item.${index}.tenThuocBoSung`] = `Tên thuốc bổ sung tối đa ${ADDITIONAL_NAME_MAX} ký tự.`;
      }
      const lieu = item.lieuDung.trim();
      if (!lieu) {
        fieldErrors[`item.${index}.lieuDung`] = 'Nhập liều dùng.';
      } else if (lieu.length > DOSAGE_MAX) {
        fieldErrors[`item.${index}.lieuDung`] = `Liều dùng tối đa ${DOSAGE_MAX} ký tự.`;
      }
      const thoiGian = item.thoiGianDung.trim();
      if (!thoiGian) {
        fieldErrors[`item.${index}.thoiGianDung`] = 'Nhập thời gian dùng.';
      } else if (thoiGian.length > DURATION_MAX) {
        fieldErrors[`item.${index}.thoiGianDung`] = `Thời gian dùng tối đa ${DURATION_MAX} ký tự.`;
      }
      const plan = item.maKeHoachDieuTri.trim();
      if (plan.length > TREATMENT_PLAN_ID_MAX) {
        fieldErrors[`item.${index}.maKeHoachDieuTri`] = `Mã kế hoạch tối đa ${TREATMENT_PLAN_ID_MAX} ký tự.`;
      }
    });
  }
  const ok = Object.keys(fieldErrors).length === 0;
  return ok ? { ok: true, fieldErrors: {} } : { ok: false, message: validationErrorMessage, fieldErrors };
}

export function validateStopDraft(draft: StopDraft): ValidationResult {
  if (!draft.ngungThuocLanSau) {
    return { ok: true, fieldErrors: {} };
  }
  const fieldErrors: Record<string, string> = {};
  if (draft.instructions.length === 0) {
    fieldErrors.instructions = 'Thêm ít nhất một dòng thuốc cần ngừng hoặc chọn Không.';
  }
  draft.instructions.forEach((row, index) => {
    const drug = row.thuocCanNgung.trim();
    if (!drug) {
      fieldErrors[`stop.${index}.thuocCanNgung`] = 'Nhập tên thuốc cần ngừng.';
    } else if (drug.length > MEDICATION_TO_STOP_MAX) {
      fieldErrors[`stop.${index}.thuocCanNgung`] = `Tối đa ${MEDICATION_TO_STOP_MAX} ký tự.`;
    }
    const stopDate = row.ngungTuNgay.trim();
    if (stopDate !== '' && !isIsoDate(stopDate)) {
      fieldErrors[`stop.${index}.ngungTuNgay`] = 'Ngày ngừng phải theo định dạng DD/MM/YYYY.';
    }
    const daysRaw = row.thoiGianNgungNgay.trim();
    if (daysRaw !== '') {
      if (!/^-?\d+$/.test(daysRaw)) {
        fieldErrors[`stop.${index}.thoiGianNgungNgay`] = 'Thời gian ngừng phải là số nguyên không âm.';
      } else {
        const parsed = Number(daysRaw);
        if (!Number.isSafeInteger(parsed) || parsed < 0) {
          fieldErrors[`stop.${index}.thoiGianNgungNgay`] = 'Thời gian ngừng phải lớn hơn hoặc bằng 0.';
        }
      }
    }
    if (row.mucDich !== '' && !isStopPurpose(row.mucDich)) {
      fieldErrors[`stop.${index}.mucDich`] = 'Mục đích ngừng thuốc không hợp lệ (8202).';
    }
    if (row.mucDich === 'Khac') {
      const other = row.mucDichKhacGhiRo.trim();
      if (!other) {
        fieldErrors[`stop.${index}.mucDichKhacGhiRo`] = 'Bắt buộc ghi rõ mục đích khi chọn Khác (8201).';
      } else if (other.length > OTHER_PURPOSE_MAX) {
        fieldErrors[`stop.${index}.mucDichKhacGhiRo`] = `Tối đa ${OTHER_PURPOSE_MAX} ký tự.`;
      }
    }
  });
  const ok = Object.keys(fieldErrors).length === 0;
  return ok ? { ok: true, fieldErrors: {} } : { ok: false, message: validationErrorMessage, fieldErrors };
}

export function validateMedicineDraft(draft: MedicineDraft, isCreate: boolean): ValidationResult {
  const fieldErrors: Record<string, string> = {};
  const code = draft.maThuoc.trim();
  if (isCreate && !code) {
    fieldErrors.maThuoc = 'Nhập mã thuốc.';
  } else if (code.length > MEDICATION_ID_MAX) {
    fieldErrors.maThuoc = `Mã thuốc tối đa ${MEDICATION_ID_MAX} ký tự.`;
  }
  const name = draft.tenThuoc.trim();
  if (!name) {
    fieldErrors.tenThuoc = 'Nhập tên thuốc.';
  } else if (name.length > MEDICINE_NAME_MAX) {
    fieldErrors.tenThuoc = `Tên thuốc tối đa ${MEDICINE_NAME_MAX} ký tự.`;
  }
  if (draft.hoatChat.trim().length > ACTIVE_INGREDIENT_MAX) {
    fieldErrors.hoatChat = `Hoạt chất tối đa ${ACTIVE_INGREDIENT_MAX} ký tự.`;
  }
  if (draft.nhomDieuTri !== '' && !isMedicineGroup(draft.nhomDieuTri)) {
    fieldErrors.nhomDieuTri = 'Nhóm điều trị không hợp lệ.';
  }
  const ok = Object.keys(fieldErrors).length === 0;
  return ok ? { ok: true, fieldErrors: {} } : { ok: false, message: validationErrorMessage, fieldErrors };
}

export function buildItemWireBody(item: PrescriptionItemDraft): PrescriptionItemWireBody {
  const maThuoc = item.maThuoc.trim();
  const tenBoSung = item.tenThuocBoSung.trim();
  const plan = item.maKeHoachDieuTri.trim();
  const wire: PrescriptionItemWireBody = {
    lieu_dung: item.lieuDung.trim(),
    thoi_gian_dung: item.thoiGianDung.trim(),
  };
  // Omit the unused XOR key completely so BE checkOptionalText never sees "".
  if (maThuoc.length > 0) wire.ma_thuoc = maThuoc;
  if (tenBoSung.length > 0) wire.ten_thuoc_bo_sung = tenBoSung;
  if (plan.length > 0) wire.ma_ke_hoach_dieu_tri = plan;
  return wire;
}

export function buildCreatePrescriptionBody(
  recordId: string,
  examId: string,
  draft: PrescriptionDraft,
): CreatePrescriptionWireBody {
  const body: CreatePrescriptionWireBody = {
    record_id: toSafeIntId(recordId),
    phien_kham_id: toSafeIntId(examId),
    trang_thai_don: draft.trangThaiDon,
    items: draft.items.map(buildItemWireBody),
  };
  const date = draft.ngayKeDon.trim();
  if (date.length > 0) body.ngay_ke_don = date;
  const notes = draft.ghiChuDieuTri.trim();
  if (notes.length > 0) body.ghi_chu_dieu_tri = notes;
  return body;
}

/**
 * When includeItems is false, omits `items` so BE keeps existing items intact.
 * When includeItems is true, sends the full confirmed items array to replace all existing items.
 */
export function buildUpdatePrescriptionBody(
  draft: PrescriptionDraft,
  includeItems: boolean,
): UpdatePrescriptionWireBody {
  const body: UpdatePrescriptionWireBody = {
    trang_thai_don: draft.trangThaiDon,
    ghi_chu_dieu_tri: draft.ghiChuDieuTri.trim(),
  };
  if (includeItems) {
    body.items = draft.items.map(buildItemWireBody);
  }
  return body;
}

export function buildUpsertStopBody(
  prescriptionId: string,
  draft: StopDraft,
): UpsertStopMedicationWireBody {
  if (!draft.ngungThuocLanSau) {
    return { don_thuoc_id: toSafeIntId(prescriptionId), instructions: [] };
  }
  return {
    don_thuoc_id: toSafeIntId(prescriptionId),
    instructions: draft.instructions.map((row) => {
      const wire: StopInstructionWireBody = {
        thuoc_can_ngung: row.thuocCanNgung.trim(),
      };
      const stopDate = row.ngungTuNgay.trim();
      if (stopDate.length > 0) wire.ngung_tu_ngay = stopDate;
      const daysRaw = row.thoiGianNgungNgay.trim();
      if (daysRaw.length > 0) wire.thoi_gian_ngung_ngay = Number(daysRaw);
      if (row.mucDich !== '') {
        wire.muc_dich = row.mucDich;
        if (row.mucDich === 'Khac') {
          wire.muc_dich_khac_ghi_ro = row.mucDichKhacGhiRo.trim();
        }
      }
      return wire;
    }),
  };
}

export function buildCreateMedicineBody(draft: MedicineDraft): CreateMedicineWireBody {
  const body: CreateMedicineWireBody = {
    ma_thuoc: draft.maThuoc.trim(),
    ten_thuoc: draft.tenThuoc.trim(),
  };
  const active = draft.hoatChat.trim();
  if (active.length > 0) body.hoat_chat = active;
  if (draft.nhomDieuTri !== '') body.nhom_dieu_tri = draft.nhomDieuTri;
  return body;
}

export function buildUpdateMedicineBody(draft: MedicineDraft): UpdateMedicineWireBody {
  const body: UpdateMedicineWireBody = {
    ten_thuoc: draft.tenThuoc.trim(),
  };
  const active = draft.hoatChat.trim();
  if (active.length > 0) body.hoat_chat = active;
  if (draft.nhomDieuTri !== '') body.nhom_dieu_tri = draft.nhomDieuTri;
  return body;
}

function optionalString(value: unknown): string | null | undefined {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') return undefined;
  return value;
}

export function parsePrescriptionItem(raw: unknown): PrescriptionItem | undefined {
  if (!isObject(raw)) return undefined;
  const medicineIdWire = raw.medicine_id ?? raw.ma_thuoc;
  const dosageWire = raw.dosage ?? raw.lieu_dung;
  const durationWire = raw.duration ?? raw.thoi_gian_dung;
  const chiTietId = normalizeId((raw.prescription_item_id ?? raw.chi_tiet_id));
  const maThuoc = medicineIdWire === undefined || medicineIdWire === null
    ? null
    : typeof medicineIdWire === 'string' ? medicineIdWire : undefined;
  const tenThuocBoSung = optionalString((raw.custom_medicine_name ?? raw.ten_thuoc_bo_sung));
  const maKeHoachDieuTri = optionalString((raw.treatment_plan_id ?? raw.ma_ke_hoach_dieu_tri));
  if (!chiTietId || maThuoc === undefined || tenThuocBoSung === undefined || maKeHoachDieuTri === undefined) {
    return undefined;
  }
  if (typeof dosageWire !== 'string' || typeof durationWire !== 'string') return undefined;
  return {
    chiTietId,
    maThuoc,
    tenThuocBoSung,
    lieuDung: dosageWire,
    thoiGianDung: durationWire,
    maKeHoachDieuTri,
  };
}

export function parsePrescription(raw: unknown): Prescription | undefined {
  if (!isObject(raw)) return undefined;
  const prescribedDateWire = raw.prescribed_date ?? raw.ngay_ke_don;
  const prescriptionStatusWire = raw.prescription_status ?? raw.trang_thai_don;
  const stopMedicationNextTimeWire = raw.stop_medication_next_time ?? raw.ngung_thuoc_lan_sau;
  const prescriptionId = normalizeId(raw.prescription_id);
  const recordId = normalizeId(raw.record_id);
  const phienKhamId = normalizeId(raw.phien_kham_id);
  const ghiChuDieuTri = optionalString((raw.treatment_notes ?? raw.ghi_chu_dieu_tri));
  if (!prescriptionId || !recordId || ghiChuDieuTri === undefined) return undefined;
  if (typeof prescribedDateWire !== 'string' || !isIsoDate(prescribedDateWire)) return undefined;
  if (!isPrescriptionStatus(prescriptionStatusWire)) return undefined;
  if (typeof stopMedicationNextTimeWire !== 'boolean') return undefined;
  if (!Array.isArray(raw.items)) return undefined;
  const items: PrescriptionItem[] = [];
  for (const row of raw.items) {
    const parsed = parsePrescriptionItem(row);
    if (!parsed) return undefined;
    items.push(parsed);
  }
  return {
    prescriptionId,
    recordId,
    phienKhamId,
    ngayKeDon: prescribedDateWire,
    trangThaiDon: prescriptionStatusWire,
    ghiChuDieuTri,
    ngungThuocLanSau: stopMedicationNextTimeWire,
    items,
  };
}

export function parsePrescriptionList(raw: unknown): Prescription[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const list: Prescription[] = [];
  for (const row of raw) {
    const parsed = parsePrescription(row);
    if (!parsed) return undefined;
    list.push(parsed);
  }
  return list;
}

export function parseStopInstruction(raw: unknown): StopInstruction | undefined {
  if (!isObject(raw)) return undefined;
  const medicationToStopWire = raw.medication_to_stop ?? raw.thuoc_can_ngung;
  const stopFromDateWire = raw.stop_from_date ?? raw.ngung_tu_ngay;
  const durationOffDaysWire = raw.duration_off_days ?? raw.thoi_gian_ngung_ngay;
  const purposeWire = raw.purpose ?? raw.muc_dich;
  const chiDanId = normalizeId((raw.stop_instruction_id ?? raw.chi_dan_id));
  if (!chiDanId || typeof medicationToStopWire !== 'string' || medicationToStopWire.trim() === '') {
    return undefined;
  }
  const ngungTuNgay = stopFromDateWire === undefined || stopFromDateWire === null
    ? null
    : typeof stopFromDateWire === 'string' && isIsoDate(stopFromDateWire) ? stopFromDateWire : undefined;
  const thoiGianNgungNgay = durationOffDaysWire === undefined || durationOffDaysWire === null
    ? null
    : typeof durationOffDaysWire === 'number' && Number.isSafeInteger(durationOffDaysWire) && durationOffDaysWire >= 0
      ? durationOffDaysWire
      : undefined;
  const mucDich = purposeWire === undefined || purposeWire === null
    ? null
    : isStopPurpose(purposeWire) ? purposeWire : undefined;
  const mucDichKhacGhiRo = optionalString((raw.other_purpose_details ?? raw.muc_dich_khac_ghi_ro));
  if (ngungTuNgay === undefined || thoiGianNgungNgay === undefined || mucDich === undefined || mucDichKhacGhiRo === undefined) {
    return undefined;
  }
  return {
    chiDanId,
    thuocCanNgung: medicationToStopWire,
    ngungTuNgay,
    thoiGianNgungNgay,
    mucDich,
    mucDichKhacGhiRo,
  };
}

export function parseStopMedication(raw: unknown): StopMedication | undefined {
  if (!isObject(raw)) return undefined;
  const stopMedicationNextTimeWire = raw.stop_medication_next_time ?? raw.ngung_thuoc_lan_sau;
  const donThuocId = normalizeId((raw.prescription_id ?? raw.don_thuoc_id));
  if (!donThuocId || typeof stopMedicationNextTimeWire !== 'boolean' || !Array.isArray(raw.instructions)) {
    return undefined;
  }
  const instructions: StopInstruction[] = [];
  for (const row of raw.instructions) {
    const parsed = parseStopInstruction(row);
    if (!parsed) return undefined;
    instructions.push(parsed);
  }
  return {
    donThuocId,
    ngungThuocLanSau: stopMedicationNextTimeWire,
    instructions,
  };
}

export function parseMedicine(raw: unknown): Medicine | undefined {
  if (!isObject(raw)) return undefined;
  const medicineNameWire = raw.medicine_name ?? raw.ten_thuoc;
  const treatmentGroupWire = raw.treatment_group ?? raw.nhom_dieu_tri;
  const createdAtWire = raw.created_at ?? raw.thoi_diem_tao;
  const updatedAtWire = raw.updated_at ?? raw.thoi_diem_cap_nhat;
  // Preserve leading zeros — only accept non-empty string for ma_thuoc.
  const maThuoc = normalizeMedicineCode((raw.medicine_id ?? raw.ma_thuoc));
  if (!maThuoc || typeof medicineNameWire !== 'string' || medicineNameWire.trim() === '') return undefined;
  const hoatChat = optionalString((raw.active_ingredient ?? raw.hoat_chat));
  const nhomDieuTri = treatmentGroupWire === undefined || treatmentGroupWire === null
    ? null
    : isMedicineGroup(treatmentGroupWire) ? treatmentGroupWire : undefined;
  if (hoatChat === undefined || nhomDieuTri === undefined) return undefined;
  if (typeof createdAtWire !== 'string' || typeof updatedAtWire !== 'string') return undefined;
  return {
    maThuoc,
    tenThuoc: medicineNameWire,
    hoatChat,
    nhomDieuTri,
    thoiDiemTao: createdAtWire,
    thoiDiemCapNhat: updatedAtWire,
  };
}

export function parseMedicineList(raw: unknown): Medicine[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const list: Medicine[] = [];
  for (const row of raw) {
    const parsed = parseMedicine(row);
    if (!parsed) return undefined;
    list.push(parsed);
  }
  return list;
}
