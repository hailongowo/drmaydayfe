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
    const { phien_kham_id: _exam, ...recordPrescription } = body;
    return this.send(access, '/api/v1/prescriptions', 'POST', signal, recordPrescription);
  }

  listPrescriptions(
    access: PrescriptionsAccess,
    _scope: PrescriptionsScope,
    query: { examId?: string; recordId?: string },
    signal: AbortSignal,
  ) {
    const params: string[] = [];
    if (!query.recordId) throw new PrescriptionsError('validation');
    params.push(`record_id=${encodeURIComponent(query.recordId)}`);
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
    return this.send(access, '/api/v1/stop-instructions', 'PUT', signal, {
      prescription_id: body.don_thuoc_id,
      instructions: body.instructions.map(item => ({
        medication_to_stop: item.thuoc_can_ngung, stop_from_date: item.ngung_tu_ngay,
        duration_off_days: item.thoi_gian_ngung_ngay, purpose: item.muc_dich,
        other_purpose_details: item.muc_dich_khac_ghi_ro,
      })),
    });
  }

  getStopMedication(
    access: PrescriptionsAccess,
    _scope: PrescriptionsScope,
    prescriptionId: string,
    signal: AbortSignal,
  ) {
    return this.send(
      access,
      `/api/v1/stop-instructions?prescription_id=${encodeURIComponent(prescriptionId)}`,
      'GET',
      signal,
    );
  }

  createMedicine(access: PrescriptionsAccess, _scope: PrescriptionsScope,
    body: CreateMedicineWireBody, signal: AbortSignal) {
    return this.send(access, '/api/v1/medicines', 'POST', signal, {
      medicine_id: body.ma_thuoc, medicine_name: body.ten_thuoc,
      active_ingredient: body.hoat_chat, treatment_group: body.nhom_dieu_tri,
    });
  }

  listMedicines(access: PrescriptionsAccess, _scope: PrescriptionsScope,
    group: MedicineGroup | undefined, signal: AbortSignal) {
    const query = group ? `?treatment_group=${encodeURIComponent(group)}` : '';
    return this.send(access, '/api/v1/medicines' + query, 'GET', signal);
  }

  getMedicine(access: PrescriptionsAccess, _scope: PrescriptionsScope, code: string, signal: AbortSignal) {
    return this.send(access, `/api/v1/medicines/${encodeURIComponent(code)}`, 'GET', signal);
  }

  updateMedicine(access: PrescriptionsAccess, _scope: PrescriptionsScope,
    code: string, body: UpdateMedicineWireBody, signal: AbortSignal) {
    return this.send(access, `/api/v1/medicines/${encodeURIComponent(code)}`, 'PUT', signal, {
      medicine_name: body.ten_thuoc, active_ingredient: body.hoat_chat, treatment_group: body.nhom_dieu_tri,
    });
  }

  deleteMedicine(access: PrescriptionsAccess, _scope: PrescriptionsScope, code: string, signal: AbortSignal) {
    return this.send(access, `/api/v1/medicines/${encodeURIComponent(code)}`, 'DELETE', signal);
  }

  private async send(
    access: PrescriptionsAccess,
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
