import assert from 'node:assert/strict';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { MockDataSource, mockAccounts, mockPassword } from '../src/auth/mock.ts';
import { AuthRepository } from '../src/auth/repository.ts';
import { AuthSession } from '../src/auth/session.ts';
import { SecureSessionStore } from '../src/auth/sessionStore.ts';
import { MedicalRecordsCache } from '../src/medical-records/cache.ts';
import {
  buildCreateRecordBody, canDeleteRecord, firstRecordQuery, freshness,
  resolveMedicalRecordsSource, retention,
} from '../src/medical-records/contracts.ts';
import { MockMedicalRecordsSource } from '../src/medical-records/mock.ts';
import { RemoteMedicalRecordsSource } from '../src/medical-records/remote.ts';
import { MedicalRecordsRepository } from '../src/medical-records/repository.ts';
import { MedicalRecordsFeature } from '../src/medical-records/state.ts';

const testKey = '29'.repeat(32);
const startTime = 1_800_000_000_000;
const signal = () => new AbortController().signal;

const doctorScope = { accountId: '42', role: 'bac_si', environment: 'qa', source: 'mock' };
const adminScope = { accountId: '44', role: 'admin', environment: 'qa', source: 'mock' };
const patientScope = { accountId: '41', role: 'benh_nhan', environment: 'qa', source: 'mock', personId: '1041' };

function encryptedStorage() {
  let sealed;
  return {
    raw: () => sealed,
    async load(secret, aad) {
      if (!sealed) return null;
      const decipher = createDecipheriv('aes-256-gcm', Buffer.from(secret, 'hex'), sealed.nonce);
      decipher.setAAD(Buffer.from(aad));
      decipher.setAuthTag(sealed.tag);
      return Buffer.concat([decipher.update(sealed.data), decipher.final()]).toString();
    },
    async save(secret, aad, value) {
      const nonce = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', Buffer.from(secret, 'hex'), nonce);
      cipher.setAAD(Buffer.from(aad));
      const data = Buffer.concat([cipher.update(value), cipher.final()]);
      sealed = { nonce, data, tag: cipher.getAuthTag() };
    },
    async clear() { sealed = undefined; },
  };
}

function makeAccess(owner, time = { now: startTime }, invalidations = [], token = 'qa-token') {
  return {
    owner,
    now: () => time.now,
    invalidate: (issue) => invalidations.push(issue),
    authorize: async (send) => send(token),
  };
}

function until(feature, predicate) {
  if (predicate(feature.getSnapshot())) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const unsubscribe = feature.subscribe(() => {
      if (!predicate(feature.getSnapshot())) return;
      clearTimeout(timer);
      unsubscribe();
      resolve();
    });
    const timer = setTimeout(() => { unsubscribe(); reject(new Error('MedicalRecords state did not settle')); }, 1500);
  });
}

function harness({
  source = new MockMedicalRecordsSource('happy', 0),
  mode = 'mock',
  env = 'qa',
  storage = encryptedStorage(),
  owner = { accountId: '42', role: 'bac_si' },
  personId,
} = {}) {
  const repository = new MedicalRecordsRepository(source);
  const cache = new MedicalRecordsCache(storage);
  const feature = new MedicalRecordsFeature(mode, env, repository, cache);
  const time = { now: startTime };
  const invalidations = [];
  const access = makeAccess(owner, time, invalidations);
  const snap = feature.getSnapshot;
  const start = async (online = true) => {
    feature.activate(access, testKey, online, personId);
    feature.open();
    await until(feature, (state) => !state.reading && !state.historyReading);
  };
  return { repository, cache, feature, storage, time, invalidations, access, snap, start };
}

test('F07 resolves source from auth mode with explicit remote/mock/off override and restricts delete to admin', () => {
  assert.equal(resolveMedicalRecordsSource('remote'), 'remote');
  assert.equal(resolveMedicalRecordsSource('mock'), 'mock');
  assert.equal(resolveMedicalRecordsSource('remote', 'mock'), 'mock');
  assert.equal(resolveMedicalRecordsSource('mock', 'remote'), 'remote');
  assert.equal(resolveMedicalRecordsSource('mock', 'off'), 'off');
  assert.equal(canDeleteRecord('admin'), true);
  assert.equal(canDeleteRecord('bac_si'), false);
  assert.equal(canDeleteRecord('benh_nhan'), false);
  assert.equal(canDeleteRecord('dieu_duong'), false);
});

test('doctor completes list, filter, pagination, detail, accept, complete, update and classify in QA mock', async () => {
  const { feature, snap, start } = harness();
  await start();
  assert.ok(snap().page.rows.length >= 2);

  // Pagination with size=1 for patient 541: page 1 -> [61], page 2 -> [62], page 3 -> []
  for (const [page, ids] of [[1, ['61']], [2, ['62']], [3, []]]) {
    await feature.search({ patientId: '541', page, size: 1 });
    assert.deepEqual(snap().page.rows.map((row) => row.recordId), ids);
    assert.equal(snap().page.totalElements, 2);
    assert.equal(snap().page.totalPages, 2);
  }

  // Detail + summary + accept + update + complete
  await feature.openDetail('61');
  assert.equal(snap().detail.record.recordId, '61');
  assert.equal(snap().detail.allergyContext, undefined);
  assert.equal(snap().summary.medicalRecordId, '61');
  assert.equal(await feature.accept('61'), true);
  assert.equal(snap().detail.record.trangThai, 'in_progress');
  assert.equal(snap().detail.record.assignedDoctorId, '42');
  const updated = await feature.updateRecord('61', { chanDoanBanDauPhongKham: 'CSU cập nhật' });
  assert.equal(updated.chanDoanBanDauPhongKham, 'CSU cập nhật');
  assert.equal(await feature.complete('61', 'Uống thuốc đúng giờ'), true);
  assert.equal(snap().detail.record.trangThai, 'completed');
  assert.equal(snap().detail.record.instructions, 'Uống thuốc đúng giờ');
  // Re-completing returns 4003
  assert.equal(await feature.complete('61', 'Chốt lại'), false);
  assert.equal(snap().writeIssue, 'already-completed');

  // Doctor cannot delete (restricted to admin per 5.pdf)
  assert.equal(await feature.remove('62'), false);
  assert.equal(snap().writeIssue, 'forbidden');

  // Classify questions & submit
  await feature.loadClassifyQuestions();
  assert.equal(snap().classifyQuestions.length, 2);
  const classified = await feature.classify([{ question_id: 'Q_THOI_GIAN', option_value: 'duoi_6_tuan' }]);
  assert.equal(classified.templateId, 'QA_CAP');
});

test('validation rejects invalid type, missing patient_id, bad status and family history without emitting mutation', async () => {
  const source = new MockMedicalRecordsSource('happy', 0);
  let calls = 0;
  const origCreate = source.create.bind(source);
  source.create = (...args) => { calls++; return origCreate(...args); };
  const { feature, snap, start } = harness({ source });
  await start();

  for (const invalid of [
    { patientId: '', loaiBenhAn: 'MAN' },
    { patientId: '542', loaiBenhAn: 'OTHER' },
    { patientId: '542', loaiBenhAn: 'CAP', trangThai: 'unknown' },
    { patientId: '542', loaiBenhAn: 'CAP', tienSuGiaDinh: 'Co', tienSuGiaDinhGhiRo: '' },
    { patientId: '542', loaiBenhAn: 'CAP', tienSuGiaDinh: 'Khong', tienSuGiaDinhGhiRo: 'Thừa' },
  ]) {
    assert.throws(() => buildCreateRecordBody(invalid), { issue: 'validation' });
    assert.equal(await feature.create(invalid), undefined);
    assert.equal(snap().writeIssue, 'validation');
  }
  assert.equal(calls, 0);
});

test('enforces active record conflict (4006), child data delete conflict (4007), admin delete and concurrent accept', async () => {
  const source = new MockMedicalRecordsSource('happy', 0);
  const doctor = harness({ source, owner: { accountId: '42', role: 'bac_si' } });
  await doctor.start();

  // Create active record for 542 succeeds once, second active returns 409/4006
  const first = await doctor.feature.create({ patientId: '542', loaiBenhAn: 'CAP' });
  assert.ok(first);
  assert.equal(await doctor.feature.create({ patientId: '542', loaiBenhAn: 'MAN' }), undefined);
  assert.equal(doctor.snap().writeIssue, 'active-conflict');

  // Admin delete: record 61 has children -> 409/4007; record 62 has no children -> succeeds
  const admin = harness({ source, owner: { accountId: '44', role: 'admin' } });
  await admin.start();
  assert.equal(await admin.feature.remove('61'), false);
  assert.equal(admin.snap().writeIssue, 'child-conflict');
  assert.equal(await admin.feature.remove('62'), true);

  // Concurrent accept by two doctors: only one succeeds
  const slowSource = new MockMedicalRecordsSource('happy', 30);
  const repo = new MedicalRecordsRepository(slowSource);
  const d1 = { ...doctorScope, accountId: '42' };
  const d2 = { ...doctorScope, accountId: '49' };
  const results = await Promise.allSettled([
    repo.accept(makeAccess(d1), d1, '61', signal()),
    repo.accept(makeAccess(d2), d2, '61', signal()),
  ]);
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  const rejected = results.find((r) => r.status === 'rejected');
  assert.equal(rejected.reason.issue, 'accept-conflict');
});

test('patient uses person_id distinct from account_id, views distinct exam_id rows and is blocked from others', async () => {
  const { feature, repository, access, snap, start } = harness({
    owner: { accountId: '41', role: 'benh_nhan' },
    personId: '1041',
  });
  await start();
  assert.equal(snap().view, 'history');
  assert.equal(snap().historyPatientId, '1041');
  await feature.loadClassifyQuestions();
  assert.equal(snap().view, 'classify');
  feature.closeClassify();
  assert.equal(snap().view, 'history');
  assert.deepEqual(snap().history.items.map((item) => item.examId), ['85', '84']);
  feature.selectExam('84');
  assert.equal(snap().selectedExam.examId, '84');
  feature.selectExam('85');
  assert.equal(snap().selectedExam.examId, '85');

  // Patient can open own record 63, blocked on another patient's record 61 (403/3106)
  await feature.openDetail('63');
  assert.equal(snap().detail.record.recordId, '63');
  await feature.openDetail('61');
  assert.equal(snap().detail, undefined);
  assert.equal(snap().detailIssue, 'forbidden');
  await assert.rejects(repository.list(access, patientScope, firstRecordQuery, signal()), { issue: 'forbidden' });
  await assert.rejects(repository.history(access, patientScope, '541', signal()), { issue: 'forbidden' });
});

test('double-submit on slow mutation sends only once and offline-after reconciles without duplicate POST', async () => {
  const slow = new MockMedicalRecordsSource('happy', 30);
  let writes = 0;
  const orig = slow.create.bind(slow);
  slow.create = (...args) => { writes++; return orig(...args); };
  const h1 = harness({ source: slow });
  await h1.start();
  const [r1, r2] = await Promise.all([
    h1.feature.create({ patientId: '542', loaiBenhAn: 'CAP' }),
    h1.feature.create({ patientId: '542', loaiBenhAn: 'CAP' }),
  ]);
  assert.ok(r1);
  assert.equal(r2, undefined);
  assert.equal(writes, 1);

  // offline-after: server created record, client lost reply -> reconcile finds it without repeating POST
  const lossSource = new MockMedicalRecordsSource('offline-after', 0);
  let lossWrites = 0;
  const origLoss = lossSource.create.bind(lossSource);
  lossSource.create = (...args) => { lossWrites++; return origLoss(...args); };
  const h2 = harness({ source: lossSource });
  await h2.start();
  assert.equal(await h2.feature.create({ patientId: '542', loaiBenhAn: 'MAN' }), undefined);
  assert.equal(h2.snap().unconfirmedCreate, true);
  assert.equal(h2.snap().writeIssue, 'uncertain');
  // Second create blocked while unconfirmed
  assert.equal(await h2.feature.create({ patientId: '542', loaiBenhAn: 'MAN' }), undefined);
  const reconciled = await h2.feature.reconcileCreate();
  assert.ok(reconciled);
  assert.equal(reconciled.patientId, '542');
  assert.equal(h2.snap().unconfirmedCreate, false);
  assert.equal(lossWrites, 1);
});

test('maps HTTP errors and malformed payloads, invalidates expired session once and avoids poisoning cache', async () => {
  for (const [scenario, issue] of [
    ['bad-request', 'validation'],
    ['unauthorized', 'expired'],
    ['forbidden', 'forbidden'],
    ['not-found', 'missing'],
    ['server-error', 'server'],
    ['malformed', 'data'],
  ]) {
    const h = harness({ source: new MockMedicalRecordsSource(scenario, 0) });
    await h.start();
    if (issue === 'expired') assert.deepEqual(h.invalidations, ['expired']);
    else assert.equal(h.snap().issue, issue);
    assert.equal(h.storage.raw(), undefined);
  }
  const empty = harness({ source: new MockMedicalRecordsSource('empty', 0) });
  await empty.start();
  assert.deepEqual(empty.snap().page.rows, []);
  assert.equal(empty.snap().page.totalElements, 0);
});

test('AES-256-GCM cache isolates account/role/source, supports offline read, enforces TTL and blocks offline mutations', async () => {
  const { feature, cache, storage, time, snap, start } = harness();
  await start();
  await feature.openDetail('61');
  await feature.loadHistory('541');
  assert.doesNotMatch(storage.raw().data.toString(), /Nguyễn An|Mày đay/);

  for (const changed of [{ accountId: '99' }, { role: 'admin' }, { source: 'remote' }, { environment: 'prod' }]) {
    await assert.rejects(cache.loadDetail(testKey, { ...doctorScope, ...changed }, '61', time.now));
  }

  // Offline restore reads cached list, detail and history, and blocks write/delete/complete
  const restored = harness({ storage });
  await restored.start(false);
  assert.equal(restored.snap().cached, true);
  assert.ok(restored.snap().page.rows.length >= 2);
  await restored.feature.openDetail('61');
  assert.equal(restored.snap().detail.record.recordId, '61');
  assert.equal(await restored.feature.complete('61', 'Dặn dò'), false);
  assert.equal(restored.snap().writeIssue, 'offline');
  assert.equal(await restored.feature.create({ patientId: '542', loaiBenhAn: 'CAP' }), undefined);
  assert.equal(restored.snap().writeIssue, 'offline');

  // Freshness & retention expiration
  time.now += freshness;
  await feature.refresh();
  time.now += retention;
  feature.tick();
  assert.equal(snap().history, undefined);
  assert.equal(await cache.loadDetail(testKey, doctorScope, '61', time.now), undefined);
});

test('RemoteMedicalRecordsSource maps record and workflow endpoints and propagates backend errors without mock fallback', async () => {
  const requests = [];
  const fakeFetch = async (url, options) => {
    requests.push({ url, method: options.method, body: options.body ? JSON.parse(options.body) : undefined, auth: options.headers.Authorization });
    if (options.method === 'POST' && url.endsWith('/api/v1/medical-records')) {
      return { status: 201, json: async () => ({ code: '1001', message: 'Tạo thành công', data: { record_id: 70, patient_id: 52, loai_benh_an: 'MAN', trang_thai: 'draft', ho_ten: 'Nguyễn An (QA)' } }) };
    }
    if (options.method === 'GET' && url.includes('/api/v1/medical-records?')) {
      return { status: 200, json: async () => ({ code: '1000', message: 'Thành công', data: { content: [{ record_id: 70, patient_id: 52, loai_benh_an: 'MAN', trang_thai: 'draft', ho_ten: 'Nguyễn An (QA)' }], number: 0, totalElements: 1, totalPages: 1 } }) };
    }
    if (options.method === 'GET' && url.endsWith('/api/v1/medical-records/70')) {
      return { status: 200, json: async () => ({ code: '1000', message: 'Thành công', data: { record: { record_id: 70, patient_id: 52, loai_benh_an: 'MAN', trang_thai: 'draft' } } }) };
    }
    if (options.method === 'PUT' && url.endsWith('/api/v1/medical-records/70')) {
      return { status: 200, json: async () => ({ code: '1000', message: 'Thành công', data: { record_id: 70, patient_id: 52, loai_benh_an: 'MAN', trang_thai: 'in_progress' } }) };
    }
    if (options.method === 'DELETE' && url.endsWith('/api/v1/medical-records/70')) {
      return { status: 200, json: async () => ({ code: '1000', message: 'Thành công' }) };
    }
    if (options.method === 'GET' && url.endsWith('/api/v1/medical-records/by-patient/52/history')) {
      return { status: 200, json: async () => ({ code: '1000', message: 'Thành công', data: [{ record_id: 70, loai_benh_an: 'MAN', exam_id: 90, lan_kham_thu: 1, ngay_kham: '2026-11-25', ma_bac_si: 1, loai_phien_kham: 'Tai kham' }] }) };
    }
    return { status: 500, json: async () => ({ code: '9999', message: 'Lỗi' }) };
  };

  const remote = new RemoteMedicalRecordsSource('http://127.0.0.1:18080', fakeFetch, true);
  const repo = new MedicalRecordsRepository(remote);
  const remoteAdmin = { ...adminScope, source: 'remote', environment: 'http://127.0.0.1:18080' };
  const access = makeAccess(remoteAdmin, { now: startTime }, [], 'jwt-remote');

  const created = await repo.create(access, remoteAdmin, { patientId: '52', loaiBenhAn: 'MAN' }, signal());
  assert.equal(created.recordId, '70');
  assert.equal(requests[0].body.patient_id, 52);
  assert.equal(requests[0].auth, 'Bearer jwt-remote');

  const listed = await repo.list(access, remoteAdmin, { patientId: '52', page: 1, size: 20 }, signal());
  assert.equal(listed.page, 1);
  assert.equal(listed.rows[0].recordId, '70');

  const detail = await repo.getDetail(access, remoteAdmin, '70', signal());
  assert.equal(detail.record.recordId, '70');
  assert.equal(detail.allergyContext, undefined);

  const updated = await repo.update(access, remoteAdmin, '70', { trangThai: 'in_progress' }, signal());
  assert.equal(updated.trangThai, 'in_progress');

  const history = await repo.history(access, remoteAdmin, '52', signal());
  assert.equal(history[0].examId, '90');

  await repo.remove(access, remoteAdmin, '70', signal());
  assert.equal(requests.at(-1).method, 'DELETE');

  // Backend failures reach the caller without mock fallback.
  await assert.rejects(repo.classifyQuestions(access, remoteAdmin, signal()), { issue: 'server' });
  await assert.rejects(repo.classify(access, remoteAdmin, [{ question_id: 'Q', option_value: '1' }], signal()), { issue: 'server' });
  await assert.rejects(repo.summary(access, remoteAdmin, '70', signal()), { issue: 'server' });
  await assert.rejects(repo.accept(access, { ...doctorScope, source: 'remote' }, '70', signal()), { issue: 'server' });
  await assert.rejects(repo.complete(access, remoteAdmin, '70', 'Dặn dò', signal()), { issue: 'server' });
  assert.deepEqual(requests.slice(-5).map(({ url, method }) => [new URL(url).pathname, method]), [
    ['/api/v1/medical-records/classify-questions', 'GET'],
    ['/api/v1/medical-records/classify', 'POST'],
    ['/api/v1/medical-records/70/summary', 'GET'],
    ['/api/v1/medical-records/70/accept', 'POST'],
    ['/api/v1/medical-records/70/completion', 'PUT'],
  ]);
});

test('Auth guards F07 route and deep link by role, supports F06 handoff and clears F07 cache/RAM on offline logout', async () => {
  const { feature, cache, storage, snap } = harness();
  let stored = null;
  const store = new SecureSessionStore({
    read: async () => stored,
    write: async (raw) => { stored = raw; },
    remove: async () => { stored = null; },
  }, 'auth-login:mock', () => cache.clear());
  const authRepo = new AuthRepository(new MockDataSource());
  const lifecycle = {
    supports: (role) => role === 'bac_si' || role === 'admin' || role === 'benh_nhan',
    createKey: async () => testKey,
    activate: (access, key, online) => feature.activate(access, key, online),
    setOnline: (online) => feature.setOnline(online),
    open: () => feature.open(),
    leave: () => feature.leave(),
    refresh: () => feature.refresh(),
    stop: () => feature.stop(),
  };
  const makeShell = () => new AuthSession(authRepo, store, undefined, undefined, undefined, undefined, lifecycle);
  const login = (session, role) => session.login({
    phone: mockAccounts.find((account) => account.role === role).phone,
    password: mockPassword,
  });

  const auth = makeShell();
  await auth.start();
  // dieu_duong blocked from F07 route and deep link
  await login(auth, 'dieu_duong');
  auth.open('medical-records');
  auth.openLink('drmayday://medical-records');
  assert.equal(auth.getSnapshot().route, 'home');
  assert.equal((await store.load()).medicalRecordsKey, undefined);
  await auth.logout();

  // bac_si enters via deep link and F06 handoff
  await login(auth, 'bac_si');
  auth.openLink('drmayday://medical-records');
  assert.equal(auth.getSnapshot().route, 'medical-records');
  await until(feature, (state) => state.page && !state.reading);
  feature.openForPatient('541', 'Nguyễn An (QA)');
  await until(feature, (state) => state.page && !state.reading);
  assert.equal(snap().query.patientId, '541');
  assert.equal((await store.load()).medicalRecordsKey, testKey);
  assert.ok(storage.raw());

  // Offline logout wipes both encrypted cache and RAM state and drops deep link
  auth.setOnline(false);
  await auth.logout();
  auth.openLink('drmayday://medical-records');
  assert.equal(auth.getSnapshot().phase, 'public');
  assert.equal(snap().page, undefined);
  assert.equal(snap().detail, undefined);
  assert.equal(storage.raw(), undefined);
  assert.equal(stored, null);
});
