import { object, RequestError } from '@/core/http/contracts/decode';
import { positiveInt } from '@/shared/utils/dates';

export type PatientMedicalRecord = {
  recordId: number;
  patientId: number;
  recordType: 'CAP' | 'MAN' | string;
  status: string;
  templateId: string | null;
  primaryDiagnosis: string | null;
  createdAt: string | null;
  updatedAt: string | null;
};

export type PatientMedicalRecordDetail = PatientMedicalRecord & {
  referralDiagnosis: string | null;
  initialClinicDiagnosis: string | null;
  onsetWeeks: number | null;
  firstExaminationAt: string | null;
  outpatientStart: string | null;
  outpatientEnd: string | null;
  treatedBeforeFirstVisit: boolean | null;
  familyHistory: string | null;
  familyHistoryDetails: string | null;
  insuranceOutcome: string | null;
  selfHistory: Record<string, unknown> | null;
  previousEpisodes: Record<string, unknown> | null;
  allergyContext: Record<string, unknown> | null;
  infectionStatus: Record<string, unknown> | null;
  diagnosis: Record<string, unknown> | null;
};

function optStr(v: unknown): string | null {
  if (v == null) return null;
  return typeof v === 'string' ? v : String(v);
}

function optNum(v: unknown): number | null {
  if (v == null) return null;
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() && Number.isFinite(Number(v))) return Number(v);
  return null;
}

function optBool(v: unknown): boolean | null {
  if (typeof v === 'boolean') return v;
  return null;
}

function optRecord(v: unknown): Record<string, unknown> | null {
  return object(v) ? v : null;
}

export function formatRecordSectionRows(
  section: Record<string, unknown> | null | undefined,
): { label: string; value: string }[] {
  if (!section) return [];
  const skip = new Set(['record_id', 'medical_record_id', 'id', 'record_type', 'created_at', 'updated_at']);
  const labels: Record<string, string> = {
    primary_diagnosis: 'Chẩn đoán chính',
    secondary_diagnosis: 'Chẩn đoán kèm theo',
    differential_diagnosis: 'Chẩn đoán phân biệt',
    severity: 'Mức độ nặng',
    notes: 'Ghi chú',
    summary: 'Tóm tắt',
    atopy_history: 'Tiền sử cơ địa dị ứng',
    allergy_history: 'Tiền sử dị ứng',
    asthma: 'Hen phế quản',
    allergic_rhinitis: 'Viêm mũi dị ứng',
    atopic_dermatitis: 'Viêm da cơ địa',
    thyroid_disease: 'Bệnh tuyến giáp',
    autoimmune_disease: 'Bệnh tự miễn',
    chronic_diseases: 'Bệnh lý nền khác',
    other_history: 'Tiền sử khác',
    has_previous_episodes: 'Từng có đợt tương tự',
    previous_episode_count: 'Số đợt trước đây',
    last_episode_date: 'Đợt gần nhất',
    previous_treatment: 'Điều trị trước đây',
    suspected_food: 'Thức ăn nghi ngờ',
    suspected_drug: 'Thuốc nghi ngờ',
    suspected_insect: 'Côn trùng đốt',
    suspected_other: 'Tác nhân khác',
    has_infection: 'Có dấu hiệu nhiễm trùng',
    infection_type: 'Loại nhiễm trùng',
    infection_details: 'Chi tiết nhiễm trùng',
    infection_site: 'Vị trí nhiễm trùng',
  };
  const rows: { label: string; value: string }[] = [];
  for (const [key, raw] of Object.entries(section)) {
    if (skip.has(key) || raw == null) continue;
    let formatted: string;
    if (typeof raw === 'boolean') {
      formatted = raw ? 'Có' : 'Không';
    } else if (typeof raw === 'number') {
      formatted = String(raw);
    } else if (typeof raw === 'string') {
      if (!raw.trim()) continue;
      formatted = raw.trim();
    } else if (Array.isArray(raw)) {
      const joined = raw.map(item => String(item).trim()).filter(Boolean).join(', ');
      if (!joined) continue;
      formatted = joined;
    } else {
      continue;
    }
    rows.push({
      label: labels[key] ?? key.replace(/_/g, ' '),
      value: formatted,
    });
  }
  return rows;
}

export function recordStatusLabel(status: string | null | undefined): string {
  switch ((status ?? '').toLowerCase()) {
    case 'draft':
      return 'Nháp';
    case 'pending':
      return 'Chờ xử lý';
    case 'in_progress':
      return 'Đang xử lý';
    case 'completed':
      return 'Hoàn tất';
    case 'cancelled':
      return 'Đã hủy';
    default:
      return status?.trim() || 'Đang theo dõi';
  }
}

export function isRecordClosed(status: string | null | undefined): boolean {
  const s = (status ?? '').toLowerCase();
  return s === 'completed' || s === 'cancelled';
}

export function decodePatientRecordItem(data: unknown): PatientMedicalRecord {
  if (!object(data)) throw new RequestError('malformed');
  const recordId = positiveInt(data.record_id ?? data.medical_record_id ?? data.id);
  const patientId = positiveInt(data.patient_id);
  const rawType = optStr(data.record_type ?? data.loai_benh_an);
  if (!recordId || !patientId || !rawType) {
    throw new RequestError('malformed');
  }
  return {
    recordId,
    patientId,
    recordType: rawType.trim().toUpperCase(),
    status: (optStr(data.status) ?? 'pending').trim().toLowerCase(),
    templateId: optStr(data.template_id),
    primaryDiagnosis: optStr(data.primary_diagnosis),
    createdAt: optStr(data.created_at),
    updatedAt: optStr(data.updated_at),
  };
}

export function decodePatientRecordPage(data: unknown): PatientMedicalRecord[] {
  if (Array.isArray(data)) {
    return data.map(decodePatientRecordItem);
  }
  if (!object(data) || !Array.isArray(data.content)) {
    throw new RequestError('malformed');
  }
  return data.content.map(decodePatientRecordItem);
}

export function decodePatientRecordDetail(data: unknown): PatientMedicalRecordDetail {
  if (!object(data)) throw new RequestError('malformed');
  const base = decodePatientRecordItem(data);
  const diagnosisObj = optRecord(data.diagnosis);
  let primaryDiagnosis = base.primaryDiagnosis;
  if (!primaryDiagnosis && diagnosisObj) {
    primaryDiagnosis = optStr(diagnosisObj.primary_diagnosis);
  }
  return {
    ...base,
    primaryDiagnosis,
    referralDiagnosis: optStr(data.referral_diagnosis ?? data.chan_doan_tuyen_truoc),
    initialClinicDiagnosis: optStr(data.initial_clinic_diagnosis ?? data.chan_doan_ban_dau_phong_kham),
    onsetWeeks: optNum(data.onset_duration_weeks),
    firstExaminationAt: optStr(data.first_examination_at),
    outpatientStart: optStr(data.outpatient_treatment_start_date),
    outpatientEnd: optStr(data.outpatient_treatment_end_date),
    treatedBeforeFirstVisit: optBool(data.treated_before_first_visit),
    familyHistory: optStr(data.family_history),
    familyHistoryDetails: optStr(data.family_history_details),
    insuranceOutcome: optStr(data.insurance_treatment_outcome),
    selfHistory: optRecord(data.self_history),
    previousEpisodes: optRecord(data.previous_episodes),
    allergyContext: optRecord(data.allergy_context),
    infectionStatus: optRecord(data.infection_status),
    diagnosis: diagnosisObj,
  };
}
