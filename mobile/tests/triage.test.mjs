import assert from 'node:assert/strict';
import test from 'node:test';
import { MockDataSource, mockAccounts, mockPassword } from '../src/auth/mock.ts';
import { AuthRepository } from '../src/auth/repository.ts';
import { AuthSession } from '../src/auth/session.ts';
import { mockScreening } from '../src/triage/mock.ts';
import { redAlertActions, remoteScreening } from '../src/triage/remote.ts';
import { prefillIdentity } from '../src/triage/profile.ts';
import { redFlags } from '../src/triage/questions.ts';
import { incompleteFlags, ScreeningRepository } from '../src/triage/repository.ts';
import { branchFor, TriageFlow, triageEnabled } from '../src/triage/state.ts';

const patient = { accountId: '41', role: 'benh_nhan' };
const applicationSession = 'cb5da6bc-707c-4f58-9f74-b63ccae6e113';
const immediate = async () => {};
const noFlags = Object.fromEntries(redFlags.map(([key]) => [key, false]));
const signedIn = (account = patient, online = true) => ({ phase: 'private', route: 'home', account, online });
const guest = (online = true) => ({ phase: 'public', pending: false, online });

function harness(snapshot = guest(), source = mockScreening(undefined, immediate), mode = 'mock') {
  let current = snapshot;
  let listener;
  const set = (next) => { current = next; listener(); };
  const session = {
    getSnapshot: () => current,
    subscribe: (callback) => { listener = callback; },
    check: () => current.phase === 'private',
  };
  const flow = new TriageFlow(session, new ScreeningRepository(source), () => applicationSession, mode);
  return { flow, set };
}

function screenNegative(flow) {
  flow.start();
  flow.confirmNone();
  flow.continueScreening();
}

test('F04 uses remote by default and keeps explicit mock opt-in', () => {
  for (const source of ['mock', 'remote', 'invalid']) {
    for (const config of [undefined, '0', 'true', '1']) {
      assert.equal(triageEnabled(source, config), source === 'remote' || (source === 'mock' && config === '1'));
    }
  }
});

test('remote screening is anonymous and retries an ambiguous response with the same ID', async () => {
  const sent = [];
  const source = remoteScreening('https://qa.example.test', async (url, options) => {
    assert.equal(url, 'https://qa.example.test/api/v1/triage/red-alert');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers.Authorization, undefined);
    sent.push(JSON.parse(options.body));
    if (sent.length === 1) throw new Error('Connection closed');
    return {
      status: 201,
      json: async () => ({ code: '1000', message: 'OK', data: { screening_id: 7, has_anaphylaxis_risk: false } }),
    };
  });
  const { flow } = harness(guest(), source, 'remote');
  flow.start();
  flow.confirmNone();
  await flow.submitScreening();
  assert.equal(flow.getSnapshot().step, 'flags');
  assert.equal(flow.getSnapshot().receipt, 'unknown');
  await flow.submitScreening();
  assert.equal(flow.getSnapshot().step, 'login');
  assert.deepEqual(sent, Array(2).fill({
    has_breathing_difficulty: false, has_dizziness_or_chest_tightness: false,
    has_lip_tongue_or_throat_swelling: false, has_abdominal_pain_or_persistent_vomiting: false,
    application_session_id: applicationSession, questionnaire_version: 'APP_GD1_V1',
  }));
});

test('remote warning and negative continuation remain available offline', () => {
  const { flow } = harness(guest(false), () => assert.fail('No network request expected'), 'remote');
  for (const [flag] of redFlags) {
    flow.start();
    flow.selectFlag(flag);
    assert.equal(flow.getSnapshot().step, 'warning');
    flow.close();
  }
  screenNegative(flow);
  assert.equal(flow.getSnapshot().step, 'login');
});

for (const [flag] of redFlags) {
  test(`${flag} immediately stops guest flow offline`, () => {
    const { flow, set } = harness(guest(false), () => assert.fail('Local evaluation must not call the source'));
    flow.start();
    flow.selectFlag(flag);
    flow.confirmNone();
    flow.continueScreening();
    set(guest(true));
    set(guest(false));
    assert.deepEqual(flow.getSnapshot(), { step: 'warning', flags: { [flag]: true } });
  });
}

test('incomplete flags block navigation and the QA fixture; all negative works offline', async () => {
  const { flow } = harness(guest(false), () => assert.fail('No request expected'));
  flow.start();
  flow.continueScreening();
  await flow.submitScreening();
  assert.equal(flow.getSnapshot().error, incompleteFlags);
  flow.confirmNone();
  assert.deepEqual(flow.getSnapshot().flags, noFlags);
  flow.continueScreening();
  assert.deepEqual(flow.getSnapshot(), { step: 'login' });
});

test('only the guest continuation accepts a patient login, and it carries no answers or identifiers', () => {
  const { flow, set } = harness();
  flow.start();
  set(signedIn());
  assert.deepEqual(flow.getSnapshot(), { step: 'closed' });
  set(guest());
  screenNegative(flow);
  set(signedIn({ accountId: '42', role: 'bac_si' }));
  flow.start();
  assert.deepEqual(flow.getSnapshot(), { step: 'closed' });
  set(guest());
  screenNegative(flow);
  set(signedIn());
  assert.deepEqual(flow.getSnapshot(), { step: 'identity', identity: {}, duration: {}, risk: {} });
  flow.editIdentity('name', 'Bệnh nhân tổng hợp QA');
  set(signedIn({ ...patient }));
  assert.deepEqual(flow.getSnapshot(), { step: 'closed' });
});

test('prefill needs matching person identifier and uses confirmed fields', () => {
  const person = { personId: '1045', fields: { full_name: 'Hồ sơ QA', date_of_birth: null, year_of_birth: '1998', gender: 'Nam' } };
  const patientProfile = { personId: '1045', fields: { his_code: 'QA-00045', occupation: 'Khac' } };
  assert.deepEqual(prefillIdentity(undefined, patientProfile), {});
  const unrelated = prefillIdentity(person, { ...patientProfile, personId: '1041' });
  assert.equal(unrelated.his, undefined);
  assert.equal(unrelated.occupation, undefined);
  const result = prefillIdentity(person, patientProfile);
  assert.equal(result.name, 'Hồ sơ QA');
  assert.equal(result.year, '1998');
  assert.equal(result.his, 'QA-00045');
  assert.equal(result.gender, 'Nam');
});

test('red-alert repository accepts HTTP 200 on idempotent resubmit as well as 201', async () => {
  const repository = new ScreeningRepository(async () => ({
    status: 200,
    body: { code: '1000', message: 'OK', data: { ma_luot_sang_loc: 7, co_nguy_co_phan_ve: false } },
  }));
  assert.deepEqual(
    await repository.submit(noFlags, applicationSession, new AbortController().signal),
    { id: 7, flagged: false },
  );
});

test('numeric weeks must be known; six weeks belongs to B without rounding', () => {
  for (const value of [undefined, '', 'NaN', 'Infinity', '-1', '6 tuần', '1e2', '6.']) {
    assert.equal(branchFor(value), undefined);
  }
  assert.equal(branchFor('0'), 'A');
  assert.equal(branchFor('5.9999999999999999999'), 'A');
  assert.equal(branchFor(' 5,99 '), 'A');
  assert.equal(branchFor('6'), 'B');
  assert.equal(branchFor('6,01'), 'B');
});

for (const [weeks, branch] of [['5,99', 'A'], ['6', 'B']]) {
  test(`collects risk inputs on branch ${branch}, then drops inputs at handoff`, () => {
    const { flow } = harness(signedIn());
    screenNegative(flow);
    flow.editIdentity('name', 'Tên nhập QA');
    flow.continueIdentity({ name: 'Tên hồ sơ QA', year: '1998' });
    assert.deepEqual(flow.getSnapshot().identity, { name: 'Tên nhập QA', year: '1998' });
    flow.continueDuration();
    assert.equal(flow.getSnapshot().step, 'duration');
    flow.editDuration({ weeks, manifestation: 'Cả hai', lesionDuration: '1-24 giờ' });
    flow.continueDuration();
    flow.editRisk({ food: 'QA food', medicine: 'QA medicine', insect: 'QA insect', other: 'QA other', repeat: 'Không rõ' });
    flow.selectHistory('Dị ứng (ghi rõ)');
    flow.finish();
    assert.equal(flow.getSnapshot().step, 'risk');
    flow.editRisk({ historyDetail: 'QA trigger' });
    flow.toggleCondition('Không có');
    flow.toggleCondition('Hen phế quản');
    flow.toggleCondition('Viêm da cơ địa');
    assert.deepEqual(flow.getSnapshot().risk, {
      food: 'QA food', medicine: 'QA medicine', insect: 'QA insect', other: 'QA other', repeat: 'Không rõ',
      history: 'Dị ứng (ghi rõ)', historyDetail: 'QA trigger', conditions: ['Hen phế quản', 'Viêm da cơ địa'],
    });
    flow.finish();
    assert.deepEqual(flow.getSnapshot(), { step: 'handoff', branch });
    flow.close();
    assert.deepEqual(flow.getSnapshot(), { step: 'closed' });
  });
}

test('403 for the active profile removes input and prevents continuing', () => {
  const { flow, set } = harness(signedIn());
  screenNegative(flow);
  flow.editIdentity('name', 'Bệnh nhân QA');
  flow.deny({ ...patient });
  assert.equal(flow.getSnapshot().step, 'identity');
  flow.deny(patient);
  flow.continueIdentity({ name: 'QA' });
  assert.deepEqual(flow.getSnapshot(), { step: 'denied' });
  set({ ...signedIn(), route: 'settings' });
  assert.deepEqual(flow.getSnapshot(), { step: 'closed' });
});

test('QA POST maps only anonymous fields and collapses duplicate taps', async () => {
  let sent;
  let release;
  let count = 0;
  const response = new Promise((resolve) => { release = resolve; });
  const { flow, set } = harness(guest(), (body) => { count++; sent = body; return response; });
  flow.start();
  flow.confirmNone();
  assert.equal(count, 0);
  const result = flow.submitScreening();
  await flow.submitScreening();
  set(guest());
  assert.equal(count, 1);
  assert.equal(flow.getSnapshot().receipt, 'pending');
  assert.deepEqual(sent, { ...noFlags, ma_phien_ung_dung: applicationSession, phien_ban_bo_cau_hoi: 'APP_GD1_V1' });
  release(await mockScreening(undefined, immediate)(sent, new AbortController().signal));
  await result;
  assert.equal(flow.getSnapshot().receipt, 'accepted');
});

test('QA fixture on the red screen represents the trigger and leaves the local stop in place', async () => {
  const repository = new ScreeningRepository(mockScreening(undefined, immediate));
  const [flag] = redFlags[0];
  assert.deepEqual(await repository.submit({ ...noFlags, [flag]: true }, applicationSession, new AbortController().signal),
    { id: 1, flagged: true });
  const { flow } = harness();
  flow.start();
  flow.selectFlag(flag);
  await flow.submitScreening();
  assert.equal(flow.getSnapshot().step, 'warning');
  assert.equal(flow.getSnapshot().receipt, 'accepted');
});

test('the repository never passes extra input fields to the fixture', async () => {
  const mock = mockScreening(undefined, immediate);
  const repository = new ScreeningRepository((body, signal) => {
    assert.equal(Object.hasOwn(body, 'name'), false);
    return mock(body, signal);
  });
  await repository.submit({ ...noFlags, name: 'Tên tổng hợp QA' }, applicationSession, new AbortController().signal);
});

for (const [scenario, status, code] of [
  ['bad-request', 400, '2003'], ['unauthorized', 401, '3002'], ['forbidden', 403, '3106'],
  ['not-found', 404, '2006'], ['server-error', 500, '9999'],
]) {
  test(`${status}/${code} remains a public QA fixture error`, async () => {
    const { flow } = harness(guest(), mockScreening(scenario, immediate));
    flow.start();
    flow.confirmNone();
    await flow.submitScreening();
    const { step, flags, receipt } = flow.getSnapshot();
    assert.equal(step, 'flags');
    assert.deepEqual(flags, noFlags);
    assert.equal(receipt.status, status);
    assert.equal(receipt.code, code);
    flow.continueScreening();
    assert.equal(flow.getSnapshot().step, 'login');
  });
}

for (const [scenario, expected, retryable] of [
  ['offline-before', 'offline', true], ['offline-after', 'unknown', false],
  ['timeout', 'unknown', false], ['malformed', 'data', false],
]) {
  test(`${scenario} fixture leaves the local result with the expected retry behavior`, async () => {
    const mock = mockScreening(scenario, immediate);
    let attempts = 0;
    const { flow } = harness(guest(), (...args) => { attempts++; return mock(...args); });
    flow.start();
    flow.confirmNone();
    await flow.submitScreening();
    const { receipt } = flow.getSnapshot();
    assert.equal(typeof receipt === 'string' ? receipt : receipt.kind, expected);
    await flow.submitScreening();
    assert.equal(attempts, retryable ? 2 : 1);
    assert.deepEqual(flow.getSnapshot().flags, noFlags);
  });
}

test('losing network aborts a pending request and ignores its late result', async () => {
  let release;
  let signal;
  const reply = new Promise((resolve) => { release = resolve; });
  const { flow, set } = harness(guest(), (_, currentSignal) => { signal = currentSignal; return reply; });
  flow.start();
  flow.confirmNone();
  const result = flow.submitScreening();
  set(guest(false));
  assert.equal(signal.aborted, true);
  assert.equal(flow.getSnapshot().receipt, 'unknown');
  flow.close();
  release({ status: 500, body: { code: '9999' } });
  await result;
  assert.deepEqual(flow.getSnapshot(), { step: 'closed' });
});

test('F01 login, foreground and offline logout clear the F04 continuation', async () => {
  const auth = new AuthSession(new AuthRepository(new MockDataSource()), {
    load: async () => null, save: async () => {}, clear: async () => {},
  });
  const flow = new TriageFlow(auth, new ScreeningRepository(mockScreening()), () => applicationSession);
  await auth.start();
  screenNegative(flow);
  await auth.login({ phone: mockAccounts[0].phone, password: mockPassword });
  assert.equal(flow.getSnapshot().step, 'identity');
  flow.editIdentity('name', 'Bệnh nhân QA');
  auth.setOnline(false);
  await auth.foreground();
  assert.equal(flow.getSnapshot().identity.name, 'Bệnh nhân QA');
  await auth.logout();
  auth.openLink('drmayday://settings');
  assert.equal(auth.getSnapshot().phase, 'public');
  assert.deepEqual(flow.getSnapshot(), { step: 'closed' });
});

test('F01 expiry on foreground clears the F04 draft before returning to login', async () => {
  const start = Date.parse('2026-11-27T12:00:00Z');
  let elapsed = 0;
  const now = () => start + elapsed;
  const auth = new AuthSession(new AuthRepository(new MockDataSource('happy', now)), {
    load: async () => null, save: async () => {}, clear: async () => {},
  }, { now, monotonic: () => elapsed });
  const flow = new TriageFlow(auth, new ScreeningRepository(mockScreening()), () => applicationSession);
  await auth.start();
  await auth.login({ phone: mockAccounts[0].phone, password: mockPassword });
  screenNegative(flow);
  flow.editIdentity('name', 'Bệnh nhân QA');
  auth.setOnline(false);
  elapsed = 3_600_001;
  await auth.foreground();
  assert.equal(auth.getSnapshot().phase, 'public');
  assert.deepEqual(flow.getSnapshot(), { step: 'closed' });
});

test('Back restores completed screening steps and their inputs', () => {
  const { flow } = harness(signedIn());
  screenNegative(flow);
  flow.editIdentity('name', 'QA patient');
  flow.continueIdentity({});
  flow.editDuration({ weeks: '6' });
  flow.continueDuration();
  flow.editRisk({ food: 'QA answer' });
  flow.finish();
  flow.back();
  assert.equal(flow.getSnapshot().step, 'risk');
  assert.equal(flow.getSnapshot().risk.food, 'QA answer');
  flow.back();
  assert.equal(flow.getSnapshot().step, 'duration');
  assert.equal(flow.getSnapshot().duration.weeks, '6');
  flow.back();
  assert.equal(flow.getSnapshot().step, 'identity');
  assert.equal(flow.getSnapshot().identity.name, 'QA patient');
  flow.close();
  assert.equal(flow.getSnapshot().step, 'closed');
});

test('returning from intake restores the same handoff only within its original session', () => {
  const { flow, set } = harness(signedIn());
  screenNegative(flow);
  flow.continueIdentity({});
  flow.editDuration({ weeks: '6' });
  flow.continueDuration();
  flow.finish();
  const handoff = flow.getHandoffContext();
  const restore = flow.captureHandoff();
  set({ ...signedIn(), route: 'medical-records' });
  assert.equal(flow.getSnapshot().step, 'closed');
  set(signedIn());
  restore();
  assert.equal(flow.getHandoffContext(), handoff);
  flow.close();
  set(signedIn({ ...patient }));
  restore();
  assert.equal(flow.getSnapshot().step, 'closed');
});

test('red alert uses the application session for attachment and call events', async () => {
  const calls = [];
  const actions = redAlertActions('https://qa.example.test', async (url, options) => {
    calls.push([new URL(url).pathname, options.method, options.headers.Authorization]);
    const data = url.endsWith('/config') ? { default_emergency_phone: '123' }
      : url.endsWith('/red-alert') ? [] : { application_session_id: applicationSession, patient_id: 17 };
    return { status: 200, json: async () => ({ code: '1000', message: 'OK', data }) };
  }, false, { withPatientToken: send => send('qa') });
  const signal = new AbortController().signal;
  assert.equal(await actions.config(signal), '123');
  await actions.attach(applicationSession, signal);
  await actions.call(applicationSession, '123', new Date().toISOString());
  assert.deepEqual(await actions.history(signal), []);
  const path = '/api/v1/triage/red-alert';
  assert.deepEqual(calls, [[path + '/config', 'GET', undefined],
    [path + '/' + applicationSession + '/attach-patient', 'POST', 'Bearer qa'],
    [path + '/' + applicationSession + '/emergency-call', 'PUT', undefined],
    [path, 'GET', 'Bearer qa']]);
});
