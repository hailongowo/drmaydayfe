import { AuthError } from '../auth/issues.ts';
import { apiOrigin, requestApi } from '../auth/remote.ts';
import { LabsError } from './contracts.ts';
import type {
  CreateLabRequestWireBody, LabsAccess, LabsScope, LabsSource, UpsertLabWireBody,
} from './contracts.ts';

type FetchFn = Parameters<typeof requestApi>[0];

export class RemoteLabsSource implements LabsSource {
  private readonly origin: string | undefined;
  private readonly fetch: FetchFn;
  private readonly allowLocalHttp: boolean;

  constructor(origin: string | undefined, fetch: FetchFn, allowLocalHttp = false) {
    this.origin = origin;
    this.fetch = fetch;
    this.allowLocalHttp = allowLocalHttp;
  }

  getLabResults(access: LabsAccess, _scope: LabsScope, examId: string, signal: AbortSignal) {
    return this.send(access, `/api/v1/lab-results?phien_kham_id=${encodeURIComponent(examId)}`, 'GET', signal);
  }

  upsertLabResults(access: LabsAccess, _scope: LabsScope, body: UpsertLabWireBody, signal: AbortSignal) {
    return this.send(access, '/api/v1/lab-results', 'PUT', signal, body);
  }

  createLabRequest(_access: LabsAccess, _scope: LabsScope, _body: CreateLabRequestWireBody, _signal: AbortSignal): Promise<never> {
    return Promise.reject(new LabsError('unsupported'));
  }

  listLabRequests(_access: LabsAccess, _scope: LabsScope, _recordId: string, _signal: AbortSignal): Promise<never> {
    return Promise.reject(new LabsError('unsupported'));
  }

  private async send(
    access: LabsAccess,
    path: string,
    method: 'GET' | 'PUT',
    signal: AbortSignal,
    body?: object,
  ) {
    try {
      const url = apiOrigin(this.origin, this.allowLocalHttp) + path;
      return await access.authorize((token) => requestApi(this.fetch, url, 10_000, {
        method, token, signal, body,
      }), signal);
    } catch (error) {
      if (error instanceof LabsError) throw error;
      if (error instanceof AuthError) {
        if (error.issue === 'timeout') throw new LabsError('timeout');
        if (error.issue === 'offline') throw new LabsError('offline');
        throw new LabsError('server');
      }
      throw new LabsError('server');
    }
  }
}
