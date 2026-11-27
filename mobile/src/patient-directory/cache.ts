import { isObject } from '../auth/contracts.ts';
import type { ProfileStorage } from '../profile/cache.ts';
import { positive, retention } from './contracts.ts';
import type { Page, Query, Scope } from './contracts.ts';
import { readPatient } from './repository.ts';

export type CachedPage = Page & { fetchedAt: number };
type Entry = { filter: string; result: CachedPage };
const filterKey = (query: Query) => JSON.stringify([
  query.keyword, query.gender, query.min_year, query.max_year, query.page, query.limit,
]);
const aad = (scope: Scope) => JSON.stringify([
  'patient-directory', 1, scope.environment, scope.source, scope.accountId, scope.role, scope.canCreate,
]);

export class DirectoryCache {
  private readonly storage: ProfileStorage;
  private queue = Promise.resolve();

  constructor(storage: ProfileStorage) {
    this.storage = storage;
  }

  load(key: string, scope: Scope, query: Query, now: number) {
    return this.enqueue(async () => (await this.read(key, scope, now))
      .find((entry) => entry.filter === filterKey(query))?.result);
  }

  save(key: string, scope: Scope, query: Query, result: CachedPage, current: () => boolean) {
    return this.enqueue(async () => {
      if (!current()) return;
      const entries = await this.read(key, scope, result.fetchedAt).catch(() => []);
      const filter = filterKey(query);
      if (!current()) return;
      // A changed count on the first page invalidates the rest of that filtered result.
      const group = filterKey({ ...query, page: 1 });
      const first = entries.find((entry) => entry.filter === group);
      const changed = query.page === 1 && (!first || first.result.total !== result.total ||
        JSON.stringify(first.result.rows) !== JSON.stringify(result.rows));
      const keep = entries.filter((entry) => entry.filter !== filter &&
        (!changed || filterKeyFromEntry(entry.filter) !== group));
      await this.storage.save(key, aad(scope), JSON.stringify({ version: 1, entries: [{ filter, result }, ...keep].slice(0, 32) }));
    });
  }

  clear(current = () => true) {
    return this.enqueue(async () => { if (current()) await this.storage.clear(); });
  }

  private async read(key: string, scope: Scope, now: number): Promise<Entry[]> {
    const raw = await this.storage.load(key, aad(scope));
    if (raw === null) return [];
    const doc: unknown = JSON.parse(raw);
    if (!isObject(doc) || doc.version !== 1 || !Array.isArray(doc.entries)) throw new Error('Invalid directory cache');
    return doc.entries.flatMap((entry: unknown): Entry[] => {
      if (!isObject(entry) || typeof entry.filter !== 'string' || !isObject(entry.result)) throw new Error('Invalid directory page');
      const { rows, total, fetchedAt } = entry.result;
      if (!Array.isArray(rows) || (total !== 0 && !positive(total)) || total < rows.length ||
          typeof fetchedAt !== 'number' || !Number.isFinite(fetchedAt)) throw new Error('Invalid directory page');
      if (fetchedAt > now || now - fetchedAt >= retention) return [];
      return [{ filter: entry.filter, result: { rows: rows.map((row) => readPatient(row, true)), total, fetchedAt } }];
    });
  }

  private enqueue<T>(work: () => Promise<T>) {
    const result = this.queue.then(work);
    this.queue = result.then(() => undefined, () => undefined);
    return result;
  }
}

function filterKeyFromEntry(filter: string) {
  const parts = JSON.parse(filter);
  parts[4] = 1;
  return JSON.stringify(parts);
}
