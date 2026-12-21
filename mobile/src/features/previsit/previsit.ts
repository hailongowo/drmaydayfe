import { object, RequestError } from '@/core/http/contracts/decode';
import { positiveInt } from '@/shared/utils/dates';

export const ADHERENCE_OPTIONS = [
  { id: 'dung_deu', label: 'Có, dùng đều đặn đúng như đơn' },
  { id: 'dung_khong_deu', label: 'Có dùng nhưng không đều đặn' },
  { id: 'tu_dung_thuoc', label: 'Đã tự dừng thuốc giữa chừng' },
  { id: 'khong_duoc_ke_don', label: 'Không được kê đơn thuốc ở lần khám trước' },
] as const;

export const NON_ADHERENCE_REASONS = [
  { id: 'quen_uong', label: 'Quên uống thuốc' },
  { id: 'tu_dung_giam_lieu', label: 'Thấy đỡ nên tự dừng/giảm liều' },
  { id: 'tac_dung_phu', label: 'Gặp tác dụng phụ khó chịu' },
  { id: 'dung_khong_do', label: 'Dùng một thời gian nhưng không thấy đỡ' },
  { id: 'khong_mua_duoc', label: 'Không mua được thuốc (hết hàng/giá cao)' },
  { id: 'khac', label: 'Lý do khác' },
] as const;

export const TREATMENT_RESPONSE_OPTIONS = [
  { id: 'het_trieu_chung', label: 'Hết hẳn triệu chứng' },
  { id: 'do_nhieu', label: 'Đỡ nhiều' },
  { id: 'do_mot_phan', label: 'Đỡ một phần' },
  { id: 'khong_do', label: 'Không đỡ' },
  { id: 'nang_hon', label: 'Nặng hơn trước' },
] as const;

export type PreVisitReport = {
  reportId: number;
  examId: number;
  recordId: number;
  followUpDate: string | null;
  medicationAdherence: string;
  nonAdherenceReasons: string[];
  nonAdherenceOtherReason: string | null;
  hasSideEffects: boolean;
  sideEffectsDescription: string | null;
  treatmentResponse: string;
  questionForDoctor: string | null;
  locked: boolean;
  updatedAt: string | null;
};

export type PreVisitDraft = {
  medicationAdherence: string;
  nonAdherenceReasons: string[];
  nonAdherenceOtherReason: string;
  hasSideEffects: 'true' | 'false' | '';
  sideEffectsDescription: string;
  treatmentResponse: string;
  questionForDoctor: string;
};

export const EMPTY_PRE_VISIT_DRAFT: PreVisitDraft = {
  medicationAdherence: '',
  nonAdherenceReasons: [],
  nonAdherenceOtherReason: '',
  hasSideEffects: '',
  sideEffectsDescription: '',
  treatmentResponse: '',
  questionForDoctor: '',
};

function optStr(v: unknown): string | null {
  if (v == null) return null;
  if (typeof v !== 'string') throw new RequestError('malformed');
  return v;
}

export function needsNonAdherenceReasons(adherence: string): boolean {
  return adherence === 'dung_khong_deu' || adherence === 'tu_dung_thuoc';
}

export function decodePreVisitReport(expectedExamId?: number) {
  return (data: unknown): PreVisitReport => {
    if (!object(data)) throw new RequestError('malformed');
    const reportId = positiveInt(data.report_id);
    const examId = positiveInt(data.exam_id);
    const recordId = positiveInt(data.record_id);
    if (!reportId || !examId || !recordId) throw new RequestError('malformed');
    if (expectedExamId !== undefined && examId !== expectedExamId) throw new RequestError('malformed');
    if (
      typeof data.medication_adherence !== 'string' ||
      typeof data.has_side_effects !== 'boolean' ||
      typeof data.treatment_response !== 'string'
    ) {
      throw new RequestError('malformed');
    }
    const reasons = Array.isArray(data.non_adherence_reasons)
      ? data.non_adherence_reasons.filter((x): x is string => typeof x === 'string')
      : [];
    return {
      reportId,
      examId,
      recordId,
      followUpDate: optStr(data.follow_up_date),
      medicationAdherence: data.medication_adherence,
      nonAdherenceReasons: reasons,
      nonAdherenceOtherReason: optStr(data.non_adherence_other_reason),
      hasSideEffects: data.has_side_effects,
      sideEffectsDescription: optStr(data.side_effects_description),
      treatmentResponse: data.treatment_response,
      questionForDoctor: optStr(data.question_for_doctor),
      locked: Boolean(data.locked),
      updatedAt: optStr(data.updated_at),
    };
  };
}

export function validatePreVisitDraft(draft: PreVisitDraft) {
  const errors: string[] = [];
  const adherenceSet = new Set<string>(ADHERENCE_OPTIONS.map(o => o.id));
  const responseSet = new Set<string>(TREATMENT_RESPONSE_OPTIONS.map(o => o.id));

  if (!adherenceSet.has(draft.medicationAdherence)) {
    errors.push('Chọn tình trạng dùng thuốc từ lần khám trước.');
  }

  const requireReasons = needsNonAdherenceReasons(draft.medicationAdherence);
  if (requireReasons && draft.nonAdherenceReasons.length === 0) {
    errors.push('Chọn ít nhất một lý do không dùng thuốc đều đặn.');
  }
  if (requireReasons && draft.nonAdherenceReasons.includes('khac') && !draft.nonAdherenceOtherReason.trim()) {
    errors.push('Nhập chi tiết lý do khác.');
  }

  if (draft.hasSideEffects !== 'true' && draft.hasSideEffects !== 'false') {
    errors.push('Chọn có hoặc không gặp tác dụng phụ.');
  }
  if (draft.hasSideEffects === 'true') {
    const desc = draft.sideEffectsDescription.trim();
    if (!desc) errors.push('Mô tả tác dụng phụ bạn gặp phải.');
    else if (desc.length > 1000) errors.push('Mô tả tác dụng phụ tối đa 1000 ký tự.');
  }

  if (!responseSet.has(draft.treatmentResponse)) {
    errors.push('Chọn mức độ đáp ứng với phác đồ hiện tại.');
  }

  if (draft.questionForDoctor.trim().length > 2000) {
    errors.push('Câu hỏi cho bác sĩ tối đa 2000 ký tự.');
  }

  const valid = errors.length === 0;
  const body: Record<string, unknown> | undefined = valid
    ? {
      medication_adherence: draft.medicationAdherence,
      ...(requireReasons
        ? {
          non_adherence_reasons: draft.nonAdherenceReasons,
          ...(draft.nonAdherenceReasons.includes('khac')
            ? { non_adherence_other_reason: draft.nonAdherenceOtherReason.trim() }
            : {}),
        }
        : {}),
      has_side_effects: draft.hasSideEffects === 'true',
      ...(draft.hasSideEffects === 'true'
        ? { side_effects_description: draft.sideEffectsDescription.trim() }
        : {}),
      treatment_response: draft.treatmentResponse,
      ...(draft.questionForDoctor.trim()
        ? { question_for_doctor: draft.questionForDoctor.trim() }
        : {}),
    }
    : undefined;

  return { valid, errors, body };
}

export function adherenceLabel(id: string): string {
  return ADHERENCE_OPTIONS.find(o => o.id === id)?.label ?? id;
}

export function responseLabel(id: string): string {
  return TREATMENT_RESPONSE_OPTIONS.find(o => o.id === id)?.label ?? id;
}

export function reasonLabel(id: string): string {
  return NON_ADHERENCE_REASONS.find(o => o.id === id)?.label ?? id;
}
