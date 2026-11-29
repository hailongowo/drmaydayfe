import { mockAccounts } from '../auth/mock.ts';
import type { MockAccount } from '../auth/mock.ts';
import type { Reply } from '../auth/contracts.ts';
import { ProfileError, profileSection } from './contracts.ts';
import type { Owner, ProfileAccess, ProfileRequest, ProfileSource, Section } from './contracts.ts';
import { fields, validateChanges } from './fields.ts';
import { readData, readHis } from './repository.ts';

type Wire = Record<string, string | number | null>;
const ok = (data: Wire): Reply => ({ status: 200, body: { code: '1000', message: 'Thành công', data } });
const fail = (status: number, code: string): Reply => ({ status, body: { code, message: 'Yêu cầu thất bại' } });
const accessErrors: Record<string, Reply> = {
  'bad-request': fail(400, '2003'),
  unauthorized: fail(401, '3002'),
  forbidden: fail(403, '3106'),
  'not-found': fail(404, '2006'),
  'server-error': fail(500, '9999'),
  malformed: { status: 200, body: { code: '1000', message: 'Thành công', data: [] } },
};

const hisPatientId = '1045';
const assignedEmployee = '42';
export function mockHisTarget(owner: Owner) {
  if ((owner.role === 'benh_nhan' && owner.accountId === '45') ||
      (owner.role === 'bac_si' && owner.accountId === assignedEmployee)) return hisPatientId;
}

function createFixtures(additionalAccounts: readonly MockAccount[]) {
  return new Map([...mockAccounts, ...additionalAccounts].map(({ id, name, phone, role }) => {
    const personId = id + 1000;
    const person: Wire = {
      person_id: personId, full_name: name, phone_number: phone,
      date_of_birth: '1998-03-12', gender: 'Nam',
      created_at: '2026-11-25T02:00:00Z', updated_at: '2026-11-25T02:00:00Z',
    };
    const extension = profileSection(role);
    const data: Partial<Record<Section, Wire>> = { person };
    if (extension === 'patient') {
      data.patient = { person_id: personId, his_code: id === 45 ? 'HIS-QA-0045' : null, occupation: 'Khac' };
    }
    if (extension === 'employee') data.employee = { person_id: personId, branch_id: 1 };
    return [String(id), { role, data }];
  }));
}

function delay(signal: AbortSignal, ms: number): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new ProfileError('scope'));
      return;
    }
    const cancel = () => {
      clearTimeout(timer);
      reject(new ProfileError('scope'));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', cancel);
      resolve();
    }, ms);
    signal.addEventListener('abort', cancel, { once: true });
  });
}

export class MockProfileSource implements ProfileSource {
  private readonly fixtures: ReturnType<typeof createFixtures>;
  private appliedScenario = false;
  private readonly scenario: string;
  private readonly wait: typeof delay;

  constructor(scenario = 'happy', wait = delay, additionalAccounts: readonly MockAccount[] = []) {
    this.fixtures = createFixtures(additionalAccounts);
    this.scenario = scenario;
    this.wait = wait;
  }

  async request(access: ProfileAccess, { section, body }: ProfileRequest, signal: AbortSignal): Promise<Reply> {
    await this.wait(signal, this.scenario === 'slow' ? 2000 : 250);
    const account = this.fixtures.get(access.owner.accountId);
    const now = access.now();
    if (now === undefined || signal.aborted) throw new ProfileError('scope');
    if (!account || account.role !== access.owner.role) return fail(404, '3007');
    if (section !== 'person' && section !== profileSection(account.role)) return fail(403, '3106');
    if (this.scenario === 'offline-before') throw new ProfileError('offline');
    if (Object.hasOwn(accessErrors, this.scenario)) return accessErrors[this.scenario];

    const record = account.data[section];
    if (!record || (section !== 'person' && this.scenario === 'missing-extension')) {
      return fail(404, section === 'patient' ? '3009' : '3010');
    }
    if (!body) return ok({ ...record });
    const { person_id, ...changes } = body;
    if (section !== 'person' && person_id === undefined) return fail(400, '2001');
    if (person_id !== undefined && person_id !== record.person_id) return fail(403, '3106');
    if (!Object.keys(changes).length) return fail(400, '2001');

    if (section === 'employee') {
      if (changes.branch_id === undefined) return fail(400, '2001');
      if (changes.branch_id !== 1 && changes.branch_id !== 2) return fail(400, '2003');
    } else {
      if (Object.values(changes).some((value) => typeof value !== 'string')) return fail(400, '2003');
      const errors = validateChanges(changes as Record<string, string>,
        fields[section].filter((field) => !field.readOnly), now);
      if (Object.keys(errors).length) {
        return fail(400, Object.keys(errors).some((key) => fields[section].find((field) => field.key === key)?.phone)
          ? '2004' : '2003');
      }
      if (account.data.patient?.his_code) return fail(403, '3106');
    }
    const patientWrite = section === 'patient' && !this.appliedScenario;
    if (patientWrite && this.scenario === 'partial-bhyt') {
      this.appliedScenario = true;
      return fail(400, '2003');
    }
    if (patientWrite && this.scenario === 'uncertain-no-write') {
      this.appliedScenario = true;
      throw new ProfileError('timeout');
    }

    Object.assign(record, changes);
    if (section === 'person') record.updated_at = new Date(now).toISOString();
    if ((patientWrite && this.scenario === 'offline-after') ||
        (section === 'person' && !this.appliedScenario && this.scenario === 'offline-after-person')) {
      this.appliedScenario = true;
      throw new ProfileError('timeout');
    }
    return ok({ ...record });
  }

  async his(access: ProfileAccess, patientId: string, signal: AbortSignal) {
    await this.wait(signal, this.scenario === 'slow' ? 2000 : 250);
    if (access.now() === undefined || signal.aborted) throw new ProfileError('scope');
    const reply = mockHisTarget(access.owner) === patientId
      ? ok({
          ma_benh_nhan: 'HIS-QA-0045', ho_ten: 'Bệnh nhân HIS (QA)', ngay_sinh: '1998-03-12',
          gioi_tinh: 'Nam', noi_lam_viec: 'Đơn vị giả lập QA',
        })
      : fail(403, '3106');
    return readHis(readData(reply));
  }
}
