import { AuthError } from '../auth/issues.ts';
import { apiOrigin, requestApi } from '../auth/remote.ts';
import { LesionDetailsError } from './contracts.ts';
import type {
  AddLesionDetailsBulkWireBody, LesionDetailItemWire, LesionDetailsAccess, LesionDetailsScope,
  LesionDetailsSource, LesionSubtype, WhealCharacteristicWireBody,
} from './contracts.ts';

type FetchFn = Parameters<typeof requestApi>[0];

export class RemoteLesionDetailsSource implements LesionDetailsSource {
  private readonly origin: string | undefined;
  private readonly fetch: FetchFn;
  private readonly allowLocalHttp: boolean;

  constructor(origin: string | undefined, fetch: FetchFn, allowLocalHttp = false) {
    this.origin = origin;
    this.fetch = fetch;
    this.allowLocalHttp = allowLocalHttp;
  }

  getListLesionDetails(
    access: LesionDetailsAccess,
    _scope: LesionDetailsScope,
    examId: string,
    signal: AbortSignal,
  ) {
    return this.send(
      access,
      `/api/v1/lesion-details?exam_id=${encodeURIComponent(examId)}`,
      'GET',
      signal,
    );
  }

  addLesionDetailsBulk(
    access: LesionDetailsAccess,
    _scope: LesionDetailsScope,
    body: AddLesionDetailsBulkWireBody,
    signal: AbortSignal,
  ) {
    return this.send(access, '/api/v1/lesion-details', 'POST', signal, body);
  }

  updateLesionDetail(
    access: LesionDetailsAccess,
    _scope: LesionDetailsScope,
    id: string,
    loaiBenhAn: LesionSubtype,
    body: LesionDetailItemWire,
    signal: AbortSignal,
  ) {
    return this.send(
      access,
      `/api/v1/lesion-details/${encodeURIComponent(loaiBenhAn)}/${encodeURIComponent(id)}`,
      'PUT',
      signal,
      body,
    );
  }

  deleteLesionDetail(
    access: LesionDetailsAccess,
    _scope: LesionDetailsScope,
    id: string,
    loaiBenhAn: LesionSubtype,
    signal: AbortSignal,
  ) {
    return this.send(
      access,
      `/api/v1/lesion-details/${encodeURIComponent(loaiBenhAn)}/${encodeURIComponent(id)}`,
      'DELETE',
      signal,
    );
  }

  listWhealCharacteristics(access: LesionDetailsAccess, _scope: LesionDetailsScope, signal: AbortSignal) {
    return this.send(access, '/api/v1/wheal-characteristics', 'GET', signal);
  }

  createWhealCharacteristic(
    access: LesionDetailsAccess, _scope: LesionDetailsScope, body: WhealCharacteristicWireBody, signal: AbortSignal,
  ) {
    return this.send(access, '/api/v1/wheal-characteristics', 'POST', signal, {
      characteristic_name: body.ten_dac_diem, description: body.mo_ta,
    });
  }

  updateWhealCharacteristic(
    access: LesionDetailsAccess, _scope: LesionDetailsScope, id: string,
    body: WhealCharacteristicWireBody, signal: AbortSignal,
  ) {
    return this.send(access, `/api/v1/wheal-characteristics/${encodeURIComponent(id)}`, 'PUT', signal, {
      characteristic_name: body.ten_dac_diem, description: body.mo_ta,
    });
  }

  deleteWhealCharacteristic(
    access: LesionDetailsAccess, _scope: LesionDetailsScope, id: string, signal: AbortSignal,
  ) {
    return this.send(access, `/api/v1/wheal-characteristics/${encodeURIComponent(id)}`, 'DELETE', signal);
  }

  private async send(
    access: LesionDetailsAccess,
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
      if (error instanceof LesionDetailsError) throw error;
      if (error instanceof AuthError) {
        if (error.issue === 'timeout') throw new LesionDetailsError('timeout');
        if (error.issue === 'offline') throw new LesionDetailsError('offline');
        throw new LesionDetailsError('server');
      }
      throw new LesionDetailsError('server');
    }
  }
}
