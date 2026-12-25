import { object, RequestError } from '@/core/http/contracts/decode';
import { positiveInt } from '@/shared/utils/dates';

export type PromsData = {
  promsId: number;
  examId: number;
  uctScore: number | null;
  aectScore: number | null;
  actLegacyScore: number | null;
  dlqiScore: number | null;
  cuQ2olScore: number | null;
  updatedAt: string | null;
};

export type ActivityAssessmentData = {
  assessmentId: number;
  examId: number;
  hasSevenDaysData: boolean | null;
  assessorName: string | null;
  assessedAt: string | null;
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

export type LabResultData = {
  labResultId: string;
  recordId: string;
  examId: string;
  wbc: number | null;
  crp: number | null;
  totalIge: number | null;
  nlr: number | null;
  plr: number | null;
  lymphocytes: number | null;
  neutrophils: number | null;
  platelets: number | null;
  acuteTryptase: number | null;
  baselineTryptase: number | null;
  autologousSerumSkinTestResult: string | null;
  antiTpo: number | null;
  tsh: number | null;
  ft4: number | null;
  ft3: number | null;
  esr1h: number | null;
  esr2h: number | null;
  eosinophils: number | null;
  basophils: number | null;
  thyroidUltrasound: string | null;
  otherTests: string | null;
  otherLabNotes: string | null;
};

function optNum(v: unknown): number | null {
  if (v == null) return null;
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function optStr(v: unknown): string | null {
  if (v == null) return null;
  return typeof v === 'string' ? v : String(v);
}

export function decodeProms(expectedExamId: number) {
  return (data: unknown): PromsData => {
    if (!object(data)) throw new RequestError('malformed');
    const promsId = positiveInt(data.proms_id);
    const examId = positiveInt(data.exam_id);
    if (!promsId || !examId || examId !== expectedExamId) throw new RequestError('malformed');
    return {
      promsId,
      examId,
      uctScore: optNum(data.uct_score),
      aectScore: optNum(data.aect_score),
      actLegacyScore: optNum(data.act_legacy_score),
      dlqiScore: optNum(data.dlqi_score),
      cuQ2olScore: optNum(data.cu_q2ol_score),
      updatedAt: optStr(data.updated_at),
    };
  };
}

export function decodeActivityAssessment(expectedExamId: number) {
  return (data: unknown): ActivityAssessmentData => {
    if (!object(data)) throw new RequestError('malformed');
    const assessmentId = positiveInt(data.assessment_id);
    const examId = positiveInt(data.exam_id);
    if (!assessmentId || !examId || examId !== expectedExamId) throw new RequestError('malformed');
    return {
      assessmentId,
      examId,
      hasSevenDaysData: typeof data.has_seven_days_data === 'boolean' ? data.has_seven_days_data : null,
      assessorName: optStr(data.assessor_name),
      assessedAt: optStr(data.assessed_at),
      hss7WithoutMed: optNum(data.hss7_wheal_without_medication),
      hss7RegularMed: optNum(data.hss7_wheal_with_regular_medication),
      hss7IrregularMed: optNum(data.hss7_wheal_with_irregular_medication),
      iss7WithoutMed: optNum(data.iss7_itch_without_medication),
      iss7RegularMed: optNum(data.iss7_itch_with_regular_medication),
      iss7IrregularMed: optNum(data.iss7_itch_with_irregular_medication),
      uas7WithoutMed: optNum(data.uas7_total_without_medication),
      uas7RegularMed: optNum(data.uas7_total_with_regular_medication),
      uas7IrregularMed: optNum(data.uas7_total_with_irregular_medication),
      notes: optStr(data.notes),
    };
  };
}

export function decodeLabResult(expectedExamId: number) {
  return (data: unknown): LabResultData => {
    if (!object(data)) throw new RequestError('malformed');
    const examId = positiveInt(data.exam_id);
    if (!examId || examId !== expectedExamId) throw new RequestError('malformed');
    return {
      labResultId: String(data.lab_result_id ?? ''),
      recordId: String(data.record_id ?? ''),
      examId: String(examId),
      wbc: optNum(data.wbc),
      crp: optNum(data.crp),
      totalIge: optNum(data.total_ige),
      nlr: optNum(data.nlr),
      plr: optNum(data.plr),
      lymphocytes: optNum(data.lymphocytes),
      neutrophils: optNum(data.neutrophils),
      platelets: optNum(data.platelets),
      acuteTryptase: optNum(data.acute_tryptase),
      baselineTryptase: optNum(data.baseline_tryptase),
      autologousSerumSkinTestResult: optStr(data.autologous_serum_skin_test_result),
      antiTpo: optNum(data.anti_tpo),
      tsh: optNum(data.tsh),
      ft4: optNum(data.ft4),
      ft3: optNum(data.ft3),
      esr1h: optNum(data.esr_1h),
      esr2h: optNum(data.esr_2h),
      eosinophils: optNum(data.eosinophils),
      basophils: optNum(data.basophils),
      thyroidUltrasound: optStr(data.thyroid_ultrasound),
      otherTests: optStr(data.other_tests),
      otherLabNotes: optStr(data.other_lab_notes),
    };
  };
}

function parseOptionalNonNegDecimal(raw: string, label: string, errors: string[]): number | undefined {
  const s = raw.trim();
  if (!s) return undefined;
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) {
    errors.push(`${label} phải là số không âm.`);
    return undefined;
  }
  return n;
}

export type LabResultsDraft = {
  wbc: string;
  crp: string;
  totalIge: string;
  lymphocytes: string;
  neutrophils: string;
  platelets: string;
  acuteTryptase: string;
  baselineTryptase: string;
  asst: string;
  antiTpo: string;
  tsh: string;
  ft4: string;
  ft3: string;
  otherTests: string;
  otherLabNotes: string;
};

export function validateLabResultsDraft(
  recordId: number,
  examId: number,
  recordType: 'CAP' | 'MAN',
  draft: LabResultsDraft,
) {
  const errors: string[] = [];
  const body: Record<string, unknown> = {
    record_id: recordId,
    exam_id: examId,
  };

  const wbc = parseOptionalNonNegDecimal(draft.wbc, 'WBC', errors);
  const crp = parseOptionalNonNegDecimal(draft.crp, 'CRP', errors);
  const totalIge = parseOptionalNonNegDecimal(draft.totalIge, 'Total IgE', errors);
  if (wbc !== undefined) body.wbc = wbc;
  if (crp !== undefined) body.crp = crp;
  if (totalIge !== undefined) body.total_ige = totalIge;
  if (draft.otherTests.trim()) body.other_tests = draft.otherTests.trim();
  if (draft.otherLabNotes.trim()) body.other_lab_notes = draft.otherLabNotes.trim();

  if (recordType === 'CAP') {
    const lym = parseOptionalNonNegDecimal(draft.lymphocytes, 'Lymphocytes', errors);
    const neu = parseOptionalNonNegDecimal(draft.neutrophils, 'Neutrophils', errors);
    const plt = parseOptionalNonNegDecimal(draft.platelets, 'Platelets', errors);
    const acute = parseOptionalNonNegDecimal(draft.acuteTryptase, 'Tryptase cấp', errors);
    const base = parseOptionalNonNegDecimal(draft.baselineTryptase, 'Tryptase nền', errors);
    if (lym !== undefined) body.lymphocytes = lym;
    if (neu !== undefined) body.neutrophils = neu;
    if (plt !== undefined) body.platelets = plt;
    if (acute !== undefined) body.acute_tryptase = acute;
    if (base !== undefined) body.baseline_tryptase = base;
  } else {
    const antiTpo = parseOptionalNonNegDecimal(draft.antiTpo, 'Anti-TPO', errors);
    const tsh = parseOptionalNonNegDecimal(draft.tsh, 'TSH', errors);
    const ft4 = parseOptionalNonNegDecimal(draft.ft4, 'FT4', errors);
    const ft3 = parseOptionalNonNegDecimal(draft.ft3, 'FT3', errors);
    if (draft.asst.trim()) body.autologous_serum_skin_test_result = draft.asst.trim();
    if (antiTpo !== undefined) body.anti_tpo = antiTpo;
    if (tsh !== undefined) body.tsh = tsh;
    if (ft4 !== undefined) body.ft4 = ft4;
    if (ft3 !== undefined) body.ft3 = ft3;
  }

  if (Object.keys(body).length <= 2 && errors.length === 0) {
    errors.push('Nhập ít nhất một chỉ số cận lâm sàng.');
  }

  const valid = errors.length === 0;
  return { valid, errors, body: valid ? body : undefined };
}

export type ActivityAssessmentDraft = {
  hasSevenDaysData: '' | 'true' | 'false';
  uas7WithoutMed: string;
  uas7RegularMed: string;
  uas7IrregularMed: string;
  notes: string;
};

export function validateActivityAssessmentDraft(examId: number, draft: ActivityAssessmentDraft) {
  const errors: string[] = [];
  const uas7Without = parseOptionalIntRange(draft.uas7WithoutMed, 'UAS7 không thuốc', 0, 42, errors);
  const uas7Regular = parseOptionalIntRange(draft.uas7RegularMed, 'UAS7 dùng đều', 0, 42, errors);
  const uas7Irregular = parseOptionalIntRange(draft.uas7IrregularMed, 'UAS7 không đều', 0, 42, errors);
  const hasSeven = draft.hasSevenDaysData === '' ? undefined : draft.hasSevenDaysData === 'true';
  const notes = draft.notes.trim() || undefined;

  if (
    hasSeven === undefined &&
    uas7Without === undefined &&
    uas7Regular === undefined &&
    uas7Irregular === undefined &&
    !notes &&
    errors.length === 0
  ) {
    errors.push('Nhập ít nhất một thông tin đánh giá hoạt động bệnh.');
  }

  const valid = errors.length === 0;
  return {
    valid,
    errors,
    body: valid
      ? {
        exam_id: examId,
        ...(hasSeven !== undefined ? { has_seven_days_data: hasSeven } : {}),
        ...(uas7Without !== undefined ? { uas7_total_without_medication: uas7Without } : {}),
        ...(uas7Regular !== undefined ? { uas7_total_with_regular_medication: uas7Regular } : {}),
        ...(uas7Irregular !== undefined ? { uas7_total_with_irregular_medication: uas7Irregular } : {}),
        ...(notes ? { notes } : {}),
      }
      : undefined,
  };
}

export type ExamFindingsDraft = {
  // CAP (A77)
  hasWheals: '' | 'true' | 'false';
  skinSymptoms: string;
  respiratorySymptoms: string;
  cardiovascularSymptoms: string;
  gastrointestinalSymptoms: string;
  // MAN (A80)
  currentlyHasWheals: '' | 'true' | 'false';
  currentlyHasAngioedema: '' | 'true' | 'false';
  spontaneousPredominant: '' | 'true' | 'false';
  followUpDiagnosis: string;
  whealLocations: string;
};

export function buildExamFindingsBody(
  examId: number,
  recordType: 'CAP' | 'MAN',
  draft: ExamFindingsDraft,
) {
  const body: Record<string, unknown> = { exam_id: String(examId) };
  if (recordType === 'CAP') {
    if (draft.hasWheals) body.has_wheals = draft.hasWheals === 'true';
    if (draft.skinSymptoms.trim()) body.skin_symptoms = draft.skinSymptoms.trim();
    if (draft.respiratorySymptoms.trim()) body.respiratory_symptoms = draft.respiratorySymptoms.trim();
    if (draft.cardiovascularSymptoms.trim()) body.cardiovascular_symptoms = draft.cardiovascularSymptoms.trim();
    if (draft.gastrointestinalSymptoms.trim()) body.gastrointestinal_symptoms = draft.gastrointestinalSymptoms.trim();
  } else {
    if (draft.currentlyHasWheals) body.currently_has_wheals = draft.currentlyHasWheals === 'true';
    if (draft.currentlyHasAngioedema) body.currently_has_angioedema = draft.currentlyHasAngioedema === 'true';
    if (draft.spontaneousPredominant) body.spontaneous_urticaria_predominant = draft.spontaneousPredominant === 'true';
    if (draft.followUpDiagnosis.trim()) body.follow_up_diagnosis = draft.followUpDiagnosis.trim();
    if (draft.whealLocations.trim()) body.wheal_locations = draft.whealLocations.trim();
  }
  return Object.keys(body).length > 1 ? body : null;
}

function parseOptionalIntRange(raw: string, label: string, min: number, max: number, errors: string[]): number | undefined {
  const s = raw.trim();
  if (!s) return undefined;
  if (!/^\d+$/.test(s)) {
    errors.push(`${label} phải là số nguyên.`);
    return undefined;
  }
  const n = Number(s);
  if (n < min || n > max) {
    errors.push(`${label} phải nằm trong khoảng ${min}–${max}.`);
    return undefined;
  }
  return n;
}

export function validatePromsDraft(examId: number, draft: {
  uct: string;
  aect: string;
  dlqi: string;
  cuQ2ol: string;
}) {
  const errors: string[] = [];
  const uct = parseOptionalIntRange(draft.uct, 'UCT', 0, 16, errors);
  const aect = parseOptionalIntRange(draft.aect, 'AECT', 0, 16, errors);
  const dlqi = parseOptionalIntRange(draft.dlqi, 'DLQI', 0, 30, errors);
  let cuQ2ol: number | undefined;
  if (draft.cuQ2ol.trim()) {
    const n = Number(draft.cuQ2ol.trim());
    if (!Number.isFinite(n) || n < 0 || n > 100) errors.push('CU-Q2oL phải nằm trong khoảng 0–100.');
    else cuQ2ol = n;
  }
  if (uct === undefined && aect === undefined && dlqi === undefined && cuQ2ol === undefined && errors.length === 0) {
    errors.push('Nhập ít nhất một điểm thang đo.');
  }
  const valid = errors.length === 0;
  return {
    valid,
    errors,
    body: valid
      ? {
        exam_id: examId,
        ...(uct !== undefined ? { uct_score: uct } : {}),
        ...(aect !== undefined ? { aect_score: aect } : {}),
        ...(dlqi !== undefined ? { dlqi_score: dlqi } : {}),
        ...(cuQ2ol !== undefined ? { cu_q2ol_score: cuQ2ol } : {}),
      }
      : undefined,
  };
}
