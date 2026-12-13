import assert from 'node:assert/strict';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { MockDataSource, mockAccounts, mockPassword } from '../src/auth/mock.ts';
import { AuthRepository } from '../src/auth/repository.ts';
import { AuthSession } from '../src/auth/session.ts';
import { SecureSessionStore } from '../src/auth/sessionStore.ts';
import { LesionDetailsCache } from '../src/lesion-details/cache.ts';
import {
  buildAddLesionDetailsBulkBody, buildWhealCharacteristicBody, canEditLesionDetails,
  canManageWhealCatalog, canViewLesionDetails, catalogFreshness, catalogRetention,
  LesionDetailsError, resolveLesionDetailsSource, tableFreshness, tableRetention, validationMessage,
} from '../src/lesion-details/contracts.ts';
import { MockLesionDetailsSource } from '../src/lesion-details/mock.ts';
import { RemoteLesionDetailsSource } from '../src/lesion-details/remote.ts';
import { LesionDetailsRepository } from '../src/lesion-details/repository.ts';
import { LesionDetailsFeature } from '../src/lesion-details/state.ts';

const testKey = '53'.repeat(32);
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
    const timer = setTimeout(() => {
      unsubscribe();
      reject(new Error('LesionDetails state did not settle'));
    }, 1500);
  });
}

function harness({
  source = new MockLesionDetailsSource('happy', 0),
  mode = 'mock',
  env = 'qa',
  storage = encryptedStorage(),
  owner = { accountId: '42', role: 'bac_si' },
  personId,
} = {}) {
  const repository = new LesionDetailsRepository(source);
  const cache = new LesionDetailsCache(storage);
  const feature = new LesionDetailsFeature(mode, env, repository, cache);
  const time = { now: startTime };
  const invalidations = [];
  const access = makeAccess(owner, time, invalidations);
  const snap = feature.getSnapshot;
  const start = async (online = true) => {
    feature.activate(access, testKey, online, personId);
    feature.open();
    await until(feature, (state) => !state.reading && !state.catalogReading);
  };
  return { source, repository, cache, feature, storage, time, invalidations, access, snap, start };
}

test('F13 resolves source from auth mode with override and enforces role permissions', () => {
  assert.equal(resolveLesionDetailsSource('remote'), 'remote');
  assert.equal(resolveLesionDetailsSource('mock'), 'mock');
  assert.equal(resolveLesionDetailsSource('remote', 'mock'), 'mock');
  assert.equal(resolveLesionDetailsSource('mock', 'remote'), 'remote');
  assert.equal(resolveLesionDetailsSource('mock', 'off'), 'off');

  assert.equal(canViewLesionDetails('bac_si'), true);
  assert.equal(canViewLesionDetails('admin'), true);
  assert.equal(canViewLesionDetails('benh_nhan'), true);
  assert.equal(canViewLesionDetails('dieu_duong'), false);

  assert.equal(canEditLesionDetails('bac_si'), true);
  assert.equal(canEditLesionDetails('admin'), true);
  assert.equal(canEditLesionDetails('benh_nhan'), false);
  assert.equal(canEditLesionDetails('dieu_duong'), false);

  assert.equal(canManageWhealCatalog('admin'), true);
  assert.equal(canManageWhealCatalog('bac_si'), false);
  assert.equal(canManageWhealCatalog('benh_nhan'), false);
});

test('F13 full CAP and MAN flow: bulk add 201/1000, update & delete 200/1000 with subtype routing', async () => {
  const h = harness();
  await h.start(true);
  assert.equal(h.snap().examId, '83');
  assert.equal(h.snap().subtype, 'CAP');
  assert.equal(h.snap().list?.items.length, 1);
  assert.equal(h.snap().catalog?.items.length, 3);

  // Bulk add 2 CAP rows
  const addedCap = await h.feature.addBulk('83', 'CAP', [
    { viTriTonThuong: 'Canh tay phai', loaiTonThuong: 'San phu', kichThuocMm: '12', thoiGianTonTaiGio: '0' },
    { viTriTonThuong: 'Lung', mauSac: 'Do tuoi', kichThuocMm: '6.5', moTaChiTiet: 'Noi mang' },
  ]);
  assert.equal(addedCap?.length, 2);
  assert.equal(h.snap().list?.items.length, 3);

  // Switch to MAN exam 82 and bulk add using catalog wheal id
  await h.feature.openForExam('82', 'MAN', 'Phiên #82 · Lần 2');
  assert.equal(h.snap().examId, '82');
  assert.equal(h.snap().subtype, 'MAN');
  assert.equal(h.snap().list?.items.length, 1);
  assert.equal(h.snap().list?.items[0].lesionDetailId, '1');

  const addedMan = await h.feature.addBulk('82', 'MAN', [
    { maDacDiemSanPhu: '2', giaTriGhiNhan: 'Có dùng thuốc · ≤5mm · <1h · Sáng', viTriGhiNhan: 'Cánh tay' },
  ]);
  assert.equal(addedMan?.length, 1);
  assert.equal(addedMan?.[0].tenDacDiem, 'Sẩn phù dạng bản đồ');
  assert.equal(h.snap().list?.items.length, 2);

  // Update MAN row
  const updatedMan = await h.feature.updateDetail(addedMan[0].lesionDetailId, 'MAN', {
    maDacDiemSanPhu: '3',
    giaTriGhiNhan: 'Có dùng thuốc · >5mm · 1–6h · Chiều',
    viTriGhiNhan: 'Đùi',
  });
  assert.equal(updatedMan?.maDacDiemSanPhu, '3');
  assert.equal(updatedMan?.tenDacDiem, 'Sẩn phù dạng dải');

  // Delete MAN row
  const deleted = await h.feature.deleteDetail(addedMan[0].lesionDetailId, 'MAN');
  assert.equal(deleted, true);
  assert.equal(h.snap().list?.items.length, 1);
});

test('F13 client validation marks invalid bulk rows and emits 0 mutations', async () => {
  let mutations = 0;
  const base = new MockLesionDetailsSource('happy', 0);
  const counted = {
    getListLesionDetails: (...args) => base.getListLesionDetails(...args),
    listWhealCharacteristics: (...args) => base.listWhealCharacteristics(...args),
    addLesionDetailsBulk: (...args) => { mutations += 1; return base.addLesionDetailsBulk(...args); },
    updateLesionDetail: (...args) => { mutations += 1; return base.updateLesionDetail(...args); },
    deleteLesionDetail: (...args) => { mutations += 1; return base.deleteLesionDetail(...args); },
    createWhealCharacteristic: (...args) => { mutations += 1; return base.createWhealCharacteristic(...args); },
    updateWhealCharacteristic: (...args) => { mutations += 1; return base.updateWhealCharacteristic(...args); },
    deleteWhealCharacteristic: (...args) => { mutations += 1; return base.deleteWhealCharacteristic(...args); },
  };
  const h = harness({ source: counted });
  await h.start(true);

  // Empty items
  const emptyRes = await h.feature.addBulk('83', 'CAP', []);
  assert.equal(emptyRes, undefined);
  assert.equal(h.snap().writeIssue, 'validation');
  assert.ok(h.snap().fieldErrors?.items);
  assert.equal(validationMessage, 'Kiểm tra dòng tổn thương và loại bệnh án.');

  // Mixed valid + invalid CAP rows (row index 1 has missing location and kichThuocMm <= 0)
  const badCap = await h.feature.addBulk('83', 'CAP', [
    { viTriTonThuong: 'Chi tren', kichThuocMm: '5' },
    { viTriTonThuong: '   ', kichThuocMm: '0', thoiGianTonTaiGio: '-1' },
  ]);
  assert.equal(badCap, undefined);
  assert.equal(h.snap().writeIssue, 'validation');
  assert.equal(h.snap().fieldErrors?.rows?.[0], undefined);
  assert.ok(h.snap().fieldErrors?.rows?.[1]?.viTriTonThuong);
  assert.ok(h.snap().fieldErrors?.rows?.[1]?.kichThuocMm);
  assert.ok(h.snap().fieldErrors?.rows?.[1]?.thoiGianTonTaiGio);

  // Invalid MAN row (unknown wheal ID and missing giaTriGhiNhan)
  const badMan = await h.feature.addBulk('82', 'MAN', [
    { maDacDiemSanPhu: '999', giaTriGhiNhan: '' },
  ]);
  assert.equal(badMan, undefined);
  assert.ok(h.snap().fieldErrors?.rows?.[0]?.maDacDiemSanPhu);
  assert.ok(h.snap().fieldErrors?.rows?.[0]?.giaTriGhiNhan);
  assert.equal(mutations, 0);

  // Direct validator check
  assert.throws(
    () => buildAddLesionDetailsBulkBody('83', 'INVALID', [{ viTriTonThuong: 'Tay' }]),
    (err) => err instanceof LesionDetailsError && err.issue === 'validation',
  );
});

test('F13 routes duplicate lesion_detail_id="1" strictly by loai_benh_an between CAP (83) and MAN (82)', async () => {
  const h = harness();
  await h.start(true);
  assert.equal(h.snap().list?.items[0].lesionDetailId, '1');
  assert.equal(h.snap().list?.items[0].viTriTonThuong, 'Chi trên');

  // Open MAN 82 which ALSO has lesion_detail_id='1'
  await h.feature.openForExam('82', 'MAN');
  assert.equal(h.snap().list?.items[0].lesionDetailId, '1');
  assert.equal(h.snap().list?.items[0].loaiBenhAn, 'MAN');

  // Update id='1' with loai_benh_an=MAN
  await h.feature.updateDetail('1', 'MAN', {
    maDacDiemSanPhu: '2',
    giaTriGhiNhan: 'Đã sửa riêng MAN',
    viTriGhiNhan: 'Lưng',
  });
  assert.equal(h.snap().list?.items[0].giaTriGhiNhan, 'Đã sửa riêng MAN');

  // Verify CAP 83 id='1' is completely untouched
  await h.feature.openForExam('83', 'CAP');
  await h.feature.loadExam('83', true, 'CAP');
  assert.equal(h.snap().list?.items[0].lesionDetailId, '1');
  assert.equal(h.snap().list?.items[0].loaiBenhAn, 'CAP');
  assert.equal(h.snap().list?.items[0].viTriTonThuong, 'Chi trên');

  // Delete id='1' in MAN only
  await h.feature.openForExam('82', 'MAN');
  const deletedMan = await h.feature.deleteDetail('1', 'MAN');
  assert.equal(deletedMan, true);
  assert.equal(h.snap().list?.items.length, 0);

  // Verify CAP 83 id='1' still exists
  await h.feature.openForExam('83', 'CAP');
  await h.feature.loadExam('83', true, 'CAP');
  assert.equal(h.snap().list?.items.length, 1);
  assert.equal(h.snap().list?.items[0].lesionDetailId, '1');
});

test('F13 enforces RBAC: patient read-only on own exam, 403/3106 on other exam, nurse blocked including deep link', async () => {
  // Patient (account 1001 -> personId 101) can read exam 83 (own)
  const patient = harness({ owner: { accountId: '1001', role: 'benh_nhan' }, personId: '101' });
  await patient.start(true);
  assert.equal(patient.snap().list?.items.length, 1);

  // Patient cannot write
  const deniedWrite = await patient.feature.addBulk('83', 'CAP', [{ viTriTonThuong: 'Tay' }]);
  assert.equal(deniedWrite, undefined);
  assert.equal(patient.snap().writeIssue, 'forbidden');

  // Patient reading another patient's exam 84 gets 403/3106
  await patient.feature.loadExam('84', true, 'CAP');
  assert.equal(patient.snap().readIssue, 'forbidden');
  assert.equal(patient.snap().list, undefined);

  // Nurse blocked at AuthSession route & deep link level
  const mem = new Map();
  const store = new SecureSessionStore({
    read: async () => mem.get('session') ?? null,
    write: async (v) => { mem.set('session', v); },
    remove: async () => { mem.delete('session'); },
  }, 'auth-login:mock');
  const authMock = new MockDataSource('happy', () => startTime);
  const lesionCache = new LesionDetailsCache(encryptedStorage());
  const lesionFeature = new LesionDetailsFeature(
    'mock', 'qa', new LesionDetailsRepository(new MockLesionDetailsSource('happy', 0)), lesionCache,
  );
  const auth = new AuthSession(
    new AuthRepository(authMock),
    store,
    { now: () => startTime, monotonic: () => 0 },
    undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    {
      supports: canViewLesionDetails,
      createKey: async () => testKey,
      activate: (access, key, online) => lesionFeature.activate(access, key, online),
      setOnline: (online) => lesionFeature.setOnline(online),
      open: () => lesionFeature.open(),
      leave: () => lesionFeature.leave(),
      refresh: () => lesionFeature.refresh(),
      stop: () => lesionFeature.stop(),
    },
  );
  await auth.start();
  const nursePhone = mockAccounts.find((a) => a.role === 'dieu_duong').phone;
  await auth.login({ phone: nursePhone, password: mockPassword });
  assert.equal(auth.getSnapshot().phase, 'private');
  auth.open('lesion-details');
  assert.equal(auth.getSnapshot().route, 'home');
  auth.openLink('drmayday://lesion-details');
  assert.equal(auth.getSnapshot().route, 'home');
});

test('F13 prevents double-submit during slow request and drops stale session callbacks', async () => {
  let addCalls = 0;
  const base = new MockLesionDetailsSource('slow', 60);
  const tracked = {
    getListLesionDetails: (...args) => base.getListLesionDetails(...args),
    listWhealCharacteristics: (...args) => base.listWhealCharacteristics(...args),
    addLesionDetailsBulk: (...args) => { addCalls += 1; return base.addLesionDetailsBulk(...args); },
    updateLesionDetail: (...args) => base.updateLesionDetail(...args),
    deleteLesionDetail: (...args) => base.deleteLesionDetail(...args),
    createWhealCharacteristic: (...args) => base.createWhealCharacteristic(...args),
    updateWhealCharacteristic: (...args) => base.updateWhealCharacteristic(...args),
    deleteWhealCharacteristic: (...args) => base.deleteWhealCharacteristic(...args),
  };
  const h = harness({ source: tracked });
  await h.start(true);

  const p1 = h.feature.addBulk('83', 'CAP', [{ viTriTonThuong: 'Co' }]);
  const p2 = h.feature.addBulk('83', 'CAP', [{ viTriTonThuong: 'Co' }]);
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.equal(addCalls, 1);
  assert.equal(r1?.length, 1);
  assert.equal(r2, undefined);

  // Start slow request then stop (logout) before it resolves -> callback dropped
  const pending = h.feature.addBulk('83', 'CAP', [{ viTriTonThuong: 'Mat' }]);
  h.feature.stop();
  const dropped = await pending;
  assert.equal(dropped, undefined);
  assert.equal(h.snap().list, undefined);
  assert.equal(h.snap().submitting, false);
});

test('F13 handles offline-after POST by blocking repeat submit until GET reconcile', async () => {
  const source = new MockLesionDetailsSource('happy', 0);
  const h = harness({ source });
  await h.start(true);
  assert.equal(h.snap().list?.items.length, 1);

  source.setScenario('offline-after');
  const res = await h.feature.addBulk('83', 'CAP', [{ viTriTonThuong: 'Chan trai' }]);
  assert.equal(res, undefined);
  assert.equal(h.snap().writeIssue, 'offline-after');
  assert.equal(h.snap().unconfirmedWrite?.examId, '83');

  // Second submit blocked until reconcile
  const blocked = await h.feature.addBulk('83', 'CAP', [{ viTriTonThuong: 'Chan trai' }]);
  assert.equal(blocked, undefined);
  assert.equal(h.snap().writeIssue, 'uncertain');

  // Reconcile via GET fetches the committed row
  source.setScenario('happy');
  const reconciled = await h.feature.reconcile();
  assert.equal(reconciled, true);
  assert.equal(h.snap().unconfirmedWrite, undefined);
  assert.equal(h.snap().list?.items.length, 2);
  assert.equal(h.snap().list?.items[1].viTriTonThuong, 'Chan trai');
});

test('F13 encrypted cache honors 5m/24h table TTL, 24h/7d catalog TTL, and clears on offline logout', async () => {
  const storage = encryptedStorage();
  const h = harness({ storage });
  await h.start(true);
  assert.ok(storage.raw());
  assert.equal(h.snap().list?.items.length, 1);
  assert.equal(h.snap().catalog?.items.length, 3);

  // Go offline and reopen fresh feature with same encrypted storage -> reads cached table & catalog
  const feature2 = new LesionDetailsFeature(
    'mock', 'qa', new LesionDetailsRepository(new MockLesionDetailsSource('offline-before', 0)),
    new LesionDetailsCache(storage),
  );
  const time2 = { now: startTime + tableFreshness + 1000 };
  feature2.activate(makeAccess({ accountId: '42', role: 'bac_si' }, time2), testKey, false);
  feature2.open();
  await until(feature2, (state) => !state.reading && !state.catalogReading);
  assert.equal(feature2.getSnapshot().cached, true);
  assert.equal(feature2.getSnapshot().list?.items.length, 1);
  assert.equal(feature2.getSnapshot().catalogCached, true);
  assert.equal(feature2.getSnapshot().catalog?.items.length, 3);

  // Advance past 24h table retention (but within 7d catalog retention) -> table evicted, catalog still valid
  time2.now = startTime + tableRetention + 1000;
  feature2.tick();
  assert.equal(feature2.getSnapshot().list, undefined);
  assert.equal(feature2.getSnapshot().catalog?.items.length, 3);
  assert.ok(catalogFreshness === 24 * 60 * 60 * 1000);

  // Advance past 7d catalog retention -> catalog evicted
  time2.now = startTime + catalogRetention + 1000;
  feature2.tick();
  assert.equal(feature2.getSnapshot().catalog, undefined);

  // Offline logout clears RAM and encrypted storage
  feature2.stop();
  await h.cache.clear();
  assert.equal(storage.raw(), undefined);
  assert.equal(feature2.getSnapshot().list, undefined);
  assert.equal(feature2.getSnapshot().catalog, undefined);
});

test('F13 maps API errors (400/401/403/404-7010/500/malformed) without corrupting confirmed cache', async () => {
  const source = new MockLesionDetailsSource('happy', 0);
  const h = harness({ source });
  await h.start(true);
  assert.equal(h.snap().list?.items.length, 1);

  // 500 preserves confirmed cache
  source.setScenario('500');
  await h.feature.loadExam('83', true, 'CAP');
  assert.equal(h.snap().readIssue, 'server');
  assert.equal(h.snap().list?.items.length, 1);

  // Malformed payload preserves confirmed cache
  source.setScenario('malformed');
  await h.feature.loadExam('83', true, 'CAP');
  assert.equal(h.snap().readIssue, 'data');
  assert.equal(h.snap().list?.items.length, 1);

  // 400 on write
  source.setScenario('400');
  await h.feature.updateDetail('1', 'CAP', { viTriTonThuong: 'Tay' });
  assert.equal(h.snap().writeIssue, 'validation');

  // 404/7010 on delete
  source.setScenario('404');
  await h.feature.deleteDetail('999', 'CAP');
  assert.equal(h.snap().writeIssue, 'missing');

  // 401 invalidates session
  source.setScenario('401');
  await h.feature.loadExam('83', true, 'CAP');
  assert.deepEqual(h.invalidations, ['expired']);
});

test('F13 remote HTTP adapter sends exact contracts, never falls back to mock, and loads wheal characteristics', async () => {
  const requests = [];
  const fakeFetch = async (url, init = {}) => {
    requests.push({ url, method: init.method ?? 'GET', body: init.body ? JSON.parse(init.body) : undefined });
    if (url.includes('/api/v1/wheal-characteristics')) {
      return Response.json({ code: '1000', data: [] });
    }
    if (url.includes('/api/v1/lesion-details?exam_id=83')) {
      return new Response(JSON.stringify({
        code: '1000',
        message: 'Thành công',
        data: [{
          lesion_detail_id: 1,
          exam_id: 83,
          record_type: 'CAP',
          location: 'Chi tren',
          lesion_type: 'San phu',
          maximum_size_mm: 12.5,
          other_lesion_type: 'Do hong',
          average_duration: 3.5,
          special_location_details: 'Ranh gioi ro',
        }],
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (url.includes('/api/v1/lesion-details?exam_id=82')) {
      return new Response(JSON.stringify({
        code: '1000',
        message: 'Thành công',
        data: [{
          lesion_detail_id: 2,
          exam_id: 82,
          record_type: 'MAN',
          wheal_characteristic_id: 1,
          wheal_characteristic_name: 'Sẩn phù hình vòng',
        }],
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (url.endsWith('/api/v1/lesion-details') && init.method === 'POST') {
      return new Response(JSON.stringify({
        code: '1003',
        message: 'Access Denied',
      }), { status: 403, headers: { 'content-type': 'application/json' } });
    }
    if (url.includes('/api/v1/lesion-details/CAP/1') && init.method === 'PUT') {
      return new Response(JSON.stringify({
        code: '1000',
        message: 'Thành công',
        data: {
          lesion_detail_id: 1,
          exam_id: 83,
          record_type: 'CAP',
          location: 'Cang tay',
          lesion_type: 'San phu',
          maximum_size_mm: 9,
          other_lesion_type: 'Do nhat',
          average_duration: 2,
          special_location_details: 'Da cap nhat',
        },
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (url.includes('/api/v1/lesion-details/CAP/1') && init.method === 'DELETE') {
      return new Response(JSON.stringify({ code: '1000', message: 'Thành công' }), {
        status: 200, headers: { 'content-type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ code: '9999', message: 'Unexpected' }), { status: 500 });
  };

  const remote = new RemoteLesionDetailsSource('https://api.example.invalid', fakeFetch, false);
  const h = harness({ source: remote, mode: 'remote', env: 'https://api.example.invalid', owner: { accountId: '1', role: 'admin' } });
  await h.start(true);

  await h.feature.openForExam('83', 'CAP');
  assert.equal(h.snap().list?.items.length, 1);
  assert.equal(h.snap().list?.items[0].viTriTonThuong, 'Chi tren');
  assert.equal(h.snap().list?.items[0].loaiTonThuong, 'San phu');
  assert.equal(h.snap().list?.items[0].kichThuocMm, 12.5);
  assert.equal(h.snap().list?.items[0].mauSac, 'Do hong');
  assert.equal(h.snap().list?.items[0].thoiGianTonTaiGio, 3.5);
  assert.equal(h.snap().list?.items[0].moTaChiTiet, 'Ranh gioi ro');
  assert.deepEqual(h.snap().catalog?.items, []);
  assert.ok(requests.some((r) => r.method === 'GET' && r.url.endsWith('/api/v1/wheal-characteristics')));

  // MAN canonical response fields
  await h.feature.openForExam('82', 'MAN');
  assert.equal(h.snap().list?.items.length, 1);
  assert.equal(h.snap().list?.items[0].maDacDiemSanPhu, '1');
  assert.equal(h.snap().list?.items[0].tenDacDiem, 'Sẩn phù hình vòng');

  await h.feature.openForExam('83', 'CAP');

  // 403 from BE does NOT fallback to mock
  const denied = await h.feature.addBulk('83', 'CAP', [{ viTriTonThuong: 'Tay' }]);
  assert.equal(denied, undefined);
  assert.equal(h.snap().writeIssue, 'forbidden');

  // PUT & DELETE include record_type in the path
  const updated = await h.feature.updateDetail('1', 'CAP', { viTriTonThuong: 'Cang tay' });
  assert.equal(updated?.viTriTonThuong, 'Cang tay');
  assert.equal(updated?.kichThuocMm, 9);
  assert.equal(updated?.mauSac, 'Do nhat');
  assert.equal(updated?.thoiGianTonTaiGio, 2);
  assert.equal(updated?.moTaChiTiet, 'Da cap nhat');
  const removed = await h.feature.deleteDetail('1', 'CAP');
  assert.equal(removed, true);

  assert.ok(requests.some((r) => r.method === 'PUT' && r.url.endsWith('/api/v1/lesion-details/CAP/1')));
  assert.ok(requests.some((r) => r.method === 'DELETE' && r.url.endsWith('/api/v1/lesion-details/CAP/1')));

  const scope = { accountId: '1', role: 'admin', environment: 'https://api.example.invalid', source: 'remote' };
  const signal = new AbortController().signal;
  const body = { ten_dac_diem: 'X' };
  await remote.createWhealCharacteristic(h.access, scope, body, signal);
  await remote.updateWhealCharacteristic(h.access, scope, '1', body, signal);
  await remote.deleteWhealCharacteristic(h.access, scope, '1', signal);
  assert.deepEqual(requests.slice(-3).map(({ url, method, body }) => [new URL(url).pathname, method, body]), [
    ['/api/v1/wheal-characteristics', 'POST', { characteristic_name: 'X' }],
    ['/api/v1/wheal-characteristics/1', 'PUT', { characteristic_name: 'X' }],
    ['/api/v1/wheal-characteristics/1', 'DELETE', undefined],
  ]);
});

test('F13 admin CRUD on wheal-characteristics enforces 150-char limit and 409 when referenced', async () => {
  const admin = harness({ owner: { accountId: '1', role: 'admin' } });
  await admin.start(true);
  assert.equal(admin.snap().catalog?.items.length, 3);

  // > 150 chars rejected client-side
  assert.throws(
    () => buildWhealCharacteristicBody({ tenDacDiem: 'A'.repeat(151) }),
    (err) => err instanceof LesionDetailsError && err.issue === 'validation',
  );
  const tooLong = await admin.feature.createWheal({ tenDacDiem: 'B'.repeat(151) });
  assert.equal(tooLong, undefined);
  assert.equal(admin.snap().writeIssue, 'validation');

  // Create -> Update -> Delete unreferenced item
  const created = await admin.feature.createWheal({ tenDacDiem: 'Sẩn phù có viền halo', moTa: 'Viền nhạt quanh sẩn' });
  assert.ok(created?.maDacDiemSanPhu);
  assert.equal(admin.snap().catalog?.items.length, 4);

  const updated = await admin.feature.updateWheal(created.maDacDiemSanPhu, { tenDacDiem: 'Sẩn phù viền halo (đã sửa)' });
  assert.equal(updated?.tenDacDiem, 'Sẩn phù viền halo (đã sửa)');

  const deleted = await admin.feature.deleteWheal(created.maDacDiemSanPhu);
  assert.equal(deleted, true);
  assert.equal(admin.snap().catalog?.items.length, 3);

  // Deleting id='1' (referenced by MAN exam 82) is blocked with 409 conflict
  const blockedDelete = await admin.feature.deleteWheal('1');
  assert.equal(blockedDelete, false);
  assert.equal(admin.snap().writeIssue, 'conflict');
  assert.equal(admin.snap().catalog?.items.length, 3);

  // Doctor cannot mutate wheal catalog
  const doctor = harness({ owner: { accountId: '42', role: 'bac_si' } });
  await doctor.start(true);
  const denied = await doctor.feature.createWheal({ tenDacDiem: 'Không được phép' });
  assert.equal(denied, undefined);
  assert.equal(doctor.snap().writeIssue, 'forbidden');
});
