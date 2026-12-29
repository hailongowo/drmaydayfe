import { RequestError } from '../http/contracts/decode';

type Entry = {
  users: number;
  data?: unknown;
  pending?: Promise<unknown>;
  controller?: AbortController;
  expiry?: ReturnType<typeof setTimeout>;
};

export class QueryCache {
  private entries = new Map<string, Entry>();

  has(key: string): boolean {
    const entry = this.entries.get(key);
    return entry !== undefined && entry.data !== undefined;
  }

  invalidate(matches: (key: string) => boolean = () => true) {
    for (const [key, entry] of this.entries) {
      if (!matches(key)) continue;
      this.entries.delete(key);
      clearTimeout(entry.expiry);
      entry.controller?.abort();
      entry.data = undefined;
    }
  }

  subscribe<T>(key: string, load: (signal: AbortSignal) => Promise<T>, transient = false) {
    const entry: Entry = this.entries.get(key) ?? { users: 0 };
    this.entries.set(key, entry);
    clearTimeout(entry.expiry);
    entry.users++;

    const cached = entry.data !== undefined;
    let promise: Promise<T>;
    if (cached) {
      promise = Promise.resolve(entry.data as T);
    } else {
      if (!entry.pending) {
        const controller = new AbortController();
        entry.controller = controller;
        entry.pending = load(controller.signal).then(data => {
          if (controller.signal.aborted || this.entries.get(key) !== entry) throw new RequestError('aborted');
          entry.data = data;
          return data;
        }).finally(() => {
          entry.pending = undefined;
          entry.controller = undefined;
        });
      }
      promise = entry.pending as Promise<T>;
    }

    let released = false;
    return {
      cached,
      get snapshot() { return entry.data as T | undefined; },
      promise,
      release: () => {
        if (released) return;
        released = true;
        if (--entry.users || this.entries.get(key) !== entry) return;
        const remove = () => this.invalidate(k => k === key);
        if (transient || entry.pending || entry.data === undefined) remove();
      },
    };
  }
}
