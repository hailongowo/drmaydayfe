import { AuthError } from '../auth/issues.ts';
import { apiOrigin, requestApi } from '../auth/remote.ts';
import { ExamFindingsError } from './contracts.ts';
import type {
  ExamFindingsAccess, ExamFindingsScope, ExamFindingsSource,
  UpsertAcuteExamFindingsWireBody, UpsertChronicExamFindingsWireBody,
} from './contracts.ts';

type FetchFn = Parameters<typeof requestApi>[0];

export class RemoteExamFindingsSource implements ExamFindingsSource {
  private readonly origin: string | undefined;
  private readonly fetch: FetchFn;
  private readonly allowLocalHttp: boolean;

  constructor(origin: string | undefined, fetch: FetchFn, allowLocalHttp = false) {
    this.origin = origin;
    this.fetch = fetch;
    this.allowLocalHttp = allowLocalHttp;
  }

  lookupExam(access: ExamFindingsAccess, _scope: ExamFindingsScope, examId: string, signal: AbortSignal) {
    return this.send(access, `/api/v1/exams/${encodeURIComponent(examId)}`, undefined, signal);
  }

  upsertAcuteExamFindings(
    access: ExamFindingsAccess,
    _scope: ExamFindingsScope,
    body: UpsertAcuteExamFindingsWireBody,
    signal: AbortSignal,
  ) {
    return this.send(access, '/api/v1/acute-exam-findings', body, signal);
  }

  upsertChronicExamFindings(
    access: ExamFindingsAccess,
    _scope: ExamFindingsScope,
    body: UpsertChronicExamFindingsWireBody,
    signal: AbortSignal,
  ) {
    return this.send(access, '/api/v1/chronic-exam-findings', body, signal);
  }

  private async send(
    access: ExamFindingsAccess,
    path: string,
    body: object | undefined,
    signal: AbortSignal,
  ) {
    try {
      const url = apiOrigin(this.origin, this.allowLocalHttp) + path;
      return await access.authorize((token) => requestApi(this.fetch, url, 10_000, {
        method: body ? 'PUT' : 'GET', token, signal, body,
      }), signal);
    } catch (error) {
      if (error instanceof ExamFindingsError) throw error;
      if (error instanceof AuthError) {
        if (error.issue === 'timeout') throw new ExamFindingsError('timeout');
        if (error.issue === 'offline') throw new ExamFindingsError('offline');
        throw new ExamFindingsError('server');
      }
      throw new ExamFindingsError('server');
    }
  }
}
