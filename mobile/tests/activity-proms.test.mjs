import assert from 'node:assert/strict';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { ActivityCache } from '../src/activity-proms/cache.ts';
import { ActivityError } from '../src/activity-proms/contracts.ts';
import { MockActivitySource } from '../src/activity-proms/mock.ts';
import { remoteActivity } from '../src/activity-proms/remote.ts';
import { ActivityRepository, verifyActivityScope } from '../src/activity-proms/repository.ts';
import { ActivityFeature } from '../src/activity-proms/state.ts';
import { summarize } from '../src/activity-proms/summary.ts';
import { AuthSession } from '../src/auth/session.ts';
import { MockDataSource, mockPassword } from '../src/auth/mock.ts';
import { AuthRepository } from '../src/auth/repository.ts';
import { SecureSessionStore } from '../src/auth/sessionStore.ts';
import { localDate, plusDays, retention } from '../src/daily-scores/contracts.ts';
import { MockDailyScoresSource } from '../src/daily-scores/mock.ts';
import { DailyScoresRepository, recordVerifier } from '../src/daily-scores/repository.ts';
import { MockEncountersSource } from '../src/encounters/mock.ts';
import { EncountersRepository } from '../src/encounters/repository.ts';
import { MockMedicalRecordsSource } from '../src/medical-records/mock.ts';
import { MockProfileSource } from '../src/profile/mock.ts';
import { ProfileRepository } from '../src/profile/repository.ts';

const patient = { accountId: '41', role: 'benh_nhan' };
const doctor = { accountId: '42', role: 'bac_si' };
const admin = { accountId: '44', role: 'admin' };
const otherPatient = { accountId: '45', role: 'benh_nhan' };
const otherDoctor = { accountId: '142', role: 'bac_si' };
const nurse = { accountId: '43', role: 'dieu_duong' };
const first = { examId: '901', recordId: '63' };
const second = { examId: '902', recordId: '63' };
const time = new Date(2026, 10, 27, 12).getTime();
const date = localDate(time);
const secret = '16'.repeat(32);
const signal = new AbortController().signal;
const instant = async () => {};

function encryptedStorage() {
  let value;
  return {
    get value() { return value; },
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

function harness({ scenario, intercept, storage = encryptedStorage(), runtime = 'one', qa = true } = {}) {
  const clock = { now: time };
  const encounters = new EncountersRepository(new MockEncountersSource('happy', 0, qa ? date : undefined));
  const records = new MockMedicalRecordsSource('happy', 0, qa ? date : undefined);
  const profile = new ProfileRepository(new MockProfileSource('happy', instant,
    [{ id: 142, name: 'Bác sĩ QA 2', phone: '0900000142', role: 'bac_si', roleId: 2 }]));
  const verifyDaily = recordVerifier(profile, records);
  const daily = new DailyScoresRepository(new MockDailyScoresSource(verifyDaily, 'happy', instant, qa ? date : undefined), verifyDaily);
  const verify = verifyActivityScope(encounters, records, profile);
  const source = new MockActivitySource(verify, scenario, instant);
  const calls = [];
  const repo = new ActivityRepository({
    request(actor, operation, abort) {
      calls.push(operation);
      const send = () => source.request(actor, operation, abort);
      return intercept ? intercept(operation, send, abort) : send();
    },
  }, verify, encounters, daily);
  const cache = new ActivityCache(storage);
  const feature = new ActivityFeature(repo, cache, runtime);
  let invalidated;
  const access = (owner = doctor) => ({
    owner, now: () => clock.now, invalidate(reason) { invalidated = reason; feature.stop(); },
    authorize() { throw new Error('Unexpected HTTP'); },
  });
  return { clock, encounters, records, daily, verify, source, calls, repo, cache, storage, feature, access,
    activate: (owner = doctor, online = true) => feature.activate(access(owner), secret, online),
    invalidated: () => invalidated };
}

test('F16 fixture is additive in F07, F08 and F15; remote requests are scoped to the exam', async () => {
  for (const qa of [false, true]) {
    const h = harness({ qa });
    const scope = { ...patient, personId: '1041', source: 'mock', environment: 'qa' };
    const history = await h.records.history(h.access(patient), scope, '1041', signal);
    const examIds = history.body.data.map(({ exam_id }) => exam_id);
    assert.deepEqual(examIds, qa ? [902, 901, 85, 84] : [85, 84]);
    const f08 = await h.encounters.listExams(scope, '61', signal);
    assert.deepEqual(f08.map(({ examId }) => examId), ['82', '81']);
    assert.deepEqual((await h.encounters.listExams(scope, '63', signal)).map(({ examId }) => examId),
      qa ? ['902', '901'] : []);
    assert.deepEqual((await h.daily.cycles(h.access(), '1041', signal, '63')).map(({ id }) => id),
      qa ? ['71', '72'] : ['71']);
  }
  const calls = [];
  const remote = remoteActivity('https://qa.example.test', async (url, options) => {
    calls.push({ url, method: options.method, body: options.body });
    return Response.json({ code: '1000', data: {} });
  });
  const access = { authorize: (send) => send('qa-token') };
  for (const [kind, path] of [['activity', 'activity-assessments'], ['proms', 'proms']]) {
    for (const put of [undefined, {}]) {
      await remote.request(access, { kind, examId: '901', put }, signal);
      const call = calls.pop();
      assert.equal(call.url, `https://qa.example.test/api/v1/${path}${put ? '' : '?phien_kham_id=901'}`);
      assert.equal(call.method, put ? 'PUT' : 'GET');
      if (put) assert.deepEqual(JSON.parse(call.body), { phien_kham_id: '901' });
    }
  }
});

test('four operations enforce MAN, exact record and current role, resolving person IDs', async () => {
  const h = harness({ scenario: 'empty' });
  for (const kind of ['activity', 'proms']) {
    const patch = kind === 'activity' ? { du_du_lieu_7_ngay: false } : { uct_diem: 16, act_diem_legacy: 9 };
    for (const owner of [otherDoctor, otherPatient, nurse]) {
      await assert.rejects(h.repo.read(h.access(owner), first, kind, signal), { issue: 'forbidden' });
      await assert.rejects(h.repo.write(h.access(owner), first, kind, patch, signal), { issue: 'forbidden' });
    }
    await assert.rejects(h.repo.write(h.access(patient), first, kind, patch, signal), { issue: 'forbidden', code: '3106' });
    await assert.rejects(h.repo.read(h.access(), { ...first, recordId: '61' }, kind, signal), { issue: 'missing', code: '5008' });
    await assert.rejects(h.repo.read(h.access(admin), { examId: '84', recordId: '70' }, kind, signal), { issue: 'missing', code: '5008' });
    const empty = await h.source.request(h.access(), { kind, examId: '901' }, signal);
    assert.equal(empty.status, 404);
    assert.equal(empty.body.code, kind === 'activity' ? '5009' : '5010');
    assert.equal(await h.repo.read(h.access(patient), first, kind, signal), null);
    const created = await h.source.request(h.access(), { kind, examId: '901', put: { ...patch, record_id: '63' } }, signal);
    assert.equal(created.status, 201);
    assert.equal(created.body.code, '1001');
    const updated = await h.source.request(h.access(admin), { kind, examId: '901', put: { ...patch, record_id: '63' } }, signal);
    assert.equal(updated.status, 200);
    assert.equal(updated.body.code, '1000');
    assert.equal(updated.body.data[kind === 'activity' ? 'assessment_id' : 'proms_id'],
      created.body.data[kind === 'activity' ? 'assessment_id' : 'proms_id']);
    if (kind === 'activity') {
      assert.equal(created.body.data.ma_nguoi_danh_gia, '1042');
      assert.equal((await h.repo.read(h.access(patient), first, kind, signal)).assessor, '1044');
      const forged = await h.source.request(h.access(), { kind, examId: '901', put: { ma_nguoi_danh_gia: '42' } }, signal);
      assert.equal(forged.status, 403);
    }
  }
});

test('PROMs patch preserves ACT-only legacy, validates all bounds before sending', async () => {
  const h = harness();
  const before = await h.repo.read(h.access(), first, 'proms', signal);
  assert.equal(before.scores.act_diem_legacy, 8);
  assert.equal(before.scores.aect_diem, null);
  for (const [kind, patch] of [
    ['proms', { uct_diem: 17 }], ['proms', { aect_diem: -1 }], ['proms', { act_diem_legacy: 17 }],
    ['proms', { dlqi_diem: 31 }], ['proms', { uct_diem: '16' }], ['proms', { aect_diem: 1.5 }],
    ['proms', { cu_q2ol_diem: -0.01 }], ['proms', { cu_q2ol_diem: 1.234 }], ['proms', { cu_q2ol_diem: 1000 }],
    ['activity', { hss7_san_phu_khong_dung_thuoc: 22 }], ['activity', { iss7_ngua_dung_thuoc_deu: -1 }],
    ['activity', { uas7_tong_dung_thuoc_khong_deu: 43 }],
  ]) {
    const count = h.calls.length;
    await assert.rejects(h.repo.write(h.access(), first, kind, patch, signal), { issue: 'validation', code: '2003' });
    assert.equal(h.calls.length, count);
  }
  const saved = await h.repo.write(h.access(), first, 'proms',
    { uct_diem: 16, dlqi_diem: 30, cu_q2ol_diem: 999.99 }, signal);
  assert.deepEqual(saved.scores, { uct_diem: 16, aect_diem: null, act_diem_legacy: 8, dlqi_diem: 30, cu_q2ol_diem: 999.99 });
  const zero = await h.repo.write(h.access(), first, 'proms', { aect_diem: 0, cu_q2ol_diem: 0 }, signal);
  assert.equal(zero.scores.aect_diem, 0);
  assert.equal(zero.scores.cu_q2ol_diem, 0);
  const activity = await h.repo.write(h.access(), first, 'activity',
    { hss7_san_phu_khong_dung_thuoc: 21, iss7_ngua_khong_dung_thuoc: 21, uas7_tong_khong_dung_thuoc: 42 }, signal);
  assert.equal(activity.scores.uas7_tong_khong_dung_thuoc, 42);
});

test('validates status/envelope and preserves confirmed data after malformed or failed refresh', async () => {
  for (const [scenario, issue, code] of [
    ['bad-request', 'validation', '2003'], ['unauthorized', 'expired', '3002'],
    ['forbidden', 'forbidden', '3106'], ['not-found', 'missing', '2006'],
    ['server-error', 'server', '9999'], ['malformed', 'data', undefined],
  ]) {
    const h = harness({ scenario });
    await assert.rejects(h.repo.read(h.access(), first, 'activity', signal), { issue, code });
  }
  let wrong;
  const h = harness({ intercept(operation, send) {
    return wrong && operation.kind === 'proms' ? send().then((reply) => {
      reply.body.data.phien_kham_id = '902';
      return reply;
    }) : send();
  } });
  h.activate();
  await h.feature.open(first);
  wrong = true;
  await h.feature.refresh(true);
  assert.equal(h.feature.getSnapshot().issues.proms, 'data');
  assert.equal(h.feature.getSnapshot().entry.results.proms.value.scores.act_diem_legacy, 8);
  const expired = harness({ scenario: 'unauthorized' });
  expired.activate();
  await expired.feature.open(first);
  assert.equal(expired.invalidated(), 'expired');
  assert.equal(expired.feature.getSnapshot().entry, undefined);
});

test('seven scoped days distinguish zero, missing, invalid and all medication categories', async () => {
  const h = harness();
  h.activate();
  await h.feature.open(first);
  const initial = h.feature.getSnapshot();
  assert.equal(initial.reference.validDays, 1);
  assert.equal(initial.reference.total, null);
  assert.equal(initial.reference.days[0].log.total, 3);
  assert.equal(initial.reference.days[1].log, undefined);
  await h.feature.selectCycle('72');
  const full = h.feature.getSnapshot().reference;
  assert.equal(full.validDays, 7);
  assert.equal(full.total, 18);
  assert.equal(full.days[0].log.total, 0);
  assert.equal(full.group[0], 'dung_thuoc_deu');
  assert.equal(h.feature.getSnapshot().entry.results.activity.value.complete, false);
  const proof = await h.verify(h.access(), first, signal);
  const detail = await h.repo.detail(h.access(), proof, '72', signal);
  for (const group of ['KHONG_DUNG_THUOC', 'DUNG_THUOC_DEU', 'DUNG_THUOC_KHONG_DEU']) {
    const logs = detail.logs.map((log) => ({ ...log, hss: 3, iss: 3, total: 6, medicine: group }));
    assert.equal(summarize({ ...detail, logs }, '63').total, 42);
    assert.equal(summarize({ ...detail, logs }, '63').group[0], group.toLowerCase());
  }
  const logs = detail.logs.slice();
  assert.equal(summarize({ ...detail, logs: logs.slice(0, 6) }, '63').total, null);
  logs[0] = { ...logs[0], status: 'KHONG_HOP_LE' };
  assert.equal(summarize({ ...detail, logs }, '63').validDays, 6);
  logs[0] = { ...logs[0], status: 'HOP_LE', medicine: null };
  assert.equal(summarize({ ...detail, logs }, '63').group, undefined);
  assert.throws(() => summarize({ ...detail, logs: [...logs, logs[0]] }, '63'), { issue: 'data' });
  assert.throws(() => summarize({ ...detail, logs: [{ ...logs[0], recordId: '61' }, ...logs.slice(1)] }, '63'), { issue: 'data' });
});

test('scope changes purge proof and pending drafts across sibling exams; older callbacks cannot populate new exam', async () => {
  let release, started;
  const delayed = new Promise((resolve) => { release = resolve; });
  const entered = new Promise((resolve) => { started = resolve; });
  let once = true;
  const h = harness({ async intercept(op, send) {
    if (once && op.examId === first.examId && op.kind === 'activity') {
      once = false;
      started();
      await delayed;
    }
    return send();
  } });
  h.activate();
  const opening = h.feature.open(first);
  await entered;
  await h.feature.open(second);
  release();
  await opening;
  assert.deepEqual(h.feature.getSnapshot().history.map(({ examId }) => examId), ['902', '901']);
  assert.equal(h.feature.getSnapshot().entry.results.activity.value.assessor, '1044');
  await h.feature.open(first);
  assert.equal(h.feature.getSnapshot().entry.results.activity.value.assessor, '1042');
  assert.equal(h.feature.getSnapshot().entry.results.proms.value.scores.aect_diem, null);
  h.feature.edit('proms', { uct_diem: '12' });

  const originalGrant = h.records.dailyScoreRecords.bind(h.records);
  h.records.dailyScoreRecords = async (...args) => (await originalGrant(...args))
    .map((entry) => entry.recordId === '63' ? { ...entry, patientId: '1045', assignedDoctorId: '142' } : entry);
  await h.feature.refresh(true);
  assert.equal(h.feature.getSnapshot().issue, 'forbidden');
  assert.equal(h.feature.getSnapshot().entry, undefined);
  h.feature.setOnline(false);
  await h.feature.open(second);
  assert.equal(h.feature.getSnapshot().entry, undefined);
});

test('offline-after confirms same exam, timestamps and assessor with one PUT; double submit is locked', async () => {
  const h = harness({ scenario: 'offline-after' });
  h.activate();
  await h.feature.open(first);
  h.feature.edit('activity', { uas7_tong_dung_thuoc_deu: '10', du_du_lieu_7_ngay: false });
  await Promise.all([h.feature.submit('activity'), h.feature.submit('activity')]);
  let s = h.feature.getSnapshot();
  assert.ok(s.entry.pending.activity);
  assert.equal(s.entry.results.activity.value.scores.uas7_tong_dung_thuoc_deu, null);
  await h.feature.refresh(true);
  s = h.feature.getSnapshot();
  assert.equal(s.entry.pending.activity, undefined);
  assert.equal(s.entry.drafts.activity, undefined);
  assert.equal(s.entry.results.activity.value.scores.uas7_tong_dung_thuoc_deu, 10);
  assert.equal(s.entry.results.activity.value.assessor, '1042');
  assert.equal(h.calls.filter((op) => op.put).length, 1);
});

test('offline-before keeps draft; uncertain no-write can retry after read-back; cold mock reset stays pending', async () => {
  for (const scenario of ['offline-before', 'uncertain-no-write']) {
    const h = harness({ scenario });
    h.activate();
    await h.feature.open(first);
    h.feature.edit('proms', { uct_diem: '16' });
    await h.feature.submit('proms');
    assert.ok(h.feature.getSnapshot().entry.drafts.proms);
    assert.equal(Boolean(h.feature.getSnapshot().entry.pending.proms), scenario !== 'offline-before');
    await h.feature.refresh(true);
    assert.equal(h.feature.getSnapshot().entry.pending.proms, undefined);
    assert.equal(h.feature.getSnapshot().entry.results.proms.value.scores.uct_diem, null);
    if (scenario === 'uncertain-no-write') {
      await h.feature.submit('proms');
      assert.equal(h.feature.getSnapshot().entry.results.proms.value.scores.uct_diem, 16);
    }
  }
  const h = harness({ scenario: 'offline-after' });
  h.activate();
  await h.feature.open(first);
  h.feature.edit('proms', { uct_diem: '16' });
  await h.feature.submit('proms');
  const restarted = harness({ storage: h.storage, runtime: 'restarted' });
  restarted.activate();
  await restarted.feature.open(first);
  assert.ok(restarted.feature.getSnapshot().entry.pending.proms);
  await restarted.feature.submit('proms');
  assert.equal(restarted.calls.some((op) => op.put), false);
});

test('patient can read own confirmed scores and history without reference, mutation or scoped draft', async () => {
  const h = harness();
  h.activate(patient);
  await h.feature.open(second);
  assert.equal(h.feature.getSnapshot().entry.results.proms.value.scores.uct_diem, 12);
  assert.equal(h.feature.getSnapshot().history.length, 2);
  assert.deepEqual(h.feature.getSnapshot().cycles, []);
  h.feature.edit('proms', { uct_diem: '16' });
  await h.feature.submit('proms');
  assert.deepEqual(h.feature.getSnapshot().entry.drafts, {});
  assert.equal(h.calls.some((op) => op.put), false);
});

test('encrypted cache is account scoped and expires; auth logout offline drops route, key and data', async () => {
  const h = harness();
  let sessionRaw = null;
  const authSource = new MockDataSource('happy', () => time);
  const auth = new AuthSession(new AuthRepository(authSource), new SecureSessionStore({
    read: async () => sessionRaw, write: async (value) => { sessionRaw = value; }, remove: async () => { sessionRaw = null; },
  }, 'qa', () => h.cache.clear()), { now: () => h.clock.now, monotonic: () => h.clock.now - time },
  undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined,
  undefined, undefined, undefined, undefined, undefined, undefined, {
    supports: (role) => role === doctor.role, createKey: async () => secret,
    activate: (...args) => h.feature.activate(...args), open: (target) => h.feature.open(target),
    stop: () => h.feature.stop(), leave: () => h.feature.leave(),
    setOnline: (online) => h.feature.setOnline(online), refresh: () => h.feature.refresh(),
  });
  await auth.start();
  await auth.login({ phone: '0900000042', password: mockPassword });
  auth.openLink('drmayday://activity-proms?examId=901&recordId=63');
  assert.equal(auth.getSnapshot().route, 'activity-proms');
  await h.feature.open(first);
  h.feature.edit('proms', { uct_diem: '15' });
  const restarted = harness({ storage: h.storage });
  restarted.activate(doctor, false);
  await h.feature.refresh(true);
  await restarted.feature.open(first);
  assert.ok(restarted.feature.getSnapshot().entry);
  assert.equal(h.storage.value.bytes.toString().includes('recordId'), false);
  restarted.activate(otherDoctor, false);
  await restarted.feature.open(first);
  assert.equal(restarted.feature.getSnapshot().entry, undefined);
  restarted.clock.now += retention;
  restarted.activate(doctor, false);
  await restarted.feature.open(first);
  assert.equal(restarted.feature.getSnapshot().entry, undefined);
  auth.setOnline(false);
  await auth.logout();
  auth.openLink('drmayday://activity-proms?examId=901&recordId=63');
  assert.equal(auth.getSnapshot().phase, 'public');
  assert.equal(sessionRaw, null);
  assert.equal(h.storage.value, undefined);
  assert.equal(h.feature.getSnapshot().target, undefined);
});

test('owner change after preflight rejects admin PUT before data reaches the new owner', async () => {
  let h;
  h = harness({ async intercept(operation, send) {
    if (operation.put) {
      const grant = h.records.dailyScoreRecords.bind(h.records);
      h.records.dailyScoreRecords = async (...args) => (await grant(...args))
        .map((entry) => entry.recordId === '63' ? { ...entry, patientId: '1045' } : entry);
    }
    return send();
  } });
  await assert.rejects(h.repo.write(h.access(admin), first, 'proms', { uct_diem: 16 }, signal), { issue: 'forbidden' });
  assert.equal(await h.repo.read(h.access(admin), first, 'proms', signal), null);
});

test('cold mock reset retains a newer confirmed result and surfaces a stale read', async () => {
  const h = harness();
  h.activate();
  await h.feature.open(first);
  h.feature.edit('proms', { dlqi_diem: '30' });
  await h.feature.submit('proms');
  const restarted = harness({ storage: h.storage, runtime: 'restarted' });
  restarted.activate();
  await restarted.feature.open(first);
  assert.equal(restarted.feature.getSnapshot().issues.proms, 'data');
  assert.equal(restarted.feature.getSnapshot().entry.results.proms.value.scores.dlqi_diem, 30);
});

test('F15 detail can fill omitted record IDs from scoped and matching history', async () => {
  const h = harness();
  const verify = async () => ({ personId: '1042', records: [{ recordId: '63', patientId: '1041', trangThai: 'in_progress' }] });
  const source = new MockDailyScoresSource(verify, 'happy', instant, date);
  const wrap = (wrong) => new DailyScoresRepository({
    async request(access, op, signal, recordId) {
      const reply = await source.request(access, op, signal, recordId);
      if (op.kind === 'detail') reply.body.data.logs.forEach((log) => { delete log.record_id; });
      if (op.kind === 'history' && wrong) reply.body.data[0].record_id = '61';
      return reply;
    },
  }, verify);
  const detail = await wrap(false).referenceDetail(h.access(), '1041', '72', '63', signal);
  assert.equal(detail.logs.length, 7);
  assert.ok(detail.logs.every((log) => log.recordId === '63'));
  await assert.rejects(wrap(true).referenceDetail(h.access(), '1041', '72', '63', signal), { issue: 'data' });
});
