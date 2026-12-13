import { qaFullCycleId, qaPatientId, qaRecordId } from '../activity-proms/fixtures.ts';
import type { Reply } from '../auth/contracts.ts';
import type { ProfileAccess } from '../profile/contracts.ts';
import { aasKeys, calendar, DailyError, dayNumber, eligibleRecord, integer, localDate, plusDays, statuses } from './contracts.ts';
import type { Aas, AasBody, Cycle, DataSource, Operation, Uas, Verify } from './contracts.ts';

const ok = (data: unknown, create = false): Reply =>
  ({ status: create ? 201 : 200, body: { code: '1000', data } });
const fail = (status: number, code: string): Reply => ({ status, body: { code } });
const forbidden = () => fail(403, '3106');
const invalid = () => fail(400, '2003');
const scoreWire = (log: Uas) => ({
  uas7_id: log.id, record_id: log.recordId, cycle_id: log.cycleId,
  ngay_cham_diem: log.date, ngay_thu_may_trong_chu_ky: log.day, trang_thai_ngay: log.status,
  hss_score: log.hss, iss_score: log.iss, total_score: log.total, trang_thai_dung_thuoc: log.medicine, created_at: log.createdAt,
});
const cycleWire = (cycle: Cycle, count?: number) => ({
  cycle_id: cycle.id, patient_id: cycle.patientId, ngay_bat_dau: cycle.start, ngay_ket_thuc: cycle.end,
  trang_thai_chu_ky: cycle.status, so_ngay_hop_le: count, thoi_diem_tao: cycle.createdAt, thoi_diem_cap_nhat: cycle.updatedAt,
});
const aasWire = (row: Aas) => ({
  aas_id: row.id, patient_id: row.patientId, record_id: row.recordId, ngay_theo_doi: row.date,
  co_dot_sung_phu: row.episode, thoi_diem_xuat_hien: row.time, diem_aas_ngay: row.total, thoi_diem_cap_nhat: row.updatedAt,
  ...Object.fromEntries(aasKeys.map((key, index) => [key, row.parts[index]])),
});
const faultReplies: Record<string, Reply> = {
  'bad-request': invalid(), unauthorized: fail(401, '3002'), forbidden: forbidden(),
  'not-found': fail(404, '2006'), 'server-error': fail(500, '9999'),
  malformed: ok({ malformed: true }),
};

export async function pause(ms: number, signal: AbortSignal) {
  if (signal.aborted) throw new DailyError('scope');
  await new Promise<void>((resolve, reject) => {
    const abort = () => { clearTimeout(timer); reject(new DailyError('scope')); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve(); }, ms);
    signal.addEventListener('abort', abort, { once: true });
  });
}

export class MockDailyScoresSource implements DataSource {
  private cycles = new Map<string, Cycle & { recordId?: string }>();
  private scores = new Map<string, Uas & { patientId: string }>();
  private aas = new Map<string, Aas>();
  private faulted = new Set<string>();
  private sequence = 100;
  private seeded = false;
  private readonly verify: Verify;
  private readonly scenario: string;
  private readonly wait: typeof pause;

  private readonly activityQaDate?: string;

  constructor(verify: Verify, scenario = 'happy', wait = pause, activityQaDate?: string) {
    this.activityQaDate = activityQaDate;
    this.verify = verify;
    this.scenario = scenario;
    this.wait = wait;
  }

  private seed(today: string, stamp: string) {
    if (this.seeded) return;
    this.seeded = true;
    if (this.scenario === 'empty') return;
    const start = plusDays(today, -8);
    this.cycles.set('71', {
      id: '71', patientId: '1041', recordId: '63', start, end: plusDays(start, 6), status: 'HOAN_THANH', createdAt: stamp,
    });
    this.scores.set('1041:' + start, {
      id: '1', patientId: '1041', recordId: '63', cycleId: '71', date: start, day: 1, hss: 1, iss: 2,
      total: 3, status: 'HOP_LE', medicine: null, createdAt: stamp,
    });
    const legacyDate = plusDays(start, 1);
    this.scores.set('1041:' + legacyDate, {
      id: '3', patientId: '1041', recordId: null, cycleId: '71', date: legacyDate, day: 2,
      hss: 0, iss: 0, total: 0, status: 'HOP_LE', medicine: null, createdAt: stamp,
    });
    if (this.activityQaDate) {
      const fullStart = plusDays(this.activityQaDate, -16);
      this.cycles.set(qaFullCycleId, {
        id: qaFullCycleId, patientId: qaPatientId, recordId: qaRecordId, start: fullStart,
        end: plusDays(fullStart, 6), status: 'HOAN_THANH', createdAt: stamp,
      });
      for (let index = 0; index < 7; index += 1) {
        const date = plusDays(fullStart, index);
        const hss = index === 0 ? 0 : 1;
        const iss = index === 0 ? 0 : 2;
        this.scores.set(qaPatientId + ':' + date, {
          id: String(900 + index), patientId: qaPatientId, recordId: qaRecordId, cycleId: qaFullCycleId,
          date, day: index + 1, hss, iss, total: hss + iss, status: 'HOP_LE', medicine: 'DUNG_THUOC_DEU', createdAt: stamp,
        });
      }
    }
    this.aas.set('2', { id: '2', patientId: '1041', recordId: '63', date: start, episode: false,
      time: null, parts: [null, null, null, null], total: 0, updatedAt: stamp });
  }

  async request(access: ProfileAccess, op: Operation, signal: AbortSignal, recordId?: string): Promise<Reply> {
    await this.wait(this.scenario === 'slow' ? 2_000 : 250, signal);
    const role = access.owner.role;
    const patient = role === 'benh_nhan';
    const doctor = role === 'bac_si';
    const admin = role === 'admin';
    const aasWrite = op.kind === 'aasCreate' || op.kind === 'aasUpdate';
    const writes = op.kind === 'score' || op.kind === 'start' || op.kind === 'status' || aasWrite;
    if ((!patient && !doctor && !admin) || (!patient && (op.kind === 'eligibility' || op.kind === 'score' || aasWrite)) ||
        (doctor && writes) || (admin && !['start', 'status'].includes(op.kind))) return forbidden();
    const grant = await this.verify(access, signal);
    const now = access.now();
    if (now === undefined || signal.aborted) throw new DailyError('scope');
    const today = localDate(now);
    const stamp = new Date(now).toISOString();
    this.seed(today, stamp);
    if (recordId && !grant.records.some((record) => record.recordId === recordId)) return forbidden();
    const records = recordId ? grant.records.filter((record) => record.recordId === recordId) : grant.records;
    const canReadPatient = (id: string) =>
      patient ? grant.personId === id : records.some((record) => record.patientId === id);
    const canReadRecord = (id: string | null) =>
      id !== null && records.some((record) => record.recordId === id);
    const visibleLog = (log: Uas) => doctor || recordId ? canReadRecord(log.recordId) : true;
    const logsFor = (id: string) => [...this.scores.values()].filter((log) => log.cycleId === id && visibleLog(log));
    const validCount = (logs: Uas[]) => logs.filter((log) => log.status === 'HOP_LE').length;
    const activeRecord = eligibleRecord(grant);
    if ('patientId' in op && !canReadPatient(op.patientId)) return forbidden();
    if (Object.hasOwn(faultReplies, this.scenario)) return faultReplies[this.scenario];
    if (writes && this.scenario === 'offline-before') throw new DailyError('offline', 'before');
    const drop = writes && !this.faulted.has(op.kind) &&
      ['offline-after', 'uncertain-no-write'].includes(this.scenario);
    if (drop && this.scenario === 'uncertain-no-write') {
      this.faulted.add(op.kind);
      throw new DailyError('offline');
    }
    const applied = (response: Reply) => {
      if (drop) {
        this.faulted.add(op.kind);
        throw new DailyError('offline');
      }
      return response;
    };

    switch (op.kind) {
      case 'eligibility': {
        const current = [...this.cycles.values()].find((cycle) => cycle.patientId === grant.personId &&
          cycle.status === 'DANG_THEO_DOI' && (!cycle.recordId || cycle.recordId === activeRecord?.recordId) &&
          today >= cycle.start && today <= cycle.end);
        const todayScore = current && logsFor(current.id).find((log) => log.date === today);
        return ok({
          is_eligible: Boolean(activeRecord), active_record_id: activeRecord?.recordId ?? null,
          active_cycle_id: activeRecord ? current?.id ?? null : null,
          current_day_in_cycle: activeRecord && current ? dayNumber(today, current.start) : null,
          scored_today: Boolean(todayScore), today_score_id: todayScore?.id ?? null,
        });
      }
      case 'score': {
        const body = op.body;
        const date = body.date ?? today;
        if (!activeRecord) return fail(400, '5004');
        if (body.record_id !== activeRecord.recordId || !canReadRecord(body.record_id)) return forbidden();
        if (!integer(body.hss_score, 0, 3) || !integer(body.iss_score, 0, 3)) return fail(400, '5003');
        if (!calendar(date) || date > today || (body.trang_thai_dung_thuoc !== undefined &&
            (typeof body.trang_thai_dung_thuoc !== 'string' || body.trang_thai_dung_thuoc.length > 50))) return invalid();
        const cycle = [...this.cycles.values()].find((row) => row.patientId === grant.personId &&
          row.status === 'DANG_THEO_DOI' && date >= row.start && date <= row.end && today <= row.end &&
          (!row.recordId || row.recordId === body.record_id));
        if (!cycle) return invalid();
        if (op.scoreId) {
          const existing = logsFor(cycle.id).find(row => row.id === op.scoreId && row.date === date);
          if (!existing) return forbidden();
          const changed = { ...existing, hss: body.hss_score, iss: body.iss_score, total: body.hss_score + body.iss_score };
          this.scores.set(existing.id, changed);
          return applied(ok(scoreWire(changed)));
        }
        if (logsFor(cycle.id).some((log) => log.date === date)) return fail(409, '5002');
        const row = { id: String(this.sequence++), patientId: cycle.patientId, recordId: body.record_id,
          cycleId: cycle.id, date, day: dayNumber(date, cycle.start), hss: body.hss_score, iss: body.iss_score,
          total: body.hss_score + body.iss_score, status: 'HOP_LE', medicine: body.trang_thai_dung_thuoc ?? null, createdAt: stamp };
        this.scores.set(row.id, row);
        return applied(ok(scoreWire(row), true));
      }
      case 'history': {
        const { from_date: from, to_date: to, cycle_id: cycle } = op.query;
        if ((from !== undefined && !calendar(from)) || (to !== undefined && !calendar(to)) || (from && to && from > to)) return invalid();
        return ok([...this.scores.values()].filter((log) => log.patientId === op.patientId && visibleLog(log) &&
          (!from || log.date >= from) && (!to || log.date <= to) && (!cycle || log.cycleId === cycle))
          .sort((left, right) => right.date.localeCompare(left.date)).map(scoreWire));
      }
      case 'start': {
        const start = op.body.ngay_bat_dau;
        if (!calendar(start)) return invalid();
        const assigned = patient ? activeRecord : records.find((row) => row.patientId === op.patientId && row.trangThai === 'in_progress');
        if (!assigned) return fail(400, '5004');
        const end = plusDays(start, 6);
        if ([...this.cycles.values()].some((row) => row.patientId === op.patientId &&
          row.status === 'DANG_THEO_DOI' && start <= row.end && end >= row.start)) return fail(409, '5006');
        const row = { id: String(this.sequence++), patientId: op.patientId, recordId: assigned.recordId,
          start, end, status: 'DANG_THEO_DOI' as const, createdAt: stamp };
        this.cycles.set(row.id, row);
        return applied(ok(cycleWire(row), true));
      }
      case 'cycles': {
        return ok([...this.cycles.values()].filter((row) => row.patientId === op.patientId &&
          (!doctor || canReadRecord(row.recordId ?? null) || logsFor(row.id).length > 0))
          .sort((left, right) => right.start.localeCompare(left.start))
          .map((row) => cycleWire(row, validCount(logsFor(row.id)))));
      }
      case 'detail':
      case 'status': {
        const row = this.cycles.get(op.id);
        if (!row) return fail(404, '5005');
        const logs = logsFor(row.id);
        if (!canReadPatient(row.patientId) ||
          (doctor && !canReadRecord(row.recordId ?? null) && !logs.length)) return forbidden();
        if (op.kind === 'detail') return ok({ ...cycleWire(row, validCount(logs)), logs: logs.map(scoreWire) });
        const status = op.body.trang_thai_chu_ky;
        if (!statuses.includes(status) || row.status !== 'DANG_THEO_DOI' || status === 'DANG_THEO_DOI' ||
            (status === 'HOAN_THANH' && today <= row.end && validCount(logs) !== 7)) return fail(400, '5007');
        const updated = { ...row, status, updatedAt: stamp };
        this.cycles.set(row.id, updated);
        return applied(ok(cycleWire(updated, validCount(logs))));
      }
      case 'aasFixture':
        return ok([...this.aas.values()].filter((row) => row.patientId === op.patientId &&
          (!doctor || canReadRecord(row.recordId))).sort((left, right) => right.date.localeCompare(left.date)).map(aasWire));
      case 'aasCreate': {
        const date = op.body.date ?? today;
        if (!calendar(date) || date > today) return invalid();
        if (!grant.personId || (op.body.record_id !== undefined && !canReadRecord(op.body.record_id))) return forbidden();
        if (typeof op.body.co_dot_sung_phu !== 'boolean') return invalid();
        if ([...this.aas.values()].some((row) => row.patientId === grant.personId && row.date === date)) return fail(409, '5011');
        const result = aasFields(op.body);
        if (result.code !== undefined) return fail(400, result.code);
        const row = { id: String(this.sequence++), patientId: grant.personId, recordId: op.body.record_id ?? null,
          date, ...result, updatedAt: stamp };
        this.aas.set(row.id, row);
        return applied(ok(aasWire(row), true));
      }
      case 'aasUpdate': {
        const row = this.aas.get(op.id);
        if (!row) return fail(404, '5014');
        if (row.patientId !== grant.personId || (row.recordId && !canReadRecord(row.recordId))) return forbidden();
        const result = aasFields(op.body, row);
        if (result.code !== undefined) return fail(400, result.code);
        const updated = { ...row, ...result, updatedAt: stamp };
        this.aas.set(row.id, updated);
        return applied(ok(aasWire(updated)));
      }
    }
  }
}

function aasFields(body: AasBody, previous?: Aas) {
  const episode = body.co_dot_sung_phu ?? previous?.episode;
  if (typeof episode !== 'boolean' || (body.co_dot_sung_phu !== undefined && typeof body.co_dot_sung_phu !== 'boolean'))
    return { code: '5013' } as const;
  if (body.thoi_diem_xuat_hien !== undefined &&
      (typeof body.thoi_diem_xuat_hien !== 'string' || body.thoi_diem_xuat_hien.length > 50)) return { code: '2003' } as const;
  const clearing = previous !== undefined && body.co_dot_sung_phu === false;
  const supplied = aasKeys.map((key) => clearing ? undefined : body[key]);
  if (supplied.some((part) => part !== undefined && !integer(part, 0, 3))) return { code: '5012' } as const;
  if (!episode && supplied.some((part) => part !== undefined)) return { code: '5013' } as const;
  const parts = supplied.map((part, index) => episode ? (part ?? previous?.parts[index] ?? null) : null);
  if (episode && parts.some((part) => part === null)) return { code: '5013' } as const;
  return { episode, parts, time: episode ? body.thoi_diem_xuat_hien ?? previous?.time ?? null : null,
    total: parts.reduce<number>((sum, part) => sum + (part ?? 0), 0) };
}
