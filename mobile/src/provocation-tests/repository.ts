import { isObject } from '../auth/contracts.ts';
import type { EncountersRepository } from '../encounters/repository.ts';
import type { DiagnosesRepository } from '../diagnoses/repository.ts';
import type { ProfileAccess } from '../profile/contracts.ts';
import { ProvocationError, readSession, readType, validId } from './contracts.ts';
import type { DataSource, Issue, Mutation, Operation, Scope, Target, VerifyExam } from './contracts.ts';

const statusIssues: Partial<Record<number, Issue>> = {
  400: 'validation', 401: 'expired', 403: 'forbidden', 404: 'missing', 409: 'conflict',
};

export function issueOf(error: unknown): Issue {
  if (error instanceof ProvocationError) return error.issue;
  if (isObject(error)) {
    switch (error.issue) {
      case 'expired': case 'forbidden': case 'missing': case 'offline': case 'timeout':
      case 'data': case 'server': return error.issue;
    }
  }
  return 'server';
}

export function examVerifier(repository: Pick<EncountersRepository, 'getExamDetail'>, employees: ReadonlyMap<string, string>): VerifyExam {
  return async (scope, target, signal) => {
    const employee = employees.get(scope.accountId);
    if (scope.role !== 'bac_si' || !employee || !validId(target.examId) || !validId(target.recordId)) {
      throw new ProvocationError('forbidden');
    }
    const exam = await repository.getExamDetail({ ...scope, environment: 'qa', source: 'mock' }, target.examId, signal);
    if (exam.examId !== target.examId || exam.recordId !== target.recordId ||
        exam.loaiBenhAn !== 'MAN' || exam.bacSi.maBacSi !== employee) {
      throw new ProvocationError('forbidden');
    }
  };
}

export function diagnosisReader(repository: Pick<DiagnosesRepository, 'loadRecordDiagnosis'>) {
  return async (access: ProfileAccess, target: Target, signal: AbortSignal) => {
    const loaded = await repository.loadRecordDiagnosis(access, {
      accountId: access.owner.accountId, role: access.owner.role, environment: 'qa', source: 'mock',
    }, target.recordId, signal);
    if (loaded.recordId !== target.recordId || loaded.loaiBenhAn !== 'MAN' ||
        (loaded.diagnosis && (loaded.diagnosis.recordId !== target.recordId || loaded.diagnosis.loaiBenhAn !== 'MAN'))) {
      throw new ProvocationError('data');
    }
    return loaded.diagnosis;
  };
}

export class ProvocationRepository {
  private readonly source: DataSource;
  constructor(source: DataSource) { this.source = source; }

  private async data(scope: Scope, op: Operation, signal: AbortSignal): Promise<unknown> {
    const { status, body } = await this.source.request(scope, op, signal);
    const expected = op.kind === 'createType' || op.kind === 'createSession' ? 201 : 200;
    if (status !== expected) throw new ProvocationError(statusIssues[status] ?? 'server');
    if (!isObject(body) || body.code !== (expected === 201 ? '1001' : '1000')) {
      throw new ProvocationError('data');
    }
    return body.data;
  }
  async listTypes(scope: Scope, signal: AbortSignal) {
    const raw = await this.data(scope, { kind: 'listTypes' }, signal);
    if (!Array.isArray(raw)) throw new ProvocationError('data');
    const types = raw.map(readType);
    if (new Set(types.map((type) => type.ma_nghiem_phap)).size !== types.length) throw new ProvocationError('data');
    return types;
  }
  async getType(scope: Scope, id: string, signal: AbortSignal) {
    const type = readType(await this.data(scope, { kind: 'getType', id }, signal));
    if (String(type.ma_nghiem_phap) !== id) throw new ProvocationError('data');
    return type;
  }
  async listSessions(scope: Scope, target: Target, signal: AbortSignal) {
    const raw = await this.data(scope, { kind: 'listSessions', target }, signal);
    if (!Array.isArray(raw) || raw.length > 1) throw new ProvocationError('data');
    return raw.map((row) => readSession(row, target.examId));
  }
  async getSession(scope: Scope, target: Target, id: string, signal: AbortSignal) {
    const session = readSession(await this.data(scope, { kind: 'getSession', target, id }, signal), target.examId);
    if (String(session.ma_phien_nghiem_phap) !== id) throw new ProvocationError('data');
    return session;
  }
  async mutate(scope: Scope, op: Mutation, signal: AbortSignal) {
    const raw = await this.data(scope, op, signal);
    if (op.kind === 'deleteSession' || op.kind === 'deleteType') {
      if (raw != null && (!isObject(raw) || Array.isArray(raw) || Object.keys(raw).length)) throw new ProvocationError('data');
      return;
    }
    if ('target' in op) {
      const saved = readSession(raw, op.target.examId);
      if ('id' in op && op.id !== String(saved.ma_phien_nghiem_phap)) throw new ProvocationError('data');
      return saved;
    }
    const type = readType(raw);
    if ('id' in op && op.id !== String(type.ma_nghiem_phap)) throw new ProvocationError('data');
    return type;
  }
}
