import { isObject } from '../auth/contracts.ts';
import type { Reply } from '../auth/contracts.ts';
import type { EncountersRepository } from '../encounters/repository.ts';
import type { MedicalRecordsRepository } from '../medical-records/repository.ts';
import type { ProfileRepository } from '../profile/repository.ts';
import {
  canReadPrescriptions, canWritePrescriptions, normalizeMedicineCode, parseMedicine,
  parseMedicineList, parsePrescription, parsePrescriptionList, parseStopMedication,
  PrescriptionsError, validPositiveId,
} from './contracts.ts';
import type {
  CreateMedicineWireBody, CreatePrescriptionWireBody, Medicine, MedicineGroup, Prescription,
  PrescriptionItem, PrescriptionItemWireBody, PrescriptionProof, PrescriptionsAccess,
  PrescriptionsScope, PrescriptionsSource, PrescriptionTarget, StopInstruction,
  StopInstructionWireBody, StopMedication, UpdateMedicineWireBody, UpdatePrescriptionWireBody,
  UpsertStopMedicationWireBody,
} from './contracts.ts';
import type { PendingCreate, PendingStop, PendingUpdate } from './cache.ts';

export type PrescriptionsVerifier = (
  access: PrescriptionsAccess,
  scope: PrescriptionsScope,
  target: PrescriptionTarget,
  signal: AbortSignal,
) => Promise<PrescriptionProof>;

export function mapHttpError(reply: Reply): PrescriptionsError {
  const code = isObject(reply.body) && typeof reply.body.code === 'string' ? reply.body.code : undefined;
  if (reply.status === 401 || code === '3001' || code === '3002' || code === '3003') {
    return new PrescriptionsError('expired', code, reply.status);
  }
  if (reply.status === 403 || code === '3102' || code === '3103' || code === '3106') {
    return new PrescriptionsError('forbidden', code, reply.status);
  }
  if (code === '8001') return new PrescriptionsError('items-empty', '8001', reply.status);
  if (code === '8004') return new PrescriptionsError('item-conflict', '8004', reply.status);
  if (code === '8005') return new PrescriptionsError('med-not-found', '8005', reply.status);
  if (code === '8201') return new PrescriptionsError('stop-other-required', '8201', reply.status);
  if (code === '8202') return new PrescriptionsError('stop-purpose-invalid', '8202', reply.status);
  if (reply.status === 409) return new PrescriptionsError('conflict', code, reply.status);
  if (reply.status === 404 || code === '2006' || code === '4001' || code === '5008' || code === '8003') {
    return new PrescriptionsError('missing', code, reply.status);
  }
  if (reply.status === 400 || code === '2001' || code === '2002' || code === '2003') {
    return new PrescriptionsError('validation', code, reply.status);
  }
  return new PrescriptionsError('server', code, reply.status);
}

export function issueFromError(error: unknown): PrescriptionsError {
  if (error instanceof PrescriptionsError) return error;
  if (isObject(error)) {
    const issue = error.issue ?? error.kind;
    const code = typeof error.code === 'string' ? error.code : undefined;
    const status = typeof error.status === 'number' ? error.status : undefined;
    if (issue === 'expired' || status === 401) return new PrescriptionsError('expired', code, status);
    if (issue === 'forbidden' || status === 403) return new PrescriptionsError('forbidden', code, status);
    if (issue === 'conflict' || status === 409) return new PrescriptionsError('conflict', code, status);
    if (issue === 'missing' || status === 404) return new PrescriptionsError('missing', code, status);
    if (issue === 'validation' || status === 400) return new PrescriptionsError('validation', code, status);
    if (issue === 'timeout') return new PrescriptionsError('timeout', code);
    if (issue === 'offline' || issue === 'network') return new PrescriptionsError('offline', code);
    if (issue === 'offline-after') return new PrescriptionsError('offline-after', code);
    if (issue === 'unsent') return new PrescriptionsError('unsent', code);
    if (issue === 'unsupported') return new PrescriptionsError('unsupported', code);
    if (issue === 'scope') return new PrescriptionsError('scope', code);
    if (issue === 'server') return new PrescriptionsError('server', code, status);
  }
  return new PrescriptionsError('data');
}

export function samePrescriptionProof(left: PrescriptionProof, right: PrescriptionProof): boolean {
  return left.examId === right.examId &&
    left.recordId === right.recordId &&
    left.patientId === right.patientId &&
    left.personId === right.personId;
}

/**
 * QA mock verifier: checks F08 Encounters first, then falls back to F07 MedicalRecords
 * (preserving F08 fixtures while supporting F21 prescription notification reference_id '83').
 */
export function createQaPrescriptionsVerifier(
  encounters: EncountersRepository,
  medicalRecords: MedicalRecordsRepository,
  profile: ProfileRepository,
  doctorEmployees: ReadonlyMap<string, string>,
): PrescriptionsVerifier {
  return async (access, scope, target, signal) => {
    const now = access.now();
    if (now === undefined || signal.aborted) throw new PrescriptionsError('scope');
    if (!canReadPrescriptions(scope.role)) throw new PrescriptionsError('forbidden', '3106');
    if ((!target.examId && !target.recordId) ||
        (target.examId !== undefined && !validPositiveId(target.examId)) ||
        (target.recordId !== undefined && !validPositiveId(target.recordId))) {
      throw new PrescriptionsError('validation', '2001');
    }
    try {
      const section = scope.role === 'benh_nhan' ? 'patient' : scope.role === 'bac_si' ? 'employee' : 'person';
      const personId = scope.personId ?? (await profile.get(access, section, signal)).personId;
      const mappedEmployee = doctorEmployees.get(scope.accountId);
      const medScope = {
        accountId: scope.accountId,
        role: scope.role,
        personId,
        source: 'mock' as const,
        environment: 'qa',
      };

      if (target.examId) {
        const encounterScope = { ...access.owner, source: 'mock' as const, environment: 'qa' };
        let examFound: {
          examId: string;
          recordId: string;
          assignedDoctorId?: string;
          patientId?: string;
        } | undefined;

        try {
          const exam = await encounters.getExamDetail(encounterScope, target.examId, signal);
          if (target.recordId !== undefined && exam.recordId !== target.recordId) {
            throw new PrescriptionsError('missing', '5008');
          }
          if (scope.role === 'bac_si' &&
              exam.bacSi.maBacSi !== personId &&
              exam.bacSi.maBacSi !== mappedEmployee) {
            throw new PrescriptionsError('forbidden', '3106');
          }
          examFound = {
            examId: exam.examId,
            recordId: exam.recordId,
            assignedDoctorId: exam.bacSi.maBacSi,
            patientId: scope.role === 'benh_nhan' ? personId : target.patientId,
          };
        } catch (err) {
          const mapped = issueFromError(err);
          if (mapped.issue !== 'missing') throw mapped;
          // Fallback to F07 MedicalRecords history (e.g. exam 83 from F21 prescription notification).
          const candidatePatients = scope.role === 'benh_nhan'
            ? [personId]
            : [...new Set([target.patientId, '541', '1041'].filter((id): id is string => Boolean(id && validPositiveId(id))))];
          for (const pid of candidatePatients) {
            const history = await medicalRecords.history(access, medScope, pid, signal);
            const matched = history.find((item) => item.examId === target.examId &&
              (target.recordId === undefined || item.recordId === target.recordId));
            if (matched) {
              if (scope.role === 'bac_si' && matched.maBacSi &&
                  matched.maBacSi !== personId && matched.maBacSi !== mappedEmployee &&
                  matched.maBacSi !== scope.accountId) {
                throw new PrescriptionsError('forbidden', '3106');
              }
              examFound = {
                examId: matched.examId,
                recordId: matched.recordId,
                assignedDoctorId: matched.maBacSi ?? mappedEmployee ?? personId,
                patientId: pid,
              };
              break;
            }
          }
          if (!examFound) {
            throw scope.role === 'benh_nhan'
              ? new PrescriptionsError('forbidden', '3106')
              : new PrescriptionsError('missing', '5008');
          }
        }

        const verifiedAt = access.now();
        if (verifiedAt === undefined || signal.aborted) throw new PrescriptionsError('scope');
        return {
          examId: examFound.examId,
          recordId: examFound.recordId,
          patientId: examFound.patientId,
          personId,
          assignedDoctorId: examFound.assignedDoctorId,
          verifiedAt,
        };
      }

      // Record-only target
      const recordId = target.recordId!;
      if (scope.role === 'benh_nhan') {
        const history = await medicalRecords.history(access, medScope, personId, signal);
        const matched = history.find((item) => item.recordId === recordId);
        if (!matched) throw new PrescriptionsError('forbidden', '3106');
      } else {
        const detail = await medicalRecords.getDetail(access, medScope, recordId, signal);
        if (scope.role === 'bac_si' && detail.record.assignedDoctorId &&
            detail.record.assignedDoctorId !== scope.accountId &&
            detail.record.assignedDoctorId !== personId &&
            detail.record.assignedDoctorId !== mappedEmployee) {
          throw new PrescriptionsError('forbidden', '3106');
        }
      }
      const verifiedAt = access.now();
      if (verifiedAt === undefined || signal.aborted) throw new PrescriptionsError('scope');
      return {
        recordId,
        patientId: scope.role === 'benh_nhan' ? personId : target.patientId,
        personId,
        assignedDoctorId: mappedEmployee ?? personId,
        verifiedAt,
      };
    } catch (error) {
      throw issueFromError(error);
    }
  };
}

/**
 * Remote verifier: uses F07 GET /medical-records/by-patient/{patient_id}/history + F03 personId.
 * Keeps personId distinct from accountId; never substitutes accountId for personId.
 */
export function createRemotePrescriptionsVerifier(
  medicalRecords: MedicalRecordsRepository,
  profile: ProfileRepository,
): PrescriptionsVerifier {
  return async (access, scope, target, signal) => {
    const now = access.now();
    if (now === undefined || signal.aborted) throw new PrescriptionsError('scope');
    if (!canReadPrescriptions(scope.role)) throw new PrescriptionsError('forbidden', '3106');
    if ((!target.examId && !target.recordId) ||
        (target.examId !== undefined && !validPositiveId(target.examId)) ||
        (target.recordId !== undefined && !validPositiveId(target.recordId))) {
      throw new PrescriptionsError('validation', '2001');
    }
    try {
      let personId = scope.personId;
      if (!personId) {
        const section = scope.role === 'benh_nhan' ? 'patient' : scope.role === 'bac_si' ? 'employee' : 'person';
        personId = (await profile.get(access, section, signal)).personId;
      }
      const medScope = {
        accountId: scope.accountId,
        role: scope.role,
        personId,
        source: scope.source,
        environment: scope.environment,
      };
      if (scope.role === 'benh_nhan') {
        const history = await medicalRecords.history(access, medScope, personId, signal);
        const matched = history.find((item) =>
          (target.examId === undefined || item.examId === target.examId) &&
          (target.recordId === undefined || item.recordId === target.recordId));
        if (!matched) throw new PrescriptionsError('forbidden', '3106');
        const verifiedAt = access.now();
        if (verifiedAt === undefined || signal.aborted) throw new PrescriptionsError('scope');
        return {
          examId: target.examId ?? matched.examId,
          recordId: matched.recordId,
          patientId: personId,
          personId,
          assignedDoctorId: matched.maBacSi,
          verifiedAt,
        };
      }
      if (target.examId && !target.recordId && target.patientId && validPositiveId(target.patientId)) {
        const history = await medicalRecords.history(access, medScope, target.patientId, signal);
        const matched = history.find((item) => item.examId === target.examId);
        if (!matched) throw new PrescriptionsError('missing', '5008');
        const verifiedAt = access.now();
        if (verifiedAt === undefined || signal.aborted) throw new PrescriptionsError('scope');
        return {
          examId: matched.examId,
          recordId: matched.recordId,
          patientId: target.patientId,
          personId,
          assignedDoctorId: matched.maBacSi,
          verifiedAt,
        };
      }
      const verifiedAt = access.now();
      if (verifiedAt === undefined || signal.aborted) throw new PrescriptionsError('scope');
      return {
        examId: target.examId,
        recordId: target.recordId,
        patientId: target.patientId,
        personId,
        assignedDoctorId: target.assignedDoctorId,
        verifiedAt,
      };
    } catch (error) {
      throw issueFromError(error);
    }
  };
}

function sameItem(actual: PrescriptionItem, expected: PrescriptionItemWireBody): boolean {
  const eq = (a: string | null, b: string | undefined) => (b === undefined ? a === null : a === b);
  return eq(actual.maThuoc, expected.medicine_id) &&
    eq(actual.tenThuocBoSung, expected.custom_medicine_name) &&
    actual.lieuDung === expected.dosage &&
    actual.thoiGianDung === expected.duration &&
    eq(actual.maKeHoachDieuTri, expected.treatment_plan_id);
}

function sameItems(actual: PrescriptionItem[], expected: PrescriptionItemWireBody[]): boolean {
  if (actual.length !== expected.length) return false;
  return expected.every((exp, index) => sameItem(actual[index], exp));
}

export function matchesPendingCreate(list: Prescription[], pending: PendingCreate): boolean {
  const existing = new Set(pending.existingIds);
  return list.some((p) =>
    !existing.has(p.prescriptionId) &&
    p.recordId === String(pending.body.record_id) &&
    (!p.phienKhamId || p.phienKhamId === String(pending.body.phien_kham_id)) &&
    sameItems(p.items, pending.body.items));
}

export function matchesPendingUpdate(list: Prescription[], pending: PendingUpdate): boolean {
  const target = list.find((p) => p.prescriptionId === pending.prescriptionId);
  if (!target) return false;
  if (pending.body.prescription_status !== undefined && target.trangThaiDon !== pending.body.prescription_status) {
    return false;
  }
  if (pending.body.treatment_notes !== undefined && (target.ghiChuDieuTri ?? '') !== pending.body.treatment_notes) {
    return false;
  }
  if (pending.body.items !== undefined && !sameItems(target.items, pending.body.items)) {
    return false;
  }
  return true;
}

function sameStopRow(actual: StopInstruction, expected: StopInstructionWireBody): boolean {
  const eqStr = (a: string | null, b: string | undefined) => (b === undefined ? a === null : a === b);
  const eqNum = (a: number | null, b: number | undefined) => (b === undefined ? a === null : a === b);
  return actual.thuocCanNgung === expected.thuoc_can_ngung &&
    eqStr(actual.ngungTuNgay, expected.ngung_tu_ngay) &&
    eqNum(actual.thoiGianNgungNgay, expected.thoi_gian_ngung_ngay) &&
    eqStr(actual.mucDich, expected.muc_dich) &&
    eqStr(actual.mucDichKhacGhiRo, expected.muc_dich_khac_ghi_ro);
}

export function matchesPendingStop(stop: StopMedication, pending: PendingStop): boolean {
  if (stop.donThuocId !== pending.prescriptionId) return false;
  const expected = pending.body.instructions;
  if (stop.ngungThuocLanSau !== (expected.length > 0)) return false;
  if (stop.instructions.length !== expected.length) return false;
  return expected.every((exp, index) => sameStopRow(stop.instructions[index], exp));
}

function assertSuccessEnvelope(reply: Reply, allowed: readonly [number, string][]): unknown {
  if (!isObject(reply.body)) throw new PrescriptionsError('data', undefined, reply.status);
  const code = typeof reply.body.code === 'string' ? reply.body.code : undefined;
  const matched = allowed.some(([status, expectedCode]) => reply.status === status && code === expectedCode);
  if (!matched) throw mapHttpError(reply);
  return reply.body.data;
}

export class PrescriptionsRepository {
  private readonly source: PrescriptionsSource;
  private readonly verifier: PrescriptionsVerifier;

  constructor(source: PrescriptionsSource, verifier: PrescriptionsVerifier) {
    this.source = source;
    this.verifier = verifier;
  }

  verify(
    access: PrescriptionsAccess,
    scope: PrescriptionsScope,
    target: PrescriptionTarget,
    signal: AbortSignal,
  ): Promise<PrescriptionProof> {
    return this.verifier(access, scope, target, signal);
  }

  async listPrescriptions(
    access: PrescriptionsAccess,
    scope: PrescriptionsScope,
    target: PrescriptionTarget,
    signal: AbortSignal,
    verified?: PrescriptionProof,
  ): Promise<{ proof: PrescriptionProof; list: Prescription[] }> {
    const proof = verified ?? await this.verifier(access, scope, target, signal);
    const query: { examId?: string; recordId?: string } = {
      ...(proof.examId ? { examId: proof.examId } : {}),
      ...(proof.recordId ? { recordId: proof.recordId } : {}),
    };
    if (!query.examId && !query.recordId) throw new PrescriptionsError('validation', '2001');
    const reply = await this.source.listPrescriptions(access, scope, query, signal);
    const raw = assertSuccessEnvelope(reply, [[200, '1000']]);
    const list = parsePrescriptionList(raw);
    if (!list) throw new PrescriptionsError('data');
    return { proof, list };
  }

  async createPrescription(
    access: PrescriptionsAccess,
    scope: PrescriptionsScope,
    body: CreatePrescriptionWireBody,
    signal: AbortSignal,
  ): Promise<Prescription> {
    if (!canWritePrescriptions(scope.role)) throw new PrescriptionsError('forbidden', '3102');
    const reply = await this.source.createPrescription(access, scope, body, signal);
    const raw = assertSuccessEnvelope(reply, [[201, '1000'], [200, '1000']]);
    const parsed = parsePrescription(raw);
    if (!parsed) throw new PrescriptionsError('data');
    return parsed;
  }

  async updatePrescription(
    access: PrescriptionsAccess,
    scope: PrescriptionsScope,
    id: string,
    body: UpdatePrescriptionWireBody,
    signal: AbortSignal,
  ): Promise<Prescription> {
    if (!canWritePrescriptions(scope.role)) throw new PrescriptionsError('forbidden', '3102');
    if (!validPositiveId(id)) throw new PrescriptionsError('validation', '2003');
    const reply = await this.source.updatePrescription(access, scope, id, body, signal);
    const raw = assertSuccessEnvelope(reply, [[200, '1000']]);
    const parsed = parsePrescription(raw);
    if (!parsed) throw new PrescriptionsError('data');
    return parsed;
  }

  async getStopMedication(
    access: PrescriptionsAccess,
    scope: PrescriptionsScope,
    prescriptionId: string,
    signal: AbortSignal,
  ): Promise<StopMedication> {
    if (!canReadPrescriptions(scope.role)) throw new PrescriptionsError('forbidden', '3106');
    if (!validPositiveId(prescriptionId)) throw new PrescriptionsError('validation', '2001');
    const reply = await this.source.getStopMedication(access, scope, prescriptionId, signal);
    const raw = assertSuccessEnvelope(reply, [[200, '1000']]);
    const parsed = parseStopMedication(raw);
    if (!parsed) throw new PrescriptionsError('data');
    return parsed;
  }

  async upsertStopMedication(
    access: PrescriptionsAccess,
    scope: PrescriptionsScope,
    body: UpsertStopMedicationWireBody,
    signal: AbortSignal,
  ): Promise<StopMedication> {
    if (!canWritePrescriptions(scope.role)) throw new PrescriptionsError('forbidden', '3102');
    const reply = await this.source.upsertStopMedication(access, scope, body, signal);
    const raw = assertSuccessEnvelope(reply, [[200, '1000']]);
    const parsed = parseStopMedication(raw);
    if (!parsed) throw new PrescriptionsError('data');
    return parsed;
  }

  async listMedicines(
    access: PrescriptionsAccess,
    scope: PrescriptionsScope,
    group: MedicineGroup | undefined,
    signal: AbortSignal,
  ): Promise<Medicine[]> {
    if (!canReadPrescriptions(scope.role)) throw new PrescriptionsError('forbidden', '3106');
    const reply = await this.source.listMedicines(access, scope, group, signal);
    const raw = assertSuccessEnvelope(reply, [[200, '1000']]);
    const parsed = parseMedicineList(raw);
    if (!parsed) throw new PrescriptionsError('data');
    return parsed;
  }

  async getMedicine(
    access: PrescriptionsAccess,
    scope: PrescriptionsScope,
    maThuoc: string,
    signal: AbortSignal,
  ): Promise<Medicine> {
    if (!canReadPrescriptions(scope.role)) throw new PrescriptionsError('forbidden', '3106');
    const code = normalizeMedicineCode(maThuoc);
    if (!code) throw new PrescriptionsError('validation', '2001');
    const reply = await this.source.getMedicine(access, scope, code, signal);
    const raw = assertSuccessEnvelope(reply, [[200, '1000']]);
    const parsed = parseMedicine(raw);
    if (!parsed) throw new PrescriptionsError('data');
    return parsed;
  }

  async createMedicine(
    access: PrescriptionsAccess,
    scope: PrescriptionsScope,
    body: CreateMedicineWireBody,
    signal: AbortSignal,
  ): Promise<Medicine> {
    if (scope.role !== 'admin') throw new PrescriptionsError('forbidden', '3102');
    const reply = await this.source.createMedicine(access, scope, body, signal);
    const raw = assertSuccessEnvelope(reply, [[201, '1000']]);
    const parsed = parseMedicine(raw);
    if (!parsed) throw new PrescriptionsError('data');
    return parsed;
  }

  async updateMedicine(
    access: PrescriptionsAccess,
    scope: PrescriptionsScope,
    maThuoc: string,
    body: UpdateMedicineWireBody,
    signal: AbortSignal,
  ): Promise<Medicine> {
    if (scope.role !== 'admin') throw new PrescriptionsError('forbidden', '3102');
    const code = normalizeMedicineCode(maThuoc);
    if (!code) throw new PrescriptionsError('validation', '2001');
    const reply = await this.source.updateMedicine(access, scope, code, body, signal);
    const raw = assertSuccessEnvelope(reply, [[200, '1000']]);
    const parsed = parseMedicine(raw);
    if (!parsed) throw new PrescriptionsError('data');
    return parsed;
  }

  async deleteMedicine(
    access: PrescriptionsAccess,
    scope: PrescriptionsScope,
    maThuoc: string,
    signal: AbortSignal,
  ): Promise<void> {
    if (scope.role !== 'admin') throw new PrescriptionsError('forbidden', '3102');
    const code = normalizeMedicineCode(maThuoc);
    if (!code) throw new PrescriptionsError('validation', '2001');
    const reply = await this.source.deleteMedicine(access, scope, code, signal);
    assertSuccessEnvelope(reply, [[200, '1000']]);
  }
}
