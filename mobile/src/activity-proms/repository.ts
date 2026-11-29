import { isObject } from '../auth/contracts.ts';
import type { ProfileAccess } from '../profile/contracts.ts';
import type { EncountersScope } from '../encounters/contracts.ts';
import type { EncountersRepository } from '../encounters/repository.ts';
import { assignedDailyDoctor } from '../daily-scores/repository.ts';
import type { DailyScoresRepository } from '../daily-scores/repository.ts';
import type { MockMedicalRecordsSource } from '../medical-records/mock.ts';
import type { ProfileRepository } from '../profile/repository.ts';
import { ActivityError, activityFields, canRead, canWrite, promsFields, validId, validPatch, validScore } from './contracts.ts';
import type { Activity, DataSource, Kind, Patch, Proms, Proof, Result, Target, Verify } from './contracts.ts';

const statusIssues = { 400: 'validation', 401: 'expired', 403: 'forbidden', 404: 'missing' } as const;
export function issueOf(error: unknown): ActivityError {
  if (error instanceof ActivityError) return error;
  if (isObject(error)) {
    const issue = error.issue ?? error.kind;
    const code = typeof error.code === 'string' ? error.code : undefined;
    if (issue === 'http' && typeof error.status === 'number')
      return new ActivityError(statusIssues[error.status as keyof typeof statusIssues] ?? 'server', code);
    if (issue === 'network' || issue === 'timeout' || issue === 'offline' || issue === 'offline-after') return new ActivityError('offline', code);
    if (issue === 'validation' || issue === 'forbidden' || issue === 'missing' || issue === 'expired' || issue === 'scope' ||
        issue === 'unsupported' || issue === 'server') return new ActivityError(issue, code);
  }
  return new ActivityError('data');
}

const bad = (): never => { throw new ActivityError('data'); };
const id = (value: unknown) => validId(value) ? value : bad();
const timestamp = (value: unknown) => typeof value === 'string' &&
  /^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(value) && Number.isFinite(Date.parse(value)) ? value : bad();

function readScores<Key extends string>(row: Record<string, unknown>, fields: readonly (readonly [Key, number])[]) {
  const scores = {} as Record<Key, number | null>;
  for (const [key, max] of fields) {
    const value = row[key];
    scores[key] = value == null ? null : validScore(key, value, max) ? value : bad();
  }
  return scores;
}

export function readResult(kind: Kind, raw: unknown, target: Target): Result {
  if (!isObject(raw) || id(raw.record_id) !== target.recordId || id(raw.phien_kham_id) !== target.examId) return bad();
  if (kind === 'proms') return { id: id(raw.proms_id), at: timestamp(raw.thoi_diem_cap_nhat), scores: readScores(raw, promsFields) };
  return {
    id: id(raw.assessment_id), at: timestamp(raw.thoi_diem_danh_gia),
    assessor: raw.ma_nguoi_danh_gia == null ? null : id(raw.ma_nguoi_danh_gia),
    complete: raw.du_du_lieu_7_ngay == null ? null : typeof raw.du_du_lieu_7_ngay === 'boolean' ? raw.du_du_lieu_7_ngay : bad(),
    notes: raw.ghi_chu == null ? null : typeof raw.ghi_chu === 'string' ? raw.ghi_chu : bad(),
    scores: readScores(raw, activityFields),
  };
}

export const encounterScope = (access: ProfileAccess) => ({ ...access.owner, source: 'mock' as const, environment: 'qa' });
export const sameProof = (left: Proof, right: Proof) => left.examId === right.examId && left.recordId === right.recordId &&
  left.patientId === right.patientId && left.personId === right.personId && left.assignment === right.assignment;

export function verifyActivityScope(encounters: EncountersRepository, records: MockMedicalRecordsSource,
  profile: ProfileRepository): Verify {
  return async (access, target, signal) => {
    const { role, accountId } = access.owner;
    if (access.now() === undefined || signal.aborted) throw new ActivityError('scope');
    if (!canRead(role)) throw new ActivityError('forbidden', '3106');
    if (!validId(target.examId) || (target.recordId !== undefined && !validId(target.recordId)))
      throw new ActivityError('validation', '2001');
    const scope = encounterScope(access);
    const exam = await encounters.getExamDetail(scope, target.examId, signal);
    if (exam.loaiBenhAn !== 'MAN' || exam.examId !== target.examId ||
        (target.recordId !== undefined && exam.recordId !== target.recordId)) throw new ActivityError('missing', '5008');
    const personId = (await profile.get(access, role === 'benh_nhan' ? 'patient' : role === 'bac_si' ? 'employee' : 'person', signal)).personId;
    const record = (await records.dailyScoreRecords({ ...scope, personId }, signal))
      .find((entry) => entry.recordId === exam.recordId && entry.loaiBenhAn === 'MAN');
    if (!record || (role === 'benh_nhan' && record.patientId !== personId))
      throw new ActivityError('forbidden', '3106');
    if (role === 'bac_si' && !assignedDailyDoctor(record, accountId, personId))
      throw new ActivityError('forbidden', '3106');
    if (signal.aborted || access.now() === undefined) throw new ActivityError('scope');
    return { examId: exam.examId, recordId: exam.recordId, patientId: record.patientId, personId,
      examDate: exam.ngayKham, assignment: record.assignedDoctorId };
  };
}

export class ActivityRepository {
  private readonly source: DataSource;
  readonly verify: Verify;
  private readonly encounters?: EncountersRepository;
  private readonly daily?: DailyScoresRepository;
  private readonly scope: (access: ProfileAccess) => EncountersScope;

  constructor(source: DataSource, verify: Verify, encounters?: EncountersRepository, daily?: DailyScoresRepository,
    scope: (access: ProfileAccess) => EncountersScope = encounterScope) {
    this.source = source;
    this.verify = verify;
    this.encounters = encounters;
    this.daily = daily;
    this.scope = scope;
  }

  async read(access: ProfileAccess, target: Target, kind: 'activity', signal: AbortSignal): Promise<Activity | null>;
  async read(access: ProfileAccess, target: Target, kind: 'proms', signal: AbortSignal): Promise<Proms | null>;
  async read(access: ProfileAccess, target: Target, kind: Kind, signal: AbortSignal): Promise<Result | null>;
  async read(access: ProfileAccess, target: Target, kind: Kind, signal: AbortSignal, expected: Proof): Promise<Result | null>;
  async read(access: ProfileAccess, target: Target, kind: Kind, signal: AbortSignal, expected?: Proof) {
    if (!canRead(access.owner.role)) throw new ActivityError('forbidden', '3106');
    if (expected && (expected.examId !== target.examId || expected.recordId !== target.recordId))
      throw new ActivityError('missing', '5008');
    const proof = expected ?? await this.verify(access, target, signal);
    return this.request(access, proof, kind, signal);
  }

  async write(access: ProfileAccess, target: Target, kind: Kind, patch: Patch, signal: AbortSignal, expected?: Proof) {
    if (!canWrite(access.owner.role)) throw new ActivityError('forbidden', '3106');
    if (!validPatch(kind, patch) || !Object.keys(patch).length) throw new ActivityError('validation', '2003');
    const proof = await this.verify(access, target, signal);
    if (expected && !sameProof(expected, proof)) throw new ActivityError('forbidden', '3106');
    if (patch.ma_nguoi_danh_gia !== undefined && patch.ma_nguoi_danh_gia !== proof.personId)
      throw new ActivityError('forbidden', '3106');
    const result = await this.request(access, proof, kind, signal, patch);
    if (!result || !matches(kind, result, patch, proof.personId)) return bad();
    return result;
  }

  private async request(access: ProfileAccess, proof: Proof, kind: Kind, signal: AbortSignal, patch?: Patch) {
    const { status, body } = await this.source.request(access, {
      kind, examId: proof.examId, expected: proof, ...(patch && { put: { ...patch, record_id: proof.recordId } }),
    }, signal);
    if (signal.aborted || access.now() === undefined) throw new ActivityError('scope');
    if (!sameProof(proof, await this.verify(access, proof, signal))) throw new ActivityError('forbidden', '3106');
    const code = isObject(body) && typeof body.code === 'string' ? body.code : undefined;
    if (!patch && status === 404 && code === (kind === 'activity' ? '5009' : '5010')) return null;
    if (status !== 200 && !(patch && status === 201))
      throw new ActivityError(statusIssues[status as keyof typeof statusIssues] ?? 'server', code);
    if (!isObject(body) || code !== (status === 201 ? '1001' : '1000')) return bad();
    return readResult(kind, body.data, proof);
  }

  async history(access: ProfileAccess, proof: Proof, signal: AbortSignal) {
    const encounters = this.encounters;
    if (!encounters) return [];
    const scope = this.scope(access);
    const exams = await encounters.listExams(scope, proof.recordId, signal);
    const details = await Promise.all(exams.filter((exam) => exam.recordId === proof.recordId)
      .map((exam) => encounters.getExamDetail(scope, exam.examId, signal)));
    return details.filter((exam) => exam.loaiBenhAn === 'MAN' && exam.recordId === proof.recordId)
      .map(({ examId, ngayKham }) => ({ examId, date: ngayKham }));
  }

  async cycles(access: ProfileAccess, proof: Proof, signal: AbortSignal) {
    if (access.owner.role !== 'bac_si' || !this.daily) return [];
    const target = await this.daily.target(access, proof.recordId, signal);
    if (target.patientId !== proof.patientId) throw new ActivityError('forbidden', '3106');
    const cycles = await this.daily.cycles(access, proof.patientId, signal, proof.recordId);
    return cycles.filter((cycle) => cycle.end <= proof.examDate && cycle.status !== 'HUY')
      .sort((left, right) => right.end.localeCompare(left.end));
  }

  async detail(access: ProfileAccess, proof: Proof, cycleId: string, signal: AbortSignal) {
    if (access.owner.role !== 'bac_si' || !this.daily) throw new ActivityError('forbidden', '3106');
    const target = await this.daily.target(access, proof.recordId, signal);
    if (target.patientId !== proof.patientId) throw new ActivityError('forbidden', '3106');
    const detail = await this.daily.referenceDetail(access, proof.patientId, cycleId, proof.recordId, signal);
    if (detail.end > proof.examDate || detail.status === 'HUY') return bad();
    return detail;
  }
}

export function matches(kind: Kind, result: Result, patch: Patch, personId: string) {
  if (kind === 'activity' && (!('assessor' in result) || result.assessor !== personId)) return false;
  return Object.entries(patch).every(([key, value]) => {
    if (key === 'ma_nguoi_danh_gia') return value === personId;
    if (key === 'du_du_lieu_7_ngay') return 'complete' in result && result.complete === value;
    if (key === 'ghi_chu') return 'notes' in result && result.notes === value;
    return (result.scores as Record<string, number | null>)[key] === value;
  });
}
