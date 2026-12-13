import assert from 'node:assert/strict';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { MockDataSource, mockAccounts, mockPassword } from '../src/auth/mock.ts';
import { AuthRepository } from '../src/auth/repository.ts';
import { AuthSession } from '../src/auth/session.ts';
import { SecureSessionStore } from '../src/auth/sessionStore.ts';
import { ClinicalHistoryCache } from '../src/clinical-history/cache.ts';
import {
  buildAllergyContextBody, buildFamilyHistoryBody, buildInfectionStatusBody,
  buildPreviousEpisodesBody, buildSelfHistoryBody, canEditClinicalHistory,
  canEditMockOnlyGroup, canViewClinicalHistory, resolveClinicalHistorySource,
  validationMessage,
} from '../src/clinical-history/contracts.ts';
import { MockClinicalHistorySource } from '../src/clinical-history/mock.ts';
import { RemoteClinicalHistorySource } from '../src/clinical-history/remote.ts';
import { ClinicalHistoryRepository, readAllergyContext } from '../src/clinical-history/repository.ts';
import { ClinicalHistoryFeature } from '../src/clinical-history/state.ts';

const testKey = '31'.repeat(32);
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
    const timer = setTimeout(() => { unsubscribe(); reject(new Error('ClinicalHistory state did not settle')); }, 1500);
  });
}

function harness({
  source = new MockClinicalHistorySource('happy', 0),
  mode = 'mock',
  env = 'qa',
  storage = encryptedStorage(),
  owner = { accountId: '42', role: 'bac_si' },
  personId,
} = {}) {
  const repository = new ClinicalHistoryRepository(source);
  const cache = new ClinicalHistoryCache(storage);
  const feature = new ClinicalHistoryFeature(mode, env, repository, cache);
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

test('F09 resolves source from auth mode with remote/mock/off override and enforces role permissions', () => {
  assert.equal(resolveClinicalHistorySource('remote'), 'remote');
  assert.equal(resolveClinicalHistorySource('mock'), 'mock');
  assert.equal(resolveClinicalHistorySource('remote', 'mock'), 'mock');
  assert.equal(resolveClinicalHistorySource('mock', 'remote'), 'remote');
  assert.equal(resolveClinicalHistorySource('mock', 'off'), 'off');

  assert.equal(canViewClinicalHistory('bac_si'), true);
  assert.equal(canViewClinicalHistory('admin'), true);
  assert.equal(canViewClinicalHistory('benh_nhan'), true);
  assert.equal(canViewClinicalHistory('dieu_duong'), false);

  assert.equal(canEditClinicalHistory('bac_si'), true);
  assert.equal(canEditClinicalHistory('admin'), true);
  assert.equal(canEditClinicalHistory('benh_nhan'), false);
  assert.equal(canEditClinicalHistory('dieu_duong'), false);

  assert.equal(canEditMockOnlyGroup('bac_si', 'mock'), true);
  assert.equal(canEditMockOnlyGroup('bac_si', 'remote'), false);
  assert.equal(validationMessage, 'Bổ sung mô tả hoặc sửa số đợt.');
});

test('doctor and admin complete full 5-step clinical history flow on MAN and CAP; patient is read-only', async () => {
  const { feature, snap, start } = harness({ owner: { accountId: '42', role: 'bac_si' } });
  await start();
  assert.equal(snap().history?.recordId, '61');
  assert.equal(snap().history?.loaiBenhAn, 'MAN');

  // Step 2: Previous episodes + prior medications table (STT 113 QA mock extension)
  feature.setStep('subtype');
  const prevOk = await feature.savePreviousEpisodes({
    tungCoDotTuongTu: true,
    tuoiKhoiPhat: '25',
    soDotTruoc: '3',
    kieuDienBien: 'Tung dot, giua cac dot het hoan toan',
    bieuHienDotTruoc: 'San phu + phu mach',
    daTungNhapVien: true,
    soLanNhapVien: '1',
    thoiGianTuDotGanNhat: '4',
    dienBienCacDotTruoc: 'Đáp ứng một phần',
    dieuTriTruocDo: [
      { tenThuoc: 'Bilastine 20mg', lieuDung: '1 viên/ngày', thoiGianDung: '10 ngày', tuanThu: 'Deu', dapUng: 'Hoan toan' },
      { tenThuoc: '', lieuDung: '', thoiGianDung: '', tuanThu: 'Khong ro', dapUng: 'Khong ro' },
    ],
  });
  assert.equal(prevOk, true);
  assert.equal(snap().history?.previousEpisodes?.data.soDotTruoc, 3);
  assert.equal(snap().history?.previousEpisodes?.data.dieuTriTruocDo?.length, 1);

  // Step 3: Allergy context
  feature.setStep('allergy-meds');
  const allergyOk = await feature.saveAllergyContext({
    thucAnNghiNgo: 'Cua biển',
    thucAnThoiGian: '1.5',
    thucAnTungBi: true,
    thucAnLoaiTienSu: 'Di ung',
    thucAnTienSuGhiRo: 'Nổi sẩn phù toàn thân',
  });
  assert.equal(allergyOk, true);
  assert.equal(snap().history?.allergyContext?.data.thucAnNghiNgo, 'Cua biển');

  // Step 4: Self history + family history
  feature.setStep('personal-family');
  const selfOk = await feature.saveSelfHistory({
    tienSuCoDia: 'CO',
    coDiaHen: true,
    coDiaKhac: true,
    coDiaKhacGhiRo: 'Viêm kết mạc dị ứng',
    tienSuDiUng: 'KHONG_RO',
    tienSuTuyenGiap: false,
  });
  assert.equal(selfOk, true);
  assert.equal(snap().history?.selfHistory?.data.tienSuDiUng, 'KHONG_RO');
  assert.equal(snap().history?.selfHistory?.data.coDiaKhacGhiRo, 'Viêm kết mạc dị ứng');

  const familyOk = await feature.saveFamilyHistory({
    tienSuGiaDinh: 'Co',
    tienSuGiaDinhGhiRo: 'Mẹ bị viêm mũi dị ứng',
    daDieuTriTruocKham: true,
  });
  assert.equal(familyOk, true);
  assert.equal(snap().history?.familyHistory?.data.tienSuGiaDinh, 'Co');

  // Step 5: Review
  feature.setStep('review');
  assert.equal(snap().step, 'review');

  // Admin can also edit
  const admin = harness({ owner: { accountId: '44', role: 'admin' } });
  await admin.start();
  assert.equal(await admin.feature.saveSelfHistory({ tienSuCoDia: 'KHONG_RO' }), true);

  // Patient can read own record (accountId 41, personId 541), blocked from editing or reading other patient (#64)
  const patient = harness({ owner: { accountId: '41', role: 'benh_nhan' }, personId: '541' });
  await patient.start();
  assert.equal(patient.snap().history?.recordId, '61');
  const callsBefore = patient.source.calls;
  assert.equal(await patient.feature.saveSelfHistory({ tienSuCoDia: 'KHONG' }), false);
  assert.equal(patient.snap().writeIssue, 'forbidden');
  assert.equal(patient.source.calls, callsBefore);

  assert.equal(await patient.feature.openForRecord('64'), false);
  assert.equal(patient.snap().readIssue, 'forbidden');
  assert.equal(patient.snap().history, undefined);
});

test('validation rejects missing conditional details or negative numbers with 0 mutations', async () => {
  const { source, feature, snap, start } = harness();
  await start();
  const callsBefore = source.calls;

  // Missing co_dia_khac_ghi_ro when coDiaKhac=true
  assert.equal(await feature.saveSelfHistory({ tienSuCoDia: 'CO', coDiaKhac: true, coDiaKhacGhiRo: '  ' }), false);
  assert.equal(snap().writeIssue, 'validation');

  // Missing thyroid detail when true
  assert.equal(await feature.saveSelfHistory({ tienSuTuyenGiap: true, tienSuTuyenGiapGhiRo: '' }), false);
  assert.equal(snap().writeIssue, 'validation');

  // Negative episode count
  assert.equal(await feature.savePreviousEpisodes({ tungCoDotTuongTu: true, soDotTruoc: '-1' }), false);
  assert.equal(snap().writeIssue, 'validation');

  // Missing allergy detail when tung_bi=true
  assert.equal(await feature.saveAllergyContext({ thucAnTungBi: true, thucAnTienSuGhiRo: '' }), false);
  assert.equal(snap().writeIssue, 'validation');

  // Negative infection duration
  assert.equal(await feature.saveInfectionStatus({ hoHapHo: true, hoHapThoiGian: '-2' }), false);
  assert.equal(snap().writeIssue, 'validation');

  // Family history Co without ghi_ro
  assert.equal(await feature.saveFamilyHistory({ tienSuGiaDinh: 'Co', tienSuGiaDinhGhiRo: '' }), false);
  assert.equal(snap().writeIssue, 'validation');

  assert.equal(source.calls, callsBefore);
});

test('tri-state KHONG_RO is preserved and switching Co to Khong strips conditional descriptions before sending', async () => {
  const selfWire = buildSelfHistoryBody({
    tienSuCoDia: 'KHONG_RO',
    coDiaKhac: true,
    coDiaKhacGhiRo: 'Phải bị xóa',
    tienSuTuyenGiap: false,
    tienSuTuyenGiapGhiRo: 'Phải bị xóa',
    tienSuDiUng: 'KHONG',
    diUngThuoc: true,
    diUngThuocGhiRo: 'Phải bị xóa',
  });
  assert.equal(selfWire.tien_su_co_dia, 'KHONG_RO');
  assert.equal(selfWire.co_dia_khac, undefined);
  assert.equal(selfWire.co_dia_khac_ghi_ro, undefined);
  assert.equal(selfWire.tien_su_tuyen_giap, false);
  assert.equal(selfWire.tien_su_tuyen_giap_ghi_ro, undefined);
  assert.equal(selfWire.tien_su_di_ung, 'KHONG');
  assert.equal(selfWire.di_ung_thuoc_ghi_ro, undefined);

  const allergyWire = buildAllergyContextBody('61', {
    thucAnTungBi: false,
    thucAnLoaiTienSu: 'Di ung',
    thucAnTienSuGhiRo: 'Phải bị xóa',
  });
  assert.equal(allergyWire.thuc_an_tung_bi, false);
  assert.equal(allergyWire.thuc_an_loai_tien_su, undefined);
  assert.equal(allergyWire.thuc_an_tien_su_ghi_ro, undefined);

  const prevWire = buildPreviousEpisodesBody('61', {
    tungCoDotTuongTu: false,
    soDotTruoc: '5',
    daTungNhapVien: false,
    soLanNhapVien: '2',
  });
  assert.equal(prevWire.tung_co_dot_tuong_tu, false);
  assert.equal(prevWire.so_dot_truoc, undefined);
  assert.equal(prevWire.da_tung_nhap_vien, false);
  assert.equal(prevWire.so_lan_nhap_vien, undefined);

  const infWire = buildInfectionStatusBody('63', {
    hasKhac: false,
    khacGhiRo: 'Phải bị xóa',
    khacThoiGian: '4',
  });
  assert.equal(infWire.khac_ghi_ro, undefined);
  assert.equal(infWire.khac_thoi_gian, undefined);

  const famWire = buildFamilyHistoryBody({ tienSuGiaDinh: 'Khong ro', tienSuGiaDinhGhiRo: 'Phải bị xóa' });
  assert.equal(famWire.tien_su_gia_dinh, 'Khong ro');
  assert.equal(famWire.tien_su_gia_dinh_ghi_ro, undefined);

  // Round-trip KHONG_RO save & reload
  const { feature, snap, start } = harness();
  await start();
  assert.equal(await feature.saveSelfHistory({ tienSuCoDia: 'KHONG_RO' }), true);
  assert.equal(await feature.loadRecord('61', true), true);
  assert.equal(snap().history?.selfHistory?.data.tienSuCoDia, 'KHONG_RO');
});

test('MAN and CAP subtypes stay isolated and mismatched subtype upserts return 409/4008 without polluting cache', async () => {
  const { feature, snap, start } = harness();
  await start();
  assert.equal(snap().history?.recordId, '61');
  assert.equal(snap().history?.loaiBenhAn, 'MAN');
  assert.ok(snap().history?.previousEpisodes);
  assert.equal(snap().history?.infectionStatus, undefined);

  // Calling CAP-only infectionStatus on MAN #61 -> 409/4008
  assert.equal(await feature.saveInfectionStatus({ hoHapHo: true, hoHapThoiGian: '2' }), false);
  assert.equal(snap().writeIssue, 'type-mismatch');
  assert.equal(snap().history?.infectionStatus, undefined);

  // Switch to CAP #63: previousEpisodes must NOT leak from MAN #61
  assert.equal(await feature.openForRecord('63'), true);
  assert.equal(snap().history?.recordId, '63');
  assert.equal(snap().history?.loaiBenhAn, 'CAP');
  assert.equal(snap().history?.previousEpisodes, undefined);
  assert.ok(snap().history?.infectionStatus);

  // Calling MAN-only previousEpisodes on CAP #63 -> 409/4008
  assert.equal(await feature.savePreviousEpisodes({ tungCoDotTuongTu: true, soDotTruoc: '1' }), false);
  assert.equal(snap().writeIssue, 'type-mismatch');
  assert.equal(snap().history?.previousEpisodes, undefined);

  // Valid CAP save succeeds
  assert.equal(await feature.saveInfectionStatus({ hoHapHo: true, hoHapThoiGian: '5' }), true);
  assert.equal(snap().history?.infectionStatus?.data.hoHapThoiGian, 5);

  // Switch back to MAN #61: still has its own MAN data intact
  assert.equal(await feature.openForRecord('61'), true);
  assert.equal(snap().history?.loaiBenhAn, 'MAN');
  assert.equal(snap().history?.infectionStatus, undefined);
  assert.equal(snap().history?.previousEpisodes?.data.soDotTruoc, 2);
});

test('remote HTTP source handles 201/1000 and 200/1000 self-history, reports server errors for history groups, and never falls back to mock', async () => {
  const requests = [];
  let selfSaves = 0;
  const fakeFetch = async (url, init) => {
    const parsedBody = init?.body ? JSON.parse(init.body) : undefined;
    requests.push({ url, method: init?.method, body: parsedBody });
    if (url.endsWith('/api/v1/medical-records/61') && init?.method === 'GET') {
      return new Response(JSON.stringify({
        code: '1000',
        message: 'Thành công',
        data: {
          record: { record_id: 61, patient_id: 541, loai_benh_an: 'MAN', tien_su_gia_dinh: 'Khong' },
          self_history: selfSaves > 0 ? { record_id: 61, ma_tien_su_ban_than: 9, tien_su_co_dia: 'KHONG_RO' } : null,
        },
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (url.endsWith('/api/v1/self-history') && init?.method === 'PUT') {
      selfSaves += 1;
      const isCreate = selfSaves === 1;
      return new Response(JSON.stringify({
        code: '1000',
        message: isCreate ? 'Tạo thành công' : 'Thành công',
        data: { record_id: 61, ma_tien_su_ban_than: 9, tien_su_co_dia: parsedBody.tien_su_co_dia },
      }), { status: isCreate ? 201 : 200, headers: { 'content-type': 'application/json' } });
    }
    if (url.endsWith('/api/v1/medical-records/61') && init?.method === 'PUT') {
      return new Response(JSON.stringify({
        code: '1000',
        message: 'Thành công',
        data: { record_id: 61, patient_id: 541, loai_benh_an: 'MAN', tien_su_gia_dinh: parsedBody.tien_su_gia_dinh },
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return new Response(JSON.stringify({ code: '9999', message: 'Lỗi' }), {
      status: 500, headers: { 'content-type': 'application/json' },
    });
  };

  const remoteSource = new RemoteClinicalHistorySource('https://api.example.invalid', fakeFetch, false);
  const { feature, snap, start } = harness({ source: remoteSource, mode: 'remote', env: 'https://api.example.invalid' });
  await start();
  await feature.openForRecord('61');
  assert.equal(snap().history?.recordId, '61');

  // 1st PUT -> 201/1000, record_id is sent as integer in the DTO
  assert.equal(await feature.saveSelfHistory({ tienSuCoDia: 'KHONG_RO' }), true);
  const firstPut = requests.find((r) => r.url.endsWith('/self-history'));
  assert.equal(firstPut.body.record_id, 61);
  assert.equal(snap().history?.selfHistory?.data.tienSuCoDia, 'KHONG_RO');

  // 2nd PUT -> 200/1000
  assert.equal(await feature.saveSelfHistory({ tienSuCoDia: 'KHONG' }), true);
  assert.equal(snap().history?.selfHistory?.data.tienSuCoDia, 'KHONG');

  // Failed remote writes preserve the server error without mock fallback and send integer record_id.
  assert.equal(await feature.saveAllergyContext({ thucAnNghiNgo: 'Tôm' }), false);
  assert.equal(snap().writeIssue, 'server');
  assert.equal(requests.find((r) => r.url.endsWith('/allergy-context')).body.record_id, 61);
  assert.equal(await feature.savePreviousEpisodes({ tungCoDotTuongTu: true, soDotTruoc: '1' }), false);
  assert.equal(snap().writeIssue, 'server');
  assert.equal(requests.find((r) => r.url.endsWith('/previous-episodes')).body.record_id, 61);
  assert.equal(await feature.saveInfectionStatus({ hoHapHo: true }), false);
  assert.equal(snap().writeIssue, 'server');
  assert.equal(requests.find((r) => r.url.endsWith('/infection-status')).body.record_id, 61);

  // Allergy context wire response maps allergy_context_id -> maHoanCanhKhoiPhat
  const parsedAllergy = readAllergyContext({ record_id: 61, allergy_context_id: 77, suspected_food: 'Tôm' });
  assert.equal(parsedAllergy.recordId, '61');
  assert.equal(parsedAllergy.maHoanCanhKhoiPhat, '77');
  assert.equal(parsedAllergy.thucAnNghiNgo, 'Tôm');

  // Server 500 error propagates cleanly without fallback to mock
  const failingFetch = async () => new Response(JSON.stringify({ code: '9999', message: 'Lỗi' }), {
    status: 500, headers: { 'content-type': 'application/json' },
  });
  const failingRemote = harness({
    source: new RemoteClinicalHistorySource('https://api.example.invalid', failingFetch, false),
    mode: 'remote',
    env: 'https://api.example.invalid',
  });
  await failingRemote.start();
  await failingRemote.feature.openForRecord('61');
  assert.equal(failingRemote.snap().readIssue, 'server');
  assert.equal(failingRemote.snap().history, undefined);
});

test('slow scenario blocks double-submit and cancels stale-session callbacks on logout', async () => {
  const slowSource = new MockClinicalHistorySource('slow', 40);
  const { feature, snap, start } = harness({ source: slowSource });
  await start();
  const before = slowSource.calls;

  const p1 = feature.saveSelfHistory({ tienSuCoDia: 'KHONG_RO' });
  const p2 = feature.saveSelfHistory({ tienSuCoDia: 'KHONG' });
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.equal(r1, true);
  assert.equal(r2, false);
  assert.equal(slowSource.calls, before + 1);
  assert.equal(snap().history?.selfHistory?.data.tienSuCoDia, 'KHONG_RO');

  // Stop (logout) while slow request is in flight -> callback dropped, RAM cleared
  const pending = feature.saveSelfHistory({ tienSuCoDia: 'KHONG' });
  feature.stop();
  assert.equal(await pending, false);
  assert.equal(snap().history, undefined);
  assert.equal(snap().busyGroup, undefined);
});

test('cache keeps groups independent per record, supports offline-after reconciliation, and clears on offline logout', async () => {
  const storage = encryptedStorage();
  const source = new MockClinicalHistorySource('happy', 0);
  const h = harness({ source, storage });
  await h.start();

  // Advance clock slightly and save ONLY selfHistory -> allergyContext & previousEpisodes must keep their data/fetchedAt
  const prevFetchedAt = h.snap().history?.previousEpisodes?.fetchedAt;
  const allergyFetchedAt = h.snap().history?.allergyContext?.fetchedAt;
  h.time.now += 60_000;
  assert.equal(await h.feature.saveSelfHistory({ tienSuCoDia: 'KHONG' }), true);
  assert.equal(h.snap().history?.selfHistory?.fetchedAt, startTime + 60_000);
  assert.equal(h.snap().history?.previousEpisodes?.fetchedAt, prevFetchedAt);
  assert.equal(h.snap().history?.allergyContext?.fetchedAt, allergyFetchedAt);
  assert.equal(h.snap().history?.allergyContext?.data.thucAnNghiNgo, 'Hải sản (QA)');

  // Offline cold restore from encrypted cache
  const offlineRestore = harness({ source, storage });
  offlineRestore.time.now = h.time.now;
  await offlineRestore.start(false);
  assert.equal(offlineRestore.snap().cached, true);
  assert.equal(offlineRestore.snap().history?.selfHistory?.data.tienSuCoDia, 'KHONG');
  assert.equal(offlineRestore.snap().history?.allergyContext?.data.thucAnNghiNgo, 'Hải sản (QA)');

  // offline-after -> marks unconfirmedGroup, then reconcile via GET
  const afterSource = new MockClinicalHistorySource('offline-after', 0);
  const afterH = harness({ source: afterSource });
  await afterH.start();
  assert.equal(await afterH.feature.saveSelfHistory({ tienSuCoDia: 'KHONG' }), false);
  assert.equal(afterH.snap().writeIssue, 'offline-after');
  assert.equal(afterH.snap().unconfirmedGroup, 'selfHistory');

  // Reconcile when server is reachable (GET succeeds in offline-after scenario)
  assert.equal(await afterH.feature.reconcile(), true);
  assert.equal(afterH.snap().unconfirmedGroup, undefined);
  assert.equal(afterH.snap().history?.selfHistory?.data.tienSuCoDia, 'KHONG');

  // Full AuthSession integration: deep link blocked for dieu_duong & after offline logout; cache wiped
  const kv = new Map();
  const authMock = new MockDataSource('happy');
  const chStorage = encryptedStorage();
  const chCache = new ClinicalHistoryCache(chStorage);
  const chFeature = new ClinicalHistoryFeature('mock', 'qa', new ClinicalHistoryRepository(new MockClinicalHistorySource('happy', 0)), chCache);
  const sessionStore = new SecureSessionStore(
    {
      read: async () => kv.get('session') ?? null,
      write: async (v) => { kv.set('session', v); },
      remove: async () => { kv.delete('session'); },
    },
    'auth-login:mock',
    () => chCache.clear(),
  );
  const session = new AuthSession(
    new AuthRepository(authMock),
    sessionStore,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    {
      supports: canViewClinicalHistory,
      createKey: async () => testKey,
      activate: (access, key, online) => chFeature.activate(access, key, online),
      setOnline: (online) => chFeature.setOnline(online),
      open: () => chFeature.open(),
      leave: () => chFeature.leave(),
      refresh: () => chFeature.refresh(),
      stop: () => chFeature.stop(),
    },
  );
  await session.start();
  const doctorAccount = mockAccounts.find((a) => a.role === 'bac_si');
  const nurseAccount = mockAccounts.find((a) => a.role === 'dieu_duong');
  await session.login({ phone: doctorAccount.phone, password: mockPassword });
  session.openLink('drmayday://clinical-history');
  assert.equal(session.getSnapshot().phase === 'private' && session.getSnapshot().route, 'clinical-history');
  await until(chFeature, (state) => Boolean(state.history));
  assert.ok(chStorage.raw());

  // Offline logout wipes encrypted cache and RAM, and blocks deep link
  session.setOnline(false);
  await session.logout();
  assert.equal(session.getSnapshot().phase, 'public');
  assert.equal(chStorage.raw(), undefined);
  assert.equal(chFeature.getSnapshot().history, undefined);
  session.openLink('drmayday://clinical-history');
  assert.equal(session.getSnapshot().phase, 'public');

  // Nurse (dieu_duong) cannot open clinical-history via deep link
  session.setOnline(true);
  await session.login({ phone: nurseAccount.phone, password: mockPassword });
  session.openLink('drmayday://clinical-history');
  assert.equal(session.getSnapshot().phase === 'private' && session.getSnapshot().route, 'home');
});

test('error scenarios 400, 401, 403, 404, 500, and malformed do not pollute cache and 401 invalidates session', async () => {
  const scenarios = [
    ['bad-request', 'validation'],
    ['forbidden', 'forbidden'],
    ['not-found', 'missing'],
    ['server-error', 'server'],
    ['malformed', 'data'],
  ];

  for (const [scenario, expectedIssue] of scenarios) {
    const storage = encryptedStorage();
    const h = harness({ source: new MockClinicalHistorySource(scenario, 0), storage });
    await h.start();
    assert.equal(h.snap().readIssue, expectedIssue);
    assert.equal(h.snap().history, undefined);
    assert.equal(storage.raw(), undefined);
  }

  // 401 invalidates session
  const unauth = harness({ source: new MockClinicalHistorySource('unauthorized', 0) });
  await unauth.start();
  assert.deepEqual(unauth.invalidations, ['expired']);
});
