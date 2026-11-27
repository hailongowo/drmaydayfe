import { isObject } from '../auth/contracts.ts';
import { ProfileError } from './contracts.ts';
import type { Confirmed, Fields, Section } from './contracts.ts';
import { fields, recent } from './fields.ts';
import { idString, readProfile } from './repository.ts';

export type Edit = { before: Fields; values: Record<string, string> };
export type Draft = { personId: string; at: number; edits: Partial<Record<Section, Edit>> };
export type PendingWrite = { section: Section; at: number; personId: string; edit: Edit };
export type CacheState = {
  person?: Confirmed;
  details?: Confirmed;
  draft?: Draft;
  pending?: PendingWrite;
  blockedWrites?: boolean;
};

export interface ProfileStorage {
  load(key: string, scope: string): Promise<string | null>;
  save(key: string, scope: string, value: string): Promise<void>;
  clear(): Promise<void>;
}

function confirmed(section: Section, input: unknown, now: number): Confirmed | undefined {
  if (input === undefined) return;
  if (!isObject(input) || !isObject(input.fields) || typeof input.fetchedAt !== 'number') {
    throw new ProfileError('data');
  }
  if (!recent(input.fetchedAt, now)) return;
  return { ...readProfile(section, { ...input.fields, person_id: input.personId }, true), fetchedAt: input.fetchedAt };
}

function readEdit(section: Section, input: unknown): Edit {
  if (!isObject(input) || !isObject(input.before) || !isObject(input.values)) throw new ProfileError('data');
  const before: Fields = {};
  const values: Record<string, string> = {};
  for (const [key, value] of Object.entries(input.values)) {
    const old = input.before[key];
    const field = fields[section].find((item) => item.key === key);
    if (typeof value !== 'string' || (old !== null && typeof old !== 'string') ||
        !field || (field.readOnly && key !== 'branch_id')) throw new ProfileError('data');
    before[key] = old;
    values[key] = value;
  }
  if (!Object.keys(values).length) throw new ProfileError('data');
  return { before, values };
}

function readCache(json: string, scope: string, extension: Exclude<Section, 'person'>, now: number): CacheState {
  const raw: unknown = JSON.parse(json);
  if (!isObject(raw) || raw.version !== 1 || raw.scope !== scope || !isObject(raw.data)) {
    throw new ProfileError('data');
  }
  const { data } = raw;
  const person = confirmed('person', data.person, now);
  const details = confirmed(extension, data.details, now);
  if (person && details && person.personId !== details.personId) throw new ProfileError('data');
  const state: CacheState = { person, details: person ? details : undefined };
  if (data.draft !== undefined) {
    const draft = data.draft;
    if (!isObject(draft) || !isIdAndTime(draft) || !isObject(draft.edits) ||
        (person && person.personId !== draft.personId)) throw new ProfileError('data');
    if (person && recent(draft.at, now)) {
      const edits: Draft['edits'] = {};
      for (const section of ['person', extension] as const) {
        if (draft.edits[section] !== undefined) edits[section] = readEdit(section, draft.edits[section]);
      }
      state.draft = { personId: draft.personId, at: draft.at, edits };
    }
  }
  if (data.pending !== undefined) {
    const pending = data.pending;
    if (!isObject(pending) || !isIdAndTime(pending) ||
        (pending.section !== 'person' && pending.section !== extension) ||
        (person && person.personId !== pending.personId)) throw new ProfileError('data');
    if (recent(pending.at, now)) {
      const section = pending.section === 'person' ? 'person' : extension;
      state.pending = { section, personId: pending.personId, at: pending.at, edit: readEdit(section, pending.edit) };
    } else {
      state.blockedWrites = true;
    }
  }
  if (data.blockedWrites === true) state.blockedWrites = true;
  return state;
}

function isIdAndTime(value: Record<string, unknown>): value is Record<string, unknown> & { personId: string; at: number } {
  return idString(value.personId) && typeof value.at === 'number' && Number.isSafeInteger(value.at);
}

export class ProfileCache {
  private queue = Promise.resolve();
  private readonly storage: ProfileStorage;

  constructor(storage: ProfileStorage) {
    this.storage = storage;
  }

  read(key: string, scope: string, extension: Exclude<Section, 'person'>, now: number) {
    return this.enqueue(async () => {
      const value = await this.storage.load(key, scope);
      return value === null ? {} : readCache(value, scope, extension, now);
    });
  }

  write(key: string, scope: string, data: CacheState, active: () => boolean) {
    return this.enqueue(async () => {
      if (active()) await this.storage.save(key, scope, JSON.stringify({ version: 1, scope, data }));
    });
  }

  clear() {
    return this.enqueue(() => this.storage.clear());
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = this.queue.then(operation);
    this.queue = result.then(() => undefined, () => undefined);
    return result;
  }
}
