import { AuthError } from '../auth/issues.ts';
import { apiOrigin, requestApi } from '../auth/remote.ts';
import { MedicalRecordError } from './contracts.ts';
import type {
  ClassifyAnswer, CreateRecordWireBody, MedicalRecordsAccess, MedicalRecordsScope,
  MedicalRecordsSource, RecordQuery, UpdateRecordWireBody,
} from './contracts.ts';

type FetchFn = Parameters<typeof requestApi>[0];

export class RemoteMedicalRecordsSource implements MedicalRecordsSource {
  private readonly origin: string | undefined;
  private readonly fetch: FetchFn;
  private readonly allowLocalHttp: boolean;

  constructor(origin: string | undefined, fetch: FetchFn, allowLocalHttp = false) {
    this.origin = origin;
    this.fetch = fetch;
    this.allowLocalHttp = allowLocalHttp;
  }

  list(access: MedicalRecordsAccess, _scope: MedicalRecordsScope, query: RecordQuery, signal: AbortSignal) {
    const params = new URLSearchParams({ page: String(query.page), size: String(query.size) });
    if (query.patientId) params.set('patient_id', query.patientId);
    if (query.loaiBenhAn) params.set('loai_benh_an', query.loaiBenhAn);
    if (query.trangThai) params.set('trang_thai', query.trangThai);
    return this.send(access, `/api/v1/medical-records?${params.toString()}`, 'GET', signal);
  }

  getDetail(access: MedicalRecordsAccess, _scope: MedicalRecordsScope, recordId: string, signal: AbortSignal) {
    return this.send(access, `/api/v1/medical-records/${encodeURIComponent(recordId)}`, 'GET', signal);
  }

  create(access: MedicalRecordsAccess, _scope: MedicalRecordsScope, body: CreateRecordWireBody, signal: AbortSignal) {
    return this.send(access, '/api/v1/medical-records', 'POST', signal, body);
  }

  update(
    access: MedicalRecordsAccess,
    _scope: MedicalRecordsScope,
    recordId: string,
    body: UpdateRecordWireBody,
    signal: AbortSignal,
  ) {
    return this.send(access, `/api/v1/medical-records/${encodeURIComponent(recordId)}`, 'PUT', signal, body);
  }

  remove(access: MedicalRecordsAccess, _scope: MedicalRecordsScope, recordId: string, signal: AbortSignal) {
    return this.send(access, `/api/v1/medical-records/${encodeURIComponent(recordId)}`, 'DELETE', signal);
  }

  history(access: MedicalRecordsAccess, _scope: MedicalRecordsScope, patientId: string, signal: AbortSignal) {
    return this.send(access, `/api/v1/medical-records/by-patient/${encodeURIComponent(patientId)}/history`, 'GET', signal);
  }

  classifyQuestions(access: MedicalRecordsAccess, _scope: MedicalRecordsScope, signal: AbortSignal) {
    return this.send(access, '/api/v1/medical-records/classify-questions', 'GET', signal);
  }

  classify(access: MedicalRecordsAccess, _scope: MedicalRecordsScope, answers: ClassifyAnswer[], signal: AbortSignal) {
    return this.send(access, '/api/v1/medical-records/classify', 'POST', signal, { answers });
  }

  summary(access: MedicalRecordsAccess, _scope: MedicalRecordsScope, recordId: string, signal: AbortSignal) {
    return this.send(access, `/api/v1/medical-records/${encodeURIComponent(recordId)}/summary`, 'GET', signal);
  }

  accept(access: MedicalRecordsAccess, _scope: MedicalRecordsScope, recordId: string, signal: AbortSignal) {
    return this.send(access, `/api/v1/medical-records/${encodeURIComponent(recordId)}/accept`, 'POST', signal);
  }

  complete(access: MedicalRecordsAccess, _scope: MedicalRecordsScope, recordId: string, instructions: string, signal: AbortSignal) {
    return this.send(access, `/api/v1/medical-records/${encodeURIComponent(recordId)}/completion`, 'PUT', signal, { instructions });
  }

  private async send(
    access: MedicalRecordsAccess,
    path: string,
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    signal: AbortSignal,
    body?: object,
  ) {
    try {
      const url = apiOrigin(this.origin, this.allowLocalHttp) + path;
      return await access.authorize((token) => requestApi(this.fetch, url, 10_000, {
        method, token, signal, body,
      }), signal);
    } catch (error) {
      if (error instanceof MedicalRecordError) throw error;
      if (error instanceof AuthError) {
        if (error.issue === 'timeout') throw new MedicalRecordError('timeout');
        if (error.issue === 'offline') throw new MedicalRecordError('offline');
        throw new MedicalRecordError('server');
      }
      throw new MedicalRecordError('server');
    }
  }
}
