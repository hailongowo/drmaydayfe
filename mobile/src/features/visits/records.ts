import { object, RequestError } from '@/core/http/contracts/decode';
import { formatDateVn, formatIsoDurationVn, formatNumberVn, positiveInt } from '@/shared/utils/dates';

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

const RECORD_ENUM_LABELS: Record<string, string> = {
  co: 'Có',
  khong: 'Không',
  khong_ro: 'Không rõ',
  'khong ro': 'Không rõ',
  'khoi benh': 'Khỏi bệnh',
  do: 'Đỡ',
  'khong do': 'Không đỡ',
  'nang hon': 'Nặng hơn',
  chet: 'Tử vong',
  'bien chung': 'Biến chứng',
  'phu mach don thuan': 'Phù mạch đơn thuần',
  'chong lap type i + type iib': 'Chồng lấp Type I + Type IIb',
  'khong xac dinh': 'Không xác định',
  'chi san phu': 'Chỉ sẩn phù',
  'chi phu mach': 'Chỉ phù mạch',
  'san phu + phu mach': 'Sẩn phù + phù mạch',
  'duong tinh': 'Dương tính',
  'am tinh': 'Âm tính',
  'chua lam': 'Chưa làm',
};

export function normalizeClinicalValueVn(value: string | null | undefined): string {
  if (!value) return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  const mapped = RECORD_ENUM_LABELS[trimmed.toLowerCase()];
  if (mapped) return mapped;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return formatDateVn(trimmed);
  const isoDuration = formatIsoDurationVn(trimmed);
  if (isoDuration) return isoDuration;
  if (/^-?\d+\.\d+$/.test(trimmed)) return trimmed.replace('.', ',');
  return trimmed;
}

const RECORD_SECTION_LABELS: Record<string, string> = {
  // ChronicDiagnosisResponse (MAN)
  primary_diagnosis: 'Chẩn đoán chính',
  csu_subtype: 'Phân nhóm CSU',
  dermographism: 'Chứng da vẽ nổi',
  cholinergic_urticaria: 'Mày đay cholinergic',
  cold_urticaria: 'Mày đay do lạnh',
  adrenergic_urticaria: 'Mày đay adrenergic',
  aquagenic_urticaria: 'Mày đay do nước',
  solar_urticaria: 'Mày đay do ánh sáng',
  other_inducible_urticaria: 'Mày đay cảm ứng khác',
  other_inducible_urticaria_details: 'Chi tiết mày đay cảm ứng khác',
  disease_course_manifestation: 'Biểu hiện quá trình bệnh',

  // AcuteDiagnosisResponse (CAP)
  hospitalized: 'Nhập viện',
  diagnosed_anaphylactic_shock: 'Chẩn đoán sốc phản vệ',
  diagnosed_anaphylaxis: 'Chẩn đoán phản vệ',
  diagnosed_severe_acute_urticaria: 'Mày đay cấp nặng',
  diagnosed_common_acute_urticaria: 'Mày đay cấp thông thường',
  underlying_skin_disease_history: 'Tiền sử bệnh nền da',
  underlying_respiratory_disease_history: 'Tiền sử bệnh nền hô hấp',
  underlying_circulatory_disease_history: 'Tiền sử bệnh nền tuần hoàn',
  cardiovascular_history_details: 'Chi tiết tiền sử tim mạch',
  underlying_gastrointestinal_disease_history: 'Tiền sử bệnh nền tiêu hóa',
  chronic_gastrointestinal_history_details: 'Chi tiết bệnh tiêu hóa mạn tính',
  suspected_trigger_group: 'Nhóm yếu tố nghi ngờ',
  suspected_trigger_this_episode: 'Nghi ngờ yếu tố khởi phát đợt này',
  suspected_trigger_name: 'Tên yếu tố nghi ngờ',
  history_type: 'Loại tiền sử',
  previous_reaction: 'Đã từng phản ứng trước đây',
  exposure_to_onset_duration: 'Thời gian tiếp xúc đến khởi phát',
  average_duration: 'Thời gian kéo dài trung bình',
  time_since_last_episode: 'Thời gian từ đợt gần nhất',
  anaphylaxis_history_details: 'Chi tiết tiền sử phản vệ',
  allergy_history_details: 'Chi tiết tiền sử dị ứng',
  treated_for_current_episode: 'Đã điều trị đợt bệnh này',
  age_at_first_onset: 'Tuổi khởi phát lần đầu',
  previous_acute_urticaria_episode_count: 'Số đợt mày đay cấp trước đây',
  comorbid_conditions: 'Bệnh lý kèm theo',

  // SelfHistoryResponse
  atopic_history: 'Tiền sử cơ địa dị ứng',
  atopy_history: 'Tiền sử cơ địa dị ứng',
  atopic_dermatitis: 'Viêm da cơ địa',
  asthma: 'Hen phế quản',
  allergic_rhinitis: 'Viêm mũi dị ứng',
  other_atopic_condition: 'Bệnh cơ địa khác',
  other_atopic_condition_details: 'Chi tiết bệnh cơ địa khác',
  thyroid_disease_history: 'Tiền sử bệnh tuyến giáp',
  thyroid_disease: 'Bệnh tuyến giáp',
  thyroid_disease_details: 'Chi tiết bệnh tuyến giáp',
  autoimmune_disease_history: 'Tiền sử bệnh tự miễn',
  autoimmune_disease: 'Bệnh tự miễn',
  autoimmune_disease_details: 'Chi tiết bệnh tự miễn',
  allergy_history: 'Tiền sử dị ứng',
  drug_allergy: 'Dị ứng thuốc',
  drug_allergy_details: 'Chi tiết dị ứng thuốc',
  food_allergy: 'Dị ứng thức ăn',
  food_allergy_details: 'Chi tiết dị ứng thức ăn',
  other_allergen_allergy: 'Dị ứng dị nguyên khác',
  other_allergen_allergy_details: 'Chi tiết dị ứng dị nguyên khác',
  anaphylaxis_history: 'Tiền sử phản vệ',
  chronic_infection_history: 'Tiền sử viêm nhiễm mạn tính',
  chronic_infection_history_details: 'Chi tiết viêm nhiễm mạn tính',
  other_disease_history: 'Tiền sử bệnh lý khác',
  other_disease_history_details: 'Chi tiết bệnh lý khác',

  // AllergyContextResponse
  suspected_food: 'Thức ăn nghi ngờ',
  food_exposure_duration: 'Thời gian từ khi ăn đến khởi phát',
  previous_food_reaction: 'Từng phản ứng với thức ăn này',
  food_history_type: 'Loại tiền sử dị ứng thức ăn',
  food_history_details: 'Chi tiết tiền sử dị ứng thức ăn',
  suspected_medication: 'Thuốc nghi ngờ',
  suspected_drug: 'Thuốc nghi ngờ',
  medication_exposure_duration: 'Thời gian từ khi dùng thuốc đến khởi phát',
  previous_medication_reaction: 'Từng phản ứng với thuốc này',
  medication_history_type: 'Loại tiền sử dị ứng thuốc',
  medication_history_details: 'Chi tiết tiền sử dị ứng thuốc',
  suspected_insect: 'Côn trùng nghi ngờ',
  insect_exposure_duration: 'Thời gian từ khi bị đốt đến khởi phát',
  previous_insect_reaction: 'Từng phản ứng với côn trùng này',
  insect_history_type: 'Loại tiền sử dị ứng côn trùng',
  insect_history_details: 'Chi tiết tiền sử dị ứng côn trùng',
  other_suspected_trigger: 'Tác nhân nghi ngờ khác',
  suspected_other: 'Tác nhân nghi ngờ khác',
  other_symptom_duration: 'Thời gian triệu chứng (khác)',
  previous_other_trigger_reaction: 'Từng phản ứng với tác nhân khác',
  other_trigger_history_type: 'Loại tiền sử tác nhân khác',
  other_trigger_history_details: 'Chi tiết tiền sử tác nhân khác',

  // PreviousEpisodesResponse
  had_similar_previous_episodes: 'Từng có đợt bệnh tương tự',
  has_previous_episodes: 'Từng có đợt bệnh tương tự',
  age_at_onset: 'Tuổi khởi phát',
  previous_episode_count: 'Số đợt trước đây',
  episode_course: 'Kiểu diễn tiến bệnh',
  wheal_manifestation: 'Biểu hiện sẩn phù',
  angioedema_manifestation: 'Biểu hiện phù mạch',
  other_manifestation_details: 'Chi tiết biểu hiện khác',
  previous_hospitalization: 'Từng nhập viện',
  hospitalization_count: 'Số lần nhập viện',
  previous_episode_course: 'Diễn tiến các đợt trước',

  // InfectionStatusResponse
  cough: 'Ho',
  sore_throat: 'Đau họng',
  sneezing: 'Hắt hơi',
  runny_nose: 'Chảy nước mũi',
  respiratory_symptom_duration: 'Thời gian triệu chứng hô hấp',
  respiratory_symptom_interval: 'Khoảng cách triệu chứng hô hấp',
  painful_urination: 'Tiểu buốt',
  burning_urination: 'Tiểu rát',
  urinary_symptom_duration: 'Thời gian triệu chứng tiết niệu',
  urinary_symptom_interval: 'Khoảng cách triệu chứng tiết niệu',
  acne: 'Mụn trứng cá',
  skin_abscess: 'Áp xe / nhọt da',
  skin_symptom_duration: 'Thời gian triệu chứng da',
  skin_symptom_interval: 'Khoảng cách triệu chứng da',
  other_infection_details: 'Chi tiết nhiễm trùng khác',
  other_symptom_interval: 'Khoảng cách triệu chứng khác',

  // Legacy / generic fallbacks
  secondary_diagnosis: 'Chẩn đoán kèm theo',
  differential_diagnosis: 'Chẩn đoán phân biệt',
  severity: 'Mức độ nặng',
  notes: 'Ghi chú',
  summary: 'Tóm tắt',
  chronic_diseases: 'Bệnh lý nền khác',
  other_history: 'Tiền sử khác',
  last_episode_date: 'Đợt gần nhất',
  previous_treatment: 'Điều trị trước đây',
  has_infection: 'Có dấu hiệu nhiễm trùng',
  infection_type: 'Loại nhiễm trùng',
  infection_details: 'Chi tiết nhiễm trùng',
  infection_site: 'Vị trí nhiễm trùng',
};

const SKIP_RECORD_KEYS = new Set([
  'record_id',
  'medical_record_id',
  'id',
  'record_type',
  'created_at',
  'updated_at',
  'personal_history_id',
  'allergy_context_id',
  'previous_episode_history_id',
  'infection_status_id',
]);

export function formatRecordSectionRows(
  section: Record<string, unknown> | null | undefined,
): { label: string; value: string }[] {
  if (!section) return [];
  const rows: { label: string; value: string }[] = [];
  for (const [key, raw] of Object.entries(section)) {
    if (SKIP_RECORD_KEYS.has(key) || raw == null) continue;
    let formatted: string;
    if (typeof raw === 'boolean') {
      formatted = raw ? 'Có' : 'Không';
    } else if (typeof raw === 'number') {
      formatted = formatNumberVn(raw);
    } else if (typeof raw === 'string') {
      const normalized = normalizeClinicalValueVn(raw);
      if (!normalized) continue;
      formatted = normalized;
    } else if (Array.isArray(raw)) {
      const joined = raw
        .map(item => (typeof item === 'number' ? formatNumberVn(item) : normalizeClinicalValueVn(String(item))))
        .filter(Boolean)
        .join(', ');
      if (!joined) continue;
      formatted = joined;
    } else {
      continue;
    }
    rows.push({
      label: RECORD_SECTION_LABELS[key] ?? key.replace(/_/g, ' '),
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
