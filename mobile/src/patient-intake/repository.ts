import { isObject } from '../auth/contracts.ts';
import type { Reply } from '../auth/contracts.ts';
import type { PutAnswersWireBody, RecordAnswer } from '../dynamic-forms/contracts.ts';
import {
  isIntakeRecordStatus, normalizeIntakeId, PatientIntakeError,
} from './contracts.ts';
import type {
  CreateMyRecordResult, CreateMyRecordWireBody, IntakeRecordSummary,
  PatientIntakeScope, PatientIntakeSource,
} from './contracts.ts';

function readEnvelope(reply: Reply, expectedStatus: 200 | 201, expectedCode: '1000' | '1001'): unknown {
  if (!isObject(reply.body) || typeof reply.body.code !== 'string') {
    throw new PatientIntakeError('data', undefined, reply.status);
  }
  const { code } = reply.body;
  if (reply.status === expectedStatus && code === expectedCode) {
    return reply.body.data;
  }
  if (reply.status === 401 || code === '3001' || code === '3002' || code === '3003') {
    throw new PatientIntakeError('expired', code, reply.status);
  }
  if (reply.status === 403 || code === '3102' || code === '3106') {
    throw new PatientIntakeError('forbidden', code, reply.status);
  }
  if (reply.status === 404 || code === '2006' || code === '4001') {
    throw new PatientIntakeError('missing', code, reply.status);
  }
  if (reply.status === 400 || code === '2001' || code === '2002' || code === '2003') {
    throw new PatientIntakeError('validation', code, reply.status);
  }
  if (reply.status >= 500 || code === '9999') {
    throw new PatientIntakeError('server', code, reply.status);
  }
  throw new PatientIntakeError('data', code, reply.status);
}

export function readIntakeAnswer(raw: unknown, camelCase = false): RecordAnswer {
  if (!isObject(raw)) throw new PatientIntakeError('data');
  const id = normalizeIntakeId(raw.id);
  const medicalRecordId = normalizeIntakeId(camelCase ? raw.medicalRecordId : raw.medical_record_id);
  const answeredBy = normalizeIntakeId(camelCase ? raw.answeredBy : raw.answered_by);
  const createdAt = camelCase ? raw.createdAt : raw.created_at;
  const updatedAt = camelCase ? raw.updatedAt : raw.updated_at;
  const questionId = camelCase ? raw.questionId : raw.question_id;
  if (typeof createdAt !== 'string' || typeof updatedAt !== 'string' ||
      typeof questionId !== 'string' || !questionId.trim()) {
    throw new PatientIntakeError('data');
  }

  const rawOptionId = camelCase ? raw.questionOptionId : raw.question_option_id;
  let questionOptionId: number | undefined;
  if (rawOptionId !== undefined && rawOptionId !== null) {
    if (typeof rawOptionId !== 'number' || !Number.isSafeInteger(rawOptionId) || rawOptionId <= 0) {
      throw new PatientIntakeError('data');
    }
    questionOptionId = rawOptionId;
  }

  const rawText = camelCase ? raw.answerText : raw.answer_text;
  if (rawText !== undefined && rawText !== null && typeof rawText !== 'string') {
    throw new PatientIntakeError('data');
  }

  const rawValue = camelCase ? raw.answerValue : raw.answer_value;
  if (rawValue !== undefined && rawValue !== null && !isObject(rawValue)) {
    throw new PatientIntakeError('data');
  }

  return {
    id,
    medicalRecordId,
    answeredBy,
    createdAt,
    updatedAt,
    questionId: questionId.trim(),
    ...(questionOptionId !== undefined ? { questionOptionId } : {}),
    ...(typeof rawText === 'string' ? { answerText: rawText } : {}),
    ...(isObject(rawValue) ? { answerValue: { ...rawValue } } : {}),
  };
}

export class PatientIntakeRepository {
  private readonly source: PatientIntakeSource;

  constructor(source: PatientIntakeSource) {
    this.source = source;
  }

  listKnownRecords(scope: PatientIntakeScope): IntakeRecordSummary[] {
    return this.source.listKnownRecords?.(scope) ?? [];
  }

  async listRecords(scope: PatientIntakeScope, signal: AbortSignal): Promise<IntakeRecordSummary[]> {
    if (!this.source.listRecords) return this.listKnownRecords(scope);
    const data = readEnvelope(await this.source.listRecords(scope, signal), 200, '1000');
    if (!Array.isArray(data)) throw new PatientIntakeError('data');
    return data.map(row => {
      if (!isObject(row) || (row.branch !== 'A' && row.branch !== 'B') || !isIntakeRecordStatus(row.trang_thai)) {
        throw new PatientIntakeError('data');
      }
      return { recordId: normalizeIntakeId(row.record_id), templateId: normalizeIntakeId(row.template_id),
        branch: row.branch, status: row.trang_thai };
    });
  }

  async createMyRecord(
    scope: PatientIntakeScope,
    body: CreateMyRecordWireBody,
    signal: AbortSignal,
  ): Promise<CreateMyRecordResult> {
    const reply = await this.source.createMyRecord(scope, body, signal);
    const data = readEnvelope(reply, 201, '1001');
    if (!isObject(data) || !isIntakeRecordStatus(data.trang_thai)) {
      throw new PatientIntakeError('data');
    }
    return {
      recordId: normalizeIntakeId(data.record_id),
      templateId: normalizeIntakeId(data.template_id),
      status: data.trang_thai,
    };
  }

  async getAnswers(
    scope: PatientIntakeScope,
    recordId: string,
    signal: AbortSignal,
  ): Promise<RecordAnswer[]> {
    const reply = await this.source.getAnswers(scope, recordId, signal);
    const data = readEnvelope(reply, 200, '1000');
    if (!Array.isArray(data)) throw new PatientIntakeError('data');
    return data.map((item) => readIntakeAnswer(item, false));
  }

  async putAnswers(
    scope: PatientIntakeScope,
    recordId: string,
    body: PutAnswersWireBody,
    signal: AbortSignal,
  ): Promise<number> {
    const reply = await this.source.putAnswers(scope, recordId, body, signal);
    const data = readEnvelope(reply, 200, '1000');
    if (!isObject(data) || typeof data.count !== 'number' || !Number.isSafeInteger(data.count) || data.count < 0) {
      throw new PatientIntakeError('data');
    }
    return data.count;
  }
}
