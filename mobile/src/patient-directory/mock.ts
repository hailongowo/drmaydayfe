import { canSearch, DirectoryError, fold, isGender, normalizedPhone } from './contracts.ts';
import type { Create, DirectorySource, Query, Scope } from './contracts.ts';

type Row = Omit<Create, 'password'> & { user_id: number };
const fixtures: Row[] = [
  { user_id: 41, full_name: 'Nguyễn An (QA)', phone: '0900000041', year_of_birth: 1998, gender: 'male' },
  { user_id: 42, full_name: 'Nguyễn An (QA)', phone: '0900000041', year_of_birth: 1998, gender: 'male' },
  { user_id: 43, full_name: 'Lê Mai (QA)', phone: '0900000043', year_of_birth: 1996, gender: 'female' },
  ...Array.from({ length: 19 }, (_, offset): Row => ({
    user_id: 100 + offset, full_name: `Người bệnh QA ${offset + 1}`, phone: `0900000${100 + offset}`,
    year_of_birth: 1980 + offset, gender: 'other',
  })),
];
const people = new Map(fixtures.filter(({ user_id }) => user_id !== 43).map(({ user_id }) => [user_id, 500 + user_id]));
const faults: Record<string, readonly [number, string, string]> = {
  'bad-request': [400, '2003', 'Kiểm tra khoảng năm sinh và trang.'],
  unauthorized: [401, '3002', 'Phiên hết hạn'],
  forbidden: [403, '3106', 'Không có quyền'],
  'not-found': [404, '2006', 'Không tìm thấy tài nguyên'],
  'server-error': [500, '9999', 'Lỗi hệ thống nội bộ'],
};
const denied = { status: 403, body: { code: '3106', message: 'Không có quyền' } };

function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) { reject(new DirectoryError('offline')); return; }
    const stop = () => { clearTimeout(timer); reject(new DirectoryError('offline')); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', stop); resolve(); }, ms);
    signal.addEventListener('abort', stop, { once: true });
  });
}

export class MockDirectorySource implements DirectorySource {
  private readonly records = new Map<string, { row: Row; personId: number; createdAt: string }[]>();
  private readonly writeFaults = new Set<string>();
  private readonly scenario: string;
  private readonly delay: number;
  private nextId: number;

  constructor(scenario = 'happy', delay = scenario === 'slow' ? 2000 : 250,
    idSeed = Math.floor(Math.random() * 2 ** 46)) {
    this.scenario = scenario;
    this.delay = delay;
    this.nextId = 10_000 + idSeed * 32;
  }

  async list(scope: Scope, query: Query, signal: AbortSignal) {
    if (!this.allowed(scope)) return denied;
    await pause(this.delay, signal);
    const failed = this.failure();
    if (failed) return failed;
    const rows = [...this.seed(), ...(this.records.get(scope.accountId) ?? []).map(({ row }) => row)];
    const name = fold(query.keyword ?? '');
    const phone = normalizedPhone(query.keyword ?? '');
    const filtered = rows.filter((row) =>
      (!name || fold(row.full_name).includes(name) || normalizedPhone(row.phone).includes(phone)) &&
      (!query.gender || query.gender === row.gender) &&
      (query.min_year === undefined || (row.year_of_birth !== undefined && row.year_of_birth >= query.min_year)) &&
      (query.max_year === undefined || (row.year_of_birth !== undefined && row.year_of_birth <= query.max_year)));
    const start = (query.page - 1) * query.limit;
    const data = filtered.slice(start, start + query.limit).map(({ user_id, full_name, phone, year_of_birth, gender }) =>
      ({ user_id, full_name, phone, year_of_birth, gender }));
    return { status: 200, body: { code: '1000', message: 'Thành công', total_records: String(filtered.length), data } };
  }

  async create(scope: Scope, body: Create, signal: AbortSignal) {
    if (!this.allowed(scope) || !scope.canCreate) return denied;
    await pause(this.delay, signal);
    const failed = this.failure();
    if (failed) return failed;
    const simulateLoss = !this.writeFaults.has(scope.accountId) &&
      (this.scenario === 'offline-before' || this.scenario === 'offline-after');
    if (simulateLoss) this.writeFaults.add(scope.accountId);
    if (simulateLoss && this.scenario === 'offline-before') throw new DirectoryError('unsent');

    const written = this.records.get(scope.accountId) ?? [];
    if (this.seed().some((row) => normalizedPhone(row.phone) === body.phone) ||
        written.some(({ row }) => normalizedPhone(row.phone) === body.phone)) {
      return { status: 409, body: { code: '3012', message: 'Số điện thoại đã có trong danh sách QA' } };
    }
    const { full_name, phone, gender, year_of_birth, career, ethnic, hamlet_address, commune_address, city_address,
      work_place, health_insurance_number, health_insurance_valid_until, next_of_kin_name, next_of_kin_phone } = body;
    if (gender !== undefined && !isGender(gender)) {
      const [status, code, message] = faults['bad-request'];
      return { status, body: { code, message } };
    }
    const row: Row = { user_id: this.nextId++, full_name, phone, gender, year_of_birth, career, ethnic, hamlet_address,
      commune_address, city_address, work_place, health_insurance_number, health_insurance_valid_until,
      next_of_kin_name, next_of_kin_phone };
    const createdAt = new Date().toISOString();
    this.records.set(scope.accountId, [...written, { row, personId: 2 ** 52 + this.nextId, createdAt }]);
    if (simulateLoss) throw new DirectoryError('offline-after');
    return { status: 201, body: { code: '1001', message: 'Thành công',
      data: { ...row, role_id: 4, created_at: createdAt } } };
  }

  verifiedPersonId(scope: Scope, userId: number) {
    if (!this.allowed(scope)) return;
    return (this.scenario === 'empty' ? undefined : people.get(userId)) ??
      this.records.get(scope.accountId)?.find(({ row }) => row.user_id === userId)?.personId;
  }

  private seed() { return this.scenario === 'empty' ? [] : fixtures; }

  private allowed(scope: Scope) {
    return scope.environment === 'qa' && scope.source === 'mock' && canSearch(scope.role);
  }

  private failure() {
    if (this.scenario === 'malformed') return { status: 200, body: { code: '1000', data: {} } };
    const tuple = Object.hasOwn(faults, this.scenario) ? faults[this.scenario] : undefined;
    if (!tuple) return;
    const [status, code, message] = tuple;
    return { status, body: { code, message } };
  }
}
