import { AuthError } from '../auth/issues.ts';
import { apiOrigin, requestApi } from '../auth/remote.ts';
import { PrescriptionsError } from './contracts.ts';
import type {
  CreateMedicineWireBody, CreatePrescriptionWireBody, MedicineGroup, PrescriptionsAccess,
  PrescriptionsScope, PrescriptionsSource, UpdateMedicineWireBody, UpdatePrescriptionWireBody,
  UpsertStopMedicationWireBody,
} from './contracts.ts';

type FetchFn = Parameters<typeof requestApi>[0];

export class RemotePrescriptionsSource implements PrescriptionsSource {
  private readonly origin: string | undefined;
  private readonly fetch: FetchFn;
  private readonly allowLocalHttp: boolean;

  constructor(origin: string | undefined, fetch: FetchFn, allowLocalHttp = false) {
    this.origin = origin;
    this.fetch = fetch;
    this.allowLocalHttp = allowLocalHttp;
  }

  createPrescription(
    access: PrescriptionsAccess,
    _scope: PrescriptionsScope,
    body: CreatePrescriptionWireBody,
    signal: AbortSignal,
  ) {
    return this.send(access, '/api/v1/prescriptions', 'POST', signal, body);
  }

  listPrescriptions(
    access: PrescriptionsAccess,
    _scope: PrescriptionsScope,
    query: { examId?: string; recordId?: string },
    signal: AbortSignal,
  ) {
    const params: string[] = [];
    if (query.examId) params.push(`phien_kham_id=${encodeURIComponent(query.examId)}`);
    if (query.recordId) params.push(`record_id=${encodeURIComponent(query.recordId)}`);
    const suffix = params.length > 0 ? `?${params.join('&')}` : '';
    return this.send(access, `/api/v1/prescriptions${suffix}`, 'GET', signal);
  }

  updatePrescription(
    access: PrescriptionsAccess,
    _scope: PrescriptionsScope,
    id: string,
    body: UpdatePrescriptionWireBody,
    signal: AbortSignal,
  ) {
    return this.send(access, `/api/v1/prescriptions/${encodeURIComponent(id)}`, 'PUT', signal, body);
  }

  upsertStopMedication(
    access: PrescriptionsAccess,
    _scope: PrescriptionsScope,
    body: UpsertStopMedicationWireBody,
    signal: AbortSignal,
  ) {
    return this.send(access, '/api/v1/prescriptions/stop-instructions', 'PUT', signal, body);
  }

  getStopMedication(
    access: PrescriptionsAccess,
    _scope: PrescriptionsScope,
    prescriptionId: string,
    signal: AbortSignal,
  ) {
    return this.send(
      access,
      `/api/v1/prescriptions/stop-instructions?don_thuoc_id=${encodeURIComponent(prescriptionId)}`,
      'GET',
      signal,
    );
  }

  // 5 [MISSING] /api/v1/medicines endpoints: return unsupported with 0 HTTP calls on remote.
  createMedicine(
    _access: PrescriptionsAccess,
    _scope: PrescriptionsScope,
    _body: CreateMedicineWireBody,
    _signal: AbortSignal,
  ): Promise<never> {
    return Promise.reject(new PrescriptionsError('unsupported'));
  }

  listMedicines(
    _access: PrescriptionsAccess,
    _scope: PrescriptionsScope,
    _group: MedicineGroup | undefined,
    _signal: AbortSignal,
  ): Promise<never> {
    return Promise.reject(new PrescriptionsError('unsupported'));
  }

  getMedicine(
    _access: PrescriptionsAccess,
    _scope: PrescriptionsScope,
    _maThuoc: string,
    _signal: AbortSignal,
  ): Promise<never> {
    return Promise.reject(new PrescriptionsError('unsupported'));
  }

  updateMedicine(
    _access: PrescriptionsAccess,
    _scope: PrescriptionsScope,
    _maThuoc: string,
    _body: UpdateMedicineWireBody,
    _signal: AbortSignal,
  ): Promise<never> {
    return Promise.reject(new PrescriptionsError('unsupported'));
  }

  deleteMedicine(
    _access: PrescriptionsAccess,
    _scope: PrescriptionsScope,
    _maThuoc: string,
    _signal: AbortSignal,
  ): Promise<never> {
    return Promise.reject(new PrescriptionsError('unsupported'));
  }

  private async send(
    access: PrescriptionsAccess,
    path: string,
    method: 'GET' | 'POST' | 'PUT',
    signal: AbortSignal,
    body?: object,
  ) {
    try {
      const url = apiOrigin(this.origin, this.allowLocalHttp) + path;
      return await access.authorize((token) => requestApi(this.fetch, url, 10_000, {
        method, token, signal, body,
      }), signal);
    } catch (error) {
      if (error instanceof PrescriptionsError) throw error;
      if (error instanceof AuthError) {
        if (error.issue === 'timeout') throw new PrescriptionsError('timeout');
        if (error.issue === 'offline') throw new PrescriptionsError('offline');
        throw new PrescriptionsError('server');
      }
      throw new PrescriptionsError('server');
    }
  }
}
