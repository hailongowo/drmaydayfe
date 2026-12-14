import { object, RequestError } from '@/core/http/contracts/decode';
import { positiveInt } from '@/shared/utils/dates';

export type MedicalRecordItem = {
  recordId: number;
  patientId: number;
  recordType: 'CAP' | 'MAN' | string;
  status: string;
  fullName: string;
  referralDiagnosis: string | null;
  initialClinicDiagnosis: string | null;
  onsetDurationWeeks: number | null;
  firstExaminationAt: string | null;
  outpatientTreatmentStartDate: string | null;
  outpatientTreatmentEndDate: string | null;
  insuranceTreatmentOutcome: string | null;
  familyHistory: string | null;
  familyHistoryDetails: string | null;
  treatedBeforeFirstVisit: boolean | null;
};

export type MedicalRecordPage = {
  content: MedicalRecordItem[];
  number: number;
  size: number;
  totalElements: number;
  totalPages: number;
};

export type RecordFilter = {
  patientId: string;
  recordType: '' | 'CAP' | 'MAN';
  status: string;
};

export const FAMILY_HISTORY_OPTIONS = [
  { id: 'Co', label: 'Có' },
  { id: 'Khong', label: 'Không' },
  { id: 'Khong ro', label: 'Không rõ' },
] as const;

function optStr(v: unknown): string | null {
  if (v == null) return null;
  if (typeof v !== 'string') throw new RequestError('malformed');
  return v;
}

function optNum(v: unknown): number | null {
  if (v == null) return null;
  if (typeof v !== 'number' || Number.isNaN(v)) throw new RequestError('malformed');
  return v;
}

function optBool(v: unknown): boolean | null {
  if (v == null) return null;
  if (typeof v !== 'boolean') throw new RequestError('malformed');
  return v;
}

export function decodeMedicalRecord(data: unknown): MedicalRecordItem {
  if (!object(data)) throw new RequestError('malformed');
  const recordId = positiveInt(data.record_id);
  const patientId = positiveInt(data.patient_id);
  if (
    !recordId ||
    !patientId ||
    typeof data.record_type !== 'string' || !data.record_type.trim() ||
    typeof data.status !== 'string' || !data.status.trim()
  ) {
    throw new RequestError('malformed');
  }
  const fullName = typeof data.full_name === 'string' && data.full_name.trim()
    ? data.full_name.trim()
    : `Bệnh nhân #${patientId}`;

  return {
    recordId,
    patientId,
    recordType: data.record_type.trim(),
    status: data.status.trim(),
    fullName,
    referralDiagnosis: optStr(data.referral_diagnosis),
    initialClinicDiagnosis: optStr(data.initial_clinic_diagnosis),
    onsetDurationWeeks: optNum(data.onset_duration_weeks),
    firstExaminationAt: optStr(data.first_examination_at),
    outpatientTreatmentStartDate: optStr(data.outpatient_treatment_start_date),
    outpatientTreatmentEndDate: optStr(data.outpatient_treatment_end_date),
    insuranceTreatmentOutcome: optStr(data.insurance_treatment_outcome),
    familyHistory: optStr(data.family_history),
    familyHistoryDetails: optStr(data.family_history_details),
    treatedBeforeFirstVisit: optBool(data.treated_before_first_visit),
  };
}

export function decodeMedicalRecordPage(data: unknown): MedicalRecordPage {
  if (!object(data) || !Array.isArray(data.content)) {
    throw new RequestError('malformed');
  }
  const number = typeof data.number === 'number' && Number.isInteger(data.number) && data.number >= 0 ? data.number : 0;
  const size = typeof data.size === 'number' && Number.isInteger(data.size) && data.size >= 0 ? data.size : data.content.length;
  const totalElements =
    typeof data.totalElements === 'number' && Number.isInteger(data.totalElements) && data.totalElements >= 0
      ? data.totalElements
      : data.content.length;
  const totalPages =
    typeof data.totalPages === 'number' && Number.isInteger(data.totalPages) && data.totalPages >= 0
      ? data.totalPages
      : 1;

  return {
    content: data.content.map(decodeMedicalRecord),
    number,
    size,
    totalElements,
    totalPages,
  };
}

export function buildRecordQuery(filter: RecordFilter, page: number): Record<string, string | number> {
  const query: Record<string, string | number> = { page };
  const pid = filter.patientId.trim();
  if (pid && /^\d+$/.test(pid)) query.patient_id = pid;
  if (filter.recordType === 'CAP' || filter.recordType === 'MAN') query.record_type = filter.recordType;
  if (filter.status.trim()) query.status = filter.status.trim();
  return query;
}

export function validateReferralUpdate(
  current: MedicalRecordItem,
  referralDiagnosis: string,
  initialClinicDiagnosis: string,
) {
  const body: Record<string, string> = {};
  const nextRef = referralDiagnosis.trim();
  const nextInit = initialClinicDiagnosis.trim();
  const curRef = (current.referralDiagnosis ?? '').trim();
  const curInit = (current.initialClinicDiagnosis ?? '').trim();

  if (nextRef !== curRef && nextRef.length > 0) {
    body.chan_doan_tuyen_truoc = nextRef;
  }
  if (nextInit !== curInit && nextInit.length > 0) {
    body.chan_doan_ban_dau_phong_kham = nextInit;
  }

  const clearingBlocked =
    (curRef.length > 0 && nextRef.length === 0) ||
    (curInit.length > 0 && nextInit.length === 0);

  const dirty = nextRef !== curRef || nextInit !== curInit;
  const valid = !clearingBlocked && Object.keys(body).length > 0;
  return { body, dirty, valid, clearingBlocked };
}

export function validateFamilyHistoryUpdate(
  current: MedicalRecordItem,
  familyHistory: string,
  familyHistoryDetails: string,
) {
  const nextStatus = familyHistory.trim();
  const nextDetails = familyHistoryDetails.trim();
  const curStatus = (current.familyHistory ?? '').trim();
  const curDetails = (current.familyHistoryDetails ?? '').trim();

  const dirty = nextStatus !== curStatus || nextDetails !== curDetails;

  if (!nextStatus || !['Co', 'Khong', 'Khong ro'].includes(nextStatus)) {
    return { dirty, valid: false, error: 'Chọn trạng thái tiền sử gia đình.' };
  }

  if (nextStatus === 'Co') {
    if (!nextDetails) {
      return { dirty, valid: false, error: 'Khi chọn "Có", vui lòng nhập mô tả tiền sử gia đình.' };
    }
    const body: Record<string, string> = {};
    if (nextStatus !== curStatus) body.tien_su_gia_dinh = nextStatus;
    if (nextDetails !== curDetails) body.tien_su_gia_dinh_ghi_ro = nextDetails;
    return { dirty, valid: Object.keys(body).length > 0, body };
  }

  // KT7 / G39: A75 ignores null so existing details cannot be cleared.
  if (curDetails.length > 0) {
    return {
      dirty,
      valid: false,
      error: 'Hồ sơ đã có mô tả tiền sử gia đình. Không thể chuyển sang "Không" hoặc "Không rõ" vì API chưa hỗ trợ xóa mô tả cũ.',
    };
  }

  const body: Record<string, string> = {};
  if (nextStatus !== curStatus) body.tien_su_gia_dinh = nextStatus;
  return { dirty, valid: Object.keys(body).length > 0, body };
}
