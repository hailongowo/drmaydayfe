import { isObject } from '../auth/contracts.ts';
import type { Reply } from '../auth/contracts.ts';
import {
  DynamicFormError, isFilledBy, isQuestionType, normalizeStringId, parseFlag, parseOrder,
} from './contracts.ts';
import type {
  DynamicFormsScope, DynamicFormsSource, FormOption, FormQuestion, FormSection,
  PutAnswersWireBody, QuestionWireBody, RecordAnswer, SectionWireBody, TemplateDetail,
  TemplateSummary, TemplateWireBody,
} from './contracts.ts';

function readEnvelope(reply: Reply, okCodes: readonly string[] = ['1000']) {
  if (!isObject(reply.body) || typeof reply.body.code !== 'string') {
    throw new DynamicFormError(reply.status >= 500 ? 'server' : 'data');
  }
  const code = reply.body.code;
  if (reply.status === 401 || code === '3001' || code === '3002' || code === '3003') {
    throw new DynamicFormError('expired', code);
  }
  if (reply.status === 403 || code === '3102' || code === '3106') {
    throw new DynamicFormError('forbidden', code);
  }
  if (reply.status === 409) {
    if (code === '4007') throw new DynamicFormError('template-in-use', code);
    if (code === '4006') throw new DynamicFormError('duplicate-code', code);
    throw new DynamicFormError('template-in-use', code);
  }
  if (reply.status === 404 || code === '2006') {
    throw new DynamicFormError('missing', code);
  }
  if (reply.status === 400 || code === '2001' || code === '2002' || code === '2003') {
    throw new DynamicFormError('validation', code);
  }
  if (reply.status >= 500 || code === '9999') {
    throw new DynamicFormError('server', code);
  }
  if ((reply.status !== 200 && reply.status !== 201) || !okCodes.includes(code)) {
    throw new DynamicFormError('data', code);
  }
  return reply.body.data;
}

export function readOption(raw: unknown, camel = false): FormOption {
  if (!isObject(raw)) throw new DynamicFormError('data');
  const optionText = camel ? raw.optionText : raw.option_text;
  const optionValue = camel ? raw.optionValue : raw.option_value;
  if (typeof optionText !== 'string' || !optionText.trim() ||
      typeof optionValue !== 'string' || !optionValue.trim()) {
    throw new DynamicFormError('data');
  }
  const order = parseOrder(raw.order);
  const triggerImageUpload = parseFlag(camel ? raw.triggerImageUpload : raw.trigger_image_upload);
  const id = raw.id !== undefined && raw.id !== null ? normalizeStringId(raw.id) : undefined;
  return { ...(id ? { id } : {}), optionText, optionValue, order, triggerImageUpload };
}

export function readQuestion(raw: unknown, fallbackSectionId = '', camel = false): FormQuestion {
  if (!isObject(raw)) throw new DynamicFormError('data');
  const questionId = camel ? raw.questionId : raw.question_id;
  const questionText = camel ? raw.questionText : raw.question_text;
  const typeQuestion = camel ? raw.typeQuestion : raw.type_question;
  if (typeof questionId !== 'string' || !questionId.trim() ||
      typeof questionText !== 'string' || !questionText.trim() ||
      !isQuestionType(typeQuestion)) {
    throw new DynamicFormError('data');
  }
  const order = parseOrder(raw.order);
  const isRequired = parseFlag(camel ? raw.isRequired : raw.is_required);
  const allowImage = parseFlag(camel ? raw.allowImage : raw.allow_image);
  const rawParent = camel ? raw.parentQuestionId : raw.parent_question_id;
  const rawShowIf = camel ? raw.showIfAnswer : raw.show_if_answer;
  if (rawParent !== null && rawParent !== undefined && typeof rawParent !== 'string') {
    throw new DynamicFormError('data');
  }
  if (rawShowIf !== null && rawShowIf !== undefined && typeof rawShowIf !== 'string') {
    throw new DynamicFormError('data');
  }
  const rawOptions = raw.options;
  if (!Array.isArray(rawOptions)) throw new DynamicFormError('data');
  const sectionIdRaw = camel ? raw.sectionId : raw.section_id;
  const sectionId = sectionIdRaw !== undefined && sectionIdRaw !== null
    ? normalizeStringId(sectionIdRaw)
    : fallbackSectionId;
  const id = raw.id !== undefined && raw.id !== null ? normalizeStringId(raw.id) : undefined;
  const placeholder = typeof raw.placeholder === 'string' ? raw.placeholder : undefined;
  const helpTextRaw = camel ? raw.helpText : raw.help_text;
  const helpText = typeof helpTextRaw === 'string' ? helpTextRaw : undefined;

  return {
    ...(id ? { id } : {}),
    sectionId,
    questionId,
    questionText,
    typeQuestion,
    order,
    isRequired,
    parentQuestionId: rawParent ?? null,
    showIfAnswer: rawShowIf ?? null,
    allowImage,
    ...(placeholder ? { placeholder } : {}),
    ...(helpText ? { helpText } : {}),
    options: rawOptions.map((item) => readOption(item, camel)).sort((a, b) => a.order - b.order),
  };
}

export function readSection(raw: unknown, camel = false): FormSection {
  if (!isObject(raw)) throw new DynamicFormError('data');
  const sectionId = normalizeStringId(camel ? raw.sectionId : raw.section_id);
  const templateId = normalizeStringId(camel ? raw.templateId : raw.template_id);
  const title = raw.title;
  const filledBy = camel ? raw.filledBy : raw.filled_by;
  if (typeof title !== 'string' || !title.trim() || !isFilledBy(filledBy)) {
    throw new DynamicFormError('data');
  }
  const order = parseOrder(raw.order);
  const isRequired = parseFlag(camel ? raw.isRequired : raw.is_required);
  const rawQuestions = raw.questions;
  if (rawQuestions !== undefined && !Array.isArray(rawQuestions)) throw new DynamicFormError('data');
  const questions = Array.isArray(rawQuestions)
    ? rawQuestions.map((item) => readQuestion(item, sectionId, camel)).sort((a, b) => a.order - b.order)
    : [];

  return { sectionId, templateId, title, order, isRequired, filledBy, questions };
}

export function readTemplateSummary(raw: unknown, fallbackId?: string, camel = false): TemplateSummary {
  if (!isObject(raw)) throw new DynamicFormError('data');
  const codeTemplate = camel ? raw.codeTemplate : raw.code_template;
  const name = raw.name;
  const description = raw.description;
  const version = raw.version;
  const createdAt = camel ? raw.createdAt : raw.created_at;
  const updatedAt = camel ? raw.updatedAt : raw.updated_at;
  if (typeof codeTemplate !== 'string' || !codeTemplate.trim() ||
      typeof name !== 'string' || !name.trim() ||
      typeof description !== 'string' ||
      typeof version !== 'string' || !version.trim() ||
      typeof createdAt !== 'string' || typeof updatedAt !== 'string') {
    throw new DynamicFormError('data');
  }
  const isActive = parseFlag(camel ? raw.isActive : raw.is_active);
  const rawId = camel ? raw.templateId : (raw.template_id ?? raw.id);
  const templateId = rawId !== undefined && rawId !== null
    ? normalizeStringId(rawId)
    : (fallbackId ?? codeTemplate);

  return { templateId, codeTemplate, name, description, version, isActive, createdAt, updatedAt };
}

export function readTemplateDetail(raw: unknown, fallbackId?: string, camel = false): TemplateDetail {
  if (!isObject(raw) || !Array.isArray(raw.sections)) throw new DynamicFormError('data');
  const summary = readTemplateSummary(raw, fallbackId, camel);
  const sections = raw.sections.map((item) => readSection(item, camel)).sort((a, b) => a.order - b.order);
  return { ...summary, sections };
}

export function readRecordAnswer(raw: unknown, camel = false): RecordAnswer {
  if (!isObject(raw)) throw new DynamicFormError('data');
  const id = normalizeStringId(raw.id);
  const medicalRecordId = normalizeStringId(camel ? raw.medicalRecordId : raw.medical_record_id);
  const answeredBy = normalizeStringId(camel ? raw.answeredBy : raw.answered_by);
  const createdAt = camel ? raw.createdAt : raw.created_at;
  const updatedAt = camel ? raw.updatedAt : raw.updated_at;
  const questionId = camel ? raw.questionId : raw.question_id;
  if (typeof createdAt !== 'string' || typeof updatedAt !== 'string' ||
      typeof questionId !== 'string' || !questionId.trim()) {
    throw new DynamicFormError('data');
  }

  const rawOptionId = camel ? raw.questionOptionId : raw.question_option_id;
  let questionOptionId: number | undefined;
  if (rawOptionId !== undefined && rawOptionId !== null) {
    if (typeof rawOptionId !== 'number' || !Number.isSafeInteger(rawOptionId) || rawOptionId <= 0) {
      throw new DynamicFormError('data');
    }
    questionOptionId = rawOptionId;
  }

  const rawText = camel ? raw.answerText : raw.answer_text;
  if (rawText !== undefined && rawText !== null && typeof rawText !== 'string') {
    throw new DynamicFormError('data');
  }
  const rawValue = camel ? raw.answerValue : raw.answer_value;
  if (rawValue !== undefined && rawValue !== null && !isObject(rawValue)) {
    throw new DynamicFormError('data');
  }

  return {
    id,
    medicalRecordId,
    answeredBy,
    createdAt,
    updatedAt,
    questionId,
    ...(questionOptionId !== undefined ? { questionOptionId } : {}),
    ...(typeof rawText === 'string' ? { answerText: rawText } : {}),
    ...(isObject(rawValue) ? { answerValue: rawValue } : {}),
  };
}

export class DynamicFormsRepository {
  private readonly source: DynamicFormsSource;

  constructor(source: DynamicFormsSource) {
    this.source = source;
  }

  async getAnswers(scope: DynamicFormsScope, recordId: string, signal: AbortSignal): Promise<RecordAnswer[]> {
    const data = readEnvelope(await this.source.getAnswers(scope, recordId, signal));
    if (!Array.isArray(data)) throw new DynamicFormError('data');
    return data.map((item) => readRecordAnswer(item));
  }

  async putAnswers(
    scope: DynamicFormsScope,
    recordId: string,
    body: PutAnswersWireBody,
    signal: AbortSignal,
  ): Promise<number> {
    const data = readEnvelope(await this.source.putAnswers(scope, recordId, body, signal));
    if (!isObject(data) || typeof data.count !== 'number' || !Number.isSafeInteger(data.count) || data.count < 0) {
      throw new DynamicFormError('data');
    }
    return data.count;
  }

  async listTemplates(
    scope: DynamicFormsScope,
    isActive: '0' | '1' | undefined,
    signal: AbortSignal,
  ): Promise<TemplateSummary[]> {
    const data = readEnvelope(await this.source.listTemplates(scope, isActive, signal));
    if (!Array.isArray(data)) throw new DynamicFormError('data');
    return data.map((item) => readTemplateSummary(item));
  }

  async getTemplate(scope: DynamicFormsScope, templateId: string, signal: AbortSignal): Promise<TemplateDetail> {
    const data = readEnvelope(await this.source.getTemplate(scope, templateId, signal));
    return readTemplateDetail(data, templateId);
  }

  async createTemplate(scope: DynamicFormsScope, body: TemplateWireBody, signal: AbortSignal): Promise<TemplateSummary> {
    const data = readEnvelope(await this.source.createTemplate(scope, body, signal), ['1001', '1000']);
    return readTemplateSummary(data);
  }

  async updateTemplate(
    scope: DynamicFormsScope,
    templateId: string,
    body: TemplateWireBody,
    signal: AbortSignal,
  ): Promise<TemplateSummary> {
    const data = readEnvelope(await this.source.updateTemplate(scope, templateId, body, signal));
    return readTemplateSummary(data, templateId);
  }

  async deleteTemplate(scope: DynamicFormsScope, templateId: string, signal: AbortSignal): Promise<void> {
    readEnvelope(await this.source.deleteTemplate(scope, templateId, signal));
  }

  async createSection(
    scope: DynamicFormsScope,
    templateId: string,
    body: SectionWireBody,
    signal: AbortSignal,
  ): Promise<FormSection> {
    const data = readEnvelope(await this.source.createSection(scope, templateId, body, signal), ['1001', '1000']);
    return readSection(data);
  }

  async updateSection(
    scope: DynamicFormsScope,
    sectionId: string,
    body: SectionWireBody,
    signal: AbortSignal,
  ): Promise<FormSection> {
    const data = readEnvelope(await this.source.updateSection(scope, sectionId, body, signal));
    return readSection(data);
  }

  async deleteSection(scope: DynamicFormsScope, sectionId: string, signal: AbortSignal): Promise<void> {
    readEnvelope(await this.source.deleteSection(scope, sectionId, signal));
  }

  async createQuestion(
    scope: DynamicFormsScope,
    sectionId: string,
    body: QuestionWireBody,
    signal: AbortSignal,
  ): Promise<FormQuestion> {
    const data = readEnvelope(await this.source.createQuestion(scope, sectionId, body, signal), ['1001', '1000']);
    return readQuestion(data, sectionId);
  }

  async updateQuestion(
    scope: DynamicFormsScope,
    questionId: string,
    body: QuestionWireBody,
    signal: AbortSignal,
  ): Promise<FormQuestion> {
    const data = readEnvelope(await this.source.updateQuestion(scope, questionId, body, signal));
    return readQuestion(data);
  }

  async deleteQuestion(scope: DynamicFormsScope, questionId: string, signal: AbortSignal): Promise<void> {
    readEnvelope(await this.source.deleteQuestion(scope, questionId, signal));
  }
}
