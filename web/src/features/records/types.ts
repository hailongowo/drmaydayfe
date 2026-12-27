import { isRecord, RequestError } from '@/core/http/decode';
import { positiveInt } from '@/shared/dates';

function optStr(v: unknown): string | null {
  if (v == null) return null;
  return typeof v === 'string' ? v : String(v);
}

function optNum(v: unknown): number | null {
  if (v == null) return null;
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function optBool(v: unknown): boolean | null {
  if (v == null) return null;
  return typeof v === 'boolean' ? v : null;
}

/* -------------------- Records (A71, A61, A69, A75) -------------------- */
export type MedicalRecordItem = {
  recordId: number;
  patientId: number;
  recordType: 'CAP' | 'MAN';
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

export type MedicalRecordDetail = MedicalRecordItem & {
  templateId: string | null;
  diagnosis: Record<string, unknown> | null;
  selfHistory: Record<string, unknown> | null;
  allergyContext: Record<string, unknown> | null;
  previousEpisodes: Record<string, unknown> | null;
  infectionStatus: Record<string, unknown> | null;
};

export function isFallbackPatientName(name: string | null | undefined, patientId: number): boolean {
  const trimmed = (name ?? '').trim();
  return !trimmed || trimmed === `Bệnh nhân #${patientId}`;
}

export function preservePatientName<T extends MedicalRecordItem>(incoming: T, fallbackName?: string | null): T {
  const candidate = (fallbackName ?? '').trim();
  if (
    isFallbackPatientName(incoming.fullName, incoming.patientId) &&
    candidate &&
    !isFallbackPatientName(candidate, incoming.patientId)
  ) {
    return { ...incoming, fullName: candidate };
  }
  return incoming;
}

export type DurationUnit = 'M' | 'H' | 'D';

export const DURATION_UNITS: readonly { value: DurationUnit; label: string }[] = [
  { value: 'M', label: 'phút' },
  { value: 'H', label: 'giờ' },
  { value: 'D', label: 'ngày' },
];

/** "PT2H" -> 2 hours, "PT72H" or "P3D" -> 3 days, "PT90M" -> 90 minutes; null when not ISO-8601 duration. */
export function readDuration(iso: string): { amount: number; unit: DurationUnit } | null {
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(iso.trim());
  if (!match) return null;
  if (match[1] === undefined && match[2] === undefined && match[3] === undefined && match[4] === undefined) {
    return null;
  }
  const minutes =
    Number(match[1] ?? 0) * 1440 +
    Number(match[2] ?? 0) * 60 +
    Number(match[3] ?? 0) +
    Math.round(Number(match[4] ?? 0) / 60);
  if (minutes > 0 && minutes % 1440 === 0) return { amount: minutes / 1440, unit: 'D' };
  if (minutes > 0 && minutes % 60 === 0) return { amount: minutes / 60, unit: 'H' };
  return { amount: minutes, unit: 'M' };
}

export function writeDuration(amount: number, unit: DurationUnit): string {
  return unit === 'D' ? `P${amount}D` : `PT${amount}${unit}`;
}

export function decodeMedicalRecord(data: unknown): MedicalRecordItem {
  if (!isRecord(data)) throw new RequestError('malformed');
  const recordId = positiveInt(data.record_id ?? data.medical_record_id);
  const patientId = positiveInt(data.patient_id);
  if (!recordId || !patientId || typeof data.record_type !== 'string' || typeof data.status !== 'string') {
    throw new RequestError('malformed');
  }
  const rt = data.record_type.trim().toUpperCase() === 'CAP' ? 'CAP' : 'MAN';
  return {
    recordId,
    patientId,
    recordType: rt,
    status: data.status.trim(),
    fullName: typeof data.full_name === 'string' && data.full_name.trim() ? data.full_name.trim() : `Bệnh nhân #${patientId}`,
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
  if (!isRecord(data) || !Array.isArray(data.content)) throw new RequestError('malformed');
  return {
    content: data.content.map(decodeMedicalRecord),
    number: typeof data.number === 'number' ? data.number : 0,
    size: typeof data.size === 'number' ? data.size : data.content.length,
    totalElements: typeof data.totalElements === 'number' ? data.totalElements : data.content.length,
    totalPages: typeof data.totalPages === 'number' ? data.totalPages : 1,
  };
}

export function decodeMedicalRecordDetail(data: unknown): MedicalRecordDetail {
  const base = decodeMedicalRecord(data);
  const d = data as Record<string, unknown>;
  const rawTpl = optStr(d.template_id);
  return {
    ...base,
    templateId: rawTpl && rawTpl.trim() ? rawTpl.trim() : null,
    diagnosis: isRecord(d.diagnosis) ? d.diagnosis : null,
    selfHistory: isRecord(d.self_history) ? d.self_history : null,
    allergyContext: isRecord(d.allergy_context) ? d.allergy_context : null,
    previousEpisodes: isRecord(d.previous_episodes) ? d.previous_episodes : null,
    infectionStatus: isRecord(d.infection_status) ? d.infection_status : null,
  };
}

/* -------------------- Doctor Patient Search (DP01, DP02) -------------------- */
export type DoctorPatientListItem = {
  patientId: number;
  fullName: string;
  phone: string | null;
  yearOfBirth: number | null;
  gender: string | null;
};

export type DoctorPatientSearchPage = {
  items: DoctorPatientListItem[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
};

export const OCCUPATION_LABELS: Record<string, string> = {
  'Cong nhan': 'Công nhân',
  'Nong dan': 'Nông dân',
  'Hoc sinh - Sinh vien': 'Học sinh - Sinh viên',
  'Can bo cong chuc': 'Cán bộ công chức',
  Khac: 'Khác',
  Nong_dan: 'Nông dân',
  Cong_nhan: 'Công nhân',
  Hoc_sinh_Sinh_vien: 'Học sinh / Sinh viên',
  Can_bo_Vien_chuc: 'Cán bộ / Viên chức',
  Nhan_vien_van_phong: 'Nhân viên văn phòng',
  Kinh_doanh_Tu_do: 'Kinh doanh tự do',
  Noi_tro: 'Nội trợ',
  Huu_tri: 'Hưu trí',
  That_nghiep: 'Thất nghiệp',
};

export function occupationLabel(code: string | null): string | null {
  if (!code) return null;
  return OCCUPATION_LABELS[code] ?? code;
}

export type DoctorPatientDetail = {
  patientId: number;
  fullName: string;
  phone: string | null;
  hisCode: string | null;
  avatarUrl: string | null;
  dateOfBirth: string | null;
  yearOfBirth: number | null;
  gender: string | null;
  occupation: string | null;
  ethnicity: string | null;
  workplace: string | null;
  provinceCity: string | null;
  wardCommune: string | null;
  streetAddress: string | null;
  healthInsuranceNumber: string | null;
  healthInsuranceExpiryDate: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  emergencyContactAddress: string | null;
  currentRecord: {
    recordId: number;
    recordType: string;
    status: string;
    primaryDiagnosis: string | null;
    latestUas7: number | null;
    latestUct: number | null;
    latestDlqi: number | null;
    latestExamNumber: number | null;
    latestExamDate: string | null;
  } | null;
};

export function decodePatientSearchPage(data: unknown): DoctorPatientSearchPage {
  if (!isRecord(data) || !Array.isArray(data.items)) throw new RequestError('malformed');
  return {
    items: data.items.map(row => {
      if (!isRecord(row)) throw new RequestError('malformed');
      const patientId = positiveInt(row.patient_id);
      if (!patientId) throw new RequestError('malformed');
      return {
        patientId,
        fullName: optStr(row.full_name) ?? `Bệnh nhân #${patientId}`,
        phone: optStr(row.phone),
        yearOfBirth: optNum(row.year_of_birth),
        gender: optStr(row.gender),
      };
    }),
    page: typeof data.page === 'number' ? data.page : 1,
    pageSize: typeof data.page_size === 'number' ? data.page_size : 20,
    totalItems: typeof data.total_items === 'number' ? data.total_items : data.items.length,
    totalPages: typeof data.total_pages === 'number' ? data.total_pages : 1,
  };
}

export function decodePatientDetail(data: unknown): DoctorPatientDetail {
  if (!isRecord(data)) throw new RequestError('malformed');
  const patientId = positiveInt(data.patient_id);
  if (!patientId) throw new RequestError('malformed');
  const cur = isRecord(data.current_record) ? data.current_record : null;
  const curRecordId = cur ? positiveInt(cur.record_id) : undefined;
  const latestUasObj = cur && isRecord(cur.latest_uas7) ? cur.latest_uas7 : null;
  const latestUctObj = cur && isRecord(cur.latest_uct) ? cur.latest_uct : null;
  const latestExamObj = cur && isRecord(cur.latest_exam) ? cur.latest_exam : null;
  const dobStr = optStr(data.date_of_birth);
  const yearFromDob = dobStr && /^\d{4}/.test(dobStr) ? Number(dobStr.slice(0, 4)) : null;
  return {
    patientId,
    fullName: optStr(data.full_name) ?? `Bệnh nhân #${patientId}`,
    phone: optStr(data.phone) ?? optStr(data.phone_number),
    hisCode: optStr(data.his_code),
    avatarUrl: optStr(data.avatar_url),
    dateOfBirth: dobStr,
    yearOfBirth: optNum(data.year_of_birth) ?? yearFromDob,
    gender: optStr(data.gender),
    occupation: optStr(data.occupation),
    ethnicity: optStr(data.ethnicity),
    workplace: optStr(data.workplace),
    provinceCity: optStr(data.province_city),
    wardCommune: optStr(data.ward_commune),
    streetAddress: optStr(data.street_address),
    healthInsuranceNumber: optStr(data.health_insurance_number) ?? optStr(data.bhyt_number),
    healthInsuranceExpiryDate:
      optStr(data.health_insurance_valid_until) ??
      optStr(data.health_insurance_expiry_date) ??
      optStr(data.bhyt_expiry_date),
    emergencyContactName:
      optStr(data.emergency_contact_name_and_address) ??
      optStr(data.emergency_contact_name) ??
      optStr(data.relative_name),
    emergencyContactPhone:
      optStr(data.emergency_contact_phone_number) ??
      optStr(data.emergency_contact_phone) ??
      optStr(data.relative_phone),
    emergencyContactAddress: optStr(data.emergency_contact_address),
    currentRecord: cur && curRecordId
      ? {
          recordId: curRecordId,
          recordType: optStr(cur.record_type) ?? 'MAN',
          status: optStr(cur.status) ?? '',
          primaryDiagnosis: optStr(cur.primary_diagnosis) ?? optStr(cur.initial_clinic_diagnosis),
          latestUas7: latestUasObj ? optNum(latestUasObj.latest_score) : optNum(cur.latest_uas7),
          latestUct: latestUctObj ? optNum(latestUctObj.uct_score) : optNum(cur.latest_uct),
          latestDlqi: latestUctObj ? optNum(latestUctObj.dlqi_score) : null,
          latestExamNumber: latestExamObj ? optNum(latestExamObj.visit_number) : null,
          latestExamDate: latestExamObj ? optStr(latestExamObj.exam_date) : null,
        }
      : null,
  };
}

/* -------------------- Self-Intake Answers (FB03, AI02) -------------------- */
export type StoredFormAnswer = {
  id: number;
  questionId: string;
  questionCode: string | null;
  questionText: string | null;
  answerValue: unknown;
  extraText: string | null;
};

export type AnswerImageItem = {
  id: number;
  imageUrl: string | null;
  fileName: string | null;
};

export function decodeStoredAnswers(data: unknown): StoredFormAnswer[] {
  if (!Array.isArray(data)) throw new RequestError('malformed');
  return data.map(row => {
    if (!isRecord(row)) throw new RequestError('malformed');
    const qId = optStr(row.question_id) ?? '';
    return {
      id: positiveInt(row.id ?? row.answer_id) ?? 0,
      questionId: qId,
      questionCode: optStr(row.question_code) ?? (qId || null),
      questionText: optStr(row.question_text ?? row.label),
      answerValue: row.answer_value ?? row.value ?? row.answer_text ?? null,
      extraText: optStr(row.extra_text ?? row.other_text),
    };
  });
}

export function decodeAnswerImages(data: unknown): AnswerImageItem[] {
  if (!Array.isArray(data)) throw new RequestError('malformed');
  return data.map(row => {
    if (!isRecord(row)) throw new RequestError('malformed');
    const att = isRecord(row.attachment) ? row.attachment : null;
    return {
      id: positiveInt(row.id ?? row.image_id) ?? 0,
      imageUrl: optStr(att?.file_url ?? row.image_url ?? row.file_url ?? row.signed_url),
      fileName: optStr(att?.file_name ?? row.file_name),
    };
  });
}

/* -------------------- Visits (A70, A65, A60, A72) -------------------- */
export type ExamHistoryItem = {
  recordId: number;
  recordType: string;
  examId: number;
  visitNumber: number;
  examDate: string;
  status: string | null;
  doctorId: number | null;
  doctorName: string | null;
  clinicName: string | null;
  followUpDate: string | null;
};

export type ExamDetail = {
  examId: number;
  recordId: number;
  recordType: 'CAP' | 'MAN';
  status: string | null;
  examSessionType: string | null;
  doctorId: number | null;
  doctorName: string | null;
  clinicId: number | null;
  clinicName: string | null;
  visitNumber: number;
  examDate: string;
  serumSampleCollected: boolean | null;
  hasFever: boolean | null;
  feverTemperatureC: number | null;
  followUpDate: string | null;
  visitSummary: string | null;
  nextVisitPlan: string | null;
  instructions: string | null;
  clinicalFindings: Record<string, unknown> | null;
};

export function decodeExamHistory(filterRecordId?: number) {
  return (data: unknown): ExamHistoryItem[] => {
    if (!Array.isArray(data)) throw new RequestError('malformed');
    const items = data.map(row => {
      if (!isRecord(row)) throw new RequestError('malformed');
      const recordId = positiveInt(row.record_id);
      const examId = positiveInt(row.exam_id);
      if (!recordId || !examId) throw new RequestError('malformed');
      const doc = isRecord(row.doctor) ? row.doctor : null;
      const clinic = isRecord(row.clinic) ? row.clinic : null;
      return {
        recordId,
        recordType: optStr(row.record_type) ?? 'MAN',
        examId,
        visitNumber: optNum(row.visit_number) ?? 1,
        examDate: optStr(row.exam_date) ?? '',
        status: optStr(row.status),
        doctorId: positiveInt(row.doctor_id ?? doc?.doctor_id) ?? null,
        doctorName: optStr(doc?.doctor_name),
        clinicName: optStr(clinic?.clinic_name),
        followUpDate: optStr(row.follow_up_date),
      };
    });
    const list = filterRecordId !== undefined ? items.filter(i => i.recordId === filterRecordId) : items;
    return list.sort((a, b) => b.examDate.localeCompare(a.examDate) || b.visitNumber - a.visitNumber);
  };
}

export function decodeExamDetail(data: unknown): ExamDetail {
  if (!isRecord(data)) throw new RequestError('malformed');
  const examId = positiveInt(data.exam_id);
  const recordId = positiveInt(data.record_id);
  if (!examId || !recordId) throw new RequestError('malformed');
  const doc = isRecord(data.doctor) ? data.doctor : null;
  const clinic = isRecord(data.clinic) ? data.clinic : null;
  return {
    examId,
    recordId,
    recordType: optStr(data.record_type)?.toUpperCase() === 'CAP' ? 'CAP' : 'MAN',
    status: optStr(data.status),
    examSessionType: optStr(data.exam_session_type),
    doctorId: positiveInt(data.doctor_id ?? doc?.doctor_id) ?? null,
    doctorName: optStr(doc?.doctor_name),
    clinicId: positiveInt(data.clinic_id ?? clinic?.clinic_id) ?? null,
    clinicName: optStr(clinic?.clinic_name),
    visitNumber: optNum(data.visit_number) ?? 1,
    examDate: optStr(data.exam_date) ?? '',
    serumSampleCollected: optBool(data.serum_sample_collected),
    hasFever: optBool(data.has_fever),
    feverTemperatureC: optNum(data.fever_temperature_c),
    followUpDate: optStr(data.follow_up_date),
    visitSummary: optStr(data.visit_summary),
    nextVisitPlan: optStr(data.next_visit_plan),
    instructions: optStr(data.instructions),
    clinicalFindings: isRecord(data.clinical_findings) ? data.clinical_findings : null,
  };
}

/* -------------------- Vitals (A68, A59) -------------------- */
export type VitalSignItem = {
  vitalSignId: number;
  examId: number;
  measuredAt: string;
  heartRate: number | null;
  systolicBp: number | null;
  diastolicBp: number | null;
  respiratoryRate: number | null;
  spo2: number | null;
  temperature: number | null;
  consciousnessLevel: string | null;
};

export function decodeVitalSignsList(data: unknown): VitalSignItem[] {
  if (!Array.isArray(data)) throw new RequestError('malformed');
  return data.map(row => {
    if (!isRecord(row)) throw new RequestError('malformed');
    return {
      vitalSignId: positiveInt(row.vital_sign_id) ?? 0,
      examId: positiveInt(row.exam_id) ?? 0,
      measuredAt: optStr(row.measured_at) ?? '',
      heartRate: optNum(row.heart_rate),
      systolicBp: optNum(row.systolic_blood_pressure),
      diastolicBp: optNum(row.diastolic_blood_pressure),
      respiratoryRate: optNum(row.respiratory_rate),
      spo2: optNum(row.oxygen_saturation),
      temperature: optNum(row.temperature),
      consciousnessLevel: optStr(row.consciousness_level),
    };
  });
}

/* -------------------- Clinical: Labs, Activity, PROMs, Pre-Visit -------------------- */
export type LabResultData = {
  examId: number;
  performedAt: string | null;
  wbc: number | null;
  crp: number | null;
  totalIge: number | null;
  lymphocytes: number | null;
  neutrophils: number | null;
  platelets: number | null;
  acuteTryptase: number | null;
  baselineTryptase: number | null;
  asst: string | null;
  asstWhealDiameterMm: number | null;
  antiTpo: number | null;
  tsh: number | null;
  ft4: number | null;
  ft3: number | null;
  esr1h: number | null;
  esr2h: number | null;
  eosinophils: number | null;
  basophils: number | null;
  thyroidUltrasound: string | null;
  antiTpoIgeResult: string | null;
  basophilActivationTestResult: string | null;
  antiIl24IgeResult: string | null;
  anaHep2Result: string | null;
  otherTests: string | null;
  otherLabNotes: string | null;
};

export function decodeLabResult(data: unknown): LabResultData {
  if (!isRecord(data)) throw new RequestError('malformed');
  return {
    examId: positiveInt(data.exam_id) ?? 0,
    performedAt: optStr(data.performed_at),
    wbc: optNum(data.wbc),
    crp: optNum(data.crp),
    totalIge: optNum(data.total_ige),
    lymphocytes: optNum(data.lymphocytes),
    neutrophils: optNum(data.neutrophils),
    platelets: optNum(data.platelets),
    acuteTryptase: optNum(data.acute_tryptase),
    baselineTryptase: optNum(data.baseline_tryptase),
    asst: optStr(data.autologous_serum_skin_test_result),
    asstWhealDiameterMm: optNum(data.asst_wheal_diameter_mm),
    antiTpo: optNum(data.anti_tpo),
    tsh: optNum(data.tsh),
    ft4: optNum(data.ft4),
    ft3: optNum(data.ft3),
    esr1h: optNum(data.esr_1h),
    esr2h: optNum(data.esr_2h),
    eosinophils: optNum(data.eosinophils),
    basophils: optNum(data.basophils),
    thyroidUltrasound: optStr(data.thyroid_ultrasound),
    antiTpoIgeResult: optStr(data.anti_tpo_ige_result),
    basophilActivationTestResult: optStr(data.basophil_activation_test_result),
    antiIl24IgeResult: optStr(data.anti_il24_ige_result),
    anaHep2Result: optStr(data.ana_hep2_result),
    otherTests: optStr(data.other_tests),
    otherLabNotes: optStr(data.other_lab_notes),
  };
}

export type ActivityAssessmentData = {
  examId: number;
  hasSevenDaysData: boolean | null;
  hss7WithoutMed: number | null;
  hss7RegularMed: number | null;
  hss7IrregularMed: number | null;
  iss7WithoutMed: number | null;
  iss7RegularMed: number | null;
  iss7IrregularMed: number | null;
  uas7WithoutMed: number | null;
  uas7RegularMed: number | null;
  uas7IrregularMed: number | null;
  notes: string | null;
};

export function decodeActivityAssessment(data: unknown): ActivityAssessmentData {
  if (!isRecord(data)) throw new RequestError('malformed');
  return {
    examId: positiveInt(data.exam_id) ?? 0,
    hasSevenDaysData: optBool(data.has_seven_days_data),
    hss7WithoutMed: optNum(data.hss7_wheal_without_medication ?? data.hss7_total_without_medication),
    hss7RegularMed: optNum(data.hss7_wheal_with_regular_medication ?? data.hss7_total_with_regular_medication),
    hss7IrregularMed: optNum(data.hss7_wheal_with_irregular_medication ?? data.hss7_total_with_irregular_medication),
    iss7WithoutMed: optNum(data.iss7_itch_without_medication ?? data.iss7_total_without_medication),
    iss7RegularMed: optNum(data.iss7_itch_with_regular_medication ?? data.iss7_total_with_regular_medication),
    iss7IrregularMed: optNum(data.iss7_itch_with_irregular_medication ?? data.iss7_total_with_irregular_medication),
    uas7WithoutMed: optNum(data.uas7_total_without_medication),
    uas7RegularMed: optNum(data.uas7_total_with_regular_medication),
    uas7IrregularMed: optNum(data.uas7_total_with_irregular_medication),
    notes: optStr(data.notes),
  };
}

export type PromsData = {
  examId: number;
  uctScore: number | null;
  aectScore: number | null;
  actLegacyScore: number | null;
  dlqiScore: number | null;
  cuQ2olScore: number | null;
};

export function decodeProms(data: unknown): PromsData {
  if (!isRecord(data)) throw new RequestError('malformed');
  return {
    examId: positiveInt(data.exam_id) ?? 0,
    uctScore: optNum(data.uct_score),
    aectScore: optNum(data.aect_score),
    actLegacyScore: optNum(data.act_legacy_score),
    dlqiScore: optNum(data.dlqi_score),
    cuQ2olScore: optNum(data.cu_q2ol_score),
  };
}

export const PRE_VISIT_ADHERENCE_LABELS: Record<string, string> = {
  dung_deu: 'Dùng thuốc đều',
  dung_khong_deu: 'Dùng thuốc không đều',
  tu_dung_thuoc: 'Tự ngưng thuốc',
  khong_duoc_ke_don: 'Không được kê đơn',
};

export const PRE_VISIT_RESPONSE_LABELS: Record<string, string> = {
  het_trieu_chung: 'Hết triệu chứng',
  do_nhieu: 'Đỡ nhiều',
  do_mot_phan: 'Đỡ một phần',
  khong_do: 'Không đỡ',
  nang_hon: 'Nặng hơn',
};

export const PRE_VISIT_REASON_LABELS: Record<string, string> = {
  quen_uong: 'Quên uống',
  tu_dung_giam_lieu: 'Tự giảm liều',
  tac_dung_phu: 'Tác dụng phụ',
  dung_khong_do: 'Dùng nhưng không đỡ',
  khong_mua_duoc: 'Không mua được thuốc',
  khac: 'Lý do khác',
};

export type PreVisitReportData = {
  reportId: number | null;
  examId: number;
  followUpDate: string | null;
  medicationAdherence: string | null;
  nonAdherenceReasons: string[];
  nonAdherenceOtherReason: string | null;
  hasSideEffects: boolean | null;
  adverseEffects: string | null;
  symptomChange: string | null;
  patientQuestions: string | null;
  locked: boolean;
  updatedAt: string | null;
};

export function decodePreVisitReport(data: unknown): PreVisitReportData {
  if (!isRecord(data)) throw new RequestError('malformed');
  const reasons = Array.isArray(data.non_adherence_reasons)
    ? data.non_adherence_reasons.map(r => String(r)).filter(Boolean)
    : [];
  return {
    reportId: positiveInt(data.report_id) ?? null,
    examId: positiveInt(data.exam_id) ?? 0,
    followUpDate: optStr(data.follow_up_date),
    medicationAdherence: optStr(data.medication_adherence),
    nonAdherenceReasons: reasons,
    nonAdherenceOtherReason: optStr(data.non_adherence_other_reason),
    hasSideEffects: optBool(data.has_side_effects),
    adverseEffects: optStr(data.side_effects_description) ?? optStr(data.adverse_effects),
    symptomChange: optStr(data.treatment_response) ?? optStr(data.symptom_change),
    patientQuestions: optStr(data.question_for_doctor) ?? optStr(data.patient_questions),
    locked: Boolean(data.locked),
    updatedAt: optStr(data.updated_at) ?? optStr(data.created_at),
  };
}

/* -------------------- Lesions (A133, A67, A58, A74, A63) -------------------- */
export type WhealCharacteristic = {
  id: number;
  name: string;
  description: string | null;
};

export type LesionDetailItem = {
  lesionDetailId: number;
  examId: number;
  recordType: 'CAP' | 'MAN';
  location: string | null;
  specialLocationDetails: string | null;
  lesionType: string | null;
  otherLesionType: string | null;
  maximumSizeMm: number | null;
  minimumSizeMm: number | null;
  uniformSizeMm: number | null;
  sizeType: string | null;
  averageDuration: number | null;
  progression: string | null;
  whealCount: number | null;
  associatedAngioedema: boolean | null;
  whealCharacteristicId: number | null;
  whealCharacteristicName: string | null;
  size: number | null;
  duration: number | null;
  medicationStatus: string | null;
  quantity: number | null;
  measuredAt: string | null;
};

export function decodeWhealCharacteristics(data: unknown): WhealCharacteristic[] {
  if (!Array.isArray(data)) throw new RequestError('malformed');
  return data.map(row => {
    if (!isRecord(row)) throw new RequestError('malformed');
    return {
      id: positiveInt(row.wheal_characteristic_id) ?? 0,
      name: optStr(row.characteristic_name) ?? '',
      description: optStr(row.description),
    };
  });
}

export function decodeLesionDetail(data: unknown): LesionDetailItem {
  if (!isRecord(data)) throw new RequestError('malformed');
  return {
    lesionDetailId: positiveInt(data.lesion_detail_id) ?? 0,
    examId: positiveInt(data.exam_id) ?? 0,
    recordType: data.record_type === 'CAP' ? 'CAP' : 'MAN',
    location: optStr(data.location ?? data.vi_tri_ghi_nhan),
    specialLocationDetails: optStr(data.special_location_details),
    lesionType: optStr(data.lesion_type ?? data.loai_ton_thuong),
    otherLesionType: optStr(data.other_lesion_type),
    maximumSizeMm: optNum(data.maximum_size_mm ?? data.kich_thuoc_mm),
    minimumSizeMm: optNum(data.minimum_size_mm),
    uniformSizeMm: optNum(data.uniform_size_mm),
    sizeType: optStr(data.size_type),
    averageDuration: optNum(data.average_duration),
    progression: optStr(data.progression),
    whealCount: optNum(data.wheal_count),
    associatedAngioedema: optBool(data.associated_angioedema),
    whealCharacteristicId: positiveInt(data.wheal_characteristic_id ?? data.ma_dac_diem_san_phu) ?? null,
    whealCharacteristicName: optStr(data.wheal_characteristic_name),
    size: optNum(data.size),
    duration: optNum(data.duration),
    medicationStatus: optStr(data.medication_status),
    quantity: optNum(data.quantity),
    measuredAt: optStr(data.measured_at),
  };
}

export function decodeLesionDetailList(data: unknown): LesionDetailItem[] {
  if (!Array.isArray(data)) throw new RequestError('malformed');
  return data.map(decodeLesionDetail);
}

/* -------------------- Stimulation Tests (A119, A124, A125, A121–A123) -------------------- */
export type TestTypeItem = {
  testTypeId: number;
  testTypeName: string;
  procedureMethod: string | null;
  standardDuration: number | null;
};

export type StimulationResultItem = {
  resultId: number;
  sessionId: number;
  testTypeId: number;
  testTypeName: string;
  result: string | null;
  otherTriggerName: string | null;
  numericThreshold: number | null;
  textThreshold: string | null;
  unit: string | null;
  itchNrsScore: number | null;
  painNrsScore: number | null;
  burningNrsScore: number | null;
};

export type StimulationSession = {
  sessionId: number;
  examId: number;
  antihistamineDiscontinued: boolean | null;
  antihistamineDiscontinuationDays: number | null;
  corticosteroidDiscontinued: boolean | null;
  corticosteroidDiscontinuationDays: number | null;
  results: StimulationResultItem[];
};

export function decodeTestTypes(data: unknown): TestTypeItem[] {
  if (!Array.isArray(data)) throw new RequestError('malformed');
  return data.map(row => {
    if (!isRecord(row)) throw new RequestError('malformed');
    return {
      testTypeId: positiveInt(row.test_type_id) ?? 0,
      testTypeName: optStr(row.test_type_name) ?? '',
      procedureMethod: optStr(row.procedure_method),
      standardDuration: optNum(row.standard_duration),
    };
  });
}

function decodeStimResult(data: unknown): StimulationResultItem {
  if (!isRecord(data)) throw new RequestError('malformed');
  return {
    resultId: positiveInt(data.stimulation_test_result_id) ?? 0,
    sessionId: positiveInt(data.stimulation_test_session_id) ?? 0,
    testTypeId: positiveInt(data.test_type_id) ?? 0,
    testTypeName: optStr(data.test_type_name) ?? '',
    result: optStr(data.result),
    otherTriggerName: optStr(data.other_trigger_name),
    numericThreshold: optNum(data.numeric_threshold),
    textThreshold: optStr(data.text_threshold),
    unit: optStr(data.unit),
    itchNrsScore: optNum(data.itch_nrs_score),
    painNrsScore: optNum(data.pain_nrs_score),
    burningNrsScore: optNum(data.burning_nrs_score),
  };
}

export function decodeStimulationSession(data: unknown): StimulationSession {
  if (!isRecord(data)) throw new RequestError('malformed');
  const rawResults = Array.isArray(data.results) ? data.results : [];
  return {
    sessionId: positiveInt(data.stimulation_test_session_id) ?? 0,
    examId: positiveInt(data.exam_id) ?? 0,
    antihistamineDiscontinued: optBool(data.antihistamine_discontinued),
    antihistamineDiscontinuationDays: optNum(data.antihistamine_discontinuation_days),
    corticosteroidDiscontinued: optBool(data.corticosteroid_discontinued),
    corticosteroidDiscontinuationDays: optNum(data.corticosteroid_discontinuation_days),
    results: rawResults.map(decodeStimResult),
  };
}

/* -------------------- Prescriptions (A129, A94–A98) -------------------- */
export type MedicineItem = {
  medicineId: string;
  medicineName: string;
  activeIngredient: string | null;
  treatmentGroup: string | null;
};

export type PrescriptionDrugItem = {
  medicineId: string | null;
  medicineName: string | null;
  customMedicineName: string | null;
  dosage: string;
  duration: string;
};

export type PrescriptionItem = {
  prescriptionId: string;
  recordId: string;
  examId: string | null;
  prescribedDate: string;
  prescriptionStatus: string;
  treatmentNotes: string | null;
  stopMedicationNextTime: boolean;
  medicationsToStopBeforeFollowUp: string | null;
  items: PrescriptionDrugItem[];
};

export type StopInstructionItem = {
  medicationToStop: string;
  stopFromDate: string | null;
  durationOffDays: number | null;
  purpose: string;
  otherPurposeDetails: string | null;
};

export type StopMedicationData = {
  prescriptionId: string;
  stopMedicationNextTime: boolean;
  instructions: StopInstructionItem[];
};

export function decodeMedicineList(data: unknown): MedicineItem[] {
  if (!Array.isArray(data)) throw new RequestError('malformed');
  return data.map(row => {
    if (!isRecord(row)) throw new RequestError('malformed');
    return {
      medicineId: String(row.medicine_id ?? row.medication_id ?? row.id ?? ''),
      medicineName: optStr(row.medicine_name ?? row.medication_name ?? row.name) ?? '',
      activeIngredient: optStr(row.active_ingredient),
      treatmentGroup: optStr(row.treatment_group),
    };
  });
}

export function decodePrescription(data: unknown): PrescriptionItem {
  if (!isRecord(data)) throw new RequestError('malformed');
  const rawItems = Array.isArray(data.items) ? data.items : [];
  return {
    prescriptionId: String(data.prescription_id ?? ''),
    recordId: String(data.record_id ?? ''),
    examId: data.exam_id != null ? String(data.exam_id) : null,
    prescribedDate: optStr(data.prescribed_date) ?? '',
    prescriptionStatus: optStr(data.prescription_status) ?? 'DANG_DIEU_TRI',
    treatmentNotes: optStr(data.treatment_notes),
    stopMedicationNextTime: Boolean(data.stop_medication_next_time),
    medicationsToStopBeforeFollowUp: optStr(data.medications_to_stop_before_follow_up),
    items: rawItems.map(i => {
      const r = isRecord(i) ? i : {};
      return {
        medicineId: r.medicine_id != null ? String(r.medicine_id) : null,
        medicineName: optStr(r.medicine_name),
        customMedicineName: optStr(r.custom_medicine_name),
        dosage: optStr(r.dosage) ?? '',
        duration: optStr(r.duration) ?? '',
      };
    }),
  };
}

export function decodePrescriptionList(data: unknown): PrescriptionItem[] {
  if (!Array.isArray(data)) throw new RequestError('malformed');
  return data.map(decodePrescription);
}

export function decodeStopMedication(data: unknown): StopMedicationData {
  if (!isRecord(data)) throw new RequestError('malformed');
  const rawList = Array.isArray(data.instructions) ? data.instructions : [];
  return {
    prescriptionId: String(data.prescription_id ?? ''),
    stopMedicationNextTime: Boolean(data.stop_medication_next_time),
    instructions: rawList.map(r => {
      const item = isRecord(r) ? r : {};
      return {
        medicationToStop: optStr(item.medication_to_stop) ?? '',
        stopFromDate: optStr(item.stop_from_date),
        durationOffDays: optNum(item.duration_off_days),
        purpose: optStr(item.purpose) ?? 'Khac',
        otherPurposeDetails: optStr(item.other_purpose_details),
      };
    }),
  };
}

/* -------------------- Diaries, Gallery, Red Alert, Notifications, Profile -------------------- */
export type Uas7CycleSummary = {
  cycleId: number;
  startDate: string;
  endDate: string | null;
  cycleStatus: string | null;
  totalScore: number | null;
  daysLogged: number | null;
};

export type Uas7DailyLog = {
  scoreId: number;
  scoreDate: string;
  hssScore: number | null;
  issScore: number | null;
  dailyScore: number | null;
  medicationStatus: string | null;
  dailyStatus: string | null;
};

export type Uas7CycleDetail = {
  cycleId: number;
  startDate: string;
  endDate: string | null;
  cycleStatus: string | null;
  eligibleDayCount: number | null;
  logs: Uas7DailyLog[];
};

export type Uas7PatientScoreItem = {
  scoreId: number;
  cycleId: number | null;
  scoreDate: string;
  hssScore: number | null;
  issScore: number | null;
  totalScore: number | null;
  dailyStatus: string | null;
};

export function decodeUas7PatientScores(data: unknown): Uas7PatientScoreItem[] {
  if (!Array.isArray(data)) throw new RequestError('malformed');
  return data.map(row => {
    if (!isRecord(row)) throw new RequestError('malformed');
    const hss = optNum(row.hss_score ?? row.hss7_score);
    const iss = optNum(row.iss_score ?? row.iss7_score);
    const total = optNum(row.total_score ?? row.daily_uas_score ?? row.daily_score);
    return {
      scoreId: positiveInt(row.uas7_id ?? row.uas7_score_id ?? row.score_id ?? row.id) ?? 0,
      cycleId: positiveInt(row.cycle_id ?? row.tracking_cycle_id) ?? null,
      scoreDate: optStr(row.score_date ?? row.log_date) ?? '',
      hssScore: hss,
      issScore: iss,
      totalScore: total ?? (hss != null && iss != null ? hss + iss : null),
      dailyStatus: optStr(row.daily_status),
    };
  });
}

export function enrichUas7CyclesWithScores(
  cycles: readonly Uas7CycleSummary[],
  scores: readonly Uas7PatientScoreItem[],
): Uas7CycleSummary[] {
  const byCycle = new Map<number, Uas7PatientScoreItem[]>();
  for (const s of scores) {
    if (s.cycleId != null) {
      const list = byCycle.get(s.cycleId) ?? [];
      list.push(s);
      byCycle.set(s.cycleId, list);
    }
  }
  return cycles.map(c => {
    const matched = [...(byCycle.get(c.cycleId) ?? [])];
    // Include scores in the cycle's date range from earlier cancelled/completed cycles (BE-14) without duplicating dates.
    const seenDates = new Set(matched.map(s => s.scoreDate.slice(0, 10)).filter(Boolean));
    const start = c.startDate.slice(0, 10);
    const end = (c.endDate ?? '').slice(0, 10);
    if (start && end) {
      for (const s of scores) {
        const d = s.scoreDate.slice(0, 10);
        if (d && d >= start && d <= end && !seenDates.has(d)) {
          seenDates.add(d);
          matched.push(s);
        }
      }
    }
    const computedTotal =
      matched.length > 0 ? matched.reduce((acc, s) => acc + (s.totalScore ?? (s.hssScore ?? 0) + (s.issScore ?? 0)), 0) : null;
    return {
      ...c,
      totalScore: c.totalScore ?? computedTotal,
      daysLogged: matched.length > 0 ? Math.min(7, Math.max(c.daysLogged ?? 0, matched.length)) : c.daysLogged,
    };
  });
}

export function decodeUas7Cycles(data: unknown): Uas7CycleSummary[] {
  if (!Array.isArray(data)) throw new RequestError('malformed');
  return data.map(row => {
    if (!isRecord(row)) throw new RequestError('malformed');
    return {
      cycleId: positiveInt(row.cycle_id ?? row.uas7_cycle_id ?? row.id) ?? 0,
      startDate: optStr(row.start_date) ?? '',
      endDate: optStr(row.end_date),
      cycleStatus: optStr(row.cycle_status),
      totalScore: optNum(row.total_score ?? row.uas7_score),
      daysLogged: optNum(row.eligible_day_count ?? row.days_logged ?? row.logged_days),
    };
  });
}

export function decodeUas7CycleDetail(data: unknown): Uas7CycleDetail {
  if (!isRecord(data)) throw new RequestError('malformed');
  const rawLogs = Array.isArray(data.logs) ? data.logs : [];
  return {
    cycleId: positiveInt(data.cycle_id) ?? 0,
    startDate: optStr(data.start_date) ?? '',
    endDate: optStr(data.end_date),
    cycleStatus: optStr(data.cycle_status),
    eligibleDayCount: optNum(data.eligible_day_count),
    logs: rawLogs.map(row => {
      const r = isRecord(row) ? row : {};
      return {
        scoreId: positiveInt(r.uas7_id ?? r.uas7_score_id ?? r.score_id ?? r.id) ?? 0,
        scoreDate: optStr(r.score_date ?? r.log_date) ?? '',
        hssScore: optNum(r.hss_score ?? r.hss7_score),
        issScore: optNum(r.iss_score ?? r.iss7_score),
        dailyScore: optNum(r.daily_uas_score ?? r.daily_score ?? r.total_score),
        medicationStatus: optStr(r.medication_adherence_status ?? r.medication_status),
        dailyStatus: optStr(r.daily_status),
      };
    }),
  };
}

export type AttachmentItem = {
  attachmentId: number;
  recordId: number;
  originalFileName: string;
  fileUrl: string | null;
  fileFormat: string | null;
  mediaType: string | null;
  sizeBytes: number | null;
  purposeCategory: string | null;
  fileDescription: string | null;
  createdAt: string | null;
};

export function decodeAttachment(data: unknown): AttachmentItem {
  if (!isRecord(data)) throw new RequestError('malformed');
  return {
    attachmentId: positiveInt(data.attachment_id) ?? 0,
    recordId: positiveInt(data.record_id) ?? 0,
    originalFileName: optStr(data.original_file_name) ?? 'Tệp đính kèm',
    fileUrl: optStr(data.file_url),
    fileFormat: optStr(data.file_format),
    mediaType: optStr(data.media_type),
    sizeBytes: optNum(data.file_size_bytes),
    purposeCategory: optStr(data.purpose_category),
    fileDescription: optStr(data.file_description),
    createdAt: optStr(data.created_at),
  };
}

export function decodeAttachmentList(data: unknown): AttachmentItem[] {
  if (!Array.isArray(data)) throw new RequestError('malformed');
  return data.map(decodeAttachment);
}

export type Aas7LogItem = {
  id: number;
  scoreDate: string;
  totalScore: number | null;
  hadAngioedema: boolean | null;
  onsetTime: string | null;
  discomfortLevel: number | null;
  activityLimitation: number | null;
  appearanceImpact: number | null;
  overallSeverity: number | null;
};

export function decodeAas7Logs(data: unknown): Aas7LogItem[] {
  if (!Array.isArray(data)) throw new RequestError('malformed');
  return data.map(row => {
    if (!isRecord(row)) throw new RequestError('malformed');
    return {
      id: positiveInt(row.aas7_score_id ?? row.aas_id ?? row.id) ?? 0,
      scoreDate: optStr(row.tracking_date ?? row.score_date ?? row.log_date) ?? '',
      totalScore: optNum(row.daily_aas_score ?? row.total_score ?? row.daily_score),
      hadAngioedema: optBool(row.has_swelling_episode ?? row.had_angioedema),
      onsetTime: optStr(row.onset_time ?? row.onset_at),
      discomfortLevel: optNum(row.discomfort_level),
      activityLimitation: optNum(row.activity_limitation),
      appearanceImpact: optNum(row.appearance_impact),
      overallSeverity: optNum(row.overall_severity),
    };
  });
}

export type RedAlertHistoryItem = {
  sessionId: string;
  createdAt: string | null;
  hasAnaphylaxisRisk: boolean;
  routingResult: string | null;
  emergencyCallConfirmed: boolean | null;
  hasBreathingDifficulty: boolean;
  hasDizzinessOrChestTightness: boolean;
  hasLipTongueOrThroatSwelling: boolean;
  hasAbdominalPainOrPersistentVomiting: boolean;
};

export function decodeRedAlertHistory(data: unknown): RedAlertHistoryItem[] {
  if (!Array.isArray(data)) throw new RequestError('malformed');
  return data.map(row => {
    if (!isRecord(row)) throw new RequestError('malformed');
    const confirmed =
      optBool(row.confirmed_emergency_call) ??
      optBool(row.emergency_call_button_pressed) ??
      optBool(row.emergency_call_confirmed);
    return {
      sessionId: String(row.screening_id ?? row.application_session_id ?? row.session_id ?? row.id ?? ''),
      createdAt: optStr(row.completed_at ?? row.started_at ?? row.created_at ?? row.submitted_at),
      hasAnaphylaxisRisk: Boolean(row.has_anaphylaxis_risk),
      routingResult: optStr(row.routing_result),
      emergencyCallConfirmed: confirmed,
      hasBreathingDifficulty: Boolean(row.has_breathing_difficulty),
      hasDizzinessOrChestTightness: Boolean(row.has_dizziness_or_chest_tightness),
      hasLipTongueOrThroatSwelling: Boolean(row.has_lip_tongue_or_throat_swelling),
      hasAbdominalPainOrPersistentVomiting: Boolean(row.has_abdominal_pain_or_persistent_vomiting),
    };
  });
}

export type LesionEpisodeItem = {
  episodeId: number;
  name: string | null;
  startDate: string | null;
  endDate: string | null;
  occurrenceContext: string | null;
  otherOccurrenceContext: string | null;
  medicationUsedNearOnset: string | null;
  medicationDurationBeforeOnset: string | null;
  timeUnit: string | null;
  notes: string | null;
};

export type LesionLocationItem = {
  locationId: number;
  episodeId: number;
  bodyPart: string;
  onsetAt: string | null;
  relatedMedicineName: string | null;
  medicationDurationBeforeOnset: string | null;
  occurrenceContext: string | null;
  otherOccurrenceContext: string | null;
  timeUnit: string | null;
};

export type LesionPhotoItem = {
  photoId: number;
  episodeId: number | null;
  locationId: number | null;
  attachmentId: number | null;
  capturedAt: string | null;
  progressionStage: string | null;
  itchNrs: number | null;
  painNrs: number | null;
  burningNrs: number | null;
  whealCount: number | null;
  localAuasIndex: number | null;
  caption: string | null;
  fileUrl: string | null;
  fileName: string | null;
};

export function decodeLesionEpisode(row: unknown): LesionEpisodeItem {
  if (!isRecord(row)) throw new RequestError('malformed');
  return {
    episodeId: positiveInt(row.episode_id ?? row.lesion_episode_id ?? row.id) ?? 0,
    name: optStr(row.lesion_episode_name),
    startDate: optStr(row.onset_at ?? row.start_date ?? row.created_at),
    endDate: optStr(row.end_date),
    occurrenceContext: optStr(row.occurrence_context),
    otherOccurrenceContext: optStr(row.other_occurrence_context),
    medicationUsedNearOnset: optStr(row.medication_used_near_onset),
    medicationDurationBeforeOnset: optStr(row.medication_duration_before_onset),
    timeUnit: optStr(row.time_unit),
    notes: optStr(row.episode_details ?? row.notes ?? row.description),
  };
}

export function decodeLesionEpisodes(data: unknown): LesionEpisodeItem[] {
  if (!Array.isArray(data)) throw new RequestError('malformed');
  return data.map(decodeLesionEpisode);
}

export function decodeLesionLocation(row: unknown): LesionLocationItem {
  if (!isRecord(row)) throw new RequestError('malformed');
  return {
    locationId: positiveInt(row.location_id ?? row.lesion_location_id ?? row.id) ?? 0,
    episodeId: positiveInt(row.episode_id ?? row.lesion_episode_id) ?? 0,
    bodyPart: optStr(row.body_location ?? row.body_part ?? row.location_name ?? row.name) ?? 'Vị trí khác',
    onsetAt: optStr(row.onset_at),
    relatedMedicineName: optStr(row.related_medicine_name),
    medicationDurationBeforeOnset: optStr(row.medication_duration_before_onset),
    occurrenceContext: optStr(row.occurrence_context),
    otherOccurrenceContext: optStr(row.other_occurrence_context),
    timeUnit: optStr(row.time_unit),
  };
}

export function decodeLesionLocations(data: unknown): LesionLocationItem[] {
  if (!Array.isArray(data)) throw new RequestError('malformed');
  return data.map(decodeLesionLocation);
}

export function decodeLesionPhoto(row: unknown): LesionPhotoItem {
  if (!isRecord(row)) throw new RequestError('malformed');
  const att = isRecord(row.attachment) ? row.attachment : null;
  const stage = optStr(row.progression_stage);
  return {
    photoId: positiveInt(row.photo_id ?? row.lesion_photo_id ?? row.id) ?? 0,
    episodeId: positiveInt(row.episode_id ?? row.lesion_episode_id) ?? null,
    locationId: positiveInt(row.location_id ?? row.lesion_location_id) ?? null,
    attachmentId: positiveInt(row.attachment_id ?? att?.attachment_id) ?? null,
    capturedAt: optStr(row.captured_at ?? row.taken_at ?? row.created_at),
    progressionStage: stage,
    itchNrs: optNum(row.diem_ngua_nrs),
    painNrs: optNum(row.diem_dau_nrs),
    burningNrs: optNum(row.diem_bong_rat_nrs),
    whealCount: optNum(row.wheal_count),
    localAuasIndex: optNum(row.local_auas_index),
    caption: stage ?? optStr(row.caption ?? row.lesion_type ?? row.photo_angle),
    fileUrl: optStr(row.photo_url ?? att?.file_url ?? row.signed_url ?? row.file_url ?? row.image_url),
    fileName: optStr(row.file_name),
  };
}

export function decodeLesionPhotos(data: unknown): LesionPhotoItem[] {
  if (!Array.isArray(data)) throw new RequestError('malformed');
  return data.map(decodeLesionPhoto);
}

export type NotificationItem = {
  id: number;
  title: string;
  body: string;
  type: string;
  isRead: boolean;
  createdAt: string | null;
};

export function decodeNotificationPage(data: unknown): { items: NotificationItem[]; total: number } {
  if (!isRecord(data)) throw new RequestError('malformed');
  const raw = Array.isArray(data.items) ? data.items : Array.isArray(data.content) ? data.content : [];
  return {
    items: raw.map(row => {
      if (!isRecord(row)) throw new RequestError('malformed');
      return {
        id: positiveInt(row.notification_id ?? row.id) ?? 0,
        title: optStr(row.title) ?? 'Thông báo',
        body: optStr(row.body ?? row.message ?? row.content) ?? '',
        type: optStr(row.notification_type ?? row.type) ?? 'general',
        isRead: Boolean(row.is_read ?? row.read),
        createdAt: optStr(row.created_at),
      };
    }),
    total: optNum(data.total_items ?? data.totalElements) ?? raw.length,
  };
}

export type PersonProfile = {
  personId: number;
  fullName: string;
  phoneNumber: string;
  dateOfBirth: number | null;
  gender: string | null;
  provinceCity: string | null;
  wardCommune: string | null;
  streetAddress: string | null;
  avatarUrl: string | null;
};

export function decodePersonProfile(data: unknown): PersonProfile {
  if (!isRecord(data)) throw new RequestError('malformed');
  return {
    personId: positiveInt(data.person_id) ?? 0,
    fullName: optStr(data.full_name) ?? '',
    phoneNumber: optStr(data.phone_number) ?? '',
    dateOfBirth: optNum(data.date_of_birth),
    gender: optStr(data.gender),
    provinceCity: optStr(data.province_city),
    wardCommune: optStr(data.ward_commune),
    streetAddress: optStr(data.street_address),
    avatarUrl: optStr(data.avatar_url),
  };
}
