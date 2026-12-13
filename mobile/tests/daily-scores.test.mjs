import assert from 'node:assert/strict';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { AuthSession } from '../src/auth/session.ts';
import { MockDataSource, mockPassword } from '../src/auth/mock.ts';
import { AuthRepository } from '../src/auth/repository.ts';
import { SecureSessionStore } from '../src/auth/sessionStore.ts';
import { MockMedicalRecordsSource } from '../src/medical-records/mock.ts';
import { MockProfileSource } from '../src/profile/mock.ts';
import { ProfileRepository } from '../src/profile/repository.ts';
import { DailyScoresCache } from '../src/daily-scores/cache.ts';
import { DailyError, enabled, localDate, plusDays, retention, timeline } from '../src/daily-scores/contracts.ts';
import { MockDailyScoresSource } from '../src/daily-scores/mock.ts';
import { remoteDailyScores } from '../src/daily-scores/remote.ts';
import { DailyScoresRepository, recordVerifier } from '../src/daily-scores/repository.ts';
import { DailyScoresFeature } from '../src/daily-scores/state.ts';

const patient = { accountId: '41', role: 'benh_nhan' };
const otherPatient = { accountId: '45', role: 'benh_nhan' };
const doctor = { accountId: '42', role: 'bac_si' };
const otherDoctor = { accountId: '142', role: 'bac_si' };
const admin = { accountId: '44', role: 'admin' };
const nurse = { accountId: '43', role: 'dieu_duong' };
const extraDoctor = { id: 142, name: 'QA Doctor', phone: '0900000142', role: 'bac_si', roleId: 2 };
const secret = '15'.repeat(32);
const signal = new AbortController().signal;
const clockStart = new Date(2026, 10, 27, 23, 55).getTime();
const date = localDate(clockStart);
const noWait = async () => {};
const score = (day = date, hss = 1, iss = 2) => ({ recordId: '63', date: day, hss, iss });

function encryptedStorage() {
  let value;
  return {
    published: () => value,
    async load(key, scope) {
      if (!value) return null;
      const decipher = createDecipheriv('aes-256-gcm', Buffer.from(key, 'hex'), value.nonce);
      decipher.setAAD(Buffer.from(scope));
      decipher.setAuthTag(value.tag);
      return Buffer.concat([decipher.update(value.bytes), decipher.final()]).toString();
    },
    async save(key, scope, data) {
      const nonce = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', Buffer.from(key, 'hex'), nonce);
      cipher.setAAD(Buffer.from(scope));
      const bytes = Buffer.concat([cipher.update(data), cipher.final()]);
      value = { nonce, tag: cipher.getAuthTag(), bytes };
    },
    async clear() { value = undefined; },
  };
}

function harness({ scenario, intercept, storage = encryptedStorage(), runtime = 'one', setupProof } = {}) {
  const clock = { now: clockStart };
  const records = new MockMedicalRecordsSource('happy', 0);
  const profiles = new MockProfileSource('happy', noWait, [extraDoctor]);
  const verify = recordVerifier(new ProfileRepository(profiles), records);
  const source = new MockDailyScoresSource(setupProof ? setupProof(verify) : verify, scenario, noWait);
  const calls = [];
  const repo = new DailyScoresRepository({
    request(actor, operation, abort, scope) {
      calls.push({ operation, scope });
      const send = () => source.request(actor, operation, abort, scope);
      return intercept ? intercept(operation, send) : send();
    },
  }, verify);
  const cache = new DailyScoresCache(storage);
  const feature = new DailyScoresFeature(repo, cache, runtime);
  let invalidated;
  const access = (owner = patient) => ({
    owner, now: () => clock.now, invalidate(reason) { invalidated = reason; feature.stop(); },
    authorize() { throw new Error('Unexpected HTTP'); },
  });
  return { clock, records, source, repo, cache, feature, storage, calls, access, invalidated: () => invalidated,
    activate: (owner = patient, online = true) => feature.activate(access(owner), secret, online) };
}
const raw = (h, owner, operation) => h.source.request(h.access(owner), operation, signal);
const count = (h, kind) => h.calls.filter(({ operation }) => operation.kind === kind).length;
async function prepare(h) {
  h.activate();
  await h.feature.open();
  await h.feature.startCycle();
  await h.feature.beginToday();
  await h.feature.answer('hss', 1);
  await h.feature.answer('iss', 2);
}

test('F15 opt-in is source-specific and remote history is scoped to the selected record', async () => {
  assert.equal(enabled('mock', 'mock', '1'), true);
  assert.equal(enabled('remote', 'remote'), true);
  for (const config of [['remote', 'mock', '1'], ['mock', 'remote', '1'], ['mock', 'mock']]) {
    assert.equal(enabled(...config), false);
  }
  const calls = [];
  const remote = remoteDailyScores('https://qa.example.test', async (url, options) => {
    calls.push([url, options.method]);
    return Response.json({ code: '1000', data: [] });
  });
  const access = { authorize: (send) => send('qa-token') };
  await remote.request(access, { kind: 'history', patientId: '1041', query: {} }, signal, '63');
  assert.deepEqual(calls, [['https://qa.example.test/api/v1/uas7-scores/patient/1041?record_id=63', 'GET']]);
});

test('official UAS7 eligibility supports a MAN record before its first cycle and handles missing records', async () => {
  let response = Response.json({ code: '1000', data: {
    is_eligible: false, active_record_id: '63', scored_today: false,
  } });
  const remote = remoteDailyScores('https://qa.example.test', async () => response);
  const access = { owner: patient, authorize: send => send('qa-token') };
  const repo = new DailyScoresRepository(remote, async () => ({
    personId: '1041', activeRecordId: '63',
    records: [{ recordId: '63', patientId: '1041', trangThai: 'draft' }],
  }));
  assert.deepEqual(await repo.eligibility(access, signal),
    { eligible: true, recordId: '63', cycleId: null, day: null, scored: false, scoreId: null });
  assert.deepEqual(await repo.target(access, undefined, signal), { patientId: '1041', activeRecordId: '63' });
  response = Response.json({ code: '1005' }, { status: 409 });
  assert.equal((await repo.eligibility(access, signal)).eligible, false);
});

test('eligibility uses F03 identity, exact F07 status and unique active MAN', async () => {
  const h = harness();
  assert.deepEqual(await h.repo.eligibility(h.access(), signal),
    { eligible: true, recordId: '63', cycleId: null, day: null, scored: false, scoreId: null });
  assert.equal((await h.repo.eligibility(h.access(otherPatient), signal)).eligible, false);
  assert.deepEqual(await h.repo.history(h.access(otherPatient), '1045', {}, signal), []);
  await assert.rejects(h.repo.history(h.access(otherPatient), '1041', {}, signal), { issue: 'forbidden' });
  const multi = harness({ setupProof: (verify) => async (...args) => {
    const grant = await verify(...args);
    grant.records.push({ ...grant.records[0], recordId: '98' });
    return grant;
  } });
  await assert.rejects(multi.repo.start(multi.access(), '1041', date, signal), { issue: 'validation', code: '5004' });
});

test('doctor reads only assigned records and scoped cycle count, updated F07 assignment wins', async () => {
  const h = harness();
  assert.equal((await h.repo.detail(h.access(), '1041', '71', signal)).validDays, 2);
  assert.equal((await h.repo.detail(h.access(doctor), '1041', '71', signal, '63')).validDays, 1);
  assert.equal((await h.repo.cycles(h.access(doctor), '1041', signal, '63'))[0].validDays, 1);
  assert.deepEqual((await h.repo.history(h.access(doctor), '1041', {}, signal)).map(({ recordId }) => recordId), ['63']);
  assert.equal((await h.repo.aasFixture(h.access(doctor), '1041', signal, '63')).length, 1);
  await assert.rejects(h.repo.detail(h.access(otherDoctor), '1041', '71', signal), { issue: 'forbidden' });
  await assert.rejects(h.repo.score(h.access(doctor), score(), '71', signal), { issue: 'forbidden' });
  await assert.rejects(h.repo.target(h.access(nurse), '63', signal), { issue: 'forbidden' });
  await assert.rejects(h.repo.target(h.access(admin), '63', signal), { issue: 'forbidden' });
  assert.equal((await raw(h, admin, { kind: 'start', patientId: '1041', body: { ngay_bat_dau: date } })).status, 201);
  h.activate(doctor);
  await h.feature.open('63');
  assert.ok(h.feature.getSnapshot().confirmed);
  const accepted = await h.records.accept(h.access(otherDoctor), { ...otherDoctor, personId: '1142', source: 'mock', environment: 'qa' }, '63', signal);
  assert.equal(accepted.status, 200);
  await h.feature.refresh();
  assert.equal(h.feature.getSnapshot().issue, 'forbidden');
  assert.equal(h.feature.getSnapshot().confirmed, undefined);
  h.feature.setOnline(false);
  await h.feature.refresh();
  assert.equal(h.feature.getSnapshot().confirmed, undefined);
  assert.equal((await h.repo.target(h.access(otherDoctor), '63', signal)).patientId, '1041');
});

test('calendar, zero, missing, UAS day/weekly bounds and cycle transitions', async () => {
  const h = harness();
  const cycle = await h.repo.start(h.access(), '1041', date, signal);
  assert.equal(cycle.end, plusDays(date, 6));
  const before = await h.repo.detail(h.access(), '1041', cycle.id, signal);
  assert.deepEqual(before.logs, []);
  assert.equal(timeline(before).total, null);
  await assert.rejects(h.repo.detail(h.access(), '1041', '999', signal), { issue: 'missing', code: '5005' });
  await assert.rejects(h.repo.start(h.access(), '1041', plusDays(date, 6), signal), { code: '5006' });
  await assert.rejects(h.repo.status(h.access(), '1041', cycle.id, 'HOAN_THANH', signal), { code: '5007' });
  assert.equal((await raw(h, patient, { kind: 'score', body: { record_id: '63', hss_score: 4, iss_score: 0, date } })).body.code, '5003');
  await assert.rejects(h.repo.score(h.access(), score('2026-11-31'), cycle.id, signal), { issue: 'validation' });
  for (const value of [2.5, -1, 4, '1', undefined]) {
    await assert.rejects(h.repo.score(h.access(), score(date, value === undefined ? null : value), cycle.id, signal), { issue: 'validation' });
  }
  assert.equal(count(h, 'score'), 0);
  assert.equal((await h.repo.score(h.access(), score(date, 3, 3), cycle.id, signal)).total, 6);
  const partial = timeline(await h.repo.detail(h.access(), '1041', cycle.id, signal));
  assert.equal(partial.days[1].log, undefined);
  assert.equal(partial.total, null);
  for (let index = 1; index < 7; index++) {
    h.clock.now = clockStart + index * 86_400_000;
    await h.repo.score(h.access(), score(plusDays(date, index), 3, 3), cycle.id, signal);
  }
  assert.equal(timeline(await h.repo.detail(h.access(), '1041', cycle.id, signal)).total, 42);
  assert.equal((await h.repo.status(h.access(), '1041', cycle.id, 'HOAN_THANH', signal)).status, 'HOAN_THANH');
  await assert.rejects(h.repo.status(h.access(), '1041', cycle.id, 'HUY', signal), { code: '5007' });
  assert.equal(timeline(await h.repo.detail(h.access(), '1041', '71', signal)).days[1].log.total, 0);
});

test('seven distinct dates are required and a missed day can stay missing after closing', async () => {
  const h = harness();
  const cycle = await h.repo.start(h.access(), '1041', date, signal);
  await h.repo.score(h.access(), score(date, 0, 0), cycle.id, signal);
  h.clock.now += 7 * 86_400_000;
  await h.repo.status(h.access(), '1041', cycle.id, 'HOAN_THANH', signal);
  const week = timeline(await h.repo.detail(h.access(), '1041', cycle.id, signal));
  assert.equal(week.validDays, 1);
  assert.equal(week.total, null);
  assert.equal(week.days[0].log.total, 0);
  assert.equal(week.days[1].log, undefined);
});

test('simultaneous score writes, scoring again after cancellation and conflict reconciliation', async () => {
  const h = harness();
  await prepare(h);
  const cycle = h.feature.getSnapshot().confirmed.detail;
  const answers = await Promise.allSettled([
    h.repo.score(h.access(), score(date, 0, 0), cycle.id, signal),
    h.repo.score(h.access(), score(date, 3, 3), cycle.id, signal),
  ]);
  assert.equal(answers.filter(({ status }) => status === 'fulfilled').length, 1);
  assert.equal(answers.find(({ status }) => status === 'rejected').reason.code, '5002');
  await h.repo.status(h.access(), '1041', cycle.id, 'HUY', signal);
  const second = await h.repo.start(h.access(), '1041', date, signal);
  assert.equal((await h.repo.eligibility(h.access(), signal)).scored, false);
  await h.repo.score(h.access(), score(), second.id, signal);
  const history = await h.repo.history(h.access(), '1041', { from_date: date, to_date: date }, signal);
  assert.deepEqual(new Set(history.map((log) => log.cycleId)), new Set([cycle.id, second.id]));

  const race = harness();
  await prepare(race);
  const active = race.feature.getSnapshot().confirmed.detail;
  await race.repo.score(race.access(), score(date, 3, 3), active.id, signal);
  await race.feature.submit();
  const state = race.feature.getSnapshot();
  assert.equal(state.uncertain, false);
  assert.equal(state.draft, undefined);
  assert.equal(state.confirmed.history[0].total, 6);
  assert.match(state.message, /bản ghi hiện hành/);
});

test('a duplicate response with an empty read keeps the original draft blocked', async () => {
  const h = harness({ intercept: (operation, send) => operation.kind === 'score'
    ? { status: 409, body: { code: '5002' } } : send() });
  await prepare(h);
  await h.feature.submit();
  assert.equal(h.feature.getSnapshot().uncertain, true);
  assert.equal(h.feature.getSnapshot().draft.date, date);
  await h.feature.submit();
  assert.equal(count(h, 'score'), 1);
});

test('midnight reconnect keeps original draft date, record and cycle, then explicitly sends it', async () => {
  const h = harness();
  await prepare(h);
  const original = h.feature.getSnapshot().draft;
  h.feature.setOnline(false);
  await h.feature.refresh();
  h.clock.now += 10 * 60_000;
  h.feature.tick();
  h.feature.setOnline(true);
  await h.feature.refresh();
  assert.equal(h.feature.getSnapshot().today, plusDays(date, 1));
  assert.deepEqual(h.feature.getSnapshot().draft, original);
  assert.equal(count(h, 'score'), 0);
  await h.feature.submit();
  assert.equal(h.feature.getSnapshot().confirmed.history[0].total, 3);
  assert.deepEqual(h.calls.find(({ operation }) => operation.kind === 'score').operation.body,
    { record_id: '63', date, hss_score: 1, iss_score: 2 });
});

test('pending guard, invalid inputs and delayed double-submit', async () => {
  let release, entered;
  const waiting = new Promise((resolve) => { entered = resolve; });
  const gate = new Promise((resolve) => { release = resolve; });
  const h = harness({ intercept: async (operation, send) => {
    if (operation.kind === 'score') { entered(); await gate; }
    return send();
  } });
  await prepare(h);
  await h.feature.answer('iss', 3.5);
  await h.feature.submit();
  assert.equal(count(h, 'score'), 0);
  assert.equal(h.feature.getSnapshot().message, 'Kiểm tra điểm và ngày đã ghi.');
  await h.feature.answer('iss', 2);
  const saved = h.feature.submit();
  await waiting;
  assert.equal(h.feature.getSnapshot().writing, true);
  await h.feature.submit();
  await h.feature.refresh();
  assert.equal(count(h, 'score'), 1);
  release();
  await saved;
  assert.equal(h.feature.getSnapshot().confirmed.history[0].total, 3);
});

test('loss before send preserves draft, loss after commit is reconciled, known absent permits manual retry', async () => {
  const before = harness({ intercept: async (operation, send) => {
    if (operation.kind === 'score') throw new DailyError('offline', 'before');
    return send();
  } });
  await prepare(before);
  await before.feature.submit();
  assert.equal(before.feature.getSnapshot().draft.date, date);
  assert.equal(before.feature.getSnapshot().uncertain, false);
  assert.equal((await before.repo.history(before.access(), '1041', { from_date: date }, signal)).length, 0);
  const after = harness({ scenario: 'offline-after' });
  await prepare(after);
  await after.feature.submit();
  assert.equal(after.feature.getSnapshot().confirmed.history[0].total, 3);
  assert.equal(after.feature.getSnapshot().uncertain, false);
  assert.equal(count(after, 'score'), 1);
  const noWrite = harness({ scenario: 'uncertain-no-write' });
  await noWrite.activate();
  await noWrite.feature.open();
  await noWrite.feature.startCycle();
  assert.equal(noWrite.feature.getSnapshot().uncertain, false);
  await noWrite.feature.startCycle();
  await noWrite.feature.beginToday();
  await noWrite.feature.answer('hss', 1);
  await noWrite.feature.answer('iss', 2);
  await noWrite.feature.submit();
  assert.equal(noWrite.feature.getSnapshot().uncertain, false);
  assert.equal(noWrite.feature.getSnapshot().draft.date, date);
  await noWrite.feature.submit();
  assert.equal(noWrite.feature.getSnapshot().confirmed.history[0].date, date);
  assert.equal(count(noWrite, 'score'), 2);

  const offline = harness({ scenario: 'offline-before' });
  offline.activate();
  await offline.feature.open();
  await offline.feature.startCycle();
  assert.equal(offline.feature.getSnapshot().issue, 'offline');
  assert.equal(offline.feature.getSnapshot().uncertain, false);
  assert.ok(offline.feature.getSnapshot().confirmed.history.length);
  assert.equal(offline.feature.getSnapshot().confirmed.eligibility.cycleId, null);
});

test('pending from previous process remains uncertain if a reset mock finds nothing', async () => {
  let loseRead = false;
  const h = harness({ intercept: async (operation, send) => {
    if (operation.kind === 'score') {
      loseRead = true;
      return { status: 500, body: { code: '9999' } };
    }
    if (loseRead) return { status: 500, body: { code: '9999' } };
    return send();
  } });
  await prepare(h);
  await h.feature.submit();
  assert.equal(h.feature.getSnapshot().uncertain, true);
  h.feature.stop();
  const resumed = harness({ storage: h.storage, runtime: 'two' });
  resumed.activate(patient, false);
  await resumed.feature.open();
  assert.equal(resumed.feature.getSnapshot().uncertain, true);
  assert.equal(resumed.feature.getSnapshot().draft.date, date);
  resumed.feature.setOnline(true);
  await resumed.feature.refresh();
  assert.equal(resumed.feature.getSnapshot().uncertain, true);
  await resumed.feature.submit();
  assert.equal(count(resumed, 'score'), 0);
});

test('AAS technical fixture validates fields, clears parts, keeps owner and date', async () => {
  const h = harness();
  const body = { co_dot_sung_phu: true, record_id: '63', date, muc_kho_chiu: 3,
    han_che_hoat_dong: 3, anh_huong_ngoai_hinh: 3, do_nang_tong_the: 3 };
  await assert.rejects(h.repo.aasCreate(h.access(), { ...body, muc_kho_chiu: 7 }, signal), { code: '5012' });
  await assert.rejects(h.repo.aasCreate(h.access(), { ...body, do_nang_tong_the: undefined }, signal), { code: '5013' });
  await assert.rejects(h.repo.aasCreate(h.access(), { ...body, co_dot_sung_phu: false }, signal), { code: '5013' });
  const created = await h.repo.aasCreate(h.access(), body, signal);
  assert.equal(created.total, 12);
  await assert.rejects(h.repo.aasCreate(h.access(), body, signal), { code: '5011' });
  await assert.rejects(h.repo.aasUpdate(h.access(), '999', {}, signal), { code: '5014' });
  await assert.rejects(h.repo.aasUpdate(h.access(otherPatient), created.id, {}, signal), { issue: 'forbidden' });
  const updated = await h.repo.aasUpdate(h.access(), created.id, { co_dot_sung_phu: false, muc_kho_chiu: 3 }, signal);
  assert.deepEqual(updated.parts, [null, null, null, null]);
  assert.deepEqual([updated.date, updated.patientId, updated.total], [date, '1041', 0]);
});

test('errors preserve or evict the correct cached view, expired session invalidates', async () => {
  let injected;
  const h = harness({ intercept: (operation, send) => injected && operation.kind === 'history' ? injected : send() });
  await prepare(h);
  const previous = h.feature.getSnapshot().confirmed;
  for (const [reply, issue] of [
    [{ status: 400, body: { code: '2003' } }, 'validation'],
    [{ status: 500, body: { code: '9999' } }, 'server'],
    [{ status: 200, body: { code: '1000', data: { wrong: true } } }, 'data'],
  ]) {
    injected = reply;
    await h.feature.refresh();
    assert.equal(h.feature.getSnapshot().issue, issue);
    assert.equal(h.feature.getSnapshot().confirmed, previous);
  }
  injected = { status: 404, body: { code: '2006' } };
  await h.feature.refresh();
  assert.equal(h.feature.getSnapshot().confirmed, undefined);
  injected = { status: 401, body: { code: '3002' } };
  await h.feature.refresh();
  assert.equal(h.invalidated(), 'expired');
});

test('cold offline restores encrypted view and draft, TTL and account change isolate them', async () => {
  const h = harness();
  await prepare(h);
  assert.ok(h.storage.published());
  const resumed = harness({ storage: h.storage, runtime: 'two' });
  resumed.activate(patient, false);
  await resumed.feature.open();
  assert.equal(resumed.feature.getSnapshot().cached, true);
  assert.equal(resumed.feature.getSnapshot().draft.date, date);
  assert.equal(resumed.calls.length, 0);
  resumed.clock.now += retention;
  resumed.feature.tick();
  await resumed.feature.refresh();
  assert.equal(resumed.feature.getSnapshot().confirmed, undefined);
  resumed.activate(otherPatient, false);
  await resumed.feature.open();
  assert.equal(resumed.feature.getSnapshot().confirmed, undefined);
  assert.equal(resumed.feature.getSnapshot().draft, undefined);
});

test('offline logout clears key and data and ignores an old response or deep link', async () => {
  let release, entered, hold = false;
  const waiting = new Promise((resolve) => { entered = resolve; });
  const gate = new Promise((resolve) => { release = resolve; });
  const h = harness({ intercept: async (operation, send) => {
    const reply = await send();
    if (hold && operation.kind === 'history') { entered(); await gate; }
    return reply;
  } });
  let encoded;
  const store = new SecureSessionStore({
    read: async () => encoded, write: async (value) => { encoded = value; }, remove: async () => { encoded = undefined; },
  }, 'qa', () => h.cache.clear());
  const options = Array(13).fill(undefined);
  const auth = new AuthSession(new AuthRepository(new MockDataSource('happy', Date.now, undefined, [extraDoctor])), store,
    undefined, ...options, {
      supports: (role) => role === 'benh_nhan' || role === 'bac_si',
      createKey: async () => secret, activate: (...args) => h.feature.activate(...args),
      setOnline: (online) => h.feature.setOnline(online), open: (recordId) => h.feature.open(recordId),
      leave: () => h.feature.leave(), refresh: () => h.feature.refresh(), stop: () => h.feature.stop(),
    });
  await auth.start();
  await auth.login({ phone: '0900000041', password: mockPassword });
  assert.equal(auth.getSnapshot().phase, 'private');
  auth.openLink('drmayday://daily-scores');
  assert.equal(auth.getSnapshot().route, 'daily-scores');
  await h.feature.refresh();
  assert.ok(h.feature.getSnapshot().confirmed);
  hold = true;
  const activeRefresh = h.feature.refresh();
  await waiting;
  auth.setOnline(false);
  await auth.logout();
  release();
  await activeRefresh;
  auth.openLink('drmayday://daily-scores?recordId=63');
  auth.open('daily-scores');
  assert.equal(auth.getSnapshot().phase, 'public');
  assert.equal(h.feature.getSnapshot().confirmed, undefined);
  assert.equal(h.storage.published(), undefined);
  assert.equal(encoded, undefined);
});

test('edit today updates the same UAS7 entry without adding a duplicate', async () => {
  const h = harness();
  await prepare(h);
  await h.feature.submit();
  const before = h.feature.getSnapshot().confirmed.history;
  const original = before[0];
  await h.feature.beginToday(true);
  assert.equal(h.feature.getSnapshot().draft.scoreId, original.id);
  await h.feature.answer('iss', 3);
  await h.feature.submit();
  const rows = h.feature.getSnapshot().confirmed.history;
  assert.deepEqual(rows.map(row => row.id), before.map(row => row.id));
  assert.equal(rows[0].iss, 3);
});
