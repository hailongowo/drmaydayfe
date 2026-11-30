import type { Reply } from '../auth/contracts.ts';
import { canEditSection } from '../dynamic-forms/contracts.ts';
import type { PutAnswersWireBody } from '../dynamic-forms/contracts.ts';
import {
  canUsePatientIntake, incompleteVisibleMessage, PatientIntakeError,
} from './contracts.ts';
import type {
  CreateMyRecordWireBody, IntakeBranch, IntakeRecordStatus, IntakeRecordSummary,
  PatientIntakeScope, PatientIntakeSource,
} from './contracts.ts';
import { templateById } from './forms.ts';

type StoredRecord = {
  recordId: string;
  ownerAccountId: string;
  templateId: string;
  branch: IntakeBranch;
  status: IntakeRecordStatus;
  updatedAt: string;
};

type StoredAnswer = {
  id: number;
  medical_record_id: number;
  answered_by: number;
  created_at: string;
  updated_at: string;
  question_id: string;
  question_option_id?: number;
  answer_text?: string;
  answer_value?: Record<string, unknown>;
};

const faults: Record<string, readonly [number, string, string]> = {
  'bad-request': [400, '2003', incompleteVisibleMessage],
  unauthorized: [401, '3002', 'Phiên hết hạn'],
  forbidden: [403, '3106', 'Không có quyền'],
  'not-found': [404, '2006', 'Không tìm thấy tài nguyên'],
  'server-error': [500, '9999', 'Lỗi hệ thống nội bộ'],
};

const ok = (data: unknown): Reply => ({ status: 200, body: { code: '1000', message: 'Thành công', data } });
const created = (data: unknown): Reply => ({ status: 201, body: { code: '1001', message: 'Thành công', data } });
const fail = (status: number, code: string, message: string): Reply => ({ status, body: { code, message } });

function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) { reject(new PatientIntakeError('offline')); return; }
    const stop = () => { clearTimeout(timer); reject(new PatientIntakeError('offline')); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', stop); resolve(); }, ms);
    signal.addEventListener('abort', stop, { once: true });
  });
}

function initialRecords(): StoredRecord[] {
  return [
    {
      recordId: '61',
      ownerAccountId: '41',
      templateId: '1',
      branch: 'B',
      status: 'pending',
      updatedAt: '2026-11-25T02:00:00Z',
    },
    {
      recordId: '62',
      ownerAccountId: '41',
      templateId: '1',
      branch: 'B',
      status: 'completed',
      updatedAt: '2026-10-15T10:00:00Z',
    },
    {
      recordId: '63',
      ownerAccountId: '41',
      templateId: '1',
      branch: 'B',
      status: 'in_progress',
      updatedAt: '2026-11-20T09:00:00Z',
    },
    {
      recordId: '69',
      ownerAccountId: '49',
      templateId: '1',
      branch: 'B',
      status: 'pending',
      updatedAt: '2026-11-24T08:00:00Z',
    },
  ];
}

function initialAnswers(): Map<string, StoredAnswer[]> {
  return new Map([
    ['61', [
      {
        id: 10,
        medical_record_id: 61,
        answered_by: 41,
        created_at: '2026-11-25T02:00:00Z',
        updated_at: '2026-11-25T02:00:00Z',
        question_id: 'B2_SO_TUAN',
        answer_text: '10',
        answer_value: { number: 10 },
      },
      {
        id: 11,
        medical_record_id: 61,
        answered_by: 41,
        created_at: '2026-11-25T02:00:00Z',
        updated_at: '2026-11-25T02:00:00Z',
        question_id: 'B2_BIEU_HIEN',
        question_option_id: 1,
        answer_value: { option_value: 'san_phu' },
      },
      {
        id: 12,
        medical_record_id: 61,
        answered_by: 41,
        created_at: '2026-11-25T02:00:00Z',
        updated_at: '2026-11-25T02:00:00Z',
        question_id: 'B3_HIEN_TAI_CO_SAN_PHU',
        question_option_id: 1,
        answer_value: { option_value: 'co' },
      },
    ]],
    ['62', [
      {
        id: 13,
        medical_record_id: 62,
        answered_by: 41,
        created_at: '2026-10-10T08:00:00Z',
        updated_at: '2026-10-10T08:00:00Z',
        question_id: 'B2_SO_TUAN',
        answer_text: '12',
        answer_value: { number: 12 },
      },
    ]],
    ['63', []],
    ['69', []],
  ]);
}

export class MockPatientIntakeSource implements PatientIntakeSource {
  private scenario: string;
  private readonly now: () => number;
  private readonly records = new Map<string, StoredRecord>();
  private readonly answersByRecord = new Map<string, StoredAnswer[]>();
  private nextRecordId = 64;
  private nextAnswerId = 30;
  private readonly writeLossOnce = new Set<string>();
  createCalls = 0;
  putCalls = 0;
  getCalls = 0;

  constructor(scenario = 'happy', now = Date.now) {
    this.scenario = scenario;
    this.now = now;
    for (const record of initialRecords()) this.records.set(record.recordId, record);
    for (const [recordId, list] of initialAnswers()) this.answersByRecord.set(recordId, list);
  }

  setScenario(scenario: string) {
    this.scenario = scenario;
  }

  listKnownRecords(scope: PatientIntakeScope): IntakeRecordSummary[] {
    if (!canUsePatientIntake(scope.role)) return [];
    return Array.from(this.records.values())
      .filter((record) => record.ownerAccountId === scope.accountId)
      .map((record) => ({
        recordId: record.recordId,
        templateId: record.templateId,
        branch: record.branch,
        status: record.status,
        updatedAt: record.updatedAt,
      }));
  }

  createMyRecord(scope: PatientIntakeScope, body: CreateMyRecordWireBody, signal: AbortSignal) {
    this.createCalls += 1;
    return this.run(signal, `create:${scope.accountId}:${body.template_id}`, () => {
      if (!canUsePatientIntake(scope.role)) return fail(403, '3106', 'Không có quyền');
      const templateId = body.template_id?.trim();
      if (!templateId || !Array.isArray(body.answers)) {
        return fail(400, '2003', incompleteVisibleMessage);
      }
      const template = templateById(templateId);
      const recordId = String(this.nextRecordId++);
      const timestamp = new Date(this.now()).toISOString();
      const record: StoredRecord = {
        recordId,
        ownerAccountId: scope.accountId,
        templateId: template.templateId,
        branch: template.branch,
        status: 'draft',
        updatedAt: timestamp,
      };
      this.records.set(recordId, record);
      this.answersByRecord.set(recordId, []);
      return created({
        record_id: record.recordId,
        template_id: record.templateId,
        trang_thai: record.status,
      });
    }, true);
  }

  getAnswers(scope: PatientIntakeScope, recordId: string, signal: AbortSignal) {
    this.getCalls += 1;
    return this.run(signal, `get:${recordId}`, () => {
      if (!canUsePatientIntake(scope.role)) return fail(403, '3106', 'Không có quyền');
      const record = this.records.get(recordId);
      if (!record) return fail(404, '2006', 'Không tìm thấy tài nguyên');
      if (record.ownerAccountId !== scope.accountId) return fail(403, '3106', 'Không có quyền');
      if (this.scenario === 'empty') return ok([]);
      const list = this.answersByRecord.get(recordId) ?? [];
      return ok(list.map((item) => ({ ...item })));
    }, false);
  }

  putAnswers(scope: PatientIntakeScope, recordId: string, body: PutAnswersWireBody, signal: AbortSignal) {
    this.putCalls += 1;
    return this.run(signal, `put:${scope.accountId}:${recordId}`, () => {
      if (!canUsePatientIntake(scope.role)) return fail(403, '3106', 'Không có quyền');
      const record = this.records.get(recordId);
      if (!record) return fail(404, '2006', 'Không tìm thấy tài nguyên');
      if (record.ownerAccountId !== scope.accountId) return fail(403, '3106', 'Không có quyền');
      if (record.status === 'completed' || record.status === 'cancelled') {
        return fail(403, '3106', 'Không có quyền');
      }
      if (!Array.isArray(body.answers) || body.answers.length === 0) {
        return fail(400, '2003', incompleteVisibleMessage);
      }

      const template = templateById(record.templateId);
      const questionSection = new Map<string, typeof template.sections[number]>();
      for (const section of template.sections) {
        for (const question of section.questions) {
          questionSection.set(question.questionId, section);
        }
      }

      for (const item of body.answers) {
        const section = questionSection.get(item.question_id);
        if (!section) return fail(400, '2003', incompleteVisibleMessage);
        if (!canEditSection(scope.role, section.filledBy, record.status)) {
          return fail(403, '3106', 'Không có quyền');
        }
      }

      const existing = this.answersByRecord.get(recordId) ?? [];
      const existingByQuestion = new Map(existing.map((item) => [item.question_id, item]));
      const timestamp = new Date(this.now()).toISOString();
      const actorId = Number(scope.accountId);
      const recordNumericId = Number(recordId);

      const upserted: StoredAnswer[] = body.answers.map((item) => {
        const previous = existingByQuestion.get(item.question_id);
        return {
          id: previous?.id ?? this.nextAnswerId++,
          medical_record_id: Number.isSafeInteger(recordNumericId) ? recordNumericId : 0,
          answered_by: Number.isSafeInteger(actorId) ? actorId : 0,
          created_at: previous?.created_at ?? timestamp,
          updated_at: timestamp,
          question_id: item.question_id,
          ...(item.question_option_id !== undefined ? { question_option_id: item.question_option_id } : {}),
          ...(item.answer_text !== undefined ? { answer_text: item.answer_text } : {}),
          ...(item.answer_value !== undefined ? { answer_value: item.answer_value } : {}),
        };
      });

      this.answersByRecord.set(recordId, upserted);
      if (record.status === 'draft') record.status = 'pending';
      record.updatedAt = timestamp;
      return ok({ count: upserted.length });
    }, true);
  }

  private async run(signal: AbortSignal, lossKey: string, execute: () => Reply, mutation: boolean): Promise<Reply> {
    if (this.scenario === 'offline-before') {
      throw new PatientIntakeError(mutation ? 'unsent' : 'offline');
    }
    await pause(this.scenario === 'slow' ? 2_000 : 250, signal);
    if (this.scenario === 'malformed') {
      return { status: 200, body: { code: '1000', message: 'Thành công', data: 'bad-payload' } };
    }
    if (Object.hasOwn(faults, this.scenario)) {
      const [status, code, message] = faults[this.scenario];
      return fail(status, code, message);
    }
    const reply = execute();
    if (mutation && this.scenario === 'offline-after' && !this.writeLossOnce.has(lossKey)) {
      this.writeLossOnce.add(lossKey);
      throw new PatientIntakeError('offline-after');
    }
    return reply;
  }
}
