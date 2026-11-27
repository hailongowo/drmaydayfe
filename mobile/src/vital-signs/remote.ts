import { AuthError } from '../auth/issues.ts';
import { apiOrigin, requestApi } from '../auth/remote.ts';
import { VitalSignsError } from './contracts.ts';
import type {
  AddVitalSignsWireBody, VitalSignsAccess, VitalSignsScope, VitalSignsSource,
} from './contracts.ts';

type FetchFn = Parameters<typeof requestApi>[0];

export class RemoteVitalSignsSource implements VitalSignsSource {
  private readonly origin: string | undefined;
  private readonly fetch: FetchFn;
  private readonly allowLocalHttp: boolean;

  constructor(origin: string | undefined, fetch: FetchFn, allowLocalHttp = false) {
    this.origin = origin;
    this.fetch = fetch;
    this.allowLocalHttp = allowLocalHttp;
  }

  getListVitalSigns(
    access: VitalSignsAccess,
    _scope: VitalSignsScope,
    examId: string,
    signal: AbortSignal,
  ) {
    return this.send(access, `/api/v1/vital-signs?exam_id=${encodeURIComponent(examId)}`, 'GET', signal);
  }

  addVitalSigns(
    access: VitalSignsAccess,
    _scope: VitalSignsScope,
    body: AddVitalSignsWireBody,
    signal: AbortSignal,
  ) {
    return this.send(access, '/api/v1/vital-signs', 'POST', signal, body);
  }

  private async send(
    access: VitalSignsAccess,
    path: string,
    method: 'GET' | 'POST',
    signal: AbortSignal,
    body?: object,
  ) {
    try {
      const url = apiOrigin(this.origin, this.allowLocalHttp) + path;
      return await access.authorize((token) => requestApi(this.fetch, url, 10_000, {
        method, token, signal, body,
      }), signal);
    } catch (error) {
      if (error instanceof VitalSignsError) throw error;
      if (error instanceof AuthError) {
        if (error.issue === 'timeout') throw new VitalSignsError('timeout');
        if (error.issue === 'offline') throw new VitalSignsError('offline');
        throw new VitalSignsError('server');
      }
      throw new VitalSignsError('server');
    }
  }
}
