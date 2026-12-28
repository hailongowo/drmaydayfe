import { object, RequestError } from '@/core/http/contracts/decode';
import { pickerDate } from '@/shared/forms/values';
import { formatNumberVn, positiveInt } from '@/shared/utils/dates';

import { normalizeClinicalValueVn } from './records';

export type ExamDoctor = {
  doctorId: number;
  doctorName: string | null;
};

export type ExamClinic = {
  clinicId: number;
  clinicName: string | null;
};

export type ExamHistoryItem = {
  recordId: number;
  recordType: string;
  examId: number;
  visitNumber: number;
  examDate: string;
  status: string | null;
  doctorId: number | null;
  doctor: ExamDoctor | null;
  clinic: ExamClinic | null;
  examSessionType: string | null;
  followUpDate: string | null;
};

export type ExamDetail = {
  examId: number;
  recordId: number;
  recordType: string;
  status: string | null;
  doctorId: number | null;
  doctor: ExamDoctor | null;
  clinic: ExamClinic | null;
  visitNumber: number;
  examDate: string;
  examSessionType: string | null;
  serumSampleCollected: boolean | null;
  hasFever: boolean | null;
  feverTemperatureC: number | null;
  followUpDate: string | null;
  visitSummary: string | null;
  nextVisitPlan: string | null;
  instructions: string | null;
  clinicalFindings: Record<string, unknown> | null;
};

export type VitalSignItem = {
  vitalSignId: number;
  examId: number;
  measuredAt: string | null;
  consciousnessLevel: string | null;
  temperature: number | null;
  heartRate: number | null;
  systolicBp: number | null;
  diastolicBp: number | null;
  respiratoryRate: number | null;
  oxygenSaturation: number | null;
};

export type ExamLesionDetailItem = {
  lesionDetailId: number;
  examId: number;
  recordType: string | null;
  location: string | null;
  lesionType: string | null;
  otherLesionType: string | null;
  maximumSizeMm: number | null;
  minimumSizeMm: number | null;
  uniformSizeMm: number | null;
  averageDuration: number | null;
  specialLocationDetails: string | null;
  whealCharacteristicName: string | null;
  progression: string | null;
  whealCount: number | null;
  associatedAngioedema: boolean | null;
  size: number | null;
  duration: number | null;
  medicationStatus: string | null;
  quantity: number | null;
};

export type StimulationTestResultItem = {
  resultId: number;
  testTypeName: string | null;
  result: string | null;
  otherTriggerName: string | null;
  numericThreshold: number | null;
  textThreshold: string | null;
  unit: string | null;
  itchNrsScore: number | null;
  painNrsScore: number | null;
  burningNrsScore: number | null;
};

export type StimulationSessionData = {
  sessionId: number;
  examId: number;
  antihistamineDiscontinued: boolean | null;
  antihistamineDiscontinuationDays: number | null;
  corticosteroidDiscontinued: boolean | null;
  corticosteroidDiscontinuationDays: number | null;
  results: StimulationTestResultItem[];
};

export function examStatusLabel(status: string | null | undefined): string {
  switch ((status ?? '').toLowerCase()) {
    case 'draft':
      return 'Đang khám';
    case 'completed':
      return 'Đã hoàn tất';
    default:
      return status?.trim() || 'Đã ghi nhận';
  }
}

export function examSessionTypeLabel(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  switch (trimmed.toLowerCase()) {
    case 'lan_dau':
    case 'lan dau':
    case 'first':
    case 'initial':
      return 'Khám lần đầu';
    case 'tai_kham':
    case 'tai kham':
    case 'follow_up':
    case 'follow-up':
      return 'Tái khám';
    case 'cap_cuu':
    case 'cap cuu':
    case 'emergency':
      return 'Cấp cứu';
    default:
      return normalizeClinicalValueVn(trimmed);
  }
}

export function testResultLabel(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  switch (trimmed.toLowerCase()) {
    case 'duong tinh':
    case 'duong_tinh':
    case 'positive':
      return 'Dương tính';
    case 'am tinh':
    case 'am_tinh':
    case 'negative':
      return 'Âm tính';
    case 'chua lam':
    case 'chua_lam':
    case 'not_done':
      return 'Chưa làm';
    default:
      return normalizeClinicalValueVn(trimmed);
  }
}

export function testUnitLabel(unit: string | null | undefined): string {
  const trimmed = unit?.trim();
  if (!trimmed) return '';
  switch (trimmed.toLowerCase()) {
    case 'phut':
      return 'phút';
    case 'diem':
      return 'điểm';
    case 'gio':
      return 'giờ';
    case 'ngay':
      return 'ngày';
    case 'tuan':
      return 'tuần';
    default:
      return trimmed;
  }
}

export type VisitFormDraft = {
  examDate: string;
  serumSampleCollected: '' | 'true' | 'false';
  hasFever: '' | 'true' | 'false';
  feverTemperatureC: string;
  followUpDate: string;
  visitSummary: string;
  nextVisitPlan: string;
  instructions: string;
};

function optStr(v: unknown): string | null {
  if (v == null) return null;
  if (typeof v !== 'string') throw new RequestError('malformed');
  return v;
}

function optBool(v: unknown): boolean | null {
  if (v == null) return null;
  if (typeof v !== 'boolean') throw new RequestError('malformed');
  return v;
}

function optNum(v: unknown): number | null {
  if (v == null) return null;
  if (typeof v !== 'number' || Number.isNaN(v)) throw new RequestError('malformed');
  return v;
}

function decodeDoctor(v: unknown): ExamDoctor | null {
  if (v == null) return null;
  if (!object(v)) throw new RequestError('malformed');
  const id = positiveInt(v.doctor_id);
  if (!id) return null;
  return { doctorId: id, doctorName: optStr(v.doctor_name) };
}

function decodeClinic(v: unknown): ExamClinic | null {
  if (v == null) return null;
  if (!object(v)) throw new RequestError('malformed');
  const id = positiveInt(v.clinic_id);
  if (!id) return null;
  return { clinicId: id, clinicName: optStr(v.clinic_name) };
}

export function decodeExamHistoryItem(data: unknown): ExamHistoryItem {
  if (!object(data)) throw new RequestError('malformed');
  const recordId = positiveInt(data.record_id);
  const examId = positiveInt(data.exam_id);
  if (
    !recordId ||
    !examId ||
    typeof data.record_type !== 'string' || !data.record_type.trim() ||
    typeof data.visit_number !== 'number' || !Number.isInteger(data.visit_number) || data.visit_number <= 0 ||
    typeof data.exam_date !== 'string' || !data.exam_date.trim()
  ) {
    throw new RequestError('malformed');
  }
  const doctor = decodeDoctor(data.doctor);
  const doctorId = positiveInt(data.doctor_id) ?? doctor?.doctorId ?? null;
  return {
    recordId,
    recordType: data.record_type.trim(),
    examId,
    visitNumber: data.visit_number,
    examDate: data.exam_date,
    status: optStr(data.status),
    doctorId,
    doctor,
    clinic: decodeClinic(data.clinic),
    examSessionType: optStr(data.exam_session_type),
    followUpDate: optStr(data.follow_up_date),
  };
}

export function decodeExamHistoryList(filterRecordId?: number) {
  return (data: unknown): ExamHistoryItem[] => {
    if (!Array.isArray(data)) throw new RequestError('malformed');
    const items = data.map(decodeExamHistoryItem);
    const filtered = filterRecordId !== undefined ? items.filter(i => i.recordId === filterRecordId) : items;
    return filtered.sort((a, b) => b.examDate.localeCompare(a.examDate) || b.visitNumber - a.visitNumber);
  };
}

export function decodeExamDetail(expectedRecordId?: number) {
  return (data: unknown): ExamDetail => {
    if (!object(data)) throw new RequestError('malformed');
    const examId = positiveInt(data.exam_id);
    const recordId = positiveInt(data.record_id);
    if (
      !examId ||
      !recordId ||
      (expectedRecordId !== undefined && recordId !== expectedRecordId) ||
      typeof data.record_type !== 'string' || !data.record_type.trim() ||
      typeof data.visit_number !== 'number' || !Number.isInteger(data.visit_number) || data.visit_number <= 0 ||
      typeof data.exam_date !== 'string' || !data.exam_date.trim()
    ) {
      throw new RequestError('malformed');
    }
    const doctor = decodeDoctor(data.doctor);
    const doctorId = positiveInt(data.doctor_id) ?? doctor?.doctorId ?? null;
    return {
      examId,
      recordId,
      recordType: data.record_type.trim(),
      status: optStr(data.status),
      doctorId,
      doctor,
      clinic: decodeClinic(data.clinic),
      visitNumber: data.visit_number,
      examDate: data.exam_date,
      examSessionType: optStr(data.exam_session_type),
      serumSampleCollected: optBool(data.serum_sample_collected),
      hasFever: optBool(data.has_fever),
      feverTemperatureC: optNum(data.fever_temperature_c),
      followUpDate: optStr(data.follow_up_date),
      visitSummary: optStr(data.visit_summary),
      nextVisitPlan: optStr(data.next_visit_plan),
      instructions: optStr(data.instructions),
      clinicalFindings: object(data.clinical_findings) ? data.clinical_findings : null,
    };
  };
}

function looseNum(v: unknown): number | null {
  if (v == null) return null;
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() && Number.isFinite(Number(v))) return Number(v);
  return null;
}

function looseStr(v: unknown): string | null {
  if (v == null) return null;
  if (typeof v === 'string') return v.trim() || null;
  return String(v);
}

export function decodeVitalSignsList(expectedExamId?: number) {
  return (data: unknown): VitalSignItem[] => {
    if (!Array.isArray(data)) throw new RequestError('malformed');
    return data.map(row => {
      if (!object(row)) throw new RequestError('malformed');
      const vitalSignId = positiveInt(row.vital_sign_id);
      const examId = positiveInt(row.exam_id);
      if (!vitalSignId || !examId || (expectedExamId !== undefined && examId !== expectedExamId)) {
        throw new RequestError('malformed');
      }
      return {
        vitalSignId,
        examId,
        measuredAt: looseStr(row.measured_at),
        consciousnessLevel: looseStr(row.consciousness_level),
        temperature: looseNum(row.temperature),
        heartRate: looseNum(row.heart_rate),
        systolicBp: looseNum(row.systolic_blood_pressure),
        diastolicBp: looseNum(row.diastolic_blood_pressure),
        respiratoryRate: looseNum(row.respiratory_rate),
        oxygenSaturation: looseNum(row.oxygen_saturation),
      };
    });
  };
}

export function decodeExamLesionDetailsList(expectedExamId?: number) {
  return (data: unknown): ExamLesionDetailItem[] => {
    if (!Array.isArray(data)) throw new RequestError('malformed');
    return data.map(row => {
      if (!object(row)) throw new RequestError('malformed');
      const lesionDetailId = positiveInt(row.lesion_detail_id);
      const examId = positiveInt(row.exam_id);
      if (!lesionDetailId || !examId || (expectedExamId !== undefined && examId !== expectedExamId)) {
        throw new RequestError('malformed');
      }
      return {
        lesionDetailId,
        examId,
        recordType: looseStr(row.record_type),
        location: looseStr(row.location),
        lesionType: looseStr(row.lesion_type),
        otherLesionType: looseStr(row.other_lesion_type),
        maximumSizeMm: looseNum(row.maximum_size_mm),
        minimumSizeMm: looseNum(row.minimum_size_mm),
        uniformSizeMm: looseNum(row.uniform_size_mm),
        averageDuration: looseNum(row.average_duration),
        specialLocationDetails: looseStr(row.special_location_details),
        whealCharacteristicName: looseStr(row.wheal_characteristic_name),
        progression: looseStr(row.progression),
        whealCount: looseNum(row.wheal_count),
        associatedAngioedema: typeof row.associated_angioedema === 'boolean' ? row.associated_angioedema : null,
        size: looseNum(row.size),
        duration: looseNum(row.duration),
        medicationStatus: looseStr(row.medication_status),
        quantity: looseNum(row.quantity),
      };
    });
  };
}

export function decodeStimulationSession(expectedExamId?: number) {
  return (data: unknown): StimulationSessionData => {
    if (!object(data)) throw new RequestError('malformed');
    const sessionId = positiveInt(data.stimulation_test_session_id);
    const examId = positiveInt(data.exam_id);
    if (!sessionId || !examId || (expectedExamId !== undefined && examId !== expectedExamId)) {
      throw new RequestError('malformed');
    }
    const rawResults = Array.isArray(data.results) ? data.results : [];
    const results: StimulationTestResultItem[] = rawResults
      .filter(object)
      .map((r, idx) => ({
        resultId: positiveInt(r.stimulation_test_result_id) ?? idx + 1,
        testTypeName: looseStr(r.test_type_name),
        result: looseStr(r.result),
        otherTriggerName: looseStr(r.other_trigger_name),
        numericThreshold: looseNum(r.numeric_threshold),
        textThreshold: looseStr(r.text_threshold),
        unit: looseStr(r.unit),
        itchNrsScore: looseNum(r.itch_nrs_score),
        painNrsScore: looseNum(r.pain_nrs_score),
        burningNrsScore: looseNum(r.burning_nrs_score),
      }));
    return {
      sessionId,
      examId,
      antihistamineDiscontinued: typeof data.antihistamine_discontinued === 'boolean' ? data.antihistamine_discontinued : null,
      antihistamineDiscontinuationDays: looseNum(data.antihistamine_discontinuation_days),
      corticosteroidDiscontinued: typeof data.corticosteroid_discontinued === 'boolean' ? data.corticosteroid_discontinued : null,
      corticosteroidDiscontinuationDays: looseNum(data.corticosteroid_discontinuation_days),
      results,
    };
  };
}

const CLINICAL_FINDING_LABELS: Record<string, string> = {
  has_wheals: 'Có sẩn phù',
  has_wheal_photos: 'Có ảnh sẩn phù',
  skin_symptoms: 'Triệu chứng da / niêm mạc',
  respiratory_symptoms: 'Triệu chứng hô hấp',
  cardiovascular_symptoms: 'Triệu chứng tuần hoàn',
  gastrointestinal_symptoms: 'Triệu chứng tiêu hóa',
  vomiting_count: 'Số lần nôn',
  respiratory_symptoms_vs_usual: 'Hô hấp so với bình thường',
  cardiovascular_symptoms_vs_usual: 'Tuần hoàn so với bình thường',
  gastrointestinal_symptoms_vs_usual: 'Tiêu hóa so với bình thường',
  currently_has_wheals: 'Hiện tại có sẩn phù',
  spontaneous_urticaria_predominant: 'Mày đay tự phát chiếm ưu thế',
  inducible_urticaria_predominant: 'Mày đay kích thích chiếm ưu thế',
  angioedema_during_episode: 'Có phù mạch trong đợt',
  currently_has_angioedema: 'Hiện tại có phù mạch',
  eyelid_swelling: 'Phù mi mắt',
  lip_swelling: 'Phù môi',
  tongue_swelling: 'Phù lưỡi',
  laryngeal_swelling: 'Phù thanh quản',
  genital_swelling: 'Phù bộ phận sinh dục',
  hand_swelling: 'Phù bàn tay',
  foot_swelling: 'Phù bàn chân',
  other_facial_swelling: 'Phù vị trí khác vùng mặt',
  swelling_at_other_sites: 'Phù vị trí khác',
  other_swelling_site_details: 'Chi tiết vị trí phù khác',
  angioedema_duration_without_medication: 'Thời gian tồn tại phù mạch (không thuốc)',
  angioedema_duration_with_medication: 'Thời gian tồn tại phù mạch (có thuốc)',
  aas7_score: 'Điểm AAS7',
  follow_up_diagnosis: 'Chẩn đoán tái khám',
  wheal_locations: 'Vị trí sẩn phù',
  wheal_exacerbating_factors: 'Yếu tố làm nặng sẩn phù',
  wheal_occurrence_context: 'Hoàn cảnh xuất hiện sẩn phù',
  angioedema_episode_count: 'Số đợt phù mạch',
  angioedema_occurrence_context: 'Hoàn cảnh xuất hiện phù mạch',
  severe_angioedema_hospitalization_count: 'Số lần nhập viện do phù mạch nặng',
  other_organ_abnormalities: 'Bất thường cơ quan khác',
  other_organ_abnormality_details: 'Chi tiết bất thường cơ quan khác',
  angioedema_side: 'Vị trí bên phù mạch',
  spontaneous_urticaria_duration_weeks: 'Thời gian mày đay tự phát (tuần)',
  inducible_urticaria_duration_weeks: 'Thời gian mày đay cảm ứng (tuần)',
  equivalent_urticaria_pattern: 'Hai thể tương đương',
  urticaria_pattern_unknown: 'Chưa rõ thể chiếm ưu thế',
  onset_order_relative_to_wheals: 'Thứ tự xuất hiện so với sẩn phù',
  angioedema_within_last_week: 'Có phù mạch trong tuần qua',
  occurrence_interval: 'Tần suất xuất hiện',
};

export function formatClinicalFindingsRows(
  findings: Record<string, unknown> | null | undefined,
): { label: string; value: string }[] {
  if (!findings) return [];
  const skip = new Set(['exam_id', 'record_type']);
  const rows: { label: string; value: string }[] = [];
  for (const [key, raw] of Object.entries(findings)) {
    if (skip.has(key) || raw == null) continue;
    let formatted: string;
    if (typeof raw === 'boolean') {
      formatted = raw ? 'Có' : 'Không';
    } else if (typeof raw === 'number') {
      formatted = formatNumberVn(raw);
    } else if (typeof raw === 'string') {
      const normalized = normalizeClinicalValueVn(raw);
      if (!normalized) continue;
      formatted = normalized;
    } else {
      continue;
    }
    rows.push({
      label: CLINICAL_FINDING_LABELS[key] ?? key.replace(/_/g, ' '),
      value: formatted,
    });
  }
  return rows;
}

export function parseDecimalNumber(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (!/^\d+([.,]\d+)?$/.test(trimmed)) return undefined;
  const num = Number(trimmed.replace(',', '.'));
  return Number.isFinite(num) ? num : undefined;
}

export function validateVisitCreate(recordId: number, draft: VisitFormDraft) {
  const errors: Partial<Record<keyof VisitFormDraft, string>> = {};
  const examDate = draft.examDate.trim();
  const followUpDate = draft.followUpDate.trim();

  if (!examDate || !pickerDate(examDate, 'date')) {
    errors.examDate = 'Chọn ngày khám hợp lệ.';
  }
  if (followUpDate) {
    if (!pickerDate(followUpDate, 'date')) {
      errors.followUpDate = 'Chọn ngày hẹn tái khám hợp lệ.';
    } else if (examDate && followUpDate < examDate) {
      errors.followUpDate = 'Ngày hẹn tái khám không được trước ngày khám.';
    }
  }

  let feverTemp: number | undefined;
  if (draft.hasFever === 'true') {
    feverTemp = parseDecimalNumber(draft.feverTemperatureC);
    if (feverTemp === undefined || feverTemp <= 0 || feverTemp > 45) {
      errors.feverTemperatureC = 'Nhập nhiệt độ hợp lệ (ví dụ 38,5 °C).';
    }
  }

  const valid = Object.keys(errors).length === 0;
  const body: Record<string, unknown> | undefined = valid
    ? {
      record_id: recordId,
      exam_date: examDate,
      ...(draft.serumSampleCollected ? { serum_sample_collected: draft.serumSampleCollected === 'true' } : {}),
      ...(draft.hasFever ? { has_fever: draft.hasFever === 'true' } : {}),
      ...(draft.hasFever === 'true' && feverTemp !== undefined ? { fever_temperature_c: feverTemp } : {}),
      ...(followUpDate ? { follow_up_date: followUpDate } : {}),
      ...(draft.visitSummary.trim() ? { visit_summary: draft.visitSummary.trim() } : {}),
      ...(draft.nextVisitPlan.trim() ? { next_visit_plan: draft.nextVisitPlan.trim() } : {}),
      ...(draft.instructions.trim() ? { instructions: draft.instructions.trim() } : {}),
    }
    : undefined;

  return { valid, errors, body };
}

export function validateVisitUpdate(current: ExamDetail, draft: VisitFormDraft) {
  const errors: Partial<Record<keyof VisitFormDraft, string>> = {};
  const body: Record<string, unknown> = {};
  const followUpDate = draft.followUpDate.trim();
  const examDate = current.examDate.slice(0, 10);

  if (followUpDate && followUpDate !== (current.followUpDate ?? '').slice(0, 10)) {
    if (!pickerDate(followUpDate, 'date')) {
      errors.followUpDate = 'Chọn ngày hẹn tái khám hợp lệ.';
    } else if (followUpDate < examDate) {
      errors.followUpDate = 'Ngày hẹn tái khám không được trước ngày khám.';
    } else {
      body.follow_up_date = followUpDate;
    }
  }

  // KT10: cannot clear fever_temperature_c with null once saved
  if (draft.hasFever === 'false' && current.feverTemperatureC !== null) {
    errors.hasFever = 'Lượt khám đã lưu nhiệt độ sốt nên hiện chưa thể tắt mục sốt.';
  } else if (draft.hasFever) {
    const nextFever = draft.hasFever === 'true';
    if (nextFever !== current.hasFever) body.has_fever = nextFever;
    if (nextFever) {
      const temp = parseDecimalNumber(draft.feverTemperatureC);
      if (temp === undefined || temp <= 0 || temp > 45) {
        errors.feverTemperatureC = 'Nhập nhiệt độ hợp lệ (ví dụ 38,5 °C).';
      } else if (temp !== current.feverTemperatureC) {
        body.fever_temperature_c = temp;
      }
    }
  }

  if (draft.serumSampleCollected) {
    const nextSerum = draft.serumSampleCollected === 'true';
    if (nextSerum !== current.serumSampleCollected) body.serum_sample_collected = nextSerum;
  }

  const nextSummary = draft.visitSummary.trim();
  if (nextSummary && nextSummary !== (current.visitSummary ?? '').trim()) body.visit_summary = nextSummary;
  const nextPlan = draft.nextVisitPlan.trim();
  if (nextPlan && nextPlan !== (current.nextVisitPlan ?? '').trim()) body.next_visit_plan = nextPlan;
  const nextInstructions = draft.instructions.trim();
  if (nextInstructions && nextInstructions !== (current.instructions ?? '').trim()) body.instructions = nextInstructions;

  const valid = Object.keys(errors).length === 0 && Object.keys(body).length > 0;
  return { valid, errors, body };
}
