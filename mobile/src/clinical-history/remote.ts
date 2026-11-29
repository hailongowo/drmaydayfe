import { AuthError } from '../auth/issues.ts';
import { apiOrigin, requestApi } from '../auth/remote.ts';
import { ClinicalHistoryError } from './contracts.ts';
import type {
  ClinicalHistoryAccess, ClinicalHistoryScope, ClinicalHistorySource,
  UpdateFamilyHistoryWireBody, UpsertSelfHistoryWireBody, UpsertAllergyContextWireBody,
  UpsertPreviousEpisodesWireBody, UpsertInfectionStatusWireBody,
} from './contracts.ts';

type FetchFn = Parameters<typeof requestApi>[0];

export class RemoteClinicalHistorySource implements ClinicalHistorySource {
  private readonly origin: string | undefined;
  private readonly fetch: FetchFn;
  private readonly allowLocalHttp: boolean;

  constructor(origin: string | undefined, fetch: FetchFn, allowLocalHttp = false) {
    this.origin = origin;
    this.fetch = fetch;
    this.allowLocalHttp = allowLocalHttp;
  }

  getRecordDetail(
    access: ClinicalHistoryAccess,
    _scope: ClinicalHistoryScope,
    recordId: string,
    signal: AbortSignal,
  ) {
    return this.send(access, `/api/v1/medical-records/${encodeURIComponent(recordId)}`, 'GET', signal);
  }

  upsertSelfHistory(
    access: ClinicalHistoryAccess,
    _scope: ClinicalHistoryScope,
    recordId: string,
    body: UpsertSelfHistoryWireBody,
    signal: AbortSignal,
  ) {
    return this.send(
      access,
      `/api/v1/medical-records/${encodeURIComponent(recordId)}/self-history`,
      'PUT',
      signal,
      body,
    );
  }

  updateFamilyHistory(
    access: ClinicalHistoryAccess,
    _scope: ClinicalHistoryScope,
    recordId: string,
    body: UpdateFamilyHistoryWireBody,
    signal: AbortSignal,
  ) {
    return this.send(
      access,
      `/api/v1/medical-records/${encodeURIComponent(recordId)}`,
      'PUT',
      signal,
      body,
    );
  }

  upsertAllergyContext(access: ClinicalHistoryAccess, _scope: ClinicalHistoryScope, body: UpsertAllergyContextWireBody, signal: AbortSignal) {
    return this.send(access, '/api/v1/allergy-context', 'PUT', signal, body);
  }

  upsertPreviousEpisodes(access: ClinicalHistoryAccess, _scope: ClinicalHistoryScope, body: UpsertPreviousEpisodesWireBody, signal: AbortSignal) {
    return this.send(access, '/api/v1/previous-episodes', 'PUT', signal, body);
  }

  upsertInfectionStatus(access: ClinicalHistoryAccess, _scope: ClinicalHistoryScope, body: UpsertInfectionStatusWireBody, signal: AbortSignal) {
    return this.send(access, '/api/v1/infection-status', 'PUT', signal, body);
  }

  private async send(
    access: ClinicalHistoryAccess,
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
      if (error instanceof ClinicalHistoryError) throw error;
      if (error instanceof AuthError) {
        if (error.issue === 'timeout') throw new ClinicalHistoryError('timeout');
        if (error.issue === 'offline') throw new ClinicalHistoryError('offline');
        throw new ClinicalHistoryError('server');
      }
      throw new ClinicalHistoryError('server');
    }
  }
}
