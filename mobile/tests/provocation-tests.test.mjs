import assert from 'node:assert/strict';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { test } from 'node:test';
import { AuthSession } from '../src/auth/session.ts';
import { MockDataSource, mockPassword } from '../src/auth/mock.ts';
import { AuthRepository } from '../src/auth/repository.ts';
import { SecureSessionStore } from '../src/auth/sessionStore.ts';
import { MockEncountersSource, qaDoctorEmployees } from '../src/encounters/mock.ts';
import { EncountersRepository } from '../src/encounters/repository.ts';
import { MockDiagnosesSource } from '../src/diagnoses/mock.ts';
import { DiagnosesRepository } from '../src/diagnoses/repository.ts';
import { ProvocationCache } from '../src/provocation-tests/cache.ts';
import {
  canReadCatalog, changeFlag, changeType, enabled, formFrom, measures, newRow,
  resultFreshness, resultRetention, sessionFromForm,
} from '../src/provocation-tests/contracts.ts';
import { MockProvocationSource } from '../src/provocation-tests/mock.ts';
import { diagnosisReader, examVerifier, ProvocationRepository } from '../src/provocation-tests/repository.ts';
import { remoteProvocation, unsupportedSource } from '../src/provocation-tests/remote.ts';
import { ProvocationFeature } from '../src/provocation-tests/state.ts';

const doctor = { accountId: '42', role: 'bac_si' };
const otherDoctor = { accountId: '46', role: 'bac_si' };
const admin = { accountId: '44', role: 'admin' };
const man = { examId: '82', recordId: '61' };
const emptyMan = { examId: '81', recordId: '61' };
const cap = { examId: '84', recordId: '70' };
const newType = { ten_nghiem_phap: 'Loại tổng hợp', phuong_phap_thuc_hien: 'Ghi nhận QA', thoi_gian_chuan: 0 };
const key = '34'.repeat(32);
const time = 1_800_000_000_000;
const signal = new AbortController().signal;
const row = (type, measure = '', other = '') => ({
  ...newRow(type), result: 'Am tinh', itch: '0', pain: '10', burning: '4', measure, other,
});
const body = (target) => sessionFromForm({ ...formFrom(), rows: [row(6, '1.25')] }, target.examId);
const rejected = (issue) => ({ issue });
const mutation = ({ kind }) => /^(create|update|delete)/.test(kind);

function encryptedStorage() {
  let sealed;
  return {
    sealed: () => sealed,
    async load(secret, aad) {
      if (!sealed) return null;
      const [nonce, tag, data] = sealed;
      const decipher = createDecipheriv('aes-256-gcm', Buffer.from(secret, 'hex'), nonce);
      decipher.setAAD(Buffer.from(aad));
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
    },
    async save(secret, aad, value) {
      const nonce = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', Buffer.from(secret, 'hex'), nonce);
      cipher.setAAD(Buffer.from(aad));
      const bytes = Buffer.concat([cipher.update(value), cipher.final()]);
      sealed = [nonce, cipher.getAuthTag(), bytes];
    },
    async clear() { sealed = undefined; },
  };
}

function harness({ storage = encryptedStorage(), runtime = 'runtime-one', requestDelay = 0, read, mutateReply } = {}) {
  const exams = new EncountersRepository(new MockEncountersSource('happy', 0));
  const employees = new Map([...qaDoctorEmployees, ['46', '546']]);
  const verify = examVerifier(exams, employees);
  const source = new MockProvocationSource(verify, 'happy', requestDelay);
  const cache = new ProvocationCache(storage);
  const calls = [];
  const repo = new ProvocationRepository({
    async request(scope, operation, abort) {
      calls.push(operation);
      const reply = await source.request(scope, operation, abort);
      return mutateReply?.(reply, operation) ?? reply;
    },
  });
  const clock = { now: time };
  const feature = new ProvocationFeature(repo, cache, verify, runtime, read);
  let invalidated;
  const access = (owner) => ({
    owner: { ...owner, expiresAt: time + resultRetention * 2 },
    now: () => clock.now,
    invalidate(issue) { invalidated = issue; feature.stop(); },
    authorize() { throw new Error('Unexpected remote request'); },
  });
  return {
    exams, source, repo, feature, access, cache, storage, clock, calls, invalidated: () => invalidated,
    start: (owner = doctor, online = true) => feature.activate(access(owner), key, online),
    mutations: () => calls.filter(mutation),
  };
}

test('F14 enables remote access and the unsupported adapter rejects each operation locally', async () => {
  assert.equal(enabled('mock', '1'), true);
  assert.equal(enabled('mock'), false);
  assert.equal(enabled('remote', '1'), true);
  const repo = new ProvocationRepository(unsupportedSource);
  const operations = [
    repo.listTypes(doctor, signal), repo.getType(admin, '1', signal),
    repo.mutate(admin, { kind: 'createType', body: newType }, signal),
    repo.mutate(admin, { kind: 'updateType', id: '1', body: newType }, signal),
    repo.mutate(admin, { kind: 'deleteType', id: '1' }, signal),
    repo.listSessions(doctor, man, signal), repo.getSession(doctor, man, '1', signal),
    repo.mutate(doctor, { kind: 'createSession', target: man, body: body(man) }, signal),
    repo.mutate(doctor, { kind: 'updateSession', target: man, id: '1', body: body(man) }, signal),
  ];
  for (const result of await Promise.allSettled(operations)) {
    assert.equal(result.status, 'rejected');
    assert.equal(result.reason.issue, 'unsupported');
  }
  const remoteRepo = new ProvocationRepository(remoteProvocation('https://qa.example.test', async () =>
    Response.json({ code: '1004', message: 'Resource was not found' }, { status: 404 })));
  const remoteScope = { ...doctor, authorize: (send) => send('qa-token') };
  assert.deepEqual(await remoteRepo.listSessions(remoteScope, man, signal), []);
});

test('F14 enforces operation permissions, F08 MAN pairing and account-to-employee assignment', async () => {
  const { repo, exams } = harness();
  assert.ok(canReadCatalog(doctor.role) && canReadCatalog(admin.role));
  for (const role of ['dieu_duong', 'benh_nhan', 'unknown']) {
    const scope = { accountId: '42', role };
    await assert.rejects(repo.listTypes(scope, signal), rejected('forbidden'));
    await assert.rejects(repo.getType(scope, '1', signal), rejected('forbidden'));
    await assert.rejects(repo.listSessions(scope, man, signal), rejected('forbidden'));
  }
  assert.equal((await exams.getExamDetail({ ...doctor, environment: 'qa', source: 'mock' }, '82', signal)).bacSi.maBacSi, '542');
  assert.ok(await repo.getType(doctor, '1', signal));
  for (const op of [
    { kind: 'createType', body: newType }, { kind: 'updateType', id: '1', body: newType }, { kind: 'deleteType', id: '1' },
  ]) await assert.rejects(repo.mutate(doctor, op, signal), rejected('forbidden'));
  for (const scope of [admin, otherDoctor, { ...doctor, accountId: '542' }]) {
    await assert.rejects(repo.listSessions(scope, man, signal), rejected('forbidden'));
    await assert.rejects(repo.getSession(scope, man, '1', signal), rejected('forbidden'));
    for (const op of [
      { kind: 'createSession', target: man, body: body(man) },
      { kind: 'updateSession', target: man, id: '1', body: body(man) },
    ]) await assert.rejects(repo.mutate(scope, op, signal), rejected('forbidden'));
  }
  for (const target of [cap, { ...man, recordId: '62' }]) {
    await assert.rejects(repo.listSessions(doctor, target, signal), rejected('forbidden'));
  }
  await assert.rejects(repo.listSessions(doctor, { ...man, examId: '999' }, signal), rejected('missing'));
  await assert.rejects(repo.getSession(doctor, emptyMan, '1', signal), rejected('forbidden'));
  await assert.rejects(repo.mutate(doctor, { kind: 'updateSession', target: man, id: '1', body: body(emptyMan) }, signal), rejected('validation'));
  const created = await exams.createExam({ ...doctor, environment: 'qa', source: 'mock' },
    { record_id: '61', lan_kham_thu: 3 }, signal);
  assert.deepEqual(await repo.listSessions(doctor, { examId: created.examId, recordId: '61' }, signal), []);
});

test('F14 admin catalog CRUD keeps measurement schema and protects referenced type', async () => {
  const h = harness();
  h.start(admin);
  await h.feature.open();
  assert.equal(h.feature.getSnapshot().catalog.length, 9);
  assert.equal(await h.feature.saveType(undefined, 'Loại tổng hợp', 'Ghi nhận QA', '0'), true);
  assert.equal((await h.feature.readType('10')).ten_nghiem_phap, 'Loại tổng hợp');
  assert.equal(await h.feature.saveType('10', 'Nhãn mới', '', '2.5'), true);
  assert.equal((await h.feature.readType('10')).thoi_gian_chuan, 2.5);
  assert.equal(await h.feature.deleteType('1'), false);
  assert.equal(h.feature.getSnapshot().catalogIssue, 'conflict');
  assert.equal(await h.feature.deleteType('10'), true);
  await assert.rejects(h.repo.getType(admin, '10', signal), rejected('missing'));
  assert.equal(await h.feature.saveType('1', 'Nhãn Fric mới', '', '0'), true);
  assert.equal(measures[1].field, 'fric_score');
});

test('F14 STT 49–97 round-trips all nine types and clears measurements on type or flag changes', async () => {
  const h = harness();
  h.start();
  await h.feature.open(man);
  const original = {
    ...formFrom(), histamine: true, histamineDays: '1,25', corticoid: true, corticoidDays: '0',
    rows: [row(1, '3'), row(2, '2'), row(3, '33'), row(4, '-2.5'), row(5, '2.7'),
      row(6, '1.25'), row(7, 'Dải QA'), row(8, '4'), row(9, '', 'Phương pháp QA')],
  };
  h.feature.edit(original);
  assert.equal(await h.feature.saveSession(), true);
  await h.feature.open(man);
  const { result, form } = h.feature.getSnapshot();
  assert.equal(result.thoi_gian_ngung_histamine, 1.25);
  assert.equal(result.thoi_gian_ngung_corticoid, 0);
  assert.deepEqual(result.results.map((value) => value.don_vi_do), ['diem', 'phut', 'degC', 'degC', 'phut', 'kg', 'nm', 'phut', undefined]);
  assert.equal(result.results[6].nguong_gia_tri_chu, 'Dải QA');
  assert.equal(result.results[8].can_nguyen_khac_ten, 'Phương pháp QA');
  assert.deepEqual(result.results.map((r) => [r.diem_ngua_nrs, r.diem_dau_nrs, r.diem_bong_rat_nrs]), Array(9).fill([0, 10, 4]));
  assert.deepEqual(changeType(form.rows[5], 3), newRow(3));
  assert.deepEqual(changeType(form.rows[5], 6), form.rows[5]);
  h.feature.edit(changeFlag(changeFlag(form, 'histamine', false), 'corticoid', false));
  assert.equal(await h.feature.saveSession(), true);
  await h.feature.refresh();
  assert.equal(h.feature.getSnapshot().result.thoi_gian_ngung_histamine, null);
  assert.equal(h.feature.getSnapshot().result.thoi_gian_ngung_corticoid, null);
  const toggled = changeFlag(changeFlag(h.feature.getSnapshot().form, 'histamine', true), 'corticoid', true);
  assert.equal(toggled.histamineDays, '');
  assert.equal(toggled.corticoidDays, '');
  assert.deepEqual(toggled.rows, form.rows);
});

test('F14 rejects invalid NRS, duration, unit and other-method fields before saving', async () => {
  const h = harness();
  h.start();
  await h.feature.open(man);
  for (const itch of ['11', '-1', '1.5', '', 'NaN']) {
    h.feature.edit({ ...formFrom(), rows: [{ ...row(1), itch }] });
    assert.equal(await h.feature.saveSession(), false);
    assert.equal(h.feature.getSnapshot().issue, 'validation');
  }
  for (const form of [
    { ...formFrom(), histamine: true, histamineDays: '-1' },
    { ...formFrom(), corticoid: true, corticoidDays: '-1' },
    { ...formFrom(), rows: [row(9)] },
    { ...formFrom(), rows: [row(999)] },
  ]) {
    h.feature.edit(form);
    assert.equal(await h.feature.saveSession(), false);
  }
  assert.equal(h.mutations().length, 0);
  const invalidUnit = body(man);
  invalidUnit.results[0].don_vi_do = 'phut';
  await assert.rejects(h.repo.mutate(doctor, { kind: 'updateSession', id: '1', target: man, body: invalidUnit }, signal), rejected('validation'));
  assert.equal((await h.repo.getSession(doctor, man, '1', signal)).results[0].loai_nghiem_phap, 1);
});

test('F14 reads confirmed F12 from the same repository and isolates missing/wrong/failed context', async () => {
  const source = new MockDiagnosesSource('happy', 0);
  const repo = new DiagnosesRepository(source);
  const h = harness({ read: diagnosisReader(repo) });
  h.start();
  await h.feature.open(man);
  assert.equal(h.feature.getSnapshot().diagnosis.chanDoanChinh, 'CSU');
  await repo.saveChronicDiagnosis(h.access(doctor), { ...doctor, environment: 'qa', source: 'mock' },
    { record_id: 61, chan_doan_chinh: 'CIndU', may_day_do_lanh: true }, signal);
  await h.feature.refresh();
  assert.equal(h.feature.getSnapshot().diagnosis.mayDayDoLanh, true);
  assert.equal(h.mutations().length, 0);
  for (const [read, issue] of [
    [async () => ({ recordId: '61', loaiBenhAn: 'MAN' }), undefined],
    [async () => ({ recordId: '62', loaiBenhAn: 'MAN' }), 'data'],
    [async () => ({ recordId: '61', loaiBenhAn: 'CAP' }), 'data'],
    [async () => { throw { issue: 'server' }; }, 'server'],
  ]) {
    const next = harness({ read: diagnosisReader({ loadRecordDiagnosis: read }) });
    next.start();
    await next.feature.open(man);
    assert.equal(next.feature.getSnapshot().diagnosis, undefined);
    assert.equal(next.feature.getSnapshot().diagnosisIssue, issue);
    assert.equal(next.feature.getSnapshot().verified, true);
    assert.ok(next.feature.getSnapshot().form);
  }
});

test('F14 distinguishes empty, malformed, service failures, confirmed cache and auth failures', async () => {
  const h = harness();
  h.start();
  await h.feature.open(emptyMan);
  assert.equal(h.feature.getSnapshot().result, null);
  assert.equal(h.feature.getSnapshot().issue, undefined);
  await h.feature.open(man);
  const confirmed = h.feature.getSnapshot().result;
  for (const [scenario, issue] of [['400', 'validation'], ['500', 'server'], ['malformed', 'data']]) {
    h.source.scenario = scenario;
    await h.feature.refresh();
    assert.equal(h.feature.getSnapshot().issue, issue);
    assert.deepEqual(h.feature.getSnapshot().result, confirmed);
  }
  for (const [scenario, issue] of [['403', 'forbidden'], ['404', 'missing']]) {
    h.source.scenario = scenario;
    await h.feature.refresh();
    assert.equal(h.feature.getSnapshot().issue, issue);
    assert.equal(h.feature.getSnapshot().result, undefined);
    h.feature.setOnline(false);
    await h.feature.open(man);
    assert.equal(h.feature.getSnapshot().verified, false);
    h.source.scenario = 'happy';
    h.feature.setOnline(true);
    await h.feature.refresh();
    assert.deepEqual(h.feature.getSnapshot().result, confirmed);
  }
  h.source.scenario = '401';
  await h.feature.refresh();
  assert.equal(h.invalidated(), 'expired');
  assert.equal(h.feature.getSnapshot().form, undefined);
});

test('F14 enforces session uniqueness and suppresses a second submit while a write is pending', async () => {
  const h = harness({ requestDelay: 15 });
  h.start();
  await h.feature.open(emptyMan);
  h.feature.edit({ ...formFrom(), rows: [row(1)] });
  const first = h.feature.saveSession();
  assert.equal(await h.feature.saveSession(), false);
  await h.feature.refresh();
  assert.equal(await first, true);
  assert.equal(h.mutations().length, 1);
  await assert.rejects(h.repo.mutate(doctor, { kind: 'createSession', target: emptyMan, body: body(emptyMan) }, signal), rejected('conflict'));
  const beforeUpdate = h.mutations().length;
  h.feature.edit({ ...h.feature.getSnapshot().form, rows: [row(6, '2.5')] });
  const pending = h.feature.saveSession();
  await until(() => h.mutations().length > beforeUpdate);
  h.feature.stop();
  assert.equal(await pending, false);
  assert.equal(h.feature.getSnapshot().result, undefined);
});

test('F14 offline-before allows retry and offline-after reconciles create, update and delete for both collections', async () => {
  const h = harness();
  h.start();
  await h.feature.open(emptyMan);
  h.feature.edit({ ...formFrom(), rows: [row(1)] });
  h.source.scenario = 'offline-before';
  assert.equal(await h.feature.saveSession(), false);
  assert.equal(h.feature.getSnapshot().uncertain, false);
  assert.equal(h.feature.getSnapshot().result, null);

  h.source.scenario = 'offline-after';
  for (const operation of ['createSession', 'updateSession']) {
    if (operation === 'updateSession') h.feature.edit({ ...h.feature.getSnapshot().form, rows: [row(6, '3.5')] });
    const send = () => h.feature.saveSession();
    assert.equal(await send(), false);
    assert.equal(h.feature.getSnapshot().uncertain, true);
    const writes = h.mutations().length;
    assert.equal(await send(), false);
    assert.equal(h.mutations().length, writes);
    assert.equal(await h.feature.reconcile(), true);
    assert.equal(h.feature.getSnapshot().uncertain, false);
  }
  assert.equal(h.feature.getSnapshot().result?.results[0]?.nguong_gia_tri_so, 3.5);
  h.start(admin);
  await h.feature.open();
  for (const send of [
    () => h.feature.saveType(undefined, 'Loại tổng hợp', '', '1'),
    () => h.feature.saveType('10', 'Đổi nhãn tổng hợp', '', '2'),
    () => h.feature.deleteType('10'),
  ]) {
    assert.equal(await send(), false);
    assert.equal(h.feature.getSnapshot().uncertain, true);
    assert.equal(await h.feature.reconcile(), true);
  }
  assert.equal(h.feature.getSnapshot().catalog.length, 9);
});

test('F14 cold start retains encrypted same-session cache and blocks ambiguous retry after mock reset', async () => {
  const h = harness();
  h.start();
  await h.feature.open(emptyMan);
  h.feature.edit({ ...formFrom(), rows: [row(7, 'Dữ liệu QA')] });
  h.source.scenario = 'offline-after';
  assert.equal(await h.feature.saveSession(), false);
  assert.ok(h.storage.sealed());
  assert.equal(h.storage.sealed()[2].includes(Buffer.from('Dữ liệu QA')), false);
  const cold = harness({ storage: h.storage, runtime: 'runtime-two' });
  cold.start(doctor, false);
  await cold.feature.open(emptyMan);
  assert.equal(cold.feature.getSnapshot().verified, true);
  assert.equal(cold.feature.getSnapshot().form.rows[0].measure, 'Dữ liệu QA');
  assert.equal(cold.feature.getSnapshot().uncertain, true);
  assert.equal(cold.calls.length, 0);
  assert.equal(await cold.feature.saveSession(), false);
  cold.feature.setOnline(true);
  await cold.feature.refresh();
  assert.equal(await cold.feature.reconcile(), false);
  assert.equal(cold.feature.getSnapshot().uncertain, true);
  assert.equal(cold.mutations().length, 0);

  const wrongScope = harness({ storage: h.storage });
  wrongScope.start(otherDoctor, false);
  await wrongScope.feature.open(emptyMan);
  assert.equal(wrongScope.feature.getSnapshot().form, undefined);
  const expiredProof = harness({ storage: h.storage });
  expiredProof.clock.now += resultRetention;
  expiredProof.start(doctor, false);
  await expiredProof.feature.open(emptyMan);
  assert.equal(expiredProof.feature.getSnapshot().verified, false);
  assert.equal(expiredProof.feature.getSnapshot().form, undefined);
});

test('F14 timing refreshes confirmed data and never grants offline access on an unverified opening', async () => {
  const h = harness();
  h.start(doctor, false);
  await h.feature.open(man);
  assert.equal(h.feature.getSnapshot().verified, false);
  assert.equal(h.calls.length, 0);
  h.feature.setOnline(true);
  await h.feature.refresh();
  assert.equal(h.feature.getSnapshot().verified, true);
  const previous = h.calls.length;
  h.clock.now += resultFreshness;
  h.feature.tick();
  await until(() => !h.feature.getSnapshot().loading);
  assert.ok(h.calls.length > previous);
  h.feature.setOnline(false);
  await h.feature.open({ ...man, recordId: '63' });
  assert.equal(h.feature.getSnapshot().form, undefined);
  await h.feature.open(man);
  assert.ok(h.feature.getSnapshot().form);
});

async function until(check) {
  for (let index = 0; index < 100; index++) {
    if (check()) return;
    await delay(5);
  }
  assert.fail('Expected state transition did not occur');
}

test('F14 AuthSession checks old routes, migrates the key, and clears cache at offline logout', async () => {
  const h = harness();
  let stored;
  const store = new SecureSessionStore({
    read: async () => stored, write: async (value) => { stored = value; }, remove: async () => { stored = undefined; },
  }, 'qa', () => h.cache.clear());
  const authRepository = new AuthRepository(new MockDataSource('happy', () => h.clock.now));
  const clock = { now: () => h.clock.now, monotonic: () => 0 };
  const makeAuth = (feature) => new AuthSession(authRepository, store, clock,
    ...Array(12).fill(undefined), {
      supports: canReadCatalog, createKey: async () => key,
      activate: (...args) => feature.activate(...args), open: (...args) => feature.open(...args),
      leave: () => feature.leave(), refresh: () => feature.refresh(), stop: () => feature.stop(),
      setOnline: (online) => feature.setOnline(online),
    });
  const link = 'drmayday://provocation-tests?examId=82&recordId=61';
  const previous = new AuthSession(authRepository, store, clock);
  await previous.start();
  previous.openLink(link);
  assert.equal(previous.getSnapshot().phase, 'public');
  await previous.login({ phone: '0900000042', password: mockPassword });
  assert.equal((await store.load()).provocationTestsKey, undefined);
  previous.openLink(link);
  assert.equal(previous.getSnapshot().route, 'home');

  const auth = makeAuth(h.feature);
  await auth.start();
  assert.equal((await store.load()).provocationTestsKey, key);
  auth.openLink(link);
  await until(() => Boolean(h.feature.getSnapshot().result));
  assert.equal(auth.getSnapshot().route, 'provocation-tests');
  assert.ok(h.storage.sealed());
  const cold = harness({ storage: h.storage, runtime: 'runtime-two' });
  const coldAuth = makeAuth(cold.feature);
  coldAuth.setOnline(false);
  await coldAuth.start();
  coldAuth.openLink(link);
  await until(() => Boolean(cold.feature.getSnapshot().result));
  assert.equal(cold.calls.length, 0);
  await coldAuth.logout();
  coldAuth.openLink(link);
  coldAuth.open('provocation-tests', man);
  assert.equal(coldAuth.getSnapshot().phase, 'public');
  assert.equal(h.storage.sealed(), undefined);
  assert.equal(cold.feature.getSnapshot().target, undefined);
  coldAuth.setOnline(true);
  await coldAuth.login({ phone: '0900000043', password: mockPassword });
  coldAuth.openLink(link);
  assert.equal(coldAuth.getSnapshot().route, 'home');
  await coldAuth.logout();
  await coldAuth.login({ phone: '0900000044', password: mockPassword });
  coldAuth.openLink(link);
  assert.equal(coldAuth.getSnapshot().route, 'home');
  coldAuth.openLink('drmayday://provocation-tests');
  await until(() => Boolean(cold.feature.getSnapshot().catalog));
  assert.equal(coldAuth.getSnapshot().route, 'provocation-tests');
  assert.equal(cold.feature.getSnapshot().target, undefined);
  h.clock.now = coldAuth.getSnapshot().account.expiresAt;
  coldAuth.openLink('drmayday://provocation-tests');
  await until(() => coldAuth.getSnapshot().phase === 'public');
  assert.equal(cold.feature.getSnapshot().catalog, undefined);
});
