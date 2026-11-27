import { isObject } from '../auth/contracts.ts';
import type { ProfileStorage } from '../profile/cache.ts';
import { isRecordType, retention } from './contracts.ts';
import type {
  AllergyContext, ClinicalHistoryBundle, ClinicalHistoryGroup, ClinicalHistoryScope,
  FamilyHistoryGroup, InfectionStatus, PreviousEpisodes, RecordType, SelfHistory,
} from './contracts.ts';
import {
  readAllergyContext, readFamilyHistoryGroup, readInfectionStatus,
  readPreviousEpisodes, readSelfHistory,
} from './repository.ts';

export type CachedGroup<T> = { data: T; fetchedAt: number };

export type CachedRecordHistory = {
  recordId: string;
  patientId: string;
  loaiBenhAn: RecordType;
  hoTen?: string;
  fetchedAt: number;
  selfHistory?: CachedGroup<SelfHistory>;
  allergyContext?: CachedGroup<AllergyContext>;
  previousEpisodes?: CachedGroup<PreviousEpisodes>;
  infectionStatus?: CachedGroup<InfectionStatus>;
  familyHistory?: CachedGroup<FamilyHistoryGroup>;
};

type CacheDocument = {
  version: 1;
  records: CachedRecordHistory[];
};

const emptyDoc = (): CacheDocument => ({ version: 1, records: [] });
const aad = (scope: ClinicalHistoryScope) => JSON.stringify([
  'clinical-history', 1, scope.environment, scope.source, scope.accountId, scope.role,
]);

export class ClinicalHistoryCache {
  private readonly storage: ProfileStorage;
  private queue = Promise.resolve();

  constructor(storage: ProfileStorage) {
    this.storage = storage;
  }

  loadRecord(key: string, scope: ClinicalHistoryScope, recordId: string, now: number) {
    return this.enqueue(async () => (await this.read(key, scope, now)).records
      .find((entry) => entry.recordId === recordId));
  }

  saveBundle(
    key: string,
    scope: ClinicalHistoryScope,
    bundle: ClinicalHistoryBundle,
    fetchedAt: number,
    current: () => boolean,
  ) {
    return this.enqueue(async () => {
      if (!current()) return undefined;
      const doc = await this.read(key, scope, fetchedAt).catch(emptyDoc);
      if (!current()) return undefined;
      const existing = doc.records.find((entry) => entry.recordId === bundle.recordId);
      const merged: CachedRecordHistory = {
        recordId: bundle.recordId,
        patientId: bundle.patientId,
        loaiBenhAn: bundle.loaiBenhAn,
        ...(bundle.hoTen !== undefined ? { hoTen: bundle.hoTen } : existing?.hoTen ? { hoTen: existing.hoTen } : {}),
        fetchedAt,
        selfHistory: bundle.selfHistory
          ? { data: bundle.selfHistory, fetchedAt }
          : existing?.selfHistory,
        allergyContext: bundle.allergyContext
          ? { data: bundle.allergyContext, fetchedAt }
          : existing?.allergyContext,
        previousEpisodes: bundle.loaiBenhAn === 'MAN'
          ? (bundle.previousEpisodes ? { data: bundle.previousEpisodes, fetchedAt } : existing?.previousEpisodes)
          : undefined,
        infectionStatus: bundle.loaiBenhAn === 'CAP'
          ? (bundle.infectionStatus ? { data: bundle.infectionStatus, fetchedAt } : existing?.infectionStatus)
          : undefined,
        familyHistory: { data: bundle.familyHistory, fetchedAt },
      };
      const keep = doc.records.filter((entry) => entry.recordId !== bundle.recordId);
      await this.write(key, scope, { version: 1, records: [merged, ...keep].slice(0, 24) });
      return merged;
    });
  }

  saveGroup<G extends ClinicalHistoryGroup>(
    key: string,
    scope: ClinicalHistoryScope,
    meta: { recordId: string; patientId: string; loaiBenhAn: RecordType; hoTen?: string },
    group: G,
    data: G extends 'selfHistory' ? SelfHistory
      : G extends 'allergyContext' ? AllergyContext
      : G extends 'previousEpisodes' ? PreviousEpisodes
      : G extends 'infectionStatus' ? InfectionStatus
      : FamilyHistoryGroup,
    fetchedAt: number,
    current: () => boolean,
  ) {
    return this.enqueue(async () => {
      if (!current()) return undefined;
      const doc = await this.read(key, scope, fetchedAt).catch(emptyDoc);
      if (!current()) return undefined;
      const existing = doc.records.find((entry) => entry.recordId === meta.recordId);
      const updated: CachedRecordHistory = {
        recordId: meta.recordId,
        patientId: existing?.patientId ?? meta.patientId,
        loaiBenhAn: existing?.loaiBenhAn ?? meta.loaiBenhAn,
        ...(meta.hoTen !== undefined ? { hoTen: meta.hoTen } : existing?.hoTen ? { hoTen: existing.hoTen } : {}),
        fetchedAt: Math.max(existing?.fetchedAt ?? 0, fetchedAt),
        ...(existing?.selfHistory && { selfHistory: existing.selfHistory }),
        ...(existing?.allergyContext && { allergyContext: existing.allergyContext }),
        ...(existing?.previousEpisodes && { previousEpisodes: existing.previousEpisodes }),
        ...(existing?.infectionStatus && { infectionStatus: existing.infectionStatus }),
        ...(existing?.familyHistory && { familyHistory: existing.familyHistory }),
        [group]: { data, fetchedAt },
      };
      const keep = doc.records.filter((entry) => entry.recordId !== meta.recordId);
      await this.write(key, scope, { version: 1, records: [updated, ...keep].slice(0, 24) });
      return updated;
    });
  }

  evictRecord(key: string, scope: ClinicalHistoryScope, recordId: string, now: number, current: () => boolean) {
    return this.enqueue(async () => {
      if (!current()) return;
      const doc = await this.read(key, scope, now).catch(emptyDoc);
      if (!current()) return;
      const remaining = doc.records.filter((entry) => entry.recordId !== recordId);
      if (remaining.length === doc.records.length) return;
      await this.write(key, scope, { version: 1, records: remaining });
    });
  }

  clear(current = () => true) {
    return this.enqueue(async () => { if (current()) await this.storage.clear(); });
  }

  private async write(key: string, scope: ClinicalHistoryScope, doc: CacheDocument) {
    await this.storage.save(key, aad(scope), JSON.stringify(doc));
  }

  private async read(key: string, scope: ClinicalHistoryScope, now: number): Promise<CacheDocument> {
    const raw = await this.storage.load(key, aad(scope));
    if (raw === null) return emptyDoc();
    const doc: unknown = JSON.parse(raw);
    if (!isObject(doc) || doc.version !== 1 || !Array.isArray(doc.records)) {
      throw new Error('Invalid clinical history cache');
    }
    const validTime = (value: unknown): value is number =>
      typeof value === 'number' && Number.isFinite(value) && value <= now && now - value < retention;

    const readCachedGroup = <T,>(
      entry: unknown,
      parser: (value: unknown, cached: boolean) => T,
    ): CachedGroup<T> | undefined => {
      if (entry === undefined || entry === null) return undefined;
      if (!isObject(entry) || typeof entry.fetchedAt !== 'number') {
        throw new Error('Invalid cached clinical history group');
      }
      if (!validTime(entry.fetchedAt)) return undefined;
      return { data: parser(entry.data, true), fetchedAt: entry.fetchedAt };
    };

    const records = doc.records.flatMap((entry: unknown): CachedRecordHistory[] => {
      if (!isObject(entry) || typeof entry.recordId !== 'string' || typeof entry.patientId !== 'string' ||
          !isRecordType(entry.loaiBenhAn) || typeof entry.fetchedAt !== 'number') {
        throw new Error('Invalid cached clinical history record');
      }
      if (!validTime(entry.fetchedAt)) return [];
      const selfHistory = readCachedGroup(entry.selfHistory, readSelfHistory);
      const allergyContext = readCachedGroup(entry.allergyContext, readAllergyContext);
      const previousEpisodes = entry.loaiBenhAn === 'MAN'
        ? readCachedGroup(entry.previousEpisodes, readPreviousEpisodes) : undefined;
      const infectionStatus = entry.loaiBenhAn === 'CAP'
        ? readCachedGroup(entry.infectionStatus, readInfectionStatus) : undefined;
      const familyHistory = readCachedGroup(entry.familyHistory, readFamilyHistoryGroup);
      return [{
        recordId: entry.recordId,
        patientId: entry.patientId,
        loaiBenhAn: entry.loaiBenhAn,
        ...(typeof entry.hoTen === 'string' && { hoTen: entry.hoTen }),
        fetchedAt: entry.fetchedAt,
        ...(selfHistory && { selfHistory }),
        ...(allergyContext && { allergyContext }),
        ...(previousEpisodes && { previousEpisodes }),
        ...(infectionStatus && { infectionStatus }),
        ...(familyHistory && { familyHistory }),
      }];
    });

    return { version: 1, records };
  }

  private enqueue<T>(work: () => Promise<T>) {
    const result = this.queue.then(work);
    this.queue = result.then(() => undefined, () => undefined);
    return result;
  }
}
