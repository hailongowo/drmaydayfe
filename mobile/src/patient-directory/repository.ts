import { isObject } from '../auth/contracts.ts';
import type { Reply } from '../auth/contracts.ts';
import type { ProfileAccess } from '../profile/contracts.ts';
import { canSearch, DirectoryError, isGender, normalizedPhone, normalizeQuery, positive } from './contracts.ts';
import type { Create, DirectoryIssue, DirectorySource, Handoff, Page, Patient, Query, Scope } from './contracts.ts';

const errors: Readonly<Record<number, DirectoryIssue>> = {
  400: 'validation', 401: 'expired', 403: 'forbidden', 404: 'missing', 409: 'duplicate',
};

function envelope(reply: Reply, status: number, code: string) {
  if (reply.status !== status) throw new DirectoryError(errors[reply.status] ?? 'server');
  if (!isObject(reply.body) || reply.body.code !== code) throw new DirectoryError('data');
  return reply.body;
}

export function readPatient(raw: unknown, cached = false): Patient {
  if (!isObject(raw)) throw new DirectoryError('data');
  const userId = raw[cached ? 'userId' : 'user_id'];
  const personId = raw[cached ? 'personId' : 'person_id'];
  const name = raw[cached ? 'name' : 'full_name'];
  const year = raw[cached ? 'year' : 'year_of_birth'];
  const { phone, gender } = raw;
  if (!positive(userId) || typeof name !== 'string' || !name.trim() || typeof phone !== 'string' || !phone.trim() ||
      (year != null && !positive(year)) || (gender != null && !isGender(gender)) ||
      (personId != null && !positive(personId))) throw new DirectoryError('data');
  return { userId, name, phone, ...(personId != null && { personId }),
    ...(year != null && { year }), ...(gender != null && { gender }) };
}

export class DirectoryRepository {
  private readonly source: DirectorySource;

  constructor(source: DirectorySource) {
    this.source = source;
  }

  async list(scope: Scope, input: Query, signal: AbortSignal, access?: ProfileAccess): Promise<Page> {
    if (!canSearch(scope.role)) throw new DirectoryError('forbidden');
    const query = normalizeQuery(input);
    const result = envelope(await this.source.list(scope, query, signal, access), 200, '1000');
    const rawTotal = result.total_records;
    if (typeof rawTotal !== 'string' || !/^\d+$/.test(rawTotal) || !Number.isSafeInteger(Number(rawTotal)) ||
        !Array.isArray(result.data) || result.data.length > Math.min(query.limit, Number(rawTotal))) {
      throw new DirectoryError('data');
    }
    const rows = result.data.map((item) => readPatient(item));
    if (new Set(rows.map((row) => row.userId)).size !== rows.length) throw new DirectoryError('data');
    return { rows, total: Number(rawTotal) };
  }

  async exactPhone(scope: Scope, phone: string, signal: AbortSignal, access?: ProfileAccess) {
    const matches = new Map<number, Patient>();
    const limit = 20;
    for (let page = 1; ; page++) {
      if (signal.aborted) throw new DirectoryError('offline');
      const result = await this.list(scope, { keyword: normalizedPhone(phone), page, limit }, signal, access);
      for (const row of result.rows) {
        if (normalizedPhone(row.phone) === normalizedPhone(phone)) matches.set(row.userId, row);
      }
      if (page * limit >= result.total) return [...matches.values()];
      if (result.rows.length !== limit) throw new DirectoryError('data');
    }
  }

  async create(scope: Scope, input: Create, signal: AbortSignal, access?: ProfileAccess) {
    if (!canSearch(scope.role) || !scope.canCreate) throw new DirectoryError('forbidden');
    const created = readPatient(envelope(await this.source.create(scope, input, signal, access), 201, '1001').data);
    if (normalizedPhone(created.phone) !== input.phone) throw new DirectoryError('data');
    return created;
  }

  handoff(scope: Scope, userId: number, remotePersonId?: number): Handoff | undefined {
    if (!canSearch(scope.role)) return;
    if (scope.source === 'remote' && positive(remotePersonId)) return { userId, personId: remotePersonId, source: 'remote' };
    if (scope.source === 'mock') {
      const personId = this.source.verifiedPersonId?.(scope, userId);
      if (positive(personId)) return { userId, personId, source: 'mock' };
    }
  }
}
