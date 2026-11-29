import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { MockDataSource, mockAccounts, mockPassword } from '../src/auth/mock.ts';
import { AuthRepository } from '../src/auth/repository.ts';
import { AuthSession } from '../src/auth/session.ts';
import { SecureSessionStore } from '../src/auth/sessionStore.ts';
import { ProfileCache } from '../src/profile/cache.ts';
import { freshness, ProfileError, profileSection, retention } from '../src/profile/contracts.ts';
import { editableFields, fields, validateChanges } from '../src/profile/fields.ts';
import { MockProfileSource } from '../src/profile/mock.ts';
import { RemoteProfileSource } from '../src/profile/remote.ts';
import { ProfileRepository, readProfile } from '../src/profile/repository.ts';
import { hisProfileMessage, ProfileFeature } from '../src/profile/state.ts';

const time = Date.parse('2026-11-27T12:00:00Z');
const key = 'a'.repeat(64);
const nextKey = 'b'.repeat(64);
const scope = 'qa-scope';
const signal = () => new AbortController().signal;
const ok = (data) => ({ status: 200, body: { code: '1000', message: 'OK', data } });
const allow = () => Promise.resolve();
const deferred = () => {
  let resolve;
  const promise = new Promise((finish) => { resolve = finish; });
  return { promise, resolve };
};

async function eventually(condition) {
  for (let i = 0; i < 60; i += 1) {
    if (condition()) return;
    await setImmediate();
  }
  assert.ok(condition(), 'expected asynchronous state');
}

function owner(id = 41, now = () => time) {
  const account = mockAccounts.find((entry) => entry.id === id);
  const invalidations = [];
  return {
    owner: { accountId: String(id), role: account.role },
    now,
    invalidate: (issue) => invalidations.push(issue),
    authorize: (send) => send('qa-token'),
    invalidations,
  };
}

// This fake exercises the cache contract. Native encryption is exercised by device QA.
function memoryStorage() {
  return {
    entry: undefined,
    async load(key, scope) {
      if (!this.entry) return null;
      if (this.entry.key !== key || this.entry.scope !== scope) throw new Error('authentication failed');
      return this.entry.value;
    },
    async save(key, scope, value) { this.entry = { key, scope, value }; },
    async clear() { this.entry = undefined; },
  };
}

function build({ scenario, source = 'mock', wrap = (mock) => mock, storage = memoryStorage(),
                 access = owner(), online = true, cache = new ProfileCache(storage), environment = 'qa' } = {}) {
  const mock = new MockProfileSource(scenario, allow);
  const feature = new ProfileFeature(source, environment, new ProfileRepository(wrap(mock)), cache,
    source === 'mock' ? mock : undefined);
  feature.activate(access, key, online);
  feature.open();
  return { mock, storage, cache, feature };
}

async function ready(feature) {
  await eventually(() => {
    const state = feature.getSnapshot();
    return state.person && state.details && !state.reading;
  });
}

function changes(feature) {
  feature.setField('person', 'full_name', 'Tên mới (QA)');
  feature.setField('patient', 'health_insurance_number', 'BHYT-QA-0007');
}

test('remote port covers all six routes with scoped Bearer and snake_case bodies', async () => {
  const calls = [];
  const remote = new RemoteProfileSource('https://qa.example.invalid', async (url, request) => {
    calls.push({ url, ...request });
    const route = url.split('/').at(-1);
    const body = route === 'employee' ? { branch_id: 2 } : route === 'person' ? { full_name: 'QA' } : {};
    return { status: 200, json: async () => ok({ person_id: 1041, ...body }).body };
  });
  const repo = new ProfileRepository(remote);
  for (const [section, update] of [
    ['person', { full_name: 'QA' }],
    ['patient', { occupation: 'Khac', health_insurance_number: '00042', health_insurance_valid_until: '2032-05-06' }],
    ['employee', { branch_id: '2' }],
  ]) {
    const result = await repo.get(owner(), section, signal());
    assert.equal(result.personId, '1041');
    await repo.put(owner(), section, result.personId, update, signal());
    const [read, write] = calls.slice(-2);
    assert.equal(read.url, 'https://qa.example.invalid/api/v1/profile/' + section);
    assert.equal(read.method, 'GET');
    assert.equal(read.body, undefined);
    assert.equal(write.method, 'PUT');
    assert.equal(write.headers.Authorization, 'Bearer qa-token');
    assert.equal(write.headers['Content-Type'], 'application/json');
    assert.equal(write.redirect, 'error');
    assert.equal(write.credentials, 'omit');
    const expected = { ...update, person_id: 1041 };
    if (section === 'employee') expected.branch_id = 2;
    assert.deepEqual(JSON.parse(write.body), expected);
  }
  await assert.rejects(repo.put(owner(), 'patient', '1041', { his_code: 'HIS-QA' }, signal()), { kind: 'data' });
  await assert.rejects(repo.put(owner(), 'patient', '1041', { workplace: 'QA' }, signal()), { kind: 'data' });
});

test('mapper keeps nullable fields, calendar date and IDs and rejects malformed data', () => {
  const result = readProfile('patient', { person_id: 1041, his_code: '00042', health_insurance_valid_until: '2028-02-29' });
  assert.equal(result.personId, '1041');
  assert.equal(result.fields.his_code, '00042');
  assert.equal(result.fields.occupation, null);
  assert.throws(() => readProfile('patient', { person_id: 1041, health_insurance_valid_until: '2026-02-29' }), { kind: 'data' });
  assert.throws(() => readProfile('patient', { person_id: 1041, occupation: 'Khác' }), { kind: 'data' });
  assert.throws(() => readProfile('patient', { person_id: Number.MAX_SAFE_INTEGER + 1 }), { kind: 'data' });
  assert.throws(() => readProfile('employee', { person_id: 1042, branch_id: '1' }), { kind: 'data' });
});

test('remote HIS panel uses authenticated patient PK and displays only the stored snapshot', async () => {
  const calls = [];
  const stored = {
    ma_benh_nhan: '000042', ho_ten: 'Synthetic F03', ngay_sinh: null,
    gioi_tinh: null, noi_lam_viec: 'Synthetic QA workplace',
  };
  let reply = ok(stored);
  const source = new RemoteProfileSource('https://qa.example.invalid', async (url, request) => {
    const section = url.split('/').at(-1);
    if (section === 'his-profile') calls.push({ url, ...request });
    const result = section === 'his-profile' ? reply : ok(
      section === 'person' ? { person_id: 1041, full_name: 'Synthetic F03' } : { person_id: 1041 },
    );
    return { status: result.status, json: async () => result.body };
  });
  const storage = memoryStorage();
  const feature = new ProfileFeature('remote', 'qa', new ProfileRepository(source), new ProfileCache(storage),
    new MockProfileSource('happy', allow));
  const access = owner();
  feature.activate(access, key, true);
  feature.open();
  await ready(feature);
  assert.equal(feature.canOpenHis(), true);
  await feature.openHis();
  assert.equal(calls[0].url, 'https://qa.example.invalid/api/v1/patients/1041/his-profile');
  assert.equal(calls[0].method, 'GET');
  assert.equal(calls[0].headers.Authorization, 'Bearer qa-token');
  assert.equal(calls[0].body, undefined);
  assert.deepEqual(feature.getSnapshot().his, { ...stored, fetchedAt: time });
  assert.ok(!storage.entry.value.includes('Synthetic QA workplace'));

  for (const [status, code, message] of [
    [404, '3016', 'Hồ sơ chưa liên kết HIS.'],
    [404, '3009', 'Không có hồ sơ HIS đã lưu.'],
    [403, '3106', 'Bạn không có quyền truy cập phần này.'],
    [500, '9999', 'Dịch vụ tạm thời gián đoạn.'],
  ]) {
    reply = { status, body: { code, message: 'Synthetic QA error' } };
    await feature.openHis();
    assert.equal(feature.getSnapshot().his, undefined);
    assert.equal(hisProfileMessage(feature.getSnapshot().hisIssue), message);
  }
  reply = ok({ ...stored, ngay_sinh: '1989' });
  await feature.openHis();
  assert.equal(feature.getSnapshot().hisIssue.kind, 'data');
  reply = { status: 401, body: { code: '3002' } };
  await feature.openHis();
  assert.deepEqual(access.invalidations, ['expired']);
  feature.setOnline(false);
  assert.equal(feature.canOpenHis(), false);
  assert.equal(calls.length, 7);
});

test('year-only signup profile round-trips the cache and old cache entries stay readable', async () => {
  const wire = { person_id: 1041, full_name: 'Synthetic F03', gender: 'Khac', year_of_birth: 1989 };
  const person = { ...readProfile('person', wire), fetchedAt: time };
  const details = { ...readProfile('patient', { person_id: 1041, workplace: 'Synthetic QA workplace' }), fetchedAt: time };
  assert.equal(person.fields.year_of_birth, '1989');
  assert.equal(person.fields.date_of_birth, null);
  assert.equal(person.fields.gender, 'Khac');
  assert.throws(() => readProfile('person', { ...wire, year_of_birth: '1989' }), { kind: 'data' });
  const cache = new ProfileCache(memoryStorage());
  await cache.write(key, scope, { person, details }, () => true);
  assert.deepEqual(await cache.read(key, scope, 'patient', time), { person, details });
  const oldPerson = { ...person, fields: { full_name: 'Legacy QA', gender: 'Nam' } };
  await cache.write(key, scope, { person: oldPerson }, () => true);
  assert.equal((await cache.read(key, scope, 'patient', time)).person.fields.year_of_birth, null);
});

test('edit policy permits local BHYT and protects HIS fields', () => {
  const keys = (section, role, data) => editableFields(section, role, data).map((field) => field.key);
  assert.ok(keys('person', 'benh_nhan', { his_code: null }).includes('full_name'));
  assert.ok(!keys('person', 'benh_nhan', { his_code: null }).includes('phone_number'));
  assert.deepEqual(keys('patient', 'benh_nhan', { his_code: null }), [
    'occupation', 'ethnicity', 'health_insurance_number', 'health_insurance_valid_until',
    'emergency_contact_name_address', 'emergency_contact_phone',
  ]);
  assert.deepEqual(keys('patient', 'benh_nhan', { his_code: 'HIS-0045' }), []);
  assert.deepEqual(keys('person', 'benh_nhan', { his_code: 'HIS-0045' }), []);
  assert.deepEqual(keys('employee', 'bac_si', { branch_id: '1' }), []);
  assert.deepEqual(keys('person', 'admin', {}), []);
  assert.ok(validateChanges({ phone_number: '090000041' }, fields.person, time).phone_number);
});

test('remote retry saves only failed BHYT and restores the confirmed profile offline', async () => {
  const data = {
    person: { person_id: 1041, full_name: 'Synthetic F03', year_of_birth: 1989, gender: 'Khac' },
    patient: { person_id: 1041, his_code: null },
  };
  const writes = [];
  let rejectInsurance = true;
  const source = new RemoteProfileSource('https://qa.example.invalid', async (url, request) => {
    const section = url.split('/').at(-1);
    if (request.method === 'PUT') {
      const changes = JSON.parse(request.body);
      assert.equal(changes.person_id, 1041);
      writes.push(section);
      if (section === 'patient' && rejectInsurance) {
        rejectInsurance = false;
        return { status: 400, json: async () => ({ code: '2003', message: 'QA validation error' }) };
      }
      Object.assign(data[section], changes);
    }
    return { status: 200, json: async () => ok(data[section]).body };
  });
  const cache = new ProfileCache(memoryStorage());
  const feature = new ProfileFeature('remote', 'qa', new ProfileRepository(source), cache);
  feature.activate(owner(), key, true);
  feature.open();
  await ready(feature);
  feature.setField('person', 'full_name', 'Synthetic F03 updated');
  feature.setField('patient', 'health_insurance_number', '000042');
  await feature.save();
  assert.equal(feature.getSnapshot().writes.person.kind, 'saved');
  assert.equal(feature.getSnapshot().writes.patient.kind, 'failed');
  assert.deepEqual(Object.keys(feature.getSnapshot().draft.edits), ['patient']);
  await feature.save();
  assert.deepEqual(writes, ['person', 'patient', 'patient']);

  feature.activate(owner(), key, false);
  await ready(feature);
  assert.equal(feature.getSnapshot().person.fields.year_of_birth, '1989');
  assert.equal(feature.getSnapshot().person.fields.full_name, 'Synthetic F03 updated');
  assert.equal(feature.getSnapshot().details.fields.health_insurance_number, '000042');
});

test('invalid draft highlights fields and sends zero mutations', async () => {
  let mutations = 0;
  const { feature } = build({ wrap: (mock) => ({
    request: (...args) => {
      if (args[1].body) mutations += 1;
      return mock.request(...args);
    },
  }) });
  await ready(feature);
  feature.setField('person', 'date_of_birth', '2080-03-12');
  feature.setField('patient', 'emergency_contact_phone', '090000041');
  await feature.save();
  const state = feature.getSnapshot();
  assert.deepEqual(Object.keys(state.errors), ['date_of_birth', 'emergency_contact_phone']);
  assert.equal(state.writeIssue, 'Kiểm tra ngày sinh và số liên hệ.');
  assert.equal(mutations, 0);
});

test('mock enforces exact patient owner, employee branch and HIS assignment', async () => {
  const mock = new MockProfileSource('happy', allow);
  const repo = new ProfileRepository(mock);
  await assert.rejects(repo.put(owner(), 'patient', '1045', { occupation: 'Khac' }, signal()),
    { status: 403, code: '3106' });
  await assert.rejects(repo.put(owner(42), 'employee', '1042', { branch_id: '51' }, signal()),
    { status: 400, code: '2003' });
  const result = await repo.put(owner(42), 'employee', '1042', { branch_id: '2' }, signal());
  assert.equal(result.fields.branch_id, '2');
  for (const id of [42, 45]) {
    const his = await mock.his(owner(id), '1045', signal());
    assert.deepEqual(Object.keys(his), ['ma_benh_nhan', 'ho_ten', 'ngay_sinh', 'gioi_tinh', 'noi_lam_viec']);
  }
  for (const id of [41, 43, 44]) {
    await assert.rejects(mock.his(owner(id), '1045', signal()), { status: 403 });
  }
  await assert.rejects(mock.his(owner(42), '1041', signal()), { status: 403 });
});

test('remote never turns failed reads into mock data and keeps typed errors', async () => {
  for (const [scenario, status, code] of [
    ['bad-request', 400, '2003'], ['forbidden', 403, '3106'], ['not-found', 404, '2006'],
    ['server-error', 500, '9999'],
  ]) {
    const { feature } = build({ scenario, source: 'remote' });
    await eventually(() => feature.getSnapshot().reads.person);
    assert.equal(feature.getSnapshot().reads.person.status, status);
    assert.equal(feature.getSnapshot().reads.person.code, code);
    assert.equal(feature.getSnapshot().person, undefined);
    assert.equal(feature.canOpenHis(), false);
  }
  const { feature } = build({ scenario: 'malformed' });
  await eventually(() => feature.getSnapshot().reads.person?.kind === 'data');
  assert.equal(feature.getSnapshot().person, undefined);
});

test('missing extension is empty and an extension with a different owner invalidates the join', async () => {
  const missing = build({ scenario: 'missing-extension' }).feature;
  await eventually(() => missing.getSnapshot().reads.patient?.code === '3009');
  assert.equal(missing.getSnapshot().person.personId, '1041');
  assert.equal(missing.getSnapshot().details, undefined);
  const { feature } = build({ wrap: (mock) => ({
    request: (access, request, requestSignal) => request.section === 'patient'
      ? Promise.resolve(ok({ person_id: 1045 })) : mock.request(access, request, requestSignal),
  }) });
  await eventually(() => feature.getSnapshot().reads.patient?.kind === 'data');
  assert.equal(feature.getSnapshot().person, undefined);
  assert.equal(feature.getSnapshot().details, undefined);
});

test('partial BHYT rejection keeps person saved and sends only patient on explicit retry', async () => {
  const mutations = [];
  const { feature } = build({ scenario: 'partial-bhyt', wrap: (mock) => ({
    request: (...args) => {
      if (args[1].body) mutations.push(args[1].section);
      return mock.request(...args);
    },
  }) });
  await ready(feature);
  changes(feature);
  await feature.save();
  let state = feature.getSnapshot();
  assert.deepEqual(state.writes.person, { kind: 'saved' });
  assert.equal(state.writes.patient.kind, 'failed');
  assert.equal(state.person.fields.full_name, 'Tên mới (QA)');
  assert.equal(state.details.fields.health_insurance_number, null);
  assert.equal(state.pending, undefined);
  assert.deepEqual(Object.keys(state.draft.edits), ['patient']);
  await feature.save();
  state = feature.getSnapshot();
  assert.deepEqual(mutations, ['person', 'patient', 'patient']);
  assert.equal(state.details.fields.health_insurance_number, 'BHYT-QA-0007');
  assert.equal(state.draft, undefined);
});

test('loss of connectivity between writes leaves unsent BHYT and confirmed person', async () => {
  const mutations = [];
  let feature;
  ({ feature } = build({ wrap: (mock) => ({
    request: async (...args) => {
      const { section, body } = args[1];
      const reply = await mock.request(...args);
      if (body) mutations.push(section);
      if (section === 'person' && body) feature.setOnline(false);
      return reply;
    },
  }) }));
  await ready(feature);
  changes(feature);
  await feature.save();
  const state = feature.getSnapshot();
  assert.deepEqual(mutations, ['person']);
  assert.equal(state.writes.person.kind, 'saved');
  assert.match(state.writes.patient.message, /Chưa gửi/);
  assert.equal(state.pending, undefined);
  feature.setOnline(true);
  await eventually(() => !feature.getSnapshot().reading);
  await feature.save();
  assert.deepEqual(mutations, ['person', 'patient']);
});

test('lost person response prevents BHYT dispatch until person is read back and user saves again', async () => {
  const mutations = [];
  const { feature } = build({ scenario: 'offline-after-person', wrap: (mock) => ({
    request: (...args) => {
      if (args[1].body) mutations.push(args[1].section);
      return mock.request(...args);
    },
  }) });
  await ready(feature);
  changes(feature);
  await feature.save();
  assert.equal(feature.getSnapshot().pending.section, 'person');
  assert.deepEqual(mutations, ['person']);
  await feature.refresh(true);
  assert.equal(feature.getSnapshot().writes.person.kind, 'saved');
  assert.deepEqual(Object.keys(feature.getSnapshot().draft.edits), ['patient']);
  assert.deepEqual(mutations, ['person']);
  await feature.save();
  assert.deepEqual(mutations, ['person', 'patient']);
});

for (const scenario of ['offline-after', 'uncertain-no-write']) {
  test(scenario + ' persists the journal and reconciles by GET without resending', async () => {
    const mutations = [];
    const mock = new MockProfileSource(scenario, allow);
    const wrap = () => ({
      request: (...args) => {
        if (args[1].body) mutations.push(args[1].section);
        return mock.request(...args);
      },
    });
    const { feature, storage } = build({ wrap });
    await ready(feature);
    changes(feature);
    await feature.save();
    assert.equal(feature.getSnapshot().pending.section, 'patient');
    assert.equal(feature.getSnapshot().writes.person.kind, 'saved');
    assert.deepEqual(mutations, ['person', 'patient']);
    assert.equal(JSON.parse(storage.entry.value).data.pending.edit.before.health_insurance_number, null);
    feature.stop();
    const restored = build({ wrap, storage, online: false }).feature;
    await eventually(() => !restored.getSnapshot().restoring);
    assert.equal(restored.getSnapshot().pending.section, 'patient');
    restored.setOnline(true);
    await eventually(() => !restored.getSnapshot().reading && restored.getSnapshot().writes.patient);
    const state = restored.getSnapshot();
    if (scenario === 'offline-after') {
      assert.equal(state.pending, undefined);
      assert.equal(state.writes.patient.kind, 'saved');
      assert.equal(state.details.fields.health_insurance_number, 'BHYT-QA-0007');
    } else {
      assert.equal(state.pending.section, 'patient');
      assert.equal(state.writes.patient.kind, 'unknown');
      assert.equal(state.details.fields.health_insurance_number, null);
    }
    await restored.save();
    assert.deepEqual(mutations, ['person', 'patient']);
  });
}

test('concurrent taps and a GET predating mutation cannot overwrite a successful write', async () => {
  const read = deferred();
  const put = deferred();
  const mutations = [];
  let holdRead = false;
  let oldSignal;
  const { feature } = build({ wrap: (mock) => ({
    request: async (access, request, requestSignal) => {
      if (request.section === 'person' && !request.body && holdRead) {
        holdRead = false;
        oldSignal = requestSignal;
        return read.promise;
      }
      if (request.body) {
        mutations.push(request.section);
        await put.promise;
      }
      return mock.request(access, request, requestSignal);
    },
  }) });
  await ready(feature);
  feature.setField('person', 'full_name', 'Tên mới (QA)');
  holdRead = true;
  const refresh = feature.refresh(true);
  await eventually(() => oldSignal);
  const writing = feature.save();
  await feature.save();
  await eventually(() => mutations.length === 1);
  assert.equal(oldSignal.aborted, true);
  put.resolve();
  await writing;
  read.resolve(ok({ person_id: 1041, full_name: 'Tên cũ (QA)' }));
  await refresh;
  assert.deepEqual(mutations, ['person']);
  assert.equal(feature.getSnapshot().person.fields.full_name, 'Tên mới (QA)');
});

test('persisted cache isolates key, owner, role, environment, source and TTL', async () => {
  const stored = memoryStorage();
  const cache = new ProfileCache(stored);
  const data = { person: { personId: '1041', fields: { full_name: 'QA' }, fetchedAt: time } };
  const env = JSON.stringify([1, 'qa', 'remote', '41', 'benh_nhan']);
  await cache.write(key, env, data, () => true);
  assert.equal((await cache.read(key, env, 'patient', time)).person.personId, '1041');
  assert.equal((await cache.read(key, env, 'patient', time + retention)).person, undefined);
  assert.equal((await cache.read(key, env, 'patient', time - 1)).person, undefined);
  for (const changed of [
    [nextKey, env], [key, env.replace('41', '45')], [key, env.replace('benh_nhan', 'bac_si')],
    [key, env.replace('remote', 'mock')], [key, env.replace('qa', 'staging')],
  ]) {
    await assert.rejects(cache.read(...changed, 'patient', time));
  }
  stored.entry.value = '{broken';
  await assert.rejects(cache.read(key, env, 'patient', time));
});

test('cold start distinguishes absent cache from a corrupted write journal', async () => {
  const empty = build({ online: false }).feature;
  await eventually(() => !empty.getSnapshot().restoring);
  assert.equal(empty.getSnapshot().person, undefined);
  assert.equal(empty.getSnapshot().blockedWrites, undefined);
  const storage = memoryStorage();
  storage.load = async () => { throw new Error('authentication failed'); };
  const damaged = build({ online: false, storage }).feature;
  await eventually(() => !damaged.getSnapshot().restoring);
  assert.equal(damaged.getSnapshot().person, undefined);
  assert.equal(damaged.getSnapshot().blockedWrites, true);
});

test('foreground data refreshes after five minutes and is hidden after offline retention', async () => {
  let now = time;
  let reads = 0;
  const { feature } = build({ access: owner(41, () => now), wrap: (mock) => ({
    request: (...args) => {
      if (!args[1].body) reads += 1;
      return mock.request(...args);
    },
  }) });
  await ready(feature);
  now += freshness - 1;
  feature.tick();
  await setImmediate();
  assert.equal(reads, 2);
  now += 1;
  feature.tick();
  await eventually(() => reads === 4 && !feature.getSnapshot().reading);
  assert.equal(feature.getSnapshot().person.fetchedAt, now);
  feature.setOnline(false);
  now += retention;
  feature.tick();
  assert.equal(feature.getSnapshot().person, undefined);
  assert.equal(feature.getSnapshot().details, undefined);
});

test('cache queues a delayed write before logout purge and skips writes from invalidated scopes', async () => {
  const storage = memoryStorage();
  const cache = new ProfileCache(storage);
  const gate = deferred();
  let started = false;
  let active = true;
  const save = storage.save.bind(storage);
  storage.save = async (...args) => { started = true; await gate.promise; await save(...args); };
  const first = cache.write(key, scope, {}, () => active);
  await eventually(() => started);
  const old = cache.write(key, scope, {}, () => active);
  active = false;
  const cleared = cache.clear();
  gate.resolve();
  await Promise.all([first, old, cleared]);
  assert.equal(storage.entry, undefined);
});

test('session store erases the key before cleanup and resumes interrupted logout on launch', async () => {
  let raw = null;
  let cleanupAttempts = 0;
  const keyStore = {
    read: async () => raw,
    write: async (value) => { raw = value; },
    remove: async () => { raw = null; },
  };
  const store = new SecureSessionStore(keyStore, scope, async () => {
    cleanupAttempts += 1;
    assert.equal(raw, 'closed');
    if (cleanupAttempts === 1) throw new Error('file locked');
  });
  await store.save({ token: 'qa-credential', checkedAt: time, profileKey: key });
  await assert.rejects(store.clear(), /file locked/);
  assert.equal(raw, 'closed');
  assert.equal(await store.load(), null);
  assert.equal(raw, null);
  assert.equal(cleanupAttempts, 2);
});

test('F01 switches accounts without applying an old F03 401, even for the same account', async () => {
  const firstReply = deferred();
  let oldRequest;
  const accesses = [];
  const authData = new MockDataSource('happy', () => time);
  const storage = memoryStorage();
  const cache = new ProfileCache(storage);
  const mock = new MockProfileSource('happy', allow);
  const feature = new ProfileFeature('mock', 'qa', new ProfileRepository({
    request: (access, request, requestSignal) => {
      if (access === accesses[0] && !oldRequest) {
        oldRequest = requestSignal;
        return firstReply.promise;
      }
      return mock.request(access, request, requestSignal);
    },
  }), cache, mock);
  let raw = null;
  let keys = 0;
  const store = new SecureSessionStore({
    read: async () => raw,
    write: async (value) => { raw = value; },
    remove: async () => { raw = null; },
  }, scope, () => cache.clear());
  const auth = new AuthSession(new AuthRepository(authData), store, { now: () => time, monotonic: () => 0 }, {
    supports: (role) => Boolean(profileSection(role)),
    createKey: async () => (++keys === 1 ? key : nextKey),
    activate: (...args) => { accesses.push(args[0]); feature.activate(...args); },
    setOnline: (value) => feature.setOnline(value),
    stop: () => feature.stop(),
    open: () => feature.open(),
    refresh: () => feature.refresh(),
  });
  await auth.start();
  const login = (id) => auth.login({ phone: mockAccounts.find((account) => account.id === id).phone, password: mockPassword });
  await login(41);
  auth.open('profile');
  await eventually(() => oldRequest);
  auth.setOnline(false);
  await auth.logout();
  assert.equal(oldRequest.aborted, true);
  auth.open('profile');
  assert.equal(auth.getSnapshot().phase, 'public');
  assert.equal(raw, null);
  auth.setOnline(true);
  await login(41);
  auth.open('profile');
  await ready(feature);
  assert.equal(JSON.parse(raw).profileKey, nextKey);
  firstReply.resolve({ status: 401, body: { code: '3002' } });
  await setImmediate();
  accesses[0].invalidate('expired');
  assert.equal(auth.getSnapshot().phase, 'private');
  assert.equal(feature.getSnapshot().person.personId, '1041');
  await auth.logout();
  await login(42);
  auth.open('profile');
  await ready(feature);
  assert.equal(feature.getSnapshot().person.personId, '1042');
  accesses[2].invalidate('expired');
  accesses[2].invalidate('expired');
  await eventually(() => auth.getSnapshot().phase === 'public' && !auth.getSnapshot().pending);
  assert.equal(auth.getSnapshot().issue, 'expired');
});

test('a current profile 401 triggers expiration without returning cached data', async () => {
  const access = owner();
  const { feature } = build({ scenario: 'unauthorized', access });
  await eventually(() => access.invalidations.length > 0);
  assert.deepEqual(access.invalidations, ['expired']);
  assert.equal(feature.getSnapshot().person, undefined);
});

test('cache commit failure before dispatch blocks mutation until the journal can be saved', async () => {
  const mutations = [];
  const storage = memoryStorage();
  const save = storage.save.bind(storage);
  storage.save = async (key, scope, value) => {
    if (JSON.parse(value).data.pending) throw new ProfileError('storage');
    await save(key, scope, value);
  };
  const { feature } = build({ storage, wrap: (mock) => ({
    request: (...args) => {
      if (args[1].body) mutations.push(args[1].section);
      return mock.request(...args);
    },
  }) });
  await ready(feature);
  changes(feature);
  await feature.save();
  assert.deepEqual(mutations, []);
  assert.match(feature.getSnapshot().writeIssue, /Chưa gửi/);
  assert.equal(feature.getSnapshot().draft.edits.person.values.full_name, 'Tên mới (QA)');
});
