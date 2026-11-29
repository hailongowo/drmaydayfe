import type { Reply } from '../auth/contracts.ts';
import type { SessionAccess } from '../auth/session.ts';
import type { ProfileAccess } from '../profile/contracts.ts';
import {
  canEditSection, evaluateQuestionVisibility, hasAnswerValue, pruneHiddenAnswers,
} from '../dynamic-forms/contracts.ts';
import type {
  AnswerValueEntry, AnswerWireItem, FormQuestion, FormSection, PutAnswersWireBody, RecordAnswer,
} from '../dynamic-forms/contracts.ts';
import type { Risk } from '../triage/state.ts';

export type IntakeBranch = 'A' | 'B';
export type IntakeSourceMode = 'mock' | 'remote';
export type IntakeProvenance = 'APP' | 'BACAP' | 'BAMAN' | 'BAMAN_SL' | 'MOI';
export type IntakeControl = 'photo_upload' | 'matrix_table' | 'system_output';
export type IntakeRecordStatus = 'draft' | 'pending' | 'in_progress' | 'completed' | 'cancelled';

export const intakeRecordStatuses: readonly IntakeRecordStatus[] = [
  'draft', 'pending', 'in_progress', 'completed', 'cancelled',
] as const;

export const intakeFreshness = 5 * 60 * 1000;
export const intakeRetention = 24 * 60 * 60 * 1000;

export const incompleteVisibleMessage = 'Hoàn tất câu hỏi đang hiển thị.';

export function patientIntakeEnabled(authSource: 'mock' | 'remote', flag?: string): boolean {
  return authSource === 'remote' || (authSource === 'mock' && flag === '1');
}

export function canUsePatientIntake(role: string): boolean {
  return role === 'benh_nhan';
}

export function isIntakeRecordStatus(value: unknown): value is IntakeRecordStatus {
  return typeof value === 'string' && intakeRecordStatuses.some((status) => status === value);
}

export type IntakeQuestion = FormQuestion & {
  provenance: IntakeProvenance;
  intakeControl?: IntakeControl;
  matrixColumns?: readonly string[];
  matrixDefaultRows?: number;
  matrixRowLabels?: readonly string[];
  systemText?: string;
};

export type IntakeSection = Omit<FormSection, 'questions'> & {
  code: string;
  provenance?: IntakeProvenance;
  questions: IntakeQuestion[];
};

export type IntakeTemplate = {
  branch: IntakeBranch;
  templateId: string;
  codeTemplate: string;
  name: string;
  version: string;
  description: string;
  sections: IntakeSection[];
};

export type MatrixRow = Record<string, string>;

export type IntakeAnswerEntry = AnswerValueEntry & {
  matrixRows?: MatrixRow[];
};

export type IntakeAnswerMap = Record<string, IntakeAnswerEntry>;

export type IntakePrefillFromTriage = {
  branch: IntakeBranch;
  weeks?: string;
  manifestation?: 'Mày đay' | 'Phù mạch' | 'Cả hai';
  lesionDuration?: string;
  risk: Risk;
  step3AttachmentIds?: string[];
};

export type IntakeRecordSummary = {
  recordId: string;
  templateId: string;
  branch: IntakeBranch;
  status: IntakeRecordStatus;
  updatedAt?: string;
};

export type IntakeDraft = {
  draftKey: string;
  recordId?: string;
  branch: IntakeBranch;
  templateId: string;
  templateVersion: string;
  answers: IntakeAnswerMap;
  savedAt: number;
};

export type CreateMyRecordWireBody = {
  template_id: string;
  answers: Array<{ question_id: string; answer_value: string }>;
};

export type CreateMyRecordResult = {
  recordId: string;
  templateId: string;
  status: IntakeRecordStatus;
};

export type PatientIntakeScope = {
  accountId: string;
  role: string;
  environment: string;
  source: IntakeSourceMode;
  authorize?: ProfileAccess['authorize'];
};

export type PatientIntakeAccess = SessionAccess & Partial<Pick<ProfileAccess, 'authorize'>>;

export interface PatientIntakeSource {
  createMyRecord(scope: PatientIntakeScope, body: CreateMyRecordWireBody, signal: AbortSignal): Promise<Reply>;
  getAnswers(scope: PatientIntakeScope, recordId: string, signal: AbortSignal): Promise<Reply>;
  putAnswers(scope: PatientIntakeScope, recordId: string, body: PutAnswersWireBody, signal: AbortSignal): Promise<Reply>;
  listKnownRecords?(scope: PatientIntakeScope): IntakeRecordSummary[];
  listRecords?(scope: PatientIntakeScope, signal: AbortSignal): Promise<Reply>;
}

export type PatientIntakeIssue =
  | 'validation'
  | 'required-answers'
  | 'data'
  | 'offline'
  | 'unsent'
  | 'offline-after'
  | 'expired'
  | 'forbidden'
  | 'missing'
  | 'server'
  | 'storage';

export class PatientIntakeError extends Error {
  readonly issue: PatientIntakeIssue;
  readonly code?: string;
  readonly status?: number;

  constructor(issue: PatientIntakeIssue, code?: string, status?: number) {
    super(issue);
    this.issue = issue;
    this.code = code;
    this.status = status;
  }
}

export function normalizeIntakeId(value: unknown): string {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return String(value);
  if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  throw new PatientIntakeError('data');
}

export function hasIntakeAnswerValue(question: IntakeQuestion, entry: IntakeAnswerEntry | undefined): boolean {
  if (question.intakeControl === 'system_output') return true;
  if (!entry) return false;
  if (question.intakeControl === 'photo_upload') {
    return Boolean(entry.attachmentIds && entry.attachmentIds.length > 0);
  }
  if (question.intakeControl === 'matrix_table') {
    return Boolean(entry.matrixRows?.some((row) => Object.values(row).some((val) => val.trim().length > 0)));
  }
  return hasAnswerValue(question, entry);
}

export function evaluateIntakeVisibility(
  sections: readonly IntakeSection[],
  answers: IntakeAnswerMap,
): Set<string> {
  return evaluateQuestionVisibility(sections, answers);
}

export function pruneIntakeHiddenAnswers(
  sections: readonly IntakeSection[],
  answers: IntakeAnswerMap,
): IntakeAnswerMap {
  return pruneHiddenAnswers(sections, answers) as IntakeAnswerMap;
}

export function validateIntakeRequiredAnswers(
  sections: readonly IntakeSection[],
  answers: IntakeAnswerMap,
  role: string,
  recordStatus?: IntakeRecordStatus,
): string[] {
  const visible = evaluateIntakeVisibility(sections, answers);
  const missing: string[] = [];
  for (const section of sections) {
    if (!canEditSection(role, section.filledBy, recordStatus)) continue;
    for (const question of section.questions) {
      if (question.intakeControl === 'system_output') continue;
      if (!visible.has(question.questionId)) continue;
      if (question.isRequired && !hasIntakeAnswerValue(question, answers[question.questionId])) {
        missing.push(question.questionId);
      }
    }
  }
  return missing;
}

export function buildIntakeSubmitPayload(
  sections: readonly IntakeSection[],
  answers: IntakeAnswerMap,
  role: string,
  recordStatus?: IntakeRecordStatus,
): PutAnswersWireBody {
  const pruned = pruneIntakeHiddenAnswers(sections, answers);
  const visible = evaluateIntakeVisibility(sections, pruned);
  const items: AnswerWireItem[] = [];

  for (const section of sections) {
    if (!canEditSection(role, section.filledBy, recordStatus)) continue;
    for (const question of section.questions) {
      if (question.intakeControl === 'system_output') continue;
      if (!visible.has(question.questionId)) continue;
      const entry = pruned[question.questionId];
      if (!hasIntakeAnswerValue(question, entry)) continue;

      if (question.intakeControl === 'photo_upload') {
        items.push({
          question_id: question.questionId,
          answer_value: { attachment_ids: entry.attachmentIds ?? [] },
        });
      } else if (question.intakeControl === 'matrix_table') {
        const nonEmptyRows = (entry.matrixRows ?? []).filter((row) =>
          Object.values(row).some((val) => val.trim().length > 0),
        );
        items.push({
          question_id: question.questionId,
          answer_value: { matrix_rows: nonEmptyRows },
        });
      } else if (question.typeQuestion === 'radio') {
        const matched = question.options.find(
          (opt) => (entry.optionValue && opt.optionValue === entry.optionValue) ||
            (entry.questionOptionId !== undefined && opt.id === String(entry.questionOptionId)),
        );
        const optionId = matched?.id && /^\d+$/.test(matched.id)
          ? Number(matched.id)
          : entry.questionOptionId;
        const item: AnswerWireItem = { question_id: question.questionId };
        if (optionId !== undefined && Number.isSafeInteger(optionId) && optionId > 0) {
          item.question_option_id = optionId;
        }
        if (matched?.optionValue || entry.optionValue) {
          item.answer_value = {
            option_value: matched?.optionValue ?? entry.optionValue,
            ...(entry.attachmentIds && entry.attachmentIds.length > 0 ? { attachment_ids: entry.attachmentIds } : {}),
          };
        }
        items.push(item);
      } else if (question.typeQuestion === 'checkbox') {
        items.push({
          question_id: question.questionId,
          answer_value: {
            selected_values: entry.selectedValues ?? [],
            ...(entry.attachmentIds && entry.attachmentIds.length > 0 ? { attachment_ids: entry.attachmentIds } : {}),
          },
        });
      } else if (question.typeQuestion === 'number') {
        const text = entry.answerText?.trim() ?? '';
        const num = Number(text.replace(',', '.'));
        if (!Number.isFinite(num)) throw new PatientIntakeError('validation');
        items.push({
          question_id: question.questionId,
          answer_text: text,
          answer_value: { number: num },
        });
      } else {
        items.push({
          question_id: question.questionId,
          answer_text: entry.answerText?.trim() ?? '',
          ...(entry.attachmentIds && entry.attachmentIds.length > 0
            ? { answer_value: { attachment_ids: entry.attachmentIds } } : {}),
        });
      }
    }
  }
  return { answers: items };
}

export function recordAnswersToIntakeMap(
  sections: readonly IntakeSection[],
  answers: readonly RecordAnswer[],
): IntakeAnswerMap {
  const byId = new Map<string, IntakeQuestion>();
  for (const section of sections) {
    for (const question of section.questions) {
      byId.set(question.questionId, question);
    }
  }

  const map: IntakeAnswerMap = {};
  for (const answer of answers) {
    const question = byId.get(answer.questionId);
    const rawValue = answer.answerValue;
    const attachmentIds = Array.isArray(rawValue?.attachment_ids)
      ? rawValue.attachment_ids.filter((id): id is string => typeof id === 'string')
      : undefined;

    if (question?.intakeControl === 'photo_upload') {
      if (attachmentIds && attachmentIds.length > 0) {
        map[answer.questionId] = { attachmentIds };
      }
    } else if (question?.intakeControl === 'matrix_table') {
      const rows = Array.isArray(rawValue?.matrix_rows)
        ? rawValue.matrix_rows.filter((row): row is MatrixRow =>
          typeof row === 'object' && row !== null &&
          Object.values(row as Record<string, unknown>).every((v) => typeof v === 'string'),
        )
        : [];
      map[answer.questionId] = { matrixRows: rows.map((row) => ({ ...row })) };
    } else if (question?.typeQuestion === 'radio') {
      const opt = question.options.find(
        (item) => (answer.questionOptionId !== undefined && item.id === String(answer.questionOptionId)) ||
          (typeof rawValue?.option_value === 'string' && item.optionValue === rawValue.option_value),
      );
      map[answer.questionId] = {
        ...(answer.questionOptionId !== undefined ? { questionOptionId: answer.questionOptionId } : {}),
        ...(opt?.optionValue ? { optionValue: opt.optionValue } : typeof rawValue?.option_value === 'string'
          ? { optionValue: rawValue.option_value } : {}),
        ...(attachmentIds && attachmentIds.length > 0 ? { attachmentIds } : {}),
      };
    } else if (question?.typeQuestion === 'checkbox') {
      const selected = Array.isArray(rawValue?.selected_values)
        ? rawValue.selected_values.filter((v): v is string => typeof v === 'string')
        : [];
      map[answer.questionId] = {
        selectedValues: selected,
        ...(attachmentIds && attachmentIds.length > 0 ? { attachmentIds } : {}),
      };
    } else {
      const text = answer.answerText ??
        (typeof rawValue?.number === 'number' ? String(rawValue.number) : undefined) ??
        (typeof rawValue?.option_value === 'string' ? rawValue.option_value : '');
      map[answer.questionId] = {
        ...(answer.questionOptionId !== undefined ? { questionOptionId: answer.questionOptionId } : {}),
        answerText: text,
        ...(attachmentIds && attachmentIds.length > 0 ? { attachmentIds } : {}),
      };
    }
  }
  return map;
}

export function buildPrefillAnswers(handoff: IntakePrefillFromTriage): IntakeAnswerMap {
  const prefill: IntakeAnswerMap = {};
  const { branch, weeks, manifestation, risk, step3AttachmentIds } = handoff;
  const allergenParts = [
    risk.food?.trim() ? `Thức ăn: ${risk.food.trim()}` : undefined,
    risk.medicine?.trim() ? `Thuốc: ${risk.medicine.trim()}` : undefined,
    risk.insect?.trim() ? `Côn trùng: ${risk.insect.trim()}` : undefined,
    risk.other?.trim() ? `Khác: ${risk.other.trim()}` : undefined,
  ].filter((part): part is string => Boolean(part));

  const conditions = risk.conditions ?? [];
  const hasAtopy = conditions.some((c) => c === 'Viêm da cơ địa' || c === 'Hen phế quản' || c === 'Viêm mũi dị ứng');

  if (branch === 'A') {
    if (weeks?.trim()) {
      prefill.A1_KHOI_PHAT = { answerText: `${weeks.trim()} tuần` };
    }
    const skinHistory: string[] = [];
    if (conditions.includes('Viêm da cơ địa')) skinHistory.push('viem_da_co_dia');
    if (conditions.includes('Rối loạn tế bào mast')) skinHistory.push('roi_loan_mast');
    if (skinHistory.length > 0) prefill.A2_DA_TIEN_SU = { selectedValues: skinHistory };

    const respHistory: string[] = [];
    if (conditions.includes('Hen phế quản')) respHistory.push('hen_phe_quan');
    if (conditions.includes('Bệnh phổi tắc nghẽn mạn tính')) respHistory.push('copd');
    if (conditions.includes('Viêm mũi dị ứng')) respHistory.push('viem_mui_di_ung');
    if (respHistory.length > 0) prefill.A3_HO_HAP_TIEN_SU = { selectedValues: respHistory };

    const cardioParts = conditions.filter((c) => c === 'Bệnh tim mạch' || c === 'Tiền sử ngất-choáng tái diễn');
    if (cardioParts.length > 0) prefill.A4_TUAN_HOAN_TIEN_SU = { answerText: cardioParts.join(', ') };

    if (step3AttachmentIds && step3AttachmentIds.length > 0) {
      prefill.A2_DA_ANH = { attachmentIds: [...step3AttachmentIds] };
    }
    return prefill;
  }

  // Branch B (Chronic: >= 6 weeks)
  if (weeks?.trim()) {
    prefill.B2_SO_TUAN = { answerText: weeks.trim() };
  }
  if (manifestation === 'Mày đay') {
    prefill.B2_BIEU_HIEN = { questionOptionId: 1, optionValue: 'san_phu' };
  } else if (manifestation === 'Phù mạch') {
    prefill.B2_BIEU_HIEN = { questionOptionId: 2, optionValue: 'phu_mach' };
  } else if (manifestation === 'Cả hai') {
    prefill.B2_BIEU_HIEN = { questionOptionId: 3, optionValue: 'ca_hai' };
  }

  if (step3AttachmentIds && step3AttachmentIds.length > 0) {
    if (manifestation === 'Mày đay' || manifestation === 'Cả hai') {
      prefill.B3_ANH_SAN_PHU = { attachmentIds: [...step3AttachmentIds] };
    }
    if (manifestation === 'Phù mạch' || manifestation === 'Cả hai') {
      prefill.B4_ANH_PHU_MACH = { attachmentIds: [...step3AttachmentIds] };
    }
  }

  if (hasAtopy) {
    prefill.B7_CO_DIA = { questionOptionId: 1, optionValue: 'co' };
    prefill.B7_CO_DIA_GHI_RO = {
      answerText: conditions.filter((c) => c === 'Viêm da cơ địa' || c === 'Hen phế quản' || c === 'Viêm mũi dị ứng').join(', '),
    };
  }

  const allergyDetails = [
    ...allergenParts,
    risk.history === 'Dị ứng (ghi rõ)' && risk.historyDetail?.trim() ? `Tiền sử dị ứng: ${risk.historyDetail.trim()}` : undefined,
  ].filter((part): part is string => Boolean(part));

  if (allergyDetails.length > 0) {
    prefill.B7_DI_UNG = { questionOptionId: 1, optionValue: 'co' };
    prefill.B7_DI_UNG_GHI_RO = { answerText: allergyDetails.join('; ') };
  } else if (risk.history === 'Không') {
    prefill.B7_DI_UNG = { questionOptionId: 2, optionValue: 'khong' };
  }

  if (risk.history === 'Phản vệ (ghi rõ)') {
    prefill.B7_PHAN_VE = { questionOptionId: 1, optionValue: 'co' };
    if (risk.historyDetail?.trim()) {
      prefill.B7_PHAN_VE_GHI_RO = { answerText: risk.historyDetail.trim() };
    }
  } else if (risk.history === 'Không') {
    prefill.B7_PHAN_VE = { questionOptionId: 2, optionValue: 'khong' };
  }

  return prefill;
}

export function buildCreateRecordAnswers(branch: IntakeBranch, answers: IntakeAnswerMap): CreateMyRecordWireBody['answers'] {
  const result: CreateMyRecordWireBody['answers'] = [
    { question_id: 'Q_THOI_GIAN', answer_value: branch === 'A' ? 'duoi_6_tuan' : 'tu_6_tuan' },
  ];
  const manifestation = answers.B2_BIEU_HIEN?.optionValue;
  if (branch === 'B' && manifestation) {
    result.push({ question_id: 'Q_BIEU_HIEN', answer_value: manifestation });
  }
  return result;
}
