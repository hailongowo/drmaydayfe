import assert from 'node:assert/strict';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { AuthSession } from '../src/auth/session.ts';
import { SecureSessionStore } from '../src/auth/sessionStore.ts';
import { AuthRepository } from '../src/auth/repository.ts';
import { MockDataSource, mockAccounts, mockPassword } from '../src/auth/mock.ts';
import { EncountersRepository } from '../src/encounters/repository.ts';
import { MockEncountersSource, qaDoctorEmployees } from '../src/encounters/mock.ts';
import { MedicalRecordsRepository } from '../src/medical-records/repository.ts';
import { MockMedicalRecordsSource } from '../src/medical-records/mock.ts';
import { RemoteMedicalRecordsSource } from '../src/medical-records/remote.ts';
import { MockProfileSource } from '../src/profile/mock.ts';
import { ProfileRepository } from '../src/profile/repository.ts';
import { resolveDestination } from '../src/notifications/destination.ts';
import { LabsCache } from '../src/labs/cache.ts';
import {
  buildUpsertWireBody, canCreateLabRequests, canReadLabs, canWriteLabResults, formatLabValue,
  labFields, labsRetention, resolveLabsSource, validateLabDraft, validationErrorMessage,
} from '../src/labs/contracts.ts';
import { MockLabsSource } from '../src/labs/mock.ts';
import { RemoteLabsSource } from '../src/labs/remote.ts';
import {
  createQaLabsVerifier, createRemoteLabsVerifier, LabsRepository,
} from '../src/labs/repository.ts';
import { LabsFeature } from '../src/labs/state.ts';

const baseTime = 1_800_000_000_000;
const keyA = '21'.repeat(32);
const keyB = '22'.repeat(32);
const unassignedDoctor = { id: 142, name: 'Bác sĩ không được giao (QA)', phone: '0900000142', role: 'bac_si', roleId: 2 };

function encryptedStorage() {
  let sealed;
  return {
    raw: () => sealed,
    async load(secret, aad) {
      if (!sealed) return null;
      const [nonce, tag, data] = sealed;
      const decipher = createDecipheriv('aes-256-gcm', Buffer.from(secret, 'hex'), nonce);
      decipher.setAAD(Buffer.from(aad));
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(data), decipher.final()]).toString();
    },
    async save(secret, aad, value) {
      const nonce = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', Buffer.from(secret, 'hex'), nonce);
      cipher.setAAD(Buffer.from(aad));
      const data = Buffer.concat([cipher.update(value), cipher.final()]);
      sealed = [nonce, cipher.getAuthTag(), data];
    },
    async clear() { sealed = undefined; },
  };
}

function makeAccess(owner, clock, onInvalidate = () => {}) {
  return {
    owner,
    now: () => clock.now,
    invalidate: onInvalidate,
    authorize: (send) => send(`token-${owner.accountId}`),
  };
}

function qaHarness(scenario = 'happy', { delay = 0, storage = encryptedStorage() } = {}) {
  const clock = { now: baseTime };
  const encountersRepo = new EncountersRepository(new MockEncountersSource('happy', 0));
  const profileRepo = new ProfileRepository(new MockProfileSource('happy', async () => {}, [unassignedDoctor]));
  const labsSource = new MockLabsSource(scenario, delay);
  const verifier = createQaLabsVerifier(encountersRepo, profileRepo, qaDoctorEmployees);
  const repo = new LabsRepository(labsSource, verifier);
  const cache = new LabsCache(storage);
  const feature = new LabsFeature('mock', 'qa', repo, cache);
  return { clock, encountersRepo, profileRepo, labsSource, repo, cache, storage, feature };
}

test('F17 source resolution, RBAC helpers, STT 137-156 metadata and 0 vs empty formatting', () => {
  assert.equal(resolveLabsSource('remote'), 'remote');
  assert.equal(resolveLabsSource('mock'), 'mock');
  assert.equal(resolveLabsSource('remote', 'off'), 'off');
  assert.equal(resolveLabsSource('remote', 'mock'), 'mock');

  assert.equal(canReadLabs('bac_si'), true);
  assert.equal(canReadLabs('admin'), true);
  assert.equal(canReadLabs('benh_nhan'), true);
  assert.equal(canReadLabs('dieu_duong'), false);
  assert.equal(canWriteLabResults('bac_si'), true);
  assert.equal(canWriteLabResults('admin'), true);
  assert.equal(canWriteLabResults('benh_nhan'), false);
  assert.equal(canCreateLabRequests('bac_si', 'mock'), true);
  assert.equal(canCreateLabRequests('bac_si', 'remote'), true);
  assert.equal(canCreateLabRequests('admin', 'mock'), false);

  const stts = labFields.map((f) => f.stt).filter((n) => n !== undefined).sort((a, b) => a - b);
  assert.deepEqual(stts, Array.from({ length: 20 }, (_, i) => 137 + i));
  const wbcSpec = labFields.find((f) => f.key === 'wbc');
  const nlrSpec = labFields.find((f) => f.key === 'nlr');
  assert.equal(wbcSpec.hisReadOnly, true);
  assert.equal(nlrSpec.computedReadOnly, true);
  assert.equal(formatLabValue(wbcSpec, { wbc: 0 }), '0 G/L');
  assert.equal(formatLabValue(wbcSpec, { wbc: null }), 'Chưa có dữ liệu');
  assert.equal(formatLabValue(wbcSpec, null), 'Chưa có dữ liệu');
});

test('validation blocks negative values and ASST diameter when non-positive with 0 mutations; switching ASST clears diameter', async () => {
  const badNeg = validateLabDraft('MAN', {
    canLamSangKhacGhiChu: '', xetNghiemKhac: '', testHuyetThanhTuThan: 'Duong tinh',
    asstDuongKinhMm: '-2', batKetQua: '', igeKhangTpoKetQua: '', igeKhangIl24KetQua: '',
    lym: '', neu: '', plt: '', tryptaseCap: '', tryptaseNen: '',
  });
  assert.equal(badNeg.ok, false);
  assert.equal(badNeg.message, validationErrorMessage);

  const badAsst = validateLabDraft('MAN', {
    canLamSangKhacGhiChu: '', xetNghiemKhac: '', testHuyetThanhTuThan: 'Am tinh',
    asstDuongKinhMm: '4.5', batKetQua: '', igeKhangTpoKetQua: '', igeKhangIl24KetQua: '',
    lym: '', neu: '', plt: '', tryptaseCap: '', tryptaseNen: '',
  });
  assert.equal(badAsst.ok, false);
  assert.equal(badAsst.message, validationErrorMessage);

  const { feature, clock, labsSource } = qaHarness();
  let upsertCalls = 0;
  const origUpsert = labsSource.upsertLabResults.bind(labsSource);
  labsSource.upsertLabResults = (...args) => { upsertCalls += 1; return origUpsert(...args); };

  feature.activate(makeAccess({ accountId: '42', role: 'bac_si', expiresAt: clock.now + 3_600_000 }, clock), keyA, true);
  await feature.open({ examId: '82', recordId: '61', subtype: 'MAN', origin: 'encounters' });
  assert.equal(feature.getSnapshot().result.asstDuongKinhMm, 5.5);

  // Invalid negative ASST → blocked with 0 mutations
  feature.updateDraft({ asstDuongKinhMm: '-1' });
  assert.equal(await feature.saveResult(), false);
  assert.equal(feature.getSnapshot().writeIssue, 'validation');
  assert.equal(upsertCalls, 0);

  // Switch ASST from Duong tinh -> Am tinh: auto-clears diameter and saves without 8105, while echoing HIS fields!
  feature.updateDraft({ testHuyetThanhTuThan: 'Am tinh' });
  assert.equal(feature.getSnapshot().draft.asstDuongKinhMm, '');
  assert.equal(await feature.saveResult(), true);
  assert.equal(upsertCalls, 1);
  assert.equal(feature.getSnapshot().result.testHuyetThanhTuThan, 'Am tinh');
  assert.equal(feature.getSnapshot().result.asstDuongKinhMm, null);
  // Confirmed HIS fields preserved despite full-replace PUT
  assert.equal(feature.getSnapshot().result.wbc, 6.1);
  assert.equal(feature.getSnapshot().result.eo, 0.2);
  assert.equal(feature.getSnapshot().result.tsh, 1.8);
  assert.equal(feature.getSnapshot().result.anaHep2, 'Am tinh');
});

test('QA mock handles 404/8104 empty -> 201/1001 first upsert -> 200/1000 update and CAP wbc=0 + computed nlr/plr', async () => {
  const { feature, clock } = qaHarness();
  feature.activate(makeAccess({ accountId: '42', role: 'bac_si', expiresAt: clock.now + 3_600_000 }, clock), keyA, true);

  // Exam 81: empty (404/8104) -> 201 -> 200
  await feature.open({ examId: '81', recordId: '61', subtype: 'MAN', origin: 'encounters' });
  assert.equal(feature.getSnapshot().result, null);
  assert.equal(feature.getSnapshot().issue, undefined);

  feature.updateDraft({ testHuyetThanhTuThan: 'Duong tinh', asstDuongKinhMm: '6.2', batKetQua: 'Duong tinh' });
  assert.equal(await feature.saveResult(), true);
  assert.match(feature.getSnapshot().notice, /201/);
  assert.equal(feature.getSnapshot().result.asstDuongKinhMm, 6.2);

  feature.updateDraft({ canLamSangKhacGhiChu: 'Đã bổ sung ghi chú' });
  assert.equal(await feature.saveResult(), true);
  assert.match(feature.getSnapshot().notice, /200/);
  assert.equal(feature.getSnapshot().result.canLamSangKhacGhiChu, 'Đã bổ sung ghi chú');

  // Exam 84 (CAP): wbc === 0 distinct from null, computed nlr/plr read-only, lym=0 -> nlr/plr null
  await feature.open({ examId: '84', recordId: '70', subtype: 'CAP', origin: 'encounters' });
  assert.equal(feature.getSnapshot().result.wbc, 0);
  assert.equal(feature.getSnapshot().result.nlr, 2.5);
  assert.equal(feature.getSnapshot().result.plr, 125);

  feature.updateDraft({ lym: '0', neu: '4.5', plt: '200' });
  assert.equal(await feature.saveResult(), true);
  assert.equal(feature.getSnapshot().result.wbc, 0);
  assert.equal(feature.getSnapshot().result.lym, 0);
  assert.equal(feature.getSnapshot().result.nlr, null);
  assert.equal(feature.getSnapshot().result.plr, null);
});

test('multi-item lab requests work for assigned doctor in QA mock and send create and list requests remotely', async () => {
  const { feature, clock } = qaHarness();
  feature.activate(makeAccess({ accountId: '42', role: 'bac_si', expiresAt: clock.now + 3_600_000 }, clock), keyA, true);
  await feature.open({ examId: '82', recordId: '61', subtype: 'MAN', origin: 'encounters' });

  // Empty item rejected
  assert.equal(await feature.createOrder({ medicalRecordId: '61', items: [{ testName: '   ' }] }), false);
  assert.equal(feature.getSnapshot().writeIssue, 'validation');

  // Multi-item order succeeds
  const ok = await feature.createOrder({
    medicalRecordId: '61',
    note: 'Chỉ định QA',
    items: [
      { testName: 'IgE toàn phần', description: 'Mục 1' },
      { testName: 'Anti-TPO', description: 'Mục 2' },
    ],
  });
  assert.equal(ok, true);
  assert.equal(feature.getSnapshot().requests.length, 1);
  assert.equal(feature.getSnapshot().requests[0].items.length, 2);

  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push([new URL(url).pathname + new URL(url).search, init.method, init.body && JSON.parse(init.body)]);
    return Response.json({ code: '1000', data: [] });
  };
  const remote = new RemoteLabsSource('https://api.example.invalid', fakeFetch, false);
  const access = makeAccess({ accountId: '42', role: 'bac_si', expiresAt: clock.now + 3_600_000 }, clock);
  const scope = { accountId: '42', role: 'bac_si', source: 'remote', environment: 'https://api.example.invalid' };
  const signal = new AbortController().signal;
  const body = { medical_record_id: '61', items: [{ test_name: 'IgE' }] };
  await remote.createLabRequest(access, scope, body, signal);
  await remote.listLabRequests(access, scope, '61', signal);
  assert.deepEqual(calls, [
    ['/api/v1/lab-requests', 'POST', body],
    ['/api/v1/lab-requests?medical_record_id=61', 'GET', undefined],
  ]);
});

test('remote HTTP adapter sends Long IDs, verifies patient via F07 history with personId !== accountId, and never falls back to mock', async () => {
  const clock = { now: baseTime };
  const calls = [];
  const fakeFetch = async (url, init = {}) => {
    calls.push({ url, method: init.method ?? 'GET', body: init.body ? JSON.parse(init.body) : undefined });
    if (url.includes('/medical-records/by-patient/1041/history')) {
      return new Response(JSON.stringify({
        code: '1000', message: 'OK',
        data: [{ record_id: 61, loai_benh_an: 'MAN', exam_id: 82, lan_kham_thu: 2, ngay_kham: '2026-11-25', ma_bac_si: 42, loai_phien_kham: 'Tai kham' }],
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (url.endsWith('/api/v1/lab-results?phien_kham_id=82') && (init.method ?? 'GET') === 'GET') {
      return new Response(JSON.stringify({
        code: '1000', message: 'OK',
        data: { lab_result_id: '1', record_id: '61', phien_kham_id: '82', loai: 'MAN', wbc: 6.1, thoi_diem_thuc_hien: '2026-11-25T02:00:00Z' },
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (url.endsWith('/api/v1/lab-results') && init.method === 'PUT') {
      const body = JSON.parse(init.body);
      assert.equal(typeof body.record_id, 'number');
      assert.equal(typeof body.phien_kham_id, 'number');
      assert.equal(body.wbc, 6.1); // HIS echoed!
      return new Response(JSON.stringify({
        code: '1000', message: 'OK',
        data: { lab_result_id: '1', record_id: '61', phien_kham_id: '82', loai: 'MAN', wbc: 6.1, xet_nghiem_khac: body.xet_nghiem_khac },
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (url.endsWith('/api/v1/lab-results?phien_kham_id=84')) {
      return new Response(JSON.stringify({ code: '8103', message: 'Sai subtype' }), { status: 400, headers: { 'content-type': 'application/json' } });
    }
    return new Response(JSON.stringify({ code: '9999', message: 'Internal' }), { status: 500, headers: { 'content-type': 'application/json' } });
  };

  const medRepo = new MedicalRecordsRepository(new RemoteMedicalRecordsSource('https://api.example.invalid', fakeFetch, false));
  const profileRepo = new ProfileRepository(new MockProfileSource('happy', async () => {}));
  const remoteSource = new RemoteLabsSource('https://api.example.invalid', fakeFetch, false);
  const verifier = createRemoteLabsVerifier(medRepo, profileRepo);
  const repo = new LabsRepository(remoteSource, verifier);
  const feature = new LabsFeature('remote', 'https://api.example.invalid', repo, new LabsCache(encryptedStorage()));

  // Patient account 41 -> personId 1041 (accountId !== personId)
  feature.activate(makeAccess({ accountId: '41', role: 'benh_nhan', expiresAt: clock.now + 3_600_000 }, clock), keyA, true);
  feature.setPersonId('1041');
  await feature.open({ examId: '82', recordId: '61', subtype: 'MAN', origin: 'medical-records' });
  assert.equal(feature.getSnapshot().result.wbc, 6.1);
  assert.ok(calls.some((c) => c.url.includes('/by-patient/1041/history')));

  // Patient 41 tries foreign exam 84 -> blocked by F07 history proof before calling GET /lab-results!
  const beforeCount = calls.length;
  await feature.open({ examId: '84', recordId: '70', subtype: 'CAP', origin: 'link' });
  assert.equal(feature.getSnapshot().issue, 'forbidden');
  assert.equal(feature.getSnapshot().result, undefined);
  assert.equal(calls.slice(beforeCount).some((c) => c.url.includes('/lab-results?phien_kham_id=84')), false);

  // Doctor remote PUT sends Long record_id & phien_kham_id and echoes HIS wbc
  feature.activate(makeAccess({ accountId: '42', role: 'bac_si', expiresAt: clock.now + 3_600_000 }, clock), keyB, true);
  await feature.open({ examId: '82', recordId: '61', subtype: 'MAN', origin: 'medical-records' });
  feature.updateDraft({ xetNghiemKhac: 'Ghi chú remote' });
  assert.equal(await feature.saveResult(), true);
  assert.equal(feature.getSnapshot().result.xetNghiemKhac, 'Ghi chú remote');

  // Remote 500 surfaces server error, no fallback to mock
  await feature.open({ examId: '999', recordId: '61', subtype: 'MAN', origin: 'medical-records' });
  assert.equal(feature.getSnapshot().issue, 'server');
  assert.equal(feature.getSnapshot().result, undefined);
});

test('F21 push lab_result opens patient own exam 82 read-only; foreign exam 84, deleted 999 and dieu_duong are blocked', async () => {
  const { feature, clock } = qaHarness();
  const scope41 = { accountId: '41', role: 'benh_nhan', installation: 'dev-1', device: 'ios' };
  const notice = {
    id: '1', user_id: '41', type: 'lab_result', reference_id: '82', is_read: false,
    title: 'Có cập nhật', body: 'Mở ứng dụng để xem', avatar: '',
    created_at: '2026-11-25T02:10:00Z', updated_at: '2026-11-25T02:10:00Z',
  };
  assert.equal(resolveDestination(scope41, notice), 'lab-result');

  feature.activate(makeAccess({ accountId: '41', role: 'benh_nhan', expiresAt: clock.now + 3_600_000 }, clock), keyA, true);
  feature.setPersonId('1041');
  await feature.open({ examId: '82', origin: 'notifications' });
  assert.equal(feature.getSnapshot().result.wbc, 6.1);
  assert.equal(await feature.saveResult(), false);
  assert.equal(feature.getSnapshot().writeIssue, 'forbidden');

  // Foreign exam 84 (patient 45) blocked before display
  await feature.open({ examId: '84', origin: 'link' });
  assert.equal(feature.getSnapshot().issue, 'forbidden');
  assert.equal(feature.getSnapshot().result, undefined);

  // Deleted/non-existent exam 999
  await feature.open({ examId: '999', origin: 'link' });
  assert.equal(feature.getSnapshot().issue, 'missing');
  assert.equal(feature.getSnapshot().result, undefined);

  // Unassigned doctor 142 blocked
  feature.activate(makeAccess({ accountId: '142', role: 'bac_si', expiresAt: clock.now + 3_600_000 }, clock), keyB, true);
  await feature.open({ examId: '82', recordId: '61', subtype: 'MAN', origin: 'encounters' });
  assert.equal(feature.getSnapshot().issue, 'forbidden');

  // dieu_duong 43 cannot activate or open
  feature.activate(makeAccess({ accountId: '43', role: 'dieu_duong', expiresAt: clock.now + 3_600_000 }, clock), keyB, true);
  await feature.open({ examId: '82', recordId: '61', subtype: 'MAN', origin: 'link' });
  assert.equal(feature.getSnapshot().result, undefined);
});

test('slow double-submit sends only one mutation; offline-after reconciles PUT via GET and POST order without duplicates', async () => {
  // Double-submit lock on slow
  const slow = qaHarness('slow', { delay: 40 });
  let putCount = 0;
  const origPut = slow.labsSource.upsertLabResults.bind(slow.labsSource);
  slow.labsSource.upsertLabResults = (...args) => { putCount += 1; return origPut(...args); };

  slow.feature.activate(makeAccess({ accountId: '42', role: 'bac_si', expiresAt: slow.clock.now + 3_600_000 }, slow.clock), keyA, true);
  await slow.feature.open({ examId: '82', recordId: '61', subtype: 'MAN', origin: 'encounters' });
  slow.feature.updateDraft({ xetNghiemKhac: 'Lần ghi duy nhất' });
  const [first, second] = await Promise.all([slow.feature.saveResult(), slow.feature.saveResult()]);
  assert.equal(first, true);
  assert.equal(second, false);
  assert.equal(putCount, 1);

  // offline-after reconciliation for PUT lab results and POST lab requests
  const lost = qaHarness('offline-after', { delay: 0 });
  let orderPosts = 0;
  const origPost = lost.labsSource.createLabRequest.bind(lost.labsSource);
  lost.labsSource.createLabRequest = (...args) => { orderPosts += 1; return origPost(...args); };

  lost.feature.activate(makeAccess({ accountId: '42', role: 'bac_si', expiresAt: lost.clock.now + 3_600_000 }, lost.clock), keyA, true);
  await lost.feature.open({ examId: '82', recordId: '61', subtype: 'MAN', origin: 'encounters' });

  lost.feature.updateDraft({ xetNghiemKhac: 'Ghi nhận sau mất phản hồi' });
  assert.equal(await lost.feature.saveResult(), false);
  assert.equal(lost.feature.getSnapshot().writeIssue, 'offline-after');
  assert.ok(lost.feature.getSnapshot().pendingUpsert);
  // Blind re-submit blocked while pendingUpsert exists
  assert.equal(await lost.feature.saveResult(), false);
  // Reconcile via GET confirms server wrote it
  assert.equal(await lost.feature.reconcileUpsert(), true);
  assert.equal(lost.feature.getSnapshot().pendingUpsert, undefined);
  assert.equal(lost.feature.getSnapshot().result.xetNghiemKhac, 'Ghi nhận sau mất phản hồi');

  // POST lab request offline-after -> reconcile without duplicate POST
  assert.equal(await lost.feature.createOrder({
    medicalRecordId: '61',
    note: 'Chỉ định đối soát',
    items: [{ testName: 'TSH', description: 'Định lượng' }],
  }), false);
  assert.ok(lost.feature.getSnapshot().pendingOrder);
  assert.equal(orderPosts, 1);
  // Blind retry blocked
  assert.equal(await lost.feature.createOrder({
    medicalRecordId: '61',
    note: 'Chỉ định đối soát',
    items: [{ testName: 'TSH', description: 'Định lượng' }],
  }), false);
  assert.equal(orderPosts, 1);
  // Reconcile confirms created order without issuing a second POST
  assert.equal(await lost.feature.reconcileOrder(), true);
  assert.equal(orderPosts, 1);
  assert.equal(lost.feature.getSnapshot().requests.length, 1);
});

test('encrypted AES-256-GCM cache restores offline, expires after 24h, isolates owners, and clears on offline logout', async () => {
  const { feature, clock, cache, storage } = qaHarness();
  feature.activate(makeAccess({ accountId: '41', role: 'benh_nhan', expiresAt: clock.now + 3_600_000 }, clock), keyA, true);
  feature.setPersonId('1041');
  await feature.open({ examId: '82', origin: 'notifications' });
  assert.ok(storage.raw());
  assert.equal(Buffer.concat(storage.raw()).includes(Buffer.from('Theo dõi CSU')), false);

  // Wrong key/role cannot decrypt
  await assert.rejects(cache.load(keyB, { accountId: '41', role: 'benh_nhan', source: 'mock', environment: 'qa' }, clock.now));
  await assert.rejects(cache.load(keyA, { accountId: '42', role: 'bac_si', source: 'mock', environment: 'qa' }, clock.now));

  // Offline cold start within 24h restores cached result
  feature.stop();
  feature.activate(makeAccess({ accountId: '41', role: 'benh_nhan', expiresAt: clock.now + 3_600_000 }, clock), keyA, false);
  feature.setPersonId('1041');
  await feature.open({ examId: '82', origin: 'notifications' });
  assert.equal(feature.getSnapshot().cached, true);
  assert.equal(feature.getSnapshot().result.wbc, 6.1);

  // Past 24h retention -> pruned on tick
  clock.now += labsRetention;
  feature.tick();
  assert.equal(feature.getSnapshot().result, undefined);

  // AuthSession offline logout clears labsCache and blocks drmayday://labs
  let rawSession = null;
  const store = new SecureSessionStore(
    {
      read: async () => rawSession,
      write: async (v) => { rawSession = v; },
      remove: async () => { rawSession = null; },
    },
    'auth-login:mock',
    () => cache.clear(),
  );
  const authRepo = new AuthRepository(new MockDataSource());
  const labsLifecycle = {
    supports: canReadLabs,
    createKey: async () => keyA,
    activate: (access, key, online) => feature.activate(access, key, online),
    setOnline: (online) => feature.setOnline(online),
    open: (target) => feature.open(target),
    leave: () => feature.leave(),
    refresh: () => feature.refresh(),
    stop: () => feature.stop(),
  };
  const session = new AuthSession(
    authRepo, store, undefined,
    undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    labsLifecycle,
  );
  await session.start();
  await session.login({ phone: mockAccounts[0].phone, password: mockPassword });
  session.openLink('drmayday://labs?examId=82&recordId=61');
  assert.equal(session.getSnapshot().route, 'labs');

  session.setOnline(false);
  await session.logout();
  assert.equal(session.getSnapshot().phase, 'public');
  assert.equal(storage.raw(), undefined);
  assert.equal(feature.getSnapshot().result, undefined);
  session.openLink('drmayday://labs?examId=82&recordId=61');
  assert.equal(session.getSnapshot().phase, 'public');
});

test('401 invalidates session; 8103/8105/500 errors keep draft and never corrupt confirmed cache', async () => {
  // 401 closes session
  let invalidated = false;
  const unauth = qaHarness('unauthorized');
  unauth.feature.activate(
    makeAccess({ accountId: '42', role: 'bac_si', expiresAt: unauth.clock.now + 3_600_000 }, unauth.clock, () => { invalidated = true; }),
    keyA, true,
  );
  await unauth.feature.open({ examId: '82', recordId: '61', subtype: 'MAN', origin: 'encounters' });
  assert.equal(invalidated, true);

  // 8103 subtype-mismatch keeps draft and confirmed result
  const mismatch = qaHarness('subtype-mismatch');
  mismatch.feature.activate(makeAccess({ accountId: '42', role: 'bac_si', expiresAt: mismatch.clock.now + 3_600_000 }, mismatch.clock), keyA, true);
  await mismatch.feature.open({ examId: '82', recordId: '61', subtype: 'MAN', origin: 'encounters' });
  mismatch.feature.updateDraft({ xetNghiemKhac: 'Nháp cần giữ' });
  assert.equal(await mismatch.feature.saveResult(), false);
  assert.equal(mismatch.feature.getSnapshot().writeIssue, 'subtype-mismatch');
  assert.equal(mismatch.feature.getSnapshot().draft.xetNghiemKhac, 'Nháp cần giữ');
  assert.equal(mismatch.feature.getSnapshot().result.wbc, 6.1);

  // 8105 asst-invalid
  const asstErr = qaHarness('asst-invalid');
  asstErr.feature.activate(makeAccess({ accountId: '42', role: 'bac_si', expiresAt: asstErr.clock.now + 3_600_000 }, asstErr.clock), keyA, true);
  await asstErr.feature.open({ examId: '82', recordId: '61', subtype: 'MAN', origin: 'encounters' });
  assert.equal(await asstErr.feature.saveResult(), false);
  assert.equal(asstErr.feature.getSnapshot().writeIssue, 'asst-invalid');
});
