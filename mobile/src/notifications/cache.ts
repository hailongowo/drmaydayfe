import { isObject } from '../auth/contracts.ts';
import type { ProfileStorage } from '../profile/cache.ts';
import { retention } from './contracts.ts';
import type { Notice, Scope } from './contracts.ts';
import { notice } from './repository.ts';

export type Inbox = { rows: Notice[]; fetchedAt: number; nextPage: number; done: boolean };

export class NotificationCache {
  private queue = Promise.resolve();
  private readonly storage: ProfileStorage;

  constructor(storage: ProfileStorage, private readonly source: 'mock' | 'remote' = 'mock',
    private readonly environment = 'qa') {
    this.storage = storage;
  }

  load(key: string, scope: Scope, now: number) {
    return this.enqueue(async () => {
      const raw = await this.storage.load(key, this.aad(scope));
      if (raw === null) return;
      const entry: unknown = JSON.parse(raw);
      if (!isObject(entry) || entry.version !== 1 || !Array.isArray(entry.rows) ||
          typeof entry.fetchedAt !== 'number' || !Number.isFinite(entry.fetchedAt) ||
          typeof entry.nextPage !== 'number' || !Number.isSafeInteger(entry.nextPage) || entry.nextPage < 1 ||
          typeof entry.done !== 'boolean') throw new Error('Invalid inbox cache');
      if (entry.fetchedAt > now || now - entry.fetchedAt >= retention) return;
      return { rows: entry.rows.map((row) => notice(row, scope.accountId, true)),
        fetchedAt: entry.fetchedAt, nextPage: entry.nextPage, done: entry.done };
    });
  }

  save(key: string, scope: Scope, inbox: Inbox, active: () => boolean) {
    return this.enqueue(async () => {
      if (active()) await this.storage.save(key, this.aad(scope), JSON.stringify({ version: 1, ...inbox }));
    });
  }

  clear() {
    return this.enqueue(() => this.storage.clear());
  }

  private aad(scope: Scope) {
    return JSON.stringify(['notifications', 1, this.environment, this.source, scope.accountId, scope.role, scope.installation, scope.device]);
  }

  private enqueue<T>(work: () => Promise<T>) {
    const result = this.queue.then(work);
    this.queue = result.then(() => undefined, () => undefined);
    return result;
  }
}
