import type { Reply } from '../auth/contracts.ts';
import type { SessionAccess } from '../auth/session.ts';
import type { ProfileAccess } from '../profile/contracts.ts';

export const filledByRoles = ['patient', 'doctor', 'patdoc'] as const;
export type FilledBy = typeof filledByRoles[number];

export const questionTypes = ['radio', 'checkbox', 'text', 'textarea', 'number'] as const;
export type QuestionType = typeof questionTypes[number];

export type DynamicFormsSourceMode = 'mock' | 'remote';

export const templateFreshness = 24 * 60 * 60 * 1000;
export const templateRetention = 7 * 24 * 60 * 60 * 1000;
export const answerFreshness = 5 * 60 * 1000;
export const answerRetention = 24 * 60 * 60 * 1000;

export function dynamicFormsEnabled(authSource: 'mock' | 'remote', flag?: string): boolean {
  return authSource === 'remote' || (authSource === 'mock' && flag === '1');
}

export const canViewDynamicForms = (role: string) =>
  role === 'benh_nhan' || role === 'bac_si' || role === 'admin';

export const canDesignTemplates = (role: string) => role === 'admin';

export const isFilledBy = (value: unknown): value is FilledBy =>
  filledByRoles.some((item) => item === value);

export const isQuestionType = (value: unknown): value is QuestionType =>
  questionTypes.some((item) => item === value);

export function canEditSection(role: string, filledBy: FilledBy, recordStatus?: string): boolean {
  const closed = recordStatus === 'completed' || recordStatus === 'cancelled';
  if (role === 'benh_nhan') {
    if (closed) return false;
    return filledBy === 'patient' || filledBy === 'patdoc';
  }
  if (role === 'bac_si' || role === 'admin') {
    return filledBy === 'doctor' || filledBy === 'patdoc';
  }
  return false;
}

export type FormOption = {
  id?: string;
  optionText: string;
  optionValue: string;
  order: number;
  triggerImageUpload: boolean;
};

export type FormQuestion = {
  id?: string;
  sectionId: string;
  questionId: string;
  questionText: string;
  typeQuestion: QuestionType;
  order: number;
  isRequired: boolean;
  parentQuestionId: string | null;
  showIfAnswer: string | null;
  allowImage: boolean;
  placeholder?: string;
  helpText?: string;
  options: FormOption[];
};

export type FormSection = {
  sectionId: string;
  templateId: string;
  title: string;
  order: number;
  isRequired: boolean;
  filledBy: FilledBy;
  questions: FormQuestion[];
};

export type TemplateSummary = {
  templateId: string;
  codeTemplate: string;
  name: string;
  description: string;
  version: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type TemplateDetail = TemplateSummary & {
  sections: FormSection[];
};

export type RecordAnswer = {
  id: string;
  medicalRecordId: string;
  answeredBy: string;
  createdAt: string;
  updatedAt: string;
  questionId: string;
  questionOptionId?: number;
  answerText?: string;
  answerValue?: Record<string, unknown>;
};

export type AnswerValueEntry = {
  questionOptionId?: number;
  optionValue?: string;
  selectedValues?: string[];
  answerText?: string;
  attachmentIds?: string[];
};

export type AnswerMap = Record<string, AnswerValueEntry>;

export type AnswerDraft = {
  recordId: string;
  templateId: string;
  templateVersion: string;
  answers: AnswerMap;
  savedAt: number;
};

export type DraftMigrationReport = {
  fromVersion: string;
  toVersion: string;
  matchedQuestionIds: string[];
  changedQuestionIds: string[];
  removedQuestionIds: string[];
  migratedAnswers: AnswerMap;
};

export type AnswerWireItem = {
  question_id: string;
  question_option_id?: number;
  answer_text?: string;
  answer_value?: Record<string, unknown>;
};

export type PutAnswersWireBody = {
  answers: AnswerWireItem[];
  template_id?: string;
  template_version?: string;
  submit?: boolean;
};

export type TemplateWireBody = {
  code_template: string;
  name: string;
  description: string;
  version: string;
  is_active: '0' | '1';
};

export type SectionWireBody = {
  title: string;
  order: string;
  is_required: '0' | '1';
  filled_by: FilledBy;
};

export type OptionWireBody = {
  option_text: string;
  option_value: string;
  order: string;
  trigger_image_upload: '0' | '1';
};

export type QuestionWireBody = {
  question_id: string;
  question_text: string;
  type_question: QuestionType;
  order: string;
  is_required: '0' | '1';
  parent_question_id: string | null;
  show_if_answer: string | null;
  allow_image: '0' | '1';
  placeholder?: string;
  help_text?: string;
  options: OptionWireBody[];
};

export type DynamicFormsScope = {
  accountId: string;
  role: string;
  environment: string;
  source: DynamicFormsSourceMode;
  authorize?: ProfileAccess['authorize'];
  recordId?: string;
};

export type DynamicFormsAccess = SessionAccess & Partial<Pick<ProfileAccess, 'authorize'>>;

export interface DynamicFormsSource {
  getAnswers(scope: DynamicFormsScope, recordId: string, signal: AbortSignal): Promise<Reply>;
  putAnswers(scope: DynamicFormsScope, recordId: string, body: PutAnswersWireBody, signal: AbortSignal): Promise<Reply>;
  createTemplate(scope: DynamicFormsScope, body: TemplateWireBody, signal: AbortSignal): Promise<Reply>;
  listTemplates(scope: DynamicFormsScope, isActive: '0' | '1' | undefined, signal: AbortSignal): Promise<Reply>;
  getTemplate(scope: DynamicFormsScope, templateId: string, signal: AbortSignal): Promise<Reply>;
  updateTemplate(scope: DynamicFormsScope, templateId: string, body: TemplateWireBody, signal: AbortSignal): Promise<Reply>;
  deleteTemplate(scope: DynamicFormsScope, templateId: string, signal: AbortSignal): Promise<Reply>;
  createSection(scope: DynamicFormsScope, templateId: string, body: SectionWireBody, signal: AbortSignal): Promise<Reply>;
  updateSection(scope: DynamicFormsScope, sectionId: string, body: SectionWireBody, signal: AbortSignal): Promise<Reply>;
  deleteSection(scope: DynamicFormsScope, sectionId: string, signal: AbortSignal): Promise<Reply>;
  createQuestion(scope: DynamicFormsScope, sectionId: string, body: QuestionWireBody, signal: AbortSignal): Promise<Reply>;
  updateQuestion(scope: DynamicFormsScope, questionId: string, body: QuestionWireBody, signal: AbortSignal): Promise<Reply>;
  deleteQuestion(scope: DynamicFormsScope, questionId: string, signal: AbortSignal): Promise<Reply>;
}

export type DynamicFormIssue =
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
  | 'template-in-use'
  | 'duplicate-code'
  | 'uncertain'
  | 'storage'
  | 'timeout';

export class DynamicFormError extends Error {
  readonly issue: DynamicFormIssue;
  readonly code?: string;

  constructor(issue: DynamicFormIssue, code?: string) {
    super(issue);
    this.issue = issue;
    this.code = code;
  }
}

export function normalizeStringId(value: unknown): string {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return String(value);
  if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  throw new DynamicFormError('data');
}

export function parseFlag(value: unknown): boolean {
  if (value === '1' || value === 1 || value === true) return true;
  if (value === '0' || value === 0 || value === false) return false;
  throw new DynamicFormError('data');
}

export function formatFlag(value: boolean): '0' | '1' {
  return value ? '1' : '0';
}

export function parseOrder(value: unknown): number {
  const numeric = typeof value === 'number' ? value : typeof value === 'string' && /^\d+$/.test(value.trim())
    ? Number(value.trim()) : Number.NaN;
  if (!Number.isSafeInteger(numeric) || numeric <= 0) throw new DynamicFormError('data');
  return numeric;
}

export type ParsedCondition =
  | { kind: 'equals'; value: string }
  | { kind: 'in'; values: string[] }
  | { kind: 'includes'; value: string };

export function parseShowIfCondition(showIfAnswer: string | null): ParsedCondition | null {
  if (showIfAnswer === null || showIfAnswer.trim() === '') return null;
  const trimmed = showIfAnswer.trim();
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (typeof parsed === 'string') return { kind: 'equals', value: parsed };
    if (Array.isArray(parsed) && parsed.every((item) => typeof item === 'string')) {
      return { kind: 'in', values: parsed };
    }
    if (typeof parsed === 'object' && parsed !== null) {
      const record = parsed as Record<string, unknown>;
      if (typeof record.equals === 'string') return { kind: 'equals', value: record.equals };
      if (Array.isArray(record.in) && record.in.every((item) => typeof item === 'string')) {
        return { kind: 'in', values: record.in };
      }
      if (typeof record.includes === 'string') return { kind: 'includes', value: record.includes };
    }
  } catch {
    return { kind: 'equals', value: trimmed };
  }
  return { kind: 'equals', value: trimmed };
}

function answerMatchesCondition(entry: AnswerValueEntry | undefined, condition: ParsedCondition): boolean {
  if (!entry) return false;
  const candidateValues: string[] = [];
  if (entry.optionValue !== undefined && entry.optionValue !== '') candidateValues.push(entry.optionValue);
  if (entry.selectedValues) candidateValues.push(...entry.selectedValues);
  if (entry.answerText !== undefined && entry.answerText.trim() !== '') candidateValues.push(entry.answerText.trim());
  if (candidateValues.length === 0) return false;

  if (condition.kind === 'equals') return candidateValues.includes(condition.value);
  if (condition.kind === 'in') return candidateValues.some((value) => condition.values.includes(value));
  return candidateValues.includes(condition.value);
}

/**
 * Pure visibility engine (reusable by F05): evaluates parent_question_id + show_if_answer
 * recursively across all sections. If a parent is hidden, its descendants are hidden too.
 */
export function evaluateQuestionVisibility(
  sections: readonly FormSection[],
  answers: AnswerMap,
): Set<string> {
  const byId = new Map<string, FormQuestion>();
  for (const section of sections) {
    for (const question of section.questions) {
      byId.set(question.questionId, question);
    }
  }

  const memo = new Map<string, boolean>();
  const visiting = new Set<string>();

  const isVisible = (questionId: string): boolean => {
    const cached = memo.get(questionId);
    if (cached !== undefined) return cached;
    const question = byId.get(questionId);
    if (!question) return false;
    if (!question.parentQuestionId) {
      memo.set(questionId, true);
      return true;
    }
    if (visiting.has(questionId)) return false;
    visiting.add(questionId);
    const parentVisible = isVisible(question.parentQuestionId);
    visiting.delete(questionId);
    if (!parentVisible) {
      memo.set(questionId, false);
      return false;
    }
    const condition = parseShowIfCondition(question.showIfAnswer);
    const result = condition ? answerMatchesCondition(answers[question.parentQuestionId], condition) : true;
    memo.set(questionId, result);
    return result;
  };

  const visible = new Set<string>();
  for (const questionId of byId.keys()) {
    if (isVisible(questionId)) visible.add(questionId);
  }
  return visible;
}

export function pruneHiddenAnswers(
  sections: readonly FormSection[],
  answers: AnswerMap,
): AnswerMap {
  const visible = evaluateQuestionVisibility(sections, answers);
  const pruned: AnswerMap = {};
  for (const [questionId, value] of Object.entries(answers)) {
    if (visible.has(questionId)) pruned[questionId] = value;
  }
  return pruned;
}

export function hasAnswerValue(question: FormQuestion, entry: AnswerValueEntry | undefined): boolean {
  if (!entry) return false;
  if (question.typeQuestion === 'radio') {
    return Boolean(entry.optionValue?.trim()) || entry.questionOptionId !== undefined;
  }
  if (question.typeQuestion === 'checkbox') {
    return Boolean(entry.selectedValues && entry.selectedValues.length > 0);
  }
  return Boolean(entry.answerText && entry.answerText.trim().length > 0);
}

export function validateVisibleRequiredAnswers(
  sections: readonly FormSection[],
  answers: AnswerMap,
  role: string,
  recordStatus?: string,
): string[] {
  const visible = evaluateQuestionVisibility(sections, answers);
  const missing: string[] = [];
  for (const section of sections) {
    if (!canEditSection(role, section.filledBy, recordStatus)) continue;
    for (const question of section.questions) {
      if (!visible.has(question.questionId)) continue;
      if (question.isRequired && !hasAnswerValue(question, answers[question.questionId])) {
        missing.push(question.questionId);
      }
    }
  }
  return missing;
}

export function buildSubmitAnswersPayload(
  sections: readonly FormSection[],
  answers: AnswerMap,
  role: string,
  recordStatus?: string,
): PutAnswersWireBody {
  const visible = evaluateQuestionVisibility(sections, answers);
  const items: AnswerWireItem[] = [];

  for (const section of sections) {
    if (!canEditSection(role, section.filledBy, recordStatus)) continue;
    for (const question of section.questions) {
      if (!visible.has(question.questionId)) continue;
      const entry = answers[question.questionId];
      if (!hasAnswerValue(question, entry)) continue;

      if (question.typeQuestion === 'radio') {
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
        const num = Number(text);
        if (!Number.isFinite(num)) throw new DynamicFormError('validation');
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

export function answersToMap(
  sections: readonly FormSection[],
  answers: readonly RecordAnswer[],
): AnswerMap {
  const byId = new Map<string, FormQuestion>();
  for (const section of sections) {
    for (const question of section.questions) {
      byId.set(question.questionId, question);
    }
  }

  const map: AnswerMap = {};
  for (const answer of answers) {
    const question = byId.get(answer.questionId);
    const rawValue = answer.answerValue;
    const attachmentIds = Array.isArray(rawValue?.attachment_ids)
      ? rawValue.attachment_ids.filter((id): id is string => typeof id === 'string')
      : undefined;

    if (question?.typeQuestion === 'radio') {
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

/**
 * Pure graph validator: enforces unique code_template (when provided), positive unique section order,
 * existing parent_question_id, and DFS cycle detection.
 */
export function validateTemplateGraph(
  sections: readonly FormSection[],
  options?: { existingCodes?: readonly string[]; candidateCode?: string },
): void {
  if (options?.candidateCode !== undefined) {
    const normalized = options.candidateCode.trim();
    if (!normalized) throw new DynamicFormError('validation');
    if (options.existingCodes?.some((code) => code.trim().toLowerCase() === normalized.toLowerCase())) {
      throw new DynamicFormError('duplicate-code');
    }
  }

  const sectionOrders = new Set<number>();
  const questionsById = new Map<string, FormQuestion>();

  for (const section of sections) {
    if (!section.title.trim() || !Number.isSafeInteger(section.order) || section.order <= 0) {
      throw new DynamicFormError('validation');
    }
    if (sectionOrders.has(section.order)) throw new DynamicFormError('validation');
    sectionOrders.add(section.order);

    const questionOrders = new Set<number>();
    for (const question of section.questions) {
      if (!question.questionId.trim() || !question.questionText.trim() ||
          !Number.isSafeInteger(question.order) || question.order <= 0) {
        throw new DynamicFormError('validation');
      }
      if (questionOrders.has(question.order) || questionsById.has(question.questionId)) {
        throw new DynamicFormError('validation');
      }
      questionOrders.add(question.order);
      questionsById.set(question.questionId, question);
    }
  }

  for (const question of questionsById.values()) {
    if (question.parentQuestionId !== null) {
      if (question.parentQuestionId === question.questionId || !questionsById.has(question.parentQuestionId)) {
        throw new DynamicFormError('validation');
      }
    }
  }

  // DFS cycle detection (0 = unvisited, 1 = visiting, 2 = visited)
  const color = new Map<string, number>();
  const hasCycle = (id: string): boolean => {
    const state = color.get(id) ?? 0;
    if (state === 1) return true;
    if (state === 2) return false;
    color.set(id, 1);
    const parentId = questionsById.get(id)?.parentQuestionId ?? null;
    if (parentId !== null && hasCycle(parentId)) return true;
    color.set(id, 2);
    return false;
  };

  for (const id of questionsById.keys()) {
    if (hasCycle(id)) throw new DynamicFormError('validation');
  }
}

/**
 * Pure draft reconciliation engine when a template upgrades from v1 to v2.
 * Never rewrites question IDs automatically; separates matched vs changed vs removed questions.
 */
export function reconcileDraftWithTemplate(
  draft: AnswerDraft,
  nextTemplate: TemplateDetail,
): DraftMigrationReport {
  const nextQuestions = new Map<string, FormQuestion>();
  for (const section of nextTemplate.sections) {
    for (const question of section.questions) {
      nextQuestions.set(question.questionId, question);
    }
  }

  const matchedQuestionIds: string[] = [];
  const changedQuestionIds: string[] = [];
  const removedQuestionIds: string[] = [];
  const migratedAnswers: AnswerMap = {};

  for (const [questionId, entry] of Object.entries(draft.answers)) {
    const target = nextQuestions.get(questionId);
    if (!target) {
      removedQuestionIds.push(questionId);
      continue;
    }

    if (target.typeQuestion === 'radio') {
      const optionValues = new Set(target.options.map((o) => o.optionValue));
      const matchedOpt = entry.optionValue
        ? target.options.find((o) => o.optionValue === entry.optionValue)
        : undefined;
      if (matchedOpt && optionValues.has(matchedOpt.optionValue)) {
        matchedQuestionIds.push(questionId);
        migratedAnswers[questionId] = {
          ...entry,
          ...(matchedOpt.id && /^\d+$/.test(matchedOpt.id) ? { questionOptionId: Number(matchedOpt.id) } : {}),
        };
      } else {
        changedQuestionIds.push(questionId);
      }
    } else if (target.typeQuestion === 'checkbox') {
      const optionValues = new Set(target.options.map((o) => o.optionValue));
      const selected = entry.selectedValues ?? [];
      if (selected.length > 0 && selected.every((v) => optionValues.has(v))) {
        matchedQuestionIds.push(questionId);
        migratedAnswers[questionId] = { ...entry, selectedValues: [...selected] };
      } else {
        changedQuestionIds.push(questionId);
      }
    } else if (entry.answerText !== undefined) {
      matchedQuestionIds.push(questionId);
      migratedAnswers[questionId] = { ...entry };
    } else {
      changedQuestionIds.push(questionId);
    }
  }

  return {
    fromVersion: draft.templateVersion,
    toVersion: nextTemplate.version,
    matchedQuestionIds,
    changedQuestionIds,
    removedQuestionIds,
    migratedAnswers: pruneHiddenAnswers(nextTemplate.sections, migratedAnswers),
  };
}
