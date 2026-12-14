import { object, RequestError } from '@/core/http/contracts/decode';
import { pickerDate } from '@/shared/forms/values';
import { positiveInt } from '@/shared/utils/dates';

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
};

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
    };
  };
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
    errors.hasFever = 'Lượt khám đã lưu nhiệt độ sốt. Không thể tắt sốt vì API chưa hỗ trợ xóa nhiệt độ cũ.';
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
