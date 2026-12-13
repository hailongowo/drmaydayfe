import { isObject } from '../auth/contracts.ts';
import { MedicalRecordError } from '../medical-records/contracts.ts';
import type { MockMedicalRecordsSource } from '../medical-records/mock.ts';
import { ProfileError } from '../profile/contracts.ts';
import type { ProfileAccess } from '../profile/contracts.ts';
import type { ProfileRepository } from '../profile/repository.ts';
import { aasKeys, calendar, DailyError, dayNumber, eligibleRecord, integer, plusDays, statuses, timeline } from './contracts.ts';
import type { Aas, AasBody, Cycle, DataSource, Detail, Eligibility, Issue, Operation, Query, ScoreInput, Status, Uas, Verify } from './contracts.ts';

const createKinds = ['score', 'start', 'aasCreate'];
const issues: Record<number, Issue> = { 400: 'validation', 401: 'expired', 403: 'forbidden', 404: 'missing', 409: 'conflict' };
export function issueOf(error: unknown): DailyError {
  if (error instanceof DailyError) return error;
  if (error instanceof ProfileError) {
    if (error.kind === 'http') return new DailyError(issues[error.status ?? 500] ?? 'server', error.code);
    if (['network', 'offline', 'timeout'].includes(error.kind)) return new DailyError('offline');
    return new DailyError(error.kind === 'scope' ? 'scope' : 'data');
  }
  if (error instanceof MedicalRecordError) {
    if (error.issue === 'forbidden' || error.issue === 'data' || error.issue === 'expired' || error.issue === 'missing')
      return new DailyError(error.issue, error.code);
    return new DailyError(error.issue === 'offline' || error.issue === 'timeout' ? 'offline' : 'server', error.code);
  }
  return new DailyError('data');
}

const bad = (): never => { throw new DailyError('data'); };
const object = (raw: unknown) => isObject(raw) ? raw : bad();
const array = (raw: unknown): unknown[] => Array.isArray(raw) ? raw : bad();
const id = (raw: unknown) => typeof raw === 'number' && Number.isSafeInteger(raw) && raw > 0 ? String(raw)
  : typeof raw === 'string' && /^[1-9][0-9]*$/.test(raw) ? raw : bad();
const nullableId = (raw: unknown) => raw === undefined || raw === null ? null : id(raw);
const date = (raw: unknown) => calendar(raw) ? raw : bad();
const number = (raw: unknown, min: number, max: number) => integer(raw, min, max) ? raw : bad();
const bool = (raw: unknown) => typeof raw === 'boolean' ? raw : bad();
const str = (raw: unknown) => typeof raw === 'string' ? raw : bad();
const shortText = (raw: unknown) => raw == null ? null : typeof raw === 'string' && raw.length <= 50 ? raw : bad();
const timestamp = (raw: unknown) =>
  typeof raw === 'string' && /T.*(?:Z|[+-]\d{2}:\d{2})$/.test(raw) && Number.isFinite(Date.parse(raw)) ? raw : bad();
const optionalTimestamp = (raw: unknown) => raw == null ? undefined : timestamp(raw);

function readEligibility(raw: unknown): Eligibility {
  const row = object(raw);
  const recordId = nullableId(row.active_record_id);
  const canScore = bool(row.is_eligible);
  const value = { eligible: recordId !== null, recordId, cycleId: nullableId(row.active_cycle_id),
    day: row.current_day_in_cycle == null ? null : number(row.current_day_in_cycle, 1, 7),
    scored: bool(row.scored_today), scoreId: nullableId(row.today_score_id) };
  if ((!recordId && canScore) || Boolean(value.cycleId) !== Boolean(value.day) ||
      (value.cycleId && (!recordId || !canScore)) || value.scored !== Boolean(value.scoreId)) bad();
  return value;
}
function readUas(raw: unknown): Uas {
  const row = object(raw);
  const hss = number(row.hss_score, 0, 3);
  const iss = number(row.iss_score, 0, 3);
  if ((row.total_score ?? row.daily_uas_score) !== hss + iss) bad();
  return { id: id(row.uas7_id ?? row.uas7_score_id), recordId: nullableId(row.record_id ?? row.chronic_record_id),
    cycleId: id(row.cycle_id), date: date(row.score_date ?? row.ngay_cham_diem),
    day: number(row.cycle_day_number ?? row.ngay_thu_may_trong_chu_ky, 1, 7), hss, iss, total: hss + iss,
    status: str(row.daily_status ?? row.trang_thai_ngay), medicine: shortText(row.medication_adherence_status ?? row.trang_thai_dung_thuoc),
    createdAt: optionalTimestamp(row.created_at) };
}
function readCycle(raw: unknown): Cycle {
  const row = object(raw);
  const start = date(row.start_date ?? row.ngay_bat_dau);
  const end = date(row.end_date ?? row.ngay_ket_thuc);
  const status = statuses.find((value) => value === (row.cycle_status ?? row.trang_thai_chu_ky));
  if (end !== plusDays(start, 6) || !status) return bad();
  return { id: id(row.cycle_id), patientId: id(row.patient_id), start, end, status,
    validDays: row.eligible_day_count == null && row.so_ngay_hop_le == null ? undefined : number(row.eligible_day_count ?? row.so_ngay_hop_le, 0, 7),
    createdAt: optionalTimestamp(row.created_at ?? row.thoi_diem_tao), updatedAt: optionalTimestamp(row.updated_at ?? row.thoi_diem_cap_nhat) };
}
function readDetail(raw: unknown, cycleId: string, patientId: string, recordId?: string): Detail {
  const row = object(raw);
  const cycle = readCycle(row);
  if (cycle.id !== cycleId || cycle.patientId !== patientId) bad();
  const logs = array(row.logs).map((value) => {
    // The detail contract nests the logs and omits cycle_id and may omit record_id.
    const item = object(value);
    const log = readUas({ ...item, cycle_id: item.cycle_id ?? cycle.id });
    if (log.cycleId !== cycle.id || dayNumber(log.date, cycle.start) !== log.day ||
        (recordId && log.recordId !== recordId)) bad();
    return log;
  });
  if (new Set(logs.map((log) => log.date)).size !== logs.length) bad();
  const detail = { ...cycle, logs };
  if (cycle.validDays !== undefined && cycle.validDays !== timeline(detail).validDays) bad();
  return detail;
}
function readAas(raw: unknown): Aas {
  const row = object(raw);
  const episode = bool(row.co_dot_sung_phu);
  const parts = aasKeys.map((key) => row[key] == null ? null : number(row[key], 0, 3));
  if (parts.some((part) => episode !== (part !== null))) bad();
  const total = parts.reduce<number>((sum, part) => sum + (part ?? 0), 0);
  if (row.diem_aas_ngay !== total) bad();
  return { id: id(row.aas_id), patientId: id(row.patient_id), recordId: nullableId(row.record_id),
    date: date(row.ngay_theo_doi), episode, time: shortText(row.thoi_diem_xuat_hien), parts, total,
    updatedAt: timestamp(row.thoi_diem_cap_nhat) };
}

export function assignedDailyDoctor(record: { recordId: string; patientId: string; assignedDoctorId?: string },
  accountId: string, personId?: string) {
  return record.assignedDoctorId !== undefined ? record.assignedDoctorId === accountId
    : record.recordId === '63' && record.patientId === '1041' && personId === '1042';
}

export function recordVerifier(profile: ProfileRepository, source: MockMedicalRecordsSource): Verify {
  return async (access, signal) => {
    const role = access.owner.role;
    const patient = role === 'benh_nhan';
    const doctor = role === 'bac_si';
    if (!patient && !doctor && role !== 'admin') throw new DailyError('forbidden');
    const personId = patient || doctor ? (await profile.get(access, patient ? 'patient' : 'employee', signal)).personId : undefined;
    const scope = { ...access.owner, personId, source: 'mock' as const, environment: 'qa' };
    const records = await source.dailyScoreRecords(scope, signal);
    return { personId, records: records.filter((record) => record.loaiBenhAn === 'MAN' &&
      (patient ? record.patientId === personId : doctor
        ? assignedDailyDoctor(record, access.owner.accountId, personId)
        : true)) };
  };
}

export class DailyScoresRepository {
  private readonly source: DataSource;
  private readonly verify: Verify;
  constructor(source: DataSource, verify: Verify) { this.source = source; this.verify = verify; }

  async target(access: ProfileAccess, recordId: string | undefined, signal: AbortSignal) {
    if (access.owner.role !== 'benh_nhan' && access.owner.role !== 'bac_si') throw new DailyError('forbidden');
    const grant = await this.verify(access, signal, recordId);
    if (access.owner.role === 'benh_nhan') {
      if (!grant.personId || (recordId && !grant.records.some((record) => record.recordId === recordId))) throw new DailyError('forbidden');
      const activeRecordId = grant.activeRecordId === undefined ? eligibleRecord(grant)?.recordId : grant.activeRecordId ?? undefined;
      return { patientId: grant.personId, activeRecordId };
    }
    const record = grant.records.find((item) => item.recordId === recordId);
    if (!record) throw new DailyError('forbidden');
    return { patientId: record.patientId };
  }

  private async request(access: ProfileAccess, op: Operation, signal: AbortSignal, recordId?: string) {
    const reply = await this.source.request(access, op, signal, recordId);
    const created = createKinds.includes(op.kind) && !(op.kind === 'score' && op.scoreId);
    const code = isObject(reply.body) && typeof reply.body.code === 'string' ? reply.body.code : undefined;
    if (reply.status !== (created ? 201 : 200)) {
      const issue = issues[reply.status] ?? (reply.status >= 500 ? 'server' : 'data');
      throw new DailyError(issue, code);
    }
    if (code !== '1000') return bad();
    return object(reply.body).data;
  }

  async eligibility(access: ProfileAccess, signal: AbortSignal) {
    try {
      return readEligibility(await this.request(access, { kind: 'eligibility' }, signal));
    } catch (error) {
      if (error instanceof DailyError && ((error.issue === 'validation' && error.code === '5004') ||
          (error.issue === 'conflict' && error.code === '1005'))) {
        return { eligible: false, recordId: null, cycleId: null, day: null, scored: false, scoreId: null };
      }
      throw error;
    }
  }
  async score(access: ProfileAccess, input: ScoreInput, cycleId: string, signal: AbortSignal) {
    if (!calendar(input.date) || !integer(input.hss, 0, 3) || !integer(input.iss, 0, 3)) throw new DailyError('validation');
    const result = readUas(await this.request(access, { kind: 'score', ...(input.scoreId ? { scoreId: id(input.scoreId) } : {}), body: {
      record_id: input.recordId, date: input.date, hss_score: input.hss, iss_score: input.iss,
      ...(input.medicine !== undefined && { trang_thai_dung_thuoc: input.medicine }),
    } }, signal));
    if ((input.scoreId && result.id !== input.scoreId) || result.date !== input.date || result.recordId !== input.recordId || result.cycleId !== cycleId ||
        result.hss !== input.hss || result.iss !== input.iss) bad();
    return result;
  }
  async history(access: ProfileAccess, patientId: string, query: Query, signal: AbortSignal, recordId?: string) {
    const rows = array(await this.request(access, { kind: 'history', patientId, query }, signal, recordId)).map(readUas);
    if (new Set(rows.map((row) => `${row.cycleId}:${row.date}`)).size !== rows.length || rows.some((row) =>
      (recordId && row.recordId !== recordId) || (query.from_date && row.date < query.from_date) ||
      (query.to_date && row.date > query.to_date) || (query.cycle_id && row.cycleId !== query.cycle_id))) bad();
    return rows.sort((left, right) => right.date.localeCompare(left.date));
  }
  async cycles(access: ProfileAccess, patientId: string, signal: AbortSignal, recordId?: string) {
    const rows = array(await this.request(access, { kind: 'cycles', patientId }, signal, recordId)).map(readCycle);
    if (new Set(rows.map((row) => row.id)).size !== rows.length ||
        rows.some((row) => row.patientId !== patientId || row.validDays === undefined)) bad();
    return rows;
  }
  async detail(access: ProfileAccess, patientId: string, cycleId: string, signal: AbortSignal, recordId?: string) {
    return readDetail(await this.request(access, { kind: 'detail', id: cycleId }, signal, recordId), cycleId, patientId, recordId);
  }
  async referenceDetail(access: ProfileAccess, patientId: string, cycleId: string, recordId: string, signal: AbortSignal) {
    const detail = readDetail(await this.request(access, { kind: 'detail', id: cycleId }, signal, recordId), cycleId, patientId);
    if (detail.logs.every((log) => log.recordId === recordId)) return detail;
    if (detail.logs.some((log) => log.recordId !== null && log.recordId !== recordId)) return bad();
    const history = await this.history(access, patientId, {
      cycle_id: cycleId, from_date: detail.start, to_date: detail.end,
    }, signal, recordId);
    const byId = new Map(history.map((log) => [log.id, log]));
    const logs = detail.logs.map((log) => {
      const match = byId.get(log.id);
      if (!match || match.date !== log.date || match.day !== log.day || match.status !== log.status ||
          match.hss !== log.hss || match.iss !== log.iss || match.medicine !== log.medicine) return bad();
      return match;
    });
    if (history.length !== logs.length) return bad();
    return { ...detail, logs };
  }
  async start(access: ProfileAccess, patientId: string, start: string, signal: AbortSignal) {
    const result = readCycle(await this.request(access, { kind: 'start', patientId, body: { ngay_bat_dau: start } }, signal));
    if (result.patientId !== patientId || result.start !== start || result.status !== 'DANG_THEO_DOI') bad();
    return result;
  }
  async status(access: ProfileAccess, patientId: string, cycleId: string, status: Status, signal: AbortSignal) {
    const result = readCycle(await this.request(access, { kind: 'status', id: cycleId, body: { trang_thai_chu_ky: status } }, signal));
    if (result.patientId !== patientId || result.id !== cycleId || result.status !== status) bad();
    return result;
  }
  async aasFixture(access: ProfileAccess, patientId: string, signal: AbortSignal, recordId?: string) {
    const rows = array(await this.request(access, { kind: 'aasFixture', patientId }, signal, recordId)).map(readAas);
    if (rows.some((row) => row.patientId !== patientId || (recordId && row.recordId !== recordId))) bad();
    return rows;
  }
  async aasCreate(access: ProfileAccess, body: AasBody & { co_dot_sung_phu: boolean; record_id?: string; date?: string }, signal: AbortSignal) {
    return readAas(await this.request(access, { kind: 'aasCreate', body }, signal));
  }
  async aasUpdate(access: ProfileAccess, id: string, body: AasBody, signal: AbortSignal) {
    const result = readAas(await this.request(access, { kind: 'aasUpdate', id, body }, signal));
    if (result.id !== id) bad();
    return result;
  }
}
