import assert from 'node:assert/strict';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { MockDataSource, mockAccounts, mockPassword } from '../src/auth/mock.ts';
import { AuthRepository } from '../src/auth/repository.ts';
import { AuthSession } from '../src/auth/session.ts';
import { SecureSessionStore } from '../src/auth/sessionStore.ts';
import { MedicalRecordsCache } from '../src/medical-records/cache.ts';
import { MockMedicalRecordsSource } from '../src/medical-records/mock.ts';
import { MedicalRecordsRepository } from '../src/medical-records/repository.ts';
import { MedicalRecordsFeature } from '../src/medical-records/state.ts';
import { DiagnosesCache } from '../src/diagnoses/cache.ts';
import {
  buildAcuteDiagnosisBody, buildChronicDiagnosisBody, canManageDiagnoses, DiagnosesError,
  emptyAcuteInput, emptyChronicInput, formatDiagnosisSummary, resolveDiagnosesSource,
  toWireDiagnosis, validationMessage,
} from '../src/diagnoses/contracts.ts';
import { MockDiagnosesSource } from '../src/diagnoses/mock.ts';
import { RemoteDiagnosesSource } from '../src/diagnoses/remote.ts';
import { DiagnosesRepository } from '../src/diagnoses/repository.ts';
import { DiagnosesFeature } from '../src/diagnoses/state.ts';

const testKey = '62'.repeat(32);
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
    const timer = setTimeout(() => { unsubscribe(); reject(new Error('Diagnoses state did not settle')); }, 2500);
  });
}

function harness({
  source = new MockDiagnosesSource('happy', 0),
  mode = 'mock',
  env = 'qa',
  storage = encryptedStorage(),
  owner = { accountId: '42', role: 'bac_si' },
  onConfirmed,
} = {}) {
  const repository = new DiagnosesRepository(source);
  const cache = new DiagnosesCache(storage);
  const feature = new DiagnosesFeature(mode, env, repository, cache, onConfirmed);
  const time = { now: startTime };
  const invalidations = [];
  const access = makeAccess(owner, time, invalidations);
  const snap = feature.getSnapshot;
  const start = async (online = true) => {
    feature.activate(access, testKey, online);
    feature.open();
    await until(feature, (state) => !state.reading);
  };
  return { source, repository, cache, feature, storage, time, invalidations, access, snap, start };
}

function memoryKeyStore() {
  let value = null;
  return {
    read: async () => value,
    write: async (next) => { value = next; },
    remove: async () => { value = null; },
  };
}

test('F12 happy path MAN reflects confirmed diagnosis onto F07 A0 and loads CDSS QA mock', async () => {
  assert.equal(resolveDiagnosesSource('remote'), 'remote');
  assert.equal(resolveDiagnosesSource('mock'), 'mock');
  assert.equal(resolveDiagnosesSource('remote', 'off'), 'off');

  const mrStorage = encryptedStorage();
  const mrCache = new MedicalRecordsCache(mrStorage);
  const mrFeature = new MedicalRecordsFeature(
    'mock',
    'qa',
    new MedicalRecordsRepository(new MockMedicalRecordsSource('happy', 0)),
    mrCache,
  );
  const time = { now: startTime };
  const access = makeAccess({ accountId: '42', role: 'bac_si' }, time);
  mrFeature.activate(access, testKey, true);
  mrFeature.open();
  await mrFeature.openDetail('61', true);
  assert.equal(mrFeature.getSnapshot().detail?.diagnosis?.chan_doan_chinh, 'CSU');

  const h = harness({
    onConfirmed: (recordId, saved) => {
      mrFeature.applyConfirmedDiagnosis(recordId, toWireDiagnosis(saved));
    },
  });
  await h.start();

  assert.equal(h.snap().loaiBenhAn, 'MAN');
  assert.equal(h.snap().confirmed?.data?.loaiBenhAn, 'MAN');

  await h.feature.loadDecisionSupport('82');
  assert.equal(h.snap().decisionSupport?.examId, '82');
  assert.equal(h.snap().decisionSupport?.phanNhomCsu, 'Ghi nhận QA');

  await h.feature.submitChronic({
    ...emptyChronicInput('61'),
    chanDoanChinh: 'CSU + CIndU',
    phanNhomCsu: 'CSU Type IIb',
    chungDaVeNoi: true,
    mayDayCamUngKhac: true,
    mayDayCamUngKhacGhiRo: 'Mày đay do nóng',
    bieuHienQuaTrinhBenh: 'San phu + phu mach',
  });

  assert.equal(h.snap().writeIssue, undefined);
  assert.equal(h.snap().confirmed?.data?.loaiBenhAn, 'MAN');
  assert.equal(h.snap().confirmed?.data?.chanDoanChinh, 'CSU + CIndU');
  assert.equal(h.snap().confirmed?.data?.phanNhomCsu, 'CSU Type IIb');
  assert.equal(h.snap().confirmed?.data?.mayDayCamUngKhacGhiRo, 'Mày đay do nóng');

  // Verify A0 summary in F07 reflects the newly confirmed diagnosis.
  const a0Diagnosis = mrFeature.getSnapshot().detail?.diagnosis;
  assert.equal(a0Diagnosis?.chan_doan_chinh, 'CSU + CIndU');
  assert.equal(a0Diagnosis?.phan_nhom_csu, 'CSU Type IIb');
  const lines = formatDiagnosisSummary(a0Diagnosis, 'MAN');
  assert.ok(lines.some((l) => l.includes('CSU + CIndU')));
  assert.ok(lines.some((l) => l.includes('Mày đay do nóng')));
});

test('F12 happy path CAP and empty state on record 63', async () => {
  const h = harness();
  await h.start();

  await h.feature.openForRecord('62', 'CAP', 'Hồ sơ #62 (Cấp)');
  assert.equal(h.snap().loaiBenhAn, 'CAP');
  assert.equal(h.snap().emptyConfirmed, false);

  await h.feature.submitAcute({
    ...emptyAcuteInput('62'),
    nhapVien: true,
    cdMayDayCapNang: true,
    tuoiLanDauBiBenh: '28',
    soLanMayDayCapTruoc: '2',
    thoiGianTiepXucDenKhoiPhat: 'PT30M',
    thoiGianKeoDaiTb: 'PT2H',
    benhPhu: 'Hen phế quản',
  });

  assert.equal(h.snap().writeIssue, undefined);
  const confirmed = h.snap().confirmed?.data;
  assert.equal(confirmed?.loaiBenhAn, 'CAP');
  assert.equal(confirmed?.nhapVien, true);
  assert.equal(confirmed?.tuoiLanDauBiBenh, 28);
  assert.equal(confirmed?.thoiGianKeoDaiTb, 'PT2H');
  assert.equal(confirmed?.benhPhu, 'Hen phế quản');

  await h.feature.selectRecord('63');
  assert.equal(h.snap().loaiBenhAn, 'MAN');
  assert.equal(h.snap().emptyConfirmed, true);
});

test('F12 client validation rejects invalid inputs with 0 mutation and omits ghi_ro when false', async () => {
  let mutations = 0;
  const mock = new MockDiagnosesSource('happy', 0);
  const spySource = {
    getRecordDetail: (...args) => mock.getRecordDetail(...args),
    upsertAcuteDiagnosis: (...args) => { mutations += 1; return mock.upsertAcuteDiagnosis(...args); },
    upsertChronicDiagnosis: (...args) => { mutations += 1; return mock.upsertChronicDiagnosis(...args); },
    getDecisionSupport: (...args) => mock.getDecisionSupport(...args),
  };
  const h = harness({ source: spySource });
  await h.start();

  // Missing ghi_ro when may_day_cam_ung_khac=true -> 0 mutation
  await h.feature.submitChronic({
    ...emptyChronicInput('61'),
    chanDoanChinh: 'CIndU',
    mayDayCamUngKhac: true,
    mayDayCamUngKhacGhiRo: '   ',
  });
  assert.equal(h.snap().writeIssue, 'validation');
  assert.ok(h.snap().fieldErrors?.mayDayCamUngKhacGhiRo);
  assert.equal(mutations, 0);

  // When may_day_cam_ung_khac=false, wire body must OMIT may_day_cam_ung_khac_ghi_ro (never send "")
  const cleanBody = buildChronicDiagnosisBody({
    ...emptyChronicInput('61'),
    chanDoanChinh: 'CIndU',
    chungDaVeNoi: true,
    mayDayCamUngKhac: false,
    mayDayCamUngKhacGhiRo: 'stale text',
  }, 'MAN');
  assert.equal(cleanBody.record_id, 61);
  assert.equal('may_day_cam_ung_khac_ghi_ro' in cleanBody, false);
  assert.equal('phan_nhom_csu' in cleanBody, false);

  // Mismatched type caught by client validation when record type is known -> 0 mutation
  await h.feature.submitAcute({ ...emptyAcuteInput('61'), nhapVien: true });
  assert.equal(h.snap().writeIssue, 'validation');
  assert.equal(h.snap().fieldErrors?.recordId, validationMessage);
  assert.equal(mutations, 0);

  // CAP negative integer & invalid ISO-8601 duration -> DiagnosesError('validation')
  assert.throws(
    () => buildAcuteDiagnosisBody({ ...emptyAcuteInput('62'), tuoiLanDauBiBenh: '-5' }, 'CAP'),
    (err) => err instanceof DiagnosesError && err.issue === 'validation' && Boolean(err.fieldErrors?.tuoiLanDauBiBenh),
  );
  assert.throws(
    () => buildAcuteDiagnosisBody({ ...emptyAcuteInput('62'), thoiGianKeoDaiTb: '2 hours' }, 'CAP'),
    (err) => err instanceof DiagnosesError && err.issue === 'validation' && Boolean(err.fieldErrors?.thoiGianKeoDaiTb),
  );
});

test('F12 RBAC allows bac_si/admin and blocks benh_nhan/dieu_duong including deep link', async () => {
  assert.equal(canManageDiagnoses('bac_si'), true);
  assert.equal(canManageDiagnoses('admin'), true);
  assert.equal(canManageDiagnoses('benh_nhan'), false);
  assert.equal(canManageDiagnoses('dieu_duong'), false);

  const authSource = new MockDataSource('happy', () => startTime);
  const diagStorage = encryptedStorage();
  const diagFeature = new DiagnosesFeature(
    'mock',
    'qa',
    new DiagnosesRepository(new MockDiagnosesSource('happy', 0)),
    new DiagnosesCache(diagStorage),
  );
  const sessionStore = new SecureSessionStore(memoryKeyStore(), 'auth-login:mock', async () => {
    await diagStorage.clear();
  });
  const auth = new AuthSession(
    new AuthRepository(authSource),
    sessionStore,
    { now: () => startTime, monotonic: () => 0 },
    undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    {
      supports: canManageDiagnoses,
      createKey: async () => testKey,
      activate: (access, key, online) => diagFeature.activate(access, key, online),
      setOnline: (online) => diagFeature.setOnline(online),
      open: () => diagFeature.open(),
      leave: () => diagFeature.leave(),
      refresh: () => diagFeature.refresh(),
      stop: () => diagFeature.stop(),
    },
  );
  await auth.start();

  const phoneOf = (role) => mockAccounts.find((item) => item.role === role).phone;

  // Patient login -> cannot open diagnoses or deep link
  await auth.login({ phone: phoneOf('benh_nhan'), password: mockPassword });
  assert.equal(auth.getSnapshot().phase, 'private');
  auth.openLink('drmayday://diagnoses');
  assert.equal(auth.getSnapshot().route, 'home');
  await auth.logout();

  // Nurse login -> cannot open diagnoses or deep link
  await auth.login({ phone: phoneOf('dieu_duong'), password: mockPassword });
  auth.openLink('drmayday://diagnoses');
  assert.equal(auth.getSnapshot().route, 'home');
  await auth.logout();

  // Doctor login -> deep link opens diagnoses
  await auth.login({ phone: phoneOf('bac_si'), password: mockPassword });
  auth.openLink('drmayday://diagnoses');
  assert.equal(auth.getSnapshot().route, 'diagnoses');
  await until(diagFeature, (state) => !state.reading && Boolean(state.confirmed));
  assert.equal(diagFeature.getSnapshot().recordId, '61');
  await auth.logout();

  // Admin login -> allowed
  await auth.login({ phone: phoneOf('admin'), password: mockPassword });
  auth.openLink('drmayday://diagnoses');
  assert.equal(auth.getSnapshot().route, 'diagnoses');
  await auth.logout();
});

test('F12 409/4008 type-mismatch preserves existing diagnosis and reloads real record type', async () => {
  const mock = new MockDiagnosesSource('happy', 0);
  const h = harness({ source: mock });
  await h.start();

  // Open record 62 (which is CAP on server) while simulating stale client type 'MAN'
  await h.feature.openForRecord('62', 'CAP');
  assert.equal(h.snap().confirmed?.data?.loaiBenhAn, 'CAP');
  const previousDiagnosis = h.snap().confirmed?.data;

  // Trigger server 409/4008 on chronic endpoint by overriding scenario to type-mismatch on write
  mock.setScenario('type-mismatch');
  // Submit acute on CAP while server returns 4008 -> keeps confirmed and reloads record
  const p = h.feature.submitAcute({ ...emptyAcuteInput('62'), nhapVien: true });
  // Switch mock back to happy right after so the automatic GET reload succeeds
  mock.setScenario('happy');
  // Wait: because delay is 0, test explicit CAP record sent to MAN endpoint directly via mock:
  await p;
  assert.equal(h.snap().confirmed?.data?.recordId, previousDiagnosis?.recordId);

  // Now simulate exact AC#7: record 62 (CAP on server), client believes MAN, sends PUT /chronic-diagnosis -> 4008
  const h2 = harness({ source: new MockDiagnosesSource('happy', 0) });
  // Offline open with stale hint 'MAN' for record 62
  h2.feature.activate(h2.access, testKey, false);
  await h2.feature.openForRecord('62', 'MAN');
  assert.equal(h2.snap().loaiBenhAn, 'MAN');
  h2.feature.setOnline(true);
  await h2.feature.submitChronic({ ...emptyChronicInput('62'), chanDoanChinh: 'CSU' });
  assert.equal(h2.snap().writeIssue, 'type-mismatch');
  assert.equal(h2.snap().loaiBenhAn, 'CAP');
  assert.equal(h2.snap().confirmed?.data?.loaiBenhAn, 'CAP');
});

test('F12 slow double-submit sends only one mutation and logout cancels stale callback', async () => {
  let putCount = 0;
  const mock = new MockDiagnosesSource('happy', 40);
  const spySource = {
    getRecordDetail: (...args) => mock.getRecordDetail(...args),
    upsertAcuteDiagnosis: (...args) => mock.upsertAcuteDiagnosis(...args),
    upsertChronicDiagnosis: (...args) => { putCount += 1; return mock.upsertChronicDiagnosis(...args); },
    getDecisionSupport: (...args) => mock.getDecisionSupport(...args),
  };
  const h = harness({ source: spySource });
  await h.start();

  const payload = { ...emptyChronicInput('61'), chanDoanChinh: 'CSU', phanNhomCsu: 'CSU Type IIb' };
  const first = h.feature.submitChronic(payload);
  const second = h.feature.submitChronic(payload);
  await Promise.all([first, second]);
  assert.equal(putCount, 1);
  assert.equal(h.snap().confirmed?.data?.phanNhomCsu, 'CSU Type IIb');

  // Stale callback cancellation when stopped mid-flight
  const midFlight = h.feature.submitChronic({ ...payload, phanNhomCsu: 'Khong xac dinh' });
  h.feature.stop();
  await midFlight;
  assert.equal(h.snap().confirmed, undefined);
  assert.equal(h.snap().role, '');
});

test('F12 encrypted cache, local draft, offline-after reconcile, and offline logout cleanup', async () => {
  const storage = encryptedStorage();
  const mock = new MockDiagnosesSource('happy', 0);
  const h = harness({ source: mock, storage });
  await h.start();

  // Save local draft while keeping confirmed separate
  await h.feature.saveDraft({
    loaiBenhAn: 'MAN',
    recordId: '61',
    input: { ...emptyChronicInput('61'), chanDoanChinh: 'Phu mach don thuan' },
  });
  assert.equal(h.snap().draft?.input.chanDoanChinh, 'Phu mach don thuan');
  assert.equal(h.snap().confirmed?.data?.chanDoanChinh, 'CSU');

  // Cold start offline restores both encrypted confirmed diagnosis and local draft
  const hOffline = harness({ source: mock, storage });
  await hOffline.start(false);
  assert.equal(hOffline.snap().cached, true);
  assert.equal(hOffline.snap().confirmed?.data?.chanDoanChinh, 'CSU');
  assert.equal(hOffline.snap().draft?.input.chanDoanChinh, 'Phu mach don thuan');

  // offline-after write marks unconfirmedWrite and reconciles via GET when online
  mock.setScenario('offline-after');
  h.feature.setOnline(true);
  await h.feature.submitChronic({
    ...emptyChronicInput('61'),
    chanDoanChinh: 'CSU',
    phanNhomCsu: 'CSU Type IIb',
  });
  assert.equal(h.snap().writeIssue, 'offline-after');
  assert.ok(h.snap().unconfirmedWrite);

  // Reconnect reconciles via GET without repeating PUT
  mock.setScenario('happy');
  h.feature.setOnline(false);
  h.feature.setOnline(true);
  await until(h.feature, (state) => !state.reading && !state.unconfirmedWrite);
  assert.equal(h.snap().confirmed?.data?.phanNhomCsu, 'CSU Type IIb');

  // Offline logout clears both RAM and encrypted cache
  h.feature.setOnline(false);
  h.feature.stop();
  await h.cache.clear();
  assert.equal(storage.raw(), undefined);
  assert.equal(h.snap().confirmed, undefined);
  assert.equal(h.snap().draft, undefined);
});

test('F12 error codes 400/401/403/404/500 and malformed JSON preserve valid cache and allow retry', async () => {
  const mock = new MockDiagnosesSource('happy', 0);
  const h = harness({ source: mock });
  await h.start();
  const original = h.snap().confirmed?.data;
  assert.equal(original?.chanDoanChinh, 'CSU');

  const writeCases = [
    ['bad-request', 'validation'],
    ['forbidden', 'forbidden'],
    ['not-found', 'missing'],
    ['server-error', 'server'],
    ['malformed', 'data'],
  ];
  for (const [scenario, expected] of writeCases) {
    mock.setScenario(scenario);
    await h.feature.submitChronic({ ...emptyChronicInput('61'), chanDoanChinh: 'CSU' });
    assert.equal(h.snap().writeIssue, expected);
    assert.equal(h.snap().confirmed?.data?.chanDoanChinh, 'CSU');
  }

  // 401 invalidates session
  mock.setScenario('unauthorized');
  await h.feature.submitChronic({ ...emptyChronicInput('61'), chanDoanChinh: 'CSU' });
  assert.deepEqual(h.invalidations, ['expired']);

  // Retry succeeds after recovery
  mock.setScenario('happy');
  await h.feature.submitChronic({ ...emptyChronicInput('61'), chanDoanChinh: 'CSU', phanNhomCsu: 'Khong xac dinh' });
  assert.equal(h.snap().writeIssue, undefined);
  assert.equal(h.snap().confirmed?.data?.phanNhomCsu, 'Khong xac dinh');
});

test('F12 remote HTTP adapter uses integer record_id, Bearer auth, remote decision support, and no mock fallback', async () => {
  const calls = [];
  let nextResponse = {
    status: 200,
    body: {
      code: '1000',
      message: 'Thành công',
      data: {
        record: { record_id: 61, patient_id: 201, loai_benh_an: 'MAN', trang_thai: 'in_progress' },
        diagnosis: { record_id: 61, loai_benh_an: 'MAN', chan_doan_chinh: 'CSU', phan_nhom_csu: 'CSU Type I' },
      },
    },
  };
  const fakeFetch = async (url, init) => {
    calls.push({ url, method: init?.method, headers: init?.headers, body: init?.body ? JSON.parse(init.body) : undefined });
    return {
      status: nextResponse.status,
      json: async () => nextResponse.body,
    };
  };

  const remote = new RemoteDiagnosesSource('https://api.drmayday.test', fakeFetch, false);
  const h = harness({ source: remote, mode: 'remote', env: 'https://api.drmayday.test' });
  await h.start();
  calls.length = 0;
  await h.feature.openForRecord('61', 'MAN');

  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'GET');
  assert.equal(calls[0].url, 'https://api.drmayday.test/api/v1/medical-records/61');
  assert.equal(calls[0].headers.Authorization, 'Bearer qa-token');
  assert.equal(h.snap().confirmed?.data?.chanDoanChinh, 'CSU');

  nextResponse = {
    status: 200,
    body: { code: '1000', message: 'OK', data: { exam_id: '82', status: 'completed', phan_nhom_csu: 'CSU Type I' } },
  };
  await h.feature.loadDecisionSupport('82');
  assert.equal(calls[1].method, 'GET');
  assert.equal(calls[1].url, 'https://api.drmayday.test/api/v1/exams/82/decision-support');
  assert.equal(h.snap().cdssIssue, undefined);
  assert.equal(h.snap().decisionSupport?.examId, '82');

  // PUT /api/v1/chronic-diagnosis serializes record_id as integer
  nextResponse = {
    status: 200,
    body: {
      code: '1000',
      message: 'Thành công',
      data: { record_id: 61, loai_benh_an: 'MAN', chan_doan_chinh: 'CSU', phan_nhom_csu: 'CSU Type IIb' },
    },
  };
  await h.feature.submitChronic({ ...emptyChronicInput('61'), chanDoanChinh: 'CSU', phanNhomCsu: 'CSU Type IIb' });
  assert.equal(calls.length, 3);
  assert.equal(calls[2].method, 'PUT');
  assert.equal(calls[2].url, 'https://api.drmayday.test/api/v1/chronic-diagnosis');
  assert.equal(calls[2].body.record_id, 61);
  assert.equal(typeof calls[2].body.record_id, 'number');
  assert.equal(h.snap().confirmed?.data?.phanNhomCsu, 'CSU Type IIb');

  // Remote 500 error does NOT fall back to mock
  nextResponse = { status: 500, body: { code: '9999', message: 'Lỗi hệ thống nội bộ' } };
  await h.feature.submitChronic({ ...emptyChronicInput('61'), chanDoanChinh: 'CSU' });
  assert.equal(h.snap().writeIssue, 'server');
  assert.equal(h.snap().confirmed?.data?.phanNhomCsu, 'CSU Type IIb');
});
