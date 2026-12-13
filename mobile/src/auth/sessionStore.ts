import { isObject } from './contracts.ts';
import { AuthError } from './issues.ts';

export type StoredSession = {
  token: string;
  refreshToken?: string;
  checkedAt: number;
  roleId?: number;
  profileKey?: string;
  medicalRecordsKey?: string;
  encountersKey?: string;
  clinicalHistoryKey?: string;
  vitalSignsKey?: string;
  examFindingsKey?: string;
  diagnosesKey?: string;
  lesionDetailsKey?: string;
  provocationTestsKey?: string;
  dailyScoresKey?: string;
  labsKey?: string;
  prescriptionsKey?: string;
  attachmentsKey?: string;
  lesionTrackingKey?: string;
  topologyKey?: string;
  adminRbacKey?: string;
};

export interface SessionStore {
  load(): Promise<StoredSession | null>;
  save(session: StoredSession): Promise<void>;
  clear(): Promise<void>;
}

type KeyStore = {
  read(): Promise<string | null>;
  write(value: string): Promise<void>;
  remove(): Promise<void>;
};

const closed = 'closed';

export class SecureSessionStore implements SessionStore {
  private writes = Promise.resolve();
  private readonly keys: KeyStore;
  private readonly scope: string;
  private readonly clearCaches?: () => Promise<void>;

  constructor(keys: KeyStore, scope: string, clearCaches?: () => Promise<void>) {
    this.keys = keys;
    this.scope = scope;
    this.clearCaches = clearCaches;
  }

  async load(): Promise<StoredSession | null> {
    const raw = await this.keys.read();
    if (raw === null) {
      await this.clearCaches?.();
      return null;
    }
    if (raw === closed) {
      await this.clear();
      return null;
    }
    let stored: unknown;
    try {
      stored = JSON.parse(raw);
    } catch {
      throw new AuthError('data');
    }
    if (!isObject(stored) || stored.scope !== this.scope ||
        (stored.refreshToken !== undefined && typeof stored.refreshToken !== 'string') ||
        typeof stored.token !== 'string' || typeof stored.checkedAt !== 'number' ||
        !Number.isSafeInteger(stored.checkedAt) || stored.checkedAt <= 0 ||
        !validKey(stored.profileKey) ||
        !validKey(stored.medicalRecordsKey) || !validKey(stored.encountersKey) ||
        !validKey(stored.clinicalHistoryKey) || !validKey(stored.vitalSignsKey) ||
        !validKey(stored.examFindingsKey) || !validKey(stored.diagnosesKey) || !validKey(stored.lesionDetailsKey) ||
        !validKey(stored.provocationTestsKey) || !validKey(stored.dailyScoresKey) ||
        !validKey(stored.labsKey) || !validKey(stored.prescriptionsKey) || !validKey(stored.attachmentsKey) ||
        !validKey(stored.lesionTrackingKey) || !validKey(stored.topologyKey) || !validKey(stored.adminRbacKey) ||
        !validRoleId(stored.roleId)) {
      throw new AuthError('data');
    }
    const {
      token, checkedAt, roleId, profileKey, medicalRecordsKey, encountersKey,
      clinicalHistoryKey, vitalSignsKey, examFindingsKey, diagnosesKey,
      lesionDetailsKey, provocationTestsKey, dailyScoresKey, labsKey, prescriptionsKey,
      attachmentsKey, lesionTrackingKey, topologyKey, adminRbacKey,
    } = stored;
    return { token, checkedAt, ...(stored.refreshToken ? { refreshToken: stored.refreshToken } : {}), ...(roleId ? { roleId } : {}), ...(profileKey ? { profileKey } : {}),
      ...(medicalRecordsKey ? { medicalRecordsKey } : {}), ...(encountersKey ? { encountersKey } : {}),
      ...(clinicalHistoryKey ? { clinicalHistoryKey } : {}), ...(vitalSignsKey ? { vitalSignsKey } : {}),
      ...(examFindingsKey ? { examFindingsKey } : {}), ...(diagnosesKey ? { diagnosesKey } : {}),
      ...(lesionDetailsKey ? { lesionDetailsKey } : {}),
      ...(provocationTestsKey ? { provocationTestsKey } : {}), ...(dailyScoresKey ? { dailyScoresKey } : {}),
      ...(labsKey ? { labsKey } : {}),
      ...(prescriptionsKey ? { prescriptionsKey } : {}), ...(attachmentsKey ? { attachmentsKey } : {}),
      ...(lesionTrackingKey ? { lesionTrackingKey } : {}), ...(topologyKey ? { topologyKey } : {}),
      ...(adminRbacKey ? { adminRbacKey } : {}) };
  }

  save(session: StoredSession): Promise<void> {
    return this.enqueue(() => this.keys.write(JSON.stringify({ ...session, scope: this.scope })));
  }

  clear(): Promise<void> {
    return this.enqueue(async () => {
      // Replace the JWT first so an interruption before deletion cannot revive the session.
      const marked = await this.keys.write(closed).then(() => true, () => false);
      if (!marked) {
        await this.keys.remove();
        await this.clearCaches?.();
        return;
      }
      await this.clearCaches?.();
      await this.keys.remove().catch(() => undefined);
    });
  }

  private enqueue(operation: () => Promise<void>): Promise<void> {
    const result = this.writes.then(operation);
    this.writes = result.catch(() => undefined);
    return result;
  }
}

function validKey(key: unknown): key is string | undefined {
  return key === undefined || (typeof key === 'string' && /^[0-9a-f]{64}$/i.test(key));
}

function validRoleId(roleId: unknown): roleId is number | undefined {
  return roleId === undefined || (typeof roleId === 'number' && Number.isSafeInteger(roleId) && roleId > 0);
}
