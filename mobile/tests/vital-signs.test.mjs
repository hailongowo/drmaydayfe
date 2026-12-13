import assert from 'node:assert/strict';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { MockDataSource, mockAccounts, mockPassword } from '../src/auth/mock.ts';
import { AuthRepository } from '../src/auth/repository.ts';
import { AuthSession } from '../src/auth/session.ts';
import { SecureSessionStore } from '../src/auth/sessionStore.ts';
import { VitalSignsCache } from '../src/vital-signs/cache.ts';
import {
  buildAddVitalSignsBody, canAddVitalSigns, canViewVitalSigns, resolveVitalSignsSource,
  validationMessage, VitalSignsError,
} from '../src/vital-signs/contracts.ts';
import { MockVitalSignsSource } from '../src/vital-signs/mock.ts';
import { RemoteVitalSignsSource } from '../src/vital-signs/remote.ts';
import { VitalSignsRepository } from '../src/vital-signs/repository.ts';
import { VitalSignsFeature } from '../src/vital-signs/state.ts';

const testKey = '41'.repeat(32);
const startTime = 1_800_000_000_000;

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
    const timer = setTimeout(() => { unsubscribe(); reject(new Error('VitalSigns state did not settle')); }, 1500);
  });
}

function harness({
  source = new MockVitalSignsSource('happy', 0),
  mode = 'mock',
  env = 'qa',
  storage = encryptedStorage(),
  owner = { accountId: '42', role: 'bac_si' },
  personId,
} = {}) {
  const repository = new VitalSignsRepository(source);
  const cache = new VitalSignsCache(storage);
  const feature = new VitalSignsFeature(mode, env, repository, cache);
  const time = { now: startTime };
  const invalidations = [];
  const access = makeAccess(owner, time, invalidations);
  const snap = feature.getSnapshot;
  const start = async (online = true) => {
    feature.activate(access, testKey, online, personId);
    feature.open();
    await until(feature, (state) => !state.reading);
  };
  return { source, repository, cache, feature, storage, time, invalidations, access, snap, start };
}

test('F10 resolves source from auth mode with remote/mock/off override and enforces role permissions', () => {
  assert.equal(resolveVitalSignsSource('remote'), 'remote');
  assert.equal(resolveVitalSignsSource('mock'), 'mock');
  assert.equal(resolveVitalSignsSource('remote', 'mock'), 'mock');
  assert.equal(resolveVitalSignsSource('mock', 'remote'), 'remote');
  assert.equal(resolveVitalSignsSource('mock', 'off'), 'off');

  assert.equal(canViewVitalSigns('bac_si'), true);
  assert.equal(canViewVitalSigns('admin'), true);
  assert.equal(canViewVitalSigns('benh_nhan'), true);
  assert.equal(canViewVitalSigns('dieu_duong'), false);

  assert.equal(canAddVitalSigns('bac_si'), true);
  assert.equal(canAddVitalSigns('admin'), true);
  assert.equal(canAddVitalSigns('benh_nhan'), false);
  assert.equal(canAddVitalSigns('dieu_duong'), false);
});

test('F10 happy path adds measurement, preserves timestamp, isolates exams, and carries F08 fever context', async () => {
  const h = harness();
  await h.start(true);
  assert.equal(h.snap().examId, '83');
  assert.equal(h.snap().list?.items.length, 1);
  assert.equal(h.snap().list?.items[0].vitalSignId, '1');
  assert.equal(h.snap().list?.items[0].machLanPhut, 76);
  assert.equal(h.snap().list?.items[0].nhipThoLanPhut, undefined);

  await h.feature.openForExam('83', 'Phiên #83 · Lần 1', { sot: true, sotNhietDoC: 38.4 });
  assert.deepEqual(h.snap().fever, { sot: true, sotNhietDoC: 38.4 });

  const created = await h.feature.addVitalSign({
    examId: '83',
    thoiDiemDo: '2026-11-25T03:30:00Z',
    machLanPhut: '84',
    huyetApTamThu: '125',
    huyetApTamTruong: '80',
    nhipThoLanPhut: '18',
    spo2PhanTram: '99',
    coBatThuongCoQuan: true,
    batThuongCoQuanGhiRo: 'Khò khè nhẹ',
  });
  assert.ok(created);
  assert.equal(created.examId, '83');
  assert.equal(created.thoiDiemDo, '2026-11-25T03:30:00Z');
  assert.equal(created.machLanPhut, 84);
  assert.equal(created.spo2PhanTram, 99);
  assert.equal(created.batThuongCoQuanGhiRo, 'Khò khè nhẹ');

  // Reload exam 83 and verify persisted entry with timestamp
  await h.feature.loadExam('83', true);
  assert.equal(h.snap().list?.items.length, 2);
  assert.equal(h.snap().list?.items[1].thoiDiemDo, '2026-11-25T03:30:00Z');

  // Other exams must not contain the newly added measurement
  await h.feature.loadExam('81', true);
  assert.equal(h.snap().list?.items.length, 1);
  assert.equal(h.snap().list?.items[0].examId, '81');
  assert.ok(h.snap().list?.items.every((item) => item.vitalSignId !== created.vitalSignId));
});

test('F10 validates boundaries, emits 0 mutations on invalid input, accepts SpO2=100, never sends 0 for blanks, and strips ghi_ro when flag off', async () => {
  const source = new MockVitalSignsSource('happy', 0);
  const h = harness({ source });
  await h.start(true);
  assert.equal(validationMessage, 'Kiểm tra giá trị và đơn vị của lần đo.');

  const invalidCases = [
    { examId: '83', spo2PhanTram: '101' },
    { examId: '83', spo2PhanTram: '-1' },
    { examId: '83', machLanPhut: '0' },
    { examId: '83', nhipThoLanPhut: '0' },
    { examId: '83', huyetApTamThu: '120', huyetApTamTruong: '120' },
    { examId: '83', huyetApTamThu: '110', huyetApTamTruong: '125' },
    { examId: '83', coBatThuongCoQuan: true, batThuongCoQuanGhiRo: '   ' },
    { examId: '83' },
  ];

  for (const input of invalidCases) {
    const res = await h.feature.addVitalSign(input);
    assert.equal(res, undefined);
    assert.equal(h.snap().writeIssue, 'validation');
    assert.ok(h.snap().fieldErrors && Object.keys(h.snap().fieldErrors).length > 0);
  }
  assert.equal(source.getCallCounts().add, 0);

  // Boundary SpO2=100 passes; blanks are omitted (not 0); turning flag off strips ghi_ro
  const wire = buildAddVitalSignsBody({
    examId: '83',
    spo2PhanTram: '100',
    machLanPhut: '',
    nhipThoLanPhut: '',
    coBatThuongCoQuan: false,
    batThuongCoQuanGhiRo: 'Dư thừa cần xóa',
  });
  assert.deepEqual(wire, {
    exam_id: '83',
    spo2_phan_tram: 100,
    co_bat_thuong_co_quan: false,
  });
  assert.equal('mach_lan_phut' in wire, false);
  assert.equal('bat_thuong_co_quan_ghi_ro' in wire, false);

  const created = await h.feature.addVitalSign({
    examId: '83',
    spo2PhanTram: '100',
    coBatThuongCoQuan: false,
    batThuongCoQuanGhiRo: 'Dư thừa cần xóa',
  });
  assert.ok(created);
  assert.equal(created.spo2PhanTram, 100);
  assert.equal(created.machLanPhut, undefined);
  assert.equal(created.batThuongCoQuanGhiRo, undefined);
  assert.equal(source.getCallCounts().add, 1);
});

test('F10 enforces RBAC for benh_nhan (read own only, block write & foreign exam) and blocks dieu_duong including deep link', async () => {
  const source = new MockVitalSignsSource('happy', 0);
  const patient = harness({ source, owner: { accountId: '41', role: 'benh_nhan' }, personId: '41' });
  await patient.start(true);
  assert.equal(patient.snap().list?.items.length, 1);

  // Patient cannot write -> 0 add calls
  const writeAttempt = await patient.feature.addVitalSign({ examId: '83', machLanPhut: '72' });
  assert.equal(writeAttempt, undefined);
  assert.equal(patient.snap().writeIssue, 'forbidden');
  assert.equal(source.getCallCounts().add, 0);

  // Patient cannot read another patient's exam (84 belongs to patient 45)
  await patient.feature.loadExam('84', true);
  assert.equal(patient.snap().readIssue, 'forbidden');
  assert.equal(patient.snap().list, undefined);

  // Nurse (dieu_duong) blocked via AuthSession open() and deep link drmayday://vital-signs
  let stored = null;
  const authMock = new MockDataSource('happy', () => startTime);
  const vsStorage = encryptedStorage();
  const vsCache = new VitalSignsCache(vsStorage);
  const vsFeature = new VitalSignsFeature('mock', 'qa', new VitalSignsRepository(new MockVitalSignsSource('happy', 0)), vsCache);
  const sessionStore = new SecureSessionStore(
    {
      read: async () => stored,
      write: async (v) => { stored = v; },
      remove: async () => { stored = null; },
    },
    'auth-login:mock',
    async () => { await vsCache.clear(); },
  );
  const auth = new AuthSession(
    new AuthRepository(authMock),
    sessionStore,
    { now: () => startTime, monotonic: () => 0 },
    undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    {
      supports: canViewVitalSigns,
      createKey: async () => testKey,
      activate: (access, key, online) => vsFeature.activate(access, key, online),
      setOnline: (online) => vsFeature.setOnline(online),
      open: () => vsFeature.open(),
      leave: () => vsFeature.leave(),
      refresh: () => vsFeature.refresh(),
      stop: () => vsFeature.stop(),
    },
  );
  await auth.start();
  const nursePhone = mockAccounts.find((a) => a.role === 'dieu_duong').phone;
  await auth.login({ phone: nursePhone, password: mockPassword });
  assert.equal(auth.getSnapshot().phase, 'private');
  auth.open('vital-signs');
  assert.equal(auth.getSnapshot().route, 'home');
  auth.openLink('drmayday://vital-signs');
  assert.equal(auth.getSnapshot().route, 'home');
});

test('F10 prevents double-submit during slow request and drops stale callbacks on session stop', async () => {
  const slowSource = new MockVitalSignsSource('slow', 60);
  const h = harness({ source: slowSource });
  await h.start(true);

  const first = h.feature.addVitalSign({ examId: '83', machLanPhut: '78' });
  const second = h.feature.addVitalSign({ examId: '83', machLanPhut: '79' });
  const [r1, r2] = await Promise.all([first, second]);
  assert.ok(r1);
  assert.equal(r2, undefined);
  assert.equal(slowSource.getCallCounts().add, 1);
  assert.equal(h.snap().list?.items.length, 2);

  // Stop mid-flight -> stale callback must not populate state or cache
  const pending = h.feature.addVitalSign({ examId: '83', machLanPhut: '88' });
  h.feature.stop();
  const dropped = await pending;
  assert.equal(dropped, undefined);
  assert.equal(h.snap().list, undefined);
  assert.equal(h.snap().role, '');
});

test('F10 handles offline-after by locking duplicate POST and reconciling via GET', async () => {
  const source = new MockVitalSignsSource('offline-after', 0);
  const h = harness({ source });
  await h.start(true);
  assert.equal(h.snap().list?.items.length, 1);

  const failed = await h.feature.addVitalSign({
    examId: '83',
    thoiDiemDo: '2026-11-25T05:00:00Z',
    machLanPhut: '90',
  });
  assert.equal(failed, undefined);
  assert.equal(h.snap().writeIssue, 'offline-after');
  assert.ok(h.snap().unconfirmedAdd);

  // Subsequent addVitalSign is blocked until reconcileAdd runs
  const blocked = await h.feature.addVitalSign({ examId: '83', machLanPhut: '91' });
  assert.equal(blocked, undefined);
  assert.equal(h.snap().writeIssue, 'uncertain');
  assert.equal(source.getCallCounts().add, 1);

  // Reconcile via GET confirms the server-persisted measurement without a second POST
  const reconciled = await h.feature.reconcileAdd();
  assert.equal(reconciled, true);
  assert.equal(h.snap().unconfirmedAdd, undefined);
  assert.equal(source.getCallCounts().add, 1);
  assert.equal(h.snap().list?.items.length, 2);
  assert.equal(h.snap().list?.items[1].machLanPhut, 90);
});

test('F10 caches AES-256-GCM offline, isolates accounts, and wipes RAM + cache + deep links on offline logout', async () => {
  let stored = null;
  const authMock = new MockDataSource('happy', () => startTime);
  const vsStorage = encryptedStorage();
  const vsCache = new VitalSignsCache(vsStorage);
  const vsFeature = new VitalSignsFeature('mock', 'qa', new VitalSignsRepository(new MockVitalSignsSource('happy', 0)), vsCache);
  const sessionStore = new SecureSessionStore(
    {
      read: async () => stored,
      write: async (v) => { stored = v; },
      remove: async () => { stored = null; },
    },
    'auth-login:mock',
    async () => { await vsCache.clear(); },
  );
  const auth = new AuthSession(
    new AuthRepository(authMock),
    sessionStore,
    { now: () => startTime, monotonic: () => 0 },
    undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    {
      supports: canViewVitalSigns,
      createKey: async () => testKey,
      activate: (access, key, online) => vsFeature.activate(access, key, online),
      setOnline: (online) => vsFeature.setOnline(online),
      open: () => vsFeature.open(),
      leave: () => vsFeature.leave(),
      refresh: () => vsFeature.refresh(),
      stop: () => vsFeature.stop(),
    },
  );

  await auth.start();
  const doctorPhone = mockAccounts.find((a) => a.role === 'bac_si').phone;
  await auth.login({ phone: doctorPhone, password: mockPassword });
  auth.open('vital-signs');
  await until(vsFeature, (s) => !s.reading && Boolean(s.list));
  assert.ok(vsStorage.raw());
  assert.equal(vsFeature.getSnapshot().list?.items.length, 1);

  // Different account cannot decrypt cached data
  const other = await vsCache.loadExam(
    testKey,
    { accountId: '41', role: 'benh_nhan', environment: 'qa', source: 'mock' },
    '83',
    startTime,
  ).catch(() => 'denied');
  assert.equal(other, 'denied');

  // Switch offline and reopen -> still shows encrypted cached data + fetchedAt
  auth.setOnline(false);
  await vsFeature.loadExam('83', false);
  assert.equal(vsFeature.getSnapshot().cached, true);
  assert.equal(vsFeature.getSnapshot().list?.items.length, 1);
  assert.equal(vsFeature.getSnapshot().list?.fetchedAt, startTime);

  // Offline logout clears RAM and encrypted storage, and blocks deep links
  await auth.logout();
  assert.equal(auth.getSnapshot().phase, 'public');
  assert.equal(vsFeature.getSnapshot().list, undefined);
  assert.equal(vsStorage.raw(), undefined);
  auth.openLink('drmayday://vital-signs');
  assert.equal(auth.getSnapshot().phase, 'public');
});

test('F10 maps 400/401/403/404/500/malformed/empty errors cleanly without corrupting cache', async () => {
  // Empty list (200/1000, data=[])
  const emptyH = harness({ source: new MockVitalSignsSource('empty', 0) });
  await emptyH.start(true);
  assert.deepEqual(emptyH.snap().list?.items, []);
  assert.equal(emptyH.snap().readIssue, undefined);

  // 400/2003 on write
  const badReq = harness({ source: new MockVitalSignsSource('bad-request', 0) });
  await badReq.start(true);
  await badReq.feature.addVitalSign({ examId: '83', machLanPhut: '80' });
  assert.equal(badReq.snap().writeIssue, 'validation');

  // 401/3002 invalidates session
  const unauth = harness({ source: new MockVitalSignsSource('unauthorized', 0) });
  await unauth.start(true);
  assert.deepEqual(unauth.invalidations, ['expired']);

  // 404/5008 missing exam
  const missing = harness({ source: new MockVitalSignsSource('happy', 0) });
  await missing.start(true);
  await missing.feature.loadExam('999', true);
  assert.equal(missing.snap().readIssue, 'missing');
  assert.equal(missing.snap().list, undefined);

  // 500/9999 keeps cached data intact
  const storage = encryptedStorage();
  const okH = harness({ source: new MockVitalSignsSource('happy', 0), storage });
  await okH.start(true);
  assert.equal(okH.snap().list?.items.length, 1);

  const errH = harness({ source: new MockVitalSignsSource('server-error', 0), storage });
  await errH.start(true);
  await errH.feature.loadExam('83', true);
  assert.equal(errH.snap().readIssue, 'server');
  assert.equal(errH.snap().list?.items.length, 1);

  // Malformed JSON payload -> data issue, does not overwrite cache
  const malformedH = harness({ source: new MockVitalSignsSource('malformed', 0), storage });
  await malformedH.start(true);
  await malformedH.feature.loadExam('83', true);
  assert.equal(malformedH.snap().readIssue, 'data');
  assert.equal(malformedH.snap().list?.items.length, 1);
});

test('F10 RemoteVitalSignsSource calls real endpoints and never falls back to mock on 403/500', async () => {
  const requests = [];
  const fakeFetch = async (url, init) => {
    requests.push({ url, method: init?.method, headers: init?.headers, body: init?.body });
    if (init?.method === 'GET' && url.endsWith('/api/v1/vital-signs?exam_id=83')) {
      return new Response(JSON.stringify({
        code: '1000',
        message: 'Thành công',
        data: [{
          vital_sign_id: 1,
          exam_id: 83,
          heart_rate: 76,
          systolic_blood_pressure: 118,
          diastolic_blood_pressure: 76,
          respiratory_rate: 16,
          oxygen_saturation: 98.5,
          measured_at: '2026-11-25T02:00:00Z',
        }],
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (init?.method === 'POST' && url.endsWith('/api/v1/vital-signs')) {
      return new Response(JSON.stringify({
        code: '1000',
        message: 'Thêm dấu hiệu sinh tồn thành công',
        data: {
          vital_sign_id: 15,
          exam_id: 83,
          heart_rate: 82,
          systolic_blood_pressure: 120,
          diastolic_blood_pressure: 78,
          respiratory_rate: 18,
          oxygen_saturation: 99,
          measured_at: '2026-11-25T04:00:00Z',
        },
      }), { status: 201, headers: { 'content-type': 'application/json' } });
    }
    return new Response(JSON.stringify({ code: '1003', message: 'Access Denied' }), {
      status: 403, headers: { 'content-type': 'application/json' },
    });
  };

  const remote = new RemoteVitalSignsSource('https://api.example.invalid', fakeFetch, false);
  const h = harness({ source: remote, mode: 'remote', env: 'https://api.example.invalid' });
  await h.start(true);
  assert.equal(h.snap().examId, '');
  assert.deepEqual(requests, []);
  await h.feature.loadExam('83', true);
  assert.equal(h.snap().list?.items.length, 1);
  assert.equal(h.snap().list?.items[0].machLanPhut, 76);
  assert.equal(h.snap().list?.items[0].huyetApTamThu, 118);
  assert.equal(h.snap().list?.items[0].huyetApTamTruong, 76);
  assert.equal(h.snap().list?.items[0].nhipThoLanPhut, 16);
  assert.equal(h.snap().list?.items[0].spo2PhanTram, 98.5);
  assert.equal(requests[0].url, 'https://api.example.invalid/api/v1/vital-signs?exam_id=83');
  assert.equal(requests[0].headers.Authorization, 'Bearer qa-token');

  const added = await h.feature.addVitalSign({
    examId: '83',
    machLanPhut: '82',
    huyetApTamThu: '120',
    huyetApTamTruong: '78',
  });
  assert.ok(added);
  assert.equal(added.vitalSignId, '15');
  assert.equal(added.machLanPhut, 82);
  assert.equal(added.huyetApTamThu, 120);
  assert.equal(added.huyetApTamTruong, 78);
  assert.equal(added.nhipThoLanPhut, 18);
  assert.equal(added.spo2PhanTram, 99);
  assert.equal(requests[1].method, 'POST');
  assert.deepEqual(JSON.parse(requests[1].body), {
    exam_id: '83',
    mach_lan_phut: 82,
    huyet_ap_tam_thu: 120,
    huyet_ap_tam_truong: 78,
  });

  // 403/1003 from BE (role mismatch DOCTOR/PATIENT) returns forbidden directly with no mock fallback
  await h.feature.loadExam('81', true);
  assert.equal(h.snap().readIssue, 'forbidden');
  assert.equal(h.snap().list, undefined);

  // Explicit 500/1012 error also surfaces directly without fallback
  const failRemote = new RemoteVitalSignsSource('https://api.example.invalid', async () =>
    new Response(JSON.stringify({ code: '1012', message: 'Internal error' }), {
      status: 500, headers: { 'content-type': 'application/json' },
    }), false);
  const repo = new VitalSignsRepository(failRemote);
  await assert.rejects(
    () => repo.getList(
      makeAccess({ accountId: '42', role: 'bac_si' }),
      { accountId: '42', role: 'bac_si', environment: 'https://api.example.invalid', source: 'remote' },
      '83',
      new AbortController().signal,
    ),
    (err) => err instanceof VitalSignsError && err.issue === 'server' && err.code === '1012',
  );

  // Standardized error codes 1001–1012 map cleanly even on non-standard HTTP status
  const codeCases = [
    ['1001', 'validation'],
    ['1002', 'expired'],
    ['1003', 'forbidden'],
    ['1004', 'missing'],
    ['1005', 'validation'],
    ['1006', 'server'],
    ['1007', 'expired'],
    ['1008', 'expired'],
    ['1009', 'validation'],
    ['1010', 'validation'],
    ['1011', 'server'],
    ['1012', 'server'],
  ];
  for (const [code, expectedIssue] of codeCases) {
    const codeRepo = new VitalSignsRepository(new RemoteVitalSignsSource(
      'https://api.example.invalid',
      async () => new Response(JSON.stringify({ code, message: 'err' }), {
        status: 200, headers: { 'content-type': 'application/json' },
      }),
      false,
    ));
    await assert.rejects(
      () => codeRepo.getList(
        makeAccess({ accountId: '42', role: 'bac_si' }),
        { accountId: '42', role: 'bac_si', environment: 'https://api.example.invalid', source: 'remote' },
        '83',
        new AbortController().signal,
      ),
      (err) => err instanceof VitalSignsError && err.issue === expectedIssue && err.code === code,
    );
  }
});
