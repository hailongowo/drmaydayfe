import type { Reply } from '../auth/contracts.ts';
import type { ProfileAccess } from '../profile/contracts.ts';
import { pause } from '../daily-scores/mock.ts';
import { ActivityError, canRead, canWrite, validId, validPatch } from './contracts.ts';
import type { DataSource, Kind, Operation, Verify } from './contracts.ts';
import { qaExamIds, qaPatientId, qaRecordId } from './fixtures.ts';
import { issueOf, sameProof } from './repository.ts';

const fail = (status: number, code: string): Reply => ({ status, body: { code, message: 'Yêu cầu thất bại' } });
const errors: Record<string, Reply> = {
  'bad-request': fail(400, '2003'), unauthorized: fail(401, '3002'), forbidden: fail(403, '3106'),
  'not-found': fail(404, '2006'), 'server-error': fail(500, '9999'),
};
const success = (data: unknown, created = false): Reply => ({
  status: created ? 201 : 200, body: { code: created ? '1001' : '1000', message: 'Thành công', data },
});
const missing = (kind: Kind) => fail(404, kind === 'activity' ? '5009' : '5010');

export class MockActivitySource implements DataSource {
  private readonly rows = new Map<string, Record<string, unknown>>();
  private readonly dropped = new Set<string>();
  private sequence = 10;

  private readonly verify: Verify;
  private readonly scenario: string;
  private readonly wait: typeof pause;

  constructor(verify: Verify, scenario = 'happy', wait = pause) {
    this.verify = verify;
    this.scenario = scenario;
    this.wait = wait;
    if (scenario === 'empty') return;
    const [first, second] = qaExamIds;
    const stamp = '2026-11-25T02:00:00Z';
    const add = (exam: string, kind: Kind, data: Record<string, unknown>) =>
      this.rows.set(JSON.stringify([qaPatientId, qaRecordId, exam, kind]),
        { record_id: qaRecordId, phien_kham_id: exam, ...data });
    add(first, 'activity', { assessment_id: '1', ma_nguoi_danh_gia: '1042', thoi_diem_danh_gia: stamp,
      du_du_lieu_7_ngay: false, ghi_chu: 'Chưa đủ bảy ngày' });
    add(second, 'activity', { assessment_id: '2', ma_nguoi_danh_gia: '1044', thoi_diem_danh_gia: stamp,
      du_du_lieu_7_ngay: true, hss7_san_phu_dung_thuoc_deu: 6, iss7_ngua_dung_thuoc_deu: 12,
      uas7_tong_dung_thuoc_deu: 18 });
    add(first, 'proms', { proms_id: '1', thoi_diem_cap_nhat: stamp, act_diem_legacy: 8 });
    add(second, 'proms', { proms_id: '2', thoi_diem_cap_nhat: stamp, uct_diem: 12, aect_diem: 10 });
  }

  async request(access: ProfileAccess, operation: Operation, signal: AbortSignal): Promise<Reply> {
    const { kind, examId, put, expected } = operation;
    const { role } = access.owner;
    if (access.now() === undefined || signal.aborted) throw new ActivityError('scope');
    if (!canRead(role) || (put && !canWrite(role))) return fail(403, '3106');
    if (!validId(examId)) return fail(400, '2001');
    await this.wait(this.scenario === 'slow' ? 2_000 : 250, signal);
    let proof;
    try {
      proof = await this.verify(access, { examId, recordId: put?.record_id }, signal);
    } catch (error) {
      const issue = issueOf(error);
      if (issue.issue === 'forbidden') return fail(403, '3106');
      if (issue.issue === 'missing') return fail(404, '5008');
      throw issue;
    }
    const now = access.now();
    if (now === undefined || signal.aborted) throw new ActivityError('scope');
    if (expected && !sameProof(expected, proof)) return fail(403, '3106');
    if (Object.hasOwn(errors, this.scenario)) return errors[this.scenario];
    if (this.scenario === 'malformed') return success([]);
    const key = JSON.stringify([proof.patientId, proof.recordId, proof.examId, kind]);
    const prior = this.rows.get(key);
    if (!put) return prior ? success({ ...prior }) : missing(kind);

    const { record_id: _recordId, ...patch } = put;
    if (!validPatch(kind, patch) || !Object.keys(patch).length) return fail(400, '2003');
    if (patch.ma_nguoi_danh_gia !== undefined && patch.ma_nguoi_danh_gia !== proof.personId)
      return fail(403, '3106');
    if (this.scenario === 'offline-before') throw new ActivityError('offline', 'before');
    const drop = ['offline-after', 'uncertain-no-write'].includes(this.scenario) && !this.dropped.has(key);
    if (drop) {
      this.dropped.add(key);
      if (this.scenario === 'uncertain-no-write') throw new ActivityError('offline');
    }
    const dateField = kind === 'activity' ? 'thoi_diem_danh_gia' : 'thoi_diem_cap_nhat';
    const stamp = new Date(Math.max(now, prior ? Date.parse(String(prior[dateField])) + 1 : now)).toISOString();
    const row = { ...(prior ?? { [kind === 'activity' ? 'assessment_id' : 'proms_id']: String(this.sequence++) }),
      ...patch, record_id: proof.recordId, phien_kham_id: examId, [dateField]: stamp,
      ...(kind === 'activity' && { ma_nguoi_danh_gia: proof.personId }),
    };
    this.rows.set(key, row);
    if (drop) throw new ActivityError('offline');
    return success({ ...row }, !prior);
  }
}
