import { isObject } from '../auth/contracts.ts';
import type { Reply } from '../auth/contracts.ts';
import type { EncountersRepository } from '../encounters/repository.ts';
import type { MedicalRecordsRepository } from '../medical-records/repository.ts';
import type { ProfileRepository } from '../profile/repository.ts';
import {
  canCreateLabRequests, canReadLabs, canWriteLabResults, LabsError, parseLabRequest,
  parseLabResult, validateLabRequestInput, validPositiveId,
} from './contracts.ts';
import type {
  CreateLabRequestInput, CreateLabRequestWireBody, LabProof, LabRequest, LabResult,
  LabsAccess, LabsScope, LabsSource, LabTarget, UpsertLabWireBody,
} from './contracts.ts';

export type LabsVerifier = (
  access: LabsAccess,
  scope: LabsScope,
  target: LabTarget,
  signal: AbortSignal,
) => Promise<LabProof>;

export function mapHttpError(reply: Reply): LabsError {
  const code = isObject(reply.body) && typeof reply.body.code === 'string' ? reply.body.code : undefined;
  if (reply.status === 401 || code === '3001' || code === '3002' || code === '3003') {
    return new LabsError('expired', code, reply.status);
  }
  if (reply.status === 403 || code === '3102' || code === '3103' || code === '3106') {
    return new LabsError('forbidden', code, reply.status);
  }
  if (code === '8103') return new LabsError('subtype-mismatch', '8103', reply.status);
  if (code === '8104') return new LabsError('not-found-result', '8104', reply.status);
  if (code === '8105') return new LabsError('asst-invalid', '8105', reply.status);
  if (reply.status === 404 || code === '2006' || code === '4001' || code === '5008') {
    return new LabsError('missing', code, reply.status);
  }
  if (reply.status === 400 || code === '2001' || code === '2002' || code === '2003') {
    return new LabsError('validation', code, reply.status);
  }
  return new LabsError('server', code, reply.status);
}

export function issueFromError(error: unknown): LabsError {
  if (error instanceof LabsError) return error;
  if (isObject(error)) {
    const issue = error.issue ?? error.kind;
    const code = typeof error.code === 'string' ? error.code : undefined;
    const status = typeof error.status === 'number' ? error.status : undefined;
    if (issue === 'expired' || status === 401) return new LabsError('expired', code, status);
    if (issue === 'forbidden' || status === 403) return new LabsError('forbidden', code, status);
    if (issue === 'missing' || status === 404) return new LabsError('missing', code, status);
    if (issue === 'validation' || status === 400) return new LabsError('validation', code, status);
    if (issue === 'timeout') return new LabsError('timeout', code);
    if (issue === 'offline' || issue === 'network') return new LabsError('offline', code);
    if (issue === 'offline-after') return new LabsError('offline-after', code);
    if (issue === 'unsent') return new LabsError('unsent', code);
    if (issue === 'unsupported') return new LabsError('unsupported', code);
    if (issue === 'scope') return new LabsError('scope', code);
    if (issue === 'server') return new LabsError('server', code, status);
  }
  return new LabsError('data');
}

export function sameLabProof(left: LabProof, right: LabProof): boolean {
  return left.examId === right.examId &&
    left.recordId === right.recordId &&
    left.subtype === right.subtype &&
    left.patientId === right.patientId &&
    left.personId === right.personId;
}

/**
 * QA mock verifier: checks exam ownership/assignment via F08 Encounters + F03 Profile (accountId !== personId).
 */
export function createQaLabsVerifier(
  encounters: EncountersRepository,
  profile: ProfileRepository,
  doctorEmployees: ReadonlyMap<string, string>,
): LabsVerifier {
  return async (access, scope, target, signal) => {
    const now = access.now();
    if (now === undefined || signal.aborted) throw new LabsError('scope');
    if (!canReadLabs(scope.role)) throw new LabsError('forbidden', '3106');
    if (!validPositiveId(target.examId) || (target.recordId !== undefined && !validPositiveId(target.recordId))) {
      throw new LabsError('validation', '2001');
    }
    try {
      const encounterScope = { ...access.owner, source: 'mock' as const, environment: 'qa' };
      const exam = await encounters.getExamDetail(encounterScope, target.examId, signal);
      if (target.recordId !== undefined && exam.recordId !== target.recordId) {
        throw new LabsError('missing', '5008');
      }
      const section = scope.role === 'benh_nhan' ? 'patient' : scope.role === 'bac_si' ? 'employee' : 'person';
      const personId = (await profile.get(access, section, signal)).personId;
      if (scope.role === 'bac_si') {
        const mappedEmployee = doctorEmployees.get(scope.accountId);
        if (exam.bacSi.maBacSi !== personId && exam.bacSi.maBacSi !== mappedEmployee) {
          throw new LabsError('forbidden', '3106');
        }
      }
      const verifiedAt = access.now();
      if (verifiedAt === undefined || signal.aborted) throw new LabsError('scope');
      return {
        examId: exam.examId,
        recordId: exam.recordId,
        subtype: exam.loaiBenhAn,
        patientId: scope.role === 'benh_nhan' ? personId : target.patientId,
        personId,
        assignedDoctorId: exam.bacSi.maBacSi,
        verifiedAt,
      };
    } catch (error) {
      throw issueFromError(error);
    }
  };
}

/**
 * Remote verifier: uses F07 GET /medical-records/by-patient/{patient_id}/history + F03 personId.
 * Always keeps personId distinct from accountId; never substitutes accountId for personId.
 */
export function createRemoteLabsVerifier(
  medicalRecords: MedicalRecordsRepository,
  profile: ProfileRepository,
): LabsVerifier {
  return async (access, scope, target, signal) => {
    const now = access.now();
    if (now === undefined || signal.aborted) throw new LabsError('scope');
    if (!canReadLabs(scope.role)) throw new LabsError('forbidden', '3106');
    if (!validPositiveId(target.examId) || (target.recordId !== undefined && !validPositiveId(target.recordId))) {
      throw new LabsError('validation', '2001');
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
        const matched = history.find((item) => item.examId === target.examId &&
          (target.recordId === undefined || item.recordId === target.recordId));
        if (!matched) throw new LabsError('forbidden', '3106');
        const verifiedAt = access.now();
        if (verifiedAt === undefined || signal.aborted) throw new LabsError('scope');
        return {
          examId: matched.examId,
          recordId: matched.recordId,
          subtype: matched.loaiBenhAn,
          patientId: personId,
          personId,
          assignedDoctorId: matched.maBacSi,
          verifiedAt,
        };
      }
      if (target.recordId && target.subtype) {
        const verifiedAt = access.now();
        if (verifiedAt === undefined || signal.aborted) throw new LabsError('scope');
        return {
          examId: target.examId,
          recordId: target.recordId,
          subtype: target.subtype,
          patientId: target.patientId,
          personId,
          assignedDoctorId: target.assignedDoctorId,
          verifiedAt,
        };
      }
      if (target.patientId && validPositiveId(target.patientId)) {
        const history = await medicalRecords.history(access, medScope, target.patientId, signal);
        const matched = history.find((item) => item.examId === target.examId);
        if (!matched) throw new LabsError('missing', '5008');
        const verifiedAt = access.now();
        if (verifiedAt === undefined || signal.aborted) throw new LabsError('scope');
        return {
          examId: matched.examId,
          recordId: matched.recordId,
          subtype: matched.loaiBenhAn,
          patientId: target.patientId,
          personId,
          assignedDoctorId: matched.maBacSi,
          verifiedAt,
        };
      }
      const verifiedAt = access.now();
      if (verifiedAt === undefined || signal.aborted) throw new LabsError('scope');
      return {
        examId: target.examId,
        recordId: target.recordId,
        subtype: target.subtype,
        personId,
        verifiedAt,
      };
    } catch (error) {
      throw issueFromError(error);
    }
  };
}

export function matchesUpsertPayload(result: LabResult | null, payload: UpsertLabWireBody): boolean {
  if (!result) return false;
  if (result.phienKhamId !== String(payload.phien_kham_id)) return false;
  if (result.recordId !== null && result.recordId !== String(payload.record_id)) return false;
  const eq = <T>(actual: T | null, expected: T | undefined) => (expected === undefined ? actual === null : actual === expected);
  const commonOk =
    eq(result.wbc, payload.wbc) &&
    eq(result.crp, payload.crp) &&
    eq(result.igeToanPhan, payload.ige_toan_phan) &&
    eq(result.xetNghiemKhac, payload.xet_nghiem_khac) &&
    eq(result.canLamSangKhacGhiChu, payload.can_lam_sang_khac_ghi_chu);
  if (!commonOk) return false;
  if (result.loai === 'CAP') {
    return eq(result.lym, payload.lym) &&
      eq(result.neu, payload.neu) &&
      eq(result.plt, payload.plt) &&
      eq(result.tryptaseCap, payload.tryptase_cap) &&
      eq(result.tryptaseNen, payload.tryptase_nen);
  }
  return eq(result.testHuyetThanhTuThan, payload.test_huyet_thanh_tu_than) &&
    eq(result.asstDuongKinhMm, payload.asst_duong_kinh_mm) &&
    eq(result.batKetQua, payload.bat_ket_qua) &&
    eq(result.igeKhangTpoKetQua, payload.ige_khang_tpo_ket_qua) &&
    eq(result.igeKhangIl24KetQua, payload.ige_khang_il24_ket_qua) &&
    eq(result.anaHep2, payload.ana_hep2) &&
    eq(result.eo, payload.eo) &&
    eq(result.baBachCau, payload.ba_bach_cau) &&
    eq(result.antiTpo, payload.anti_tpo) &&
    eq(result.tsh, payload.tsh) &&
    eq(result.ft4, payload.ft4) &&
    eq(result.ft3, payload.ft3) &&
    eq(result.mauLang1h, payload.mau_lang_1h) &&
    eq(result.mauLang2h, payload.mau_lang_2h) &&
    eq(result.sieuAmTuyenGiap, payload.sieu_am_tuyen_giap);
}

export function matchesOrderRequest(
  orders: readonly LabRequest[],
  pending: { body: CreateLabRequestWireBody; existingIds: readonly string[] },
): boolean {
  const existing = new Set(pending.existingIds);
  return orders.some((order) => {
    if (existing.has(order.id)) return false;
    if (order.medicalRecordId !== pending.body.medical_record_id) return false;
    if (order.note !== (pending.body.note ?? '')) return false;
    if (order.items.length !== pending.body.items.length) return false;
    return order.items.every((item, idx) =>
      item.testName === pending.body.items[idx].test_name &&
      item.description === (pending.body.items[idx].description ?? ''));
  });
}

export class LabsRepository {
  private readonly source: LabsSource;
  readonly verify: LabsVerifier;

  constructor(source: LabsSource, verify: LabsVerifier) {
    this.source = source;
    this.verify = verify;
  }

  async getResult(
    access: LabsAccess,
    scope: LabsScope,
    target: LabTarget,
    signal: AbortSignal,
    verified?: LabProof,
  ): Promise<{ proof: LabProof; result: LabResult | null }> {
    if (!canReadLabs(scope.role)) throw new LabsError('forbidden', '3106');
    const proof = verified ?? await this.verify(access, scope, target, signal);
    const scoped: LabsScope = { ...scope, personId: proof.personId ?? scope.personId };
    const reply = await this.source.getLabResults(access, scoped, proof.examId, signal);
    if (signal.aborted || access.now() === undefined) throw new LabsError('scope');
    const code = isObject(reply.body) && typeof reply.body.code === 'string' ? reply.body.code : undefined;
    if (reply.status === 404 && code === '8104') {
      return { proof, result: null };
    }
    if (reply.status !== 200) throw mapHttpError(reply);
    if (!isObject(reply.body) || code !== '1000') throw new LabsError('data');
    const result = parseLabResult(reply.body.data);
    if (result.phienKhamId !== proof.examId) throw new LabsError('data');
    if (proof.recordId && result.recordId && result.recordId !== proof.recordId) throw new LabsError('data');
    const enrichedProof: LabProof = {
      ...proof,
      recordId: proof.recordId ?? result.recordId ?? undefined,
      subtype: proof.subtype ?? result.loai,
    };
    return { proof: enrichedProof, result };
  }

  async upsertResult(
    access: LabsAccess,
    scope: LabsScope,
    target: LabTarget,
    body: UpsertLabWireBody,
    signal: AbortSignal,
    verified?: LabProof,
  ): Promise<{ proof: LabProof; result: LabResult; created: boolean }> {
    if (!canWriteLabResults(scope.role)) throw new LabsError('forbidden', '3102');
    const proof = verified ?? await this.verify(access, scope, target, signal);
    const scoped: LabsScope = { ...scope, personId: proof.personId ?? scope.personId };
    const reply = await this.source.upsertLabResults(access, scoped, body, signal);
    if (signal.aborted || access.now() === undefined) throw new LabsError('scope');
    const code = isObject(reply.body) && typeof reply.body.code === 'string' ? reply.body.code : undefined;
    const isCreated = reply.status === 201 && code === '1001';
    const isUpdated = reply.status === 200 && code === '1000';
    if (!isCreated && !isUpdated) {
      if (reply.status === 200 || reply.status === 201) throw new LabsError('data');
      throw mapHttpError(reply);
    }
    if (!isObject(reply.body)) throw new LabsError('data');
    const result = parseLabResult(reply.body.data);
    if (result.phienKhamId !== String(body.phien_kham_id)) throw new LabsError('data');
    return {
      proof: { ...proof, recordId: proof.recordId ?? result.recordId ?? String(body.record_id), subtype: result.loai },
      result,
      created: isCreated,
    };
  }

  async createRequest(
    access: LabsAccess,
    scope: LabsScope,
    input: CreateLabRequestInput,
    signal: AbortSignal,
  ): Promise<LabRequest> {
    if (!canCreateLabRequests(scope.role, scope.source)) {
      throw new LabsError(scope.source === 'remote' ? 'unsupported' : 'forbidden', scope.source === 'remote' ? undefined : '3106');
    }
    const wire = validateLabRequestInput(input);
    const reply = await this.source.createLabRequest(access, scope, wire, signal);
    if (signal.aborted || access.now() === undefined) throw new LabsError('scope');
    const code = isObject(reply.body) && typeof reply.body.code === 'string' ? reply.body.code : undefined;
    if (reply.status !== 201) throw mapHttpError(reply);
    if (!isObject(reply.body) || code !== '1001') throw new LabsError('data');
    return parseLabRequest(reply.body.data);
  }

  async listRequests(
    access: LabsAccess,
    scope: LabsScope,
    recordId: string,
    signal: AbortSignal,
  ): Promise<LabRequest[]> {
    if (!canReadLabs(scope.role)) throw new LabsError('forbidden', '3106');
    if (scope.source === 'remote') throw new LabsError('unsupported');
    if (!validPositiveId(recordId)) throw new LabsError('validation', '2001');
    const reply = await this.source.listLabRequests(access, scope, recordId, signal);
    if (signal.aborted || access.now() === undefined) throw new LabsError('scope');
    const code = isObject(reply.body) && typeof reply.body.code === 'string' ? reply.body.code : undefined;
    if (reply.status !== 200) throw mapHttpError(reply);
    if (!isObject(reply.body) || code !== '1000' || !Array.isArray(reply.body.data)) throw new LabsError('data');
    return reply.body.data.map(parseLabRequest);
  }
}
