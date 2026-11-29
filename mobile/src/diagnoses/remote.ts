import type { Reply } from '../auth/contracts.ts';
import { AuthError } from '../auth/issues.ts';
import { apiOrigin, requestApi } from '../auth/remote.ts';
import { DiagnosesError } from './contracts.ts';
import type {
  DiagnosesAccess, DiagnosesScope, DiagnosesSource,
  UpsertAcuteDiagnosisWireBody, UpsertChronicDiagnosisWireBody,
} from './contracts.ts';

type FetchFn = Parameters<typeof requestApi>[0];

export class RemoteDiagnosesSource implements DiagnosesSource {
  private readonly origin: string | undefined;
  private readonly fetch: FetchFn;
  private readonly allowLocalHttp: boolean;

  constructor(origin: string | undefined, fetch: FetchFn, allowLocalHttp = false) {
    this.origin = origin;
    this.fetch = fetch;
    this.allowLocalHttp = allowLocalHttp;
  }

  getRecordDetail(
    access: DiagnosesAccess,
    _scope: DiagnosesScope,
    recordId: string,
    signal: AbortSignal,
  ) {
    return this.send(access, 'GET', `/api/v1/medical-records/${encodeURIComponent(recordId)}`, undefined, signal);
  }

  upsertAcuteDiagnosis(
    access: DiagnosesAccess,
    _scope: DiagnosesScope,
    body: UpsertAcuteDiagnosisWireBody,
    signal: AbortSignal,
  ) {
    return this.send(access, 'PUT', '/api/v1/acute-diagnosis', body, signal);
  }

  upsertChronicDiagnosis(
    access: DiagnosesAccess,
    _scope: DiagnosesScope,
    body: UpsertChronicDiagnosisWireBody,
    signal: AbortSignal,
  ) {
    return this.send(access, 'PUT', '/api/v1/chronic-diagnosis', body, signal);
  }

  getDecisionSupport(access: DiagnosesAccess, _scope: DiagnosesScope, examId: string, signal: AbortSignal): Promise<Reply> {
    return this.send(access, 'GET', `/api/v1/exams/${encodeURIComponent(examId)}/decision-support`, undefined, signal);
  }

  private async send(
    access: DiagnosesAccess,
    method: 'GET' | 'PUT',
    path: string,
    body: object | undefined,
    signal: AbortSignal,
  ) {
    try {
      const url = apiOrigin(this.origin, this.allowLocalHttp) + path;
      return await access.authorize((token) => requestApi(this.fetch, url, 10_000, {
        method, token, signal, ...(body ? { body } : {}),
      }), signal);
    } catch (error) {
      if (error instanceof DiagnosesError) throw error;
      if (error instanceof AuthError) {
        if (error.issue === 'timeout') throw new DiagnosesError('timeout');
        if (error.issue === 'offline') throw new DiagnosesError('offline');
        throw new DiagnosesError('server');
      }
      throw new DiagnosesError('server');
    }
  }
}
