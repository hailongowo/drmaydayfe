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
    let released = false;
    return {
      get snapshot() { return entry.data as T | undefined; },
      promise: entry.pending as Promise<T>,
      release: () => {
        if (released) return;
        released = true;
        if (--entry.users || this.entries.get(key) !== entry) return;
        const remove = () => this.invalidate(k => k === key);
        if (transient || entry.pending) remove();
        else entry.expiry = setTimeout(remove, 300000);
      },
    };
  }
}
