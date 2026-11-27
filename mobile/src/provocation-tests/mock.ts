import type { Reply } from '../auth/contracts.ts';
import type { DataSource, Operation, Scope, SessionDto, TypeDto, VerifyExam } from './contracts.ts';
import { canReadCatalog, ProvocationError, readSessionWrite, readTypeWrite, validId } from './contracts.ts';

const seeds = [
  'Da vẽ nổi', 'Mày đay cholinergic', 'Mày đay do nóng', 'Mày đay do lạnh - TempTest',
  'Mày đay do lạnh - cục đá', 'Mày đay áp lực chậm', 'Mày đay do ánh sáng', 'Mày đay do nước', 'Căn nguyên khác',
];
const fail = (status: number, code: string): Reply => ({ status, body: { code, message: 'Yêu cầu QA thất bại' } });
const ok = (data: unknown, status = 200): Reply => ({
  status, body: { code: status === 201 ? '1001' : '1000', message: 'Thành công', data },
});

const failures: Record<string, Reply> = {
  '400': fail(400, '2003'), '401': fail(401, '3002'), '403': fail(403, '3106'),
  '404': fail(404, '2006'), '500': fail(500, '9999'), malformed: ok(null),
};

function pause(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.reject(new ProvocationError('offline'));
  if (!ms) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve(); }, ms);
    function abort() { clearTimeout(timer); reject(new ProvocationError('offline')); }
    signal.addEventListener('abort', abort, { once: true });
  });
}

export class MockProvocationSource implements DataSource {
  private types = new Map<number, TypeDto>(seeds.map((ten_nghiem_phap, index) => [
    index + 1, { ma_nghiem_phap: index + 1, ten_nghiem_phap, phuong_phap_thuc_hien: 'Ghi nhận QA', thoi_gian_chuan: 0 },
  ]));
  private sessions = new Map<number, SessionDto>([[1, {
    ma_phien_nghiem_phap: 1, phien_kham_id: '82',
    ngung_khang_histamine: false, ngung_corticoid: false,
    thoi_gian_ngung_histamine: null, thoi_gian_ngung_corticoid: null,
    results: [{ loai_nghiem_phap: 1, ket_qua: 'Am tinh', diem_ngua_nrs: 0, diem_dau_nrs: 0, diem_bong_rat_nrs: 0 }],
  }]]);
  private nextType = 10;
  private nextSession = 2;
  private readonly verify: VerifyExam;
  private readonly delay?: number;
  scenario: string;

  constructor(verify: VerifyExam, scenario = 'happy', delay?: number) {
    this.verify = verify;
    this.scenario = scenario;
    this.delay = delay;
  }

  async request(scope: Scope, op: Operation, signal: AbortSignal): Promise<Reply> {
    if ('target' in op) {
      await this.verify(scope, op.target, signal);
    } else if (!canReadCatalog(scope.role) ||
        (op.kind !== 'listTypes' && op.kind !== 'getType' && scope.role !== 'admin')) {
      return fail(403, '3106');
    }
    if ('id' in op && !validId(op.id)) return fail(400, '2003');
    await pause(this.delay ?? (this.scenario === 'slow' ? 2000 : 250), signal);
    if (this.scenario === 'offline-before') throw new ProvocationError('offline');
    if (this.scenario === 'timeout') throw new ProvocationError('timeout');
    const failure = failures[this.scenario];
    if (failure) return failure;
    if (this.scenario === 'empty' && (op.kind === 'listTypes' || op.kind === 'listSessions')) return ok([]);

    let reply: Reply;
    try {
      reply = 'target' in op ? this.sessionOperation(op) : this.catalogOperation(op);
    } catch (error) {
      if (error instanceof ProvocationError && error.issue === 'data') return fail(400, '2003');
      throw error;
    }
    if (this.scenario === 'offline-after' && reply.status < 300 &&
        ('body' in op || op.kind === 'deleteSession' || op.kind === 'deleteType')) {
      throw new ProvocationError('offline-after');
    }
    return reply;
  }

  private catalogOperation(op: Exclude<Operation, { target: unknown }>): Reply {
    if (op.kind === 'listTypes') return ok([...this.types.values()]);
    const id = 'id' in op ? Number(op.id) : this.nextType;
    const before = this.types.get(id);
    if (op.kind !== 'createType' && !before) return fail(404, '2006');
    if (op.kind === 'getType') return ok(before);
    if (op.kind === 'deleteType') {
      if ([...this.sessions.values()].some(({ results }) => results.some((row) => row.loai_nghiem_phap === id))) {
        return fail(409, '4007');
      }
      this.types.delete(id);
      return ok({});
    }
    if (!('body' in op)) throw new ProvocationError('data');
    const body = readTypeWrite(op.body);
    if ([...this.types.values()].some((type) => type.ma_nghiem_phap !== id &&
        type.ten_nghiem_phap === body.ten_nghiem_phap)) return fail(409, '4007');
    const value = { ma_nghiem_phap: id, ...body };
    this.types.set(id, value);
    if (op.kind === 'createType') this.nextType++;
    return ok(value, op.kind === 'createType' ? 201 : 200);
  }

  private sessionOperation(op: Extract<Operation, { target: unknown }>): Reply {
    const { examId } = op.target;
    const existing = [...this.sessions.values()].find((session) => session.phien_kham_id === examId);
    if (op.kind === 'listSessions') return ok(existing ? [existing] : []);
    const id = 'id' in op ? Number(op.id) : this.nextSession;
    const before = this.sessions.get(id);
    if (before && before.phien_kham_id !== examId) return fail(403, '3106');
    if (op.kind !== 'createSession' && !before) return fail(404, '2006');
    if (op.kind === 'getSession') return ok(before);
    if (op.kind === 'deleteSession') {
      this.sessions.delete(id);
      return ok({});
    }
    if (!('body' in op)) throw new ProvocationError('data');
    const body = readSessionWrite(op.body, examId);
    if (body.results.some((row) => !this.types.has(row.loai_nghiem_phap))) return fail(400, '2003');
    if (op.kind === 'createSession' && existing) return fail(409, '4007');
    const value = { ma_phien_nghiem_phap: id, ...body };
    this.sessions.set(id, value);
    if (op.kind === 'createSession') this.nextSession++;
    return ok(value, op.kind === 'createSession' ? 201 : 200);
  }
}
