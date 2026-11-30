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
import { PrescriptionsCache } from '../src/prescriptions/cache.ts';
import {
  buildItemWireBody, buildUpdatePrescriptionBody, buildUpsertStopBody, canManageMedicines,
  canReadPrescriptions, canWritePrescriptions, defaultTwoStopRows, normalizeMedicineCode,
  prescriptionsRetention, resolvePrescriptionsSource, validatePrescriptionDraft, validateStopDraft,
  validationErrorMessage,
} from '../src/prescriptions/contracts.ts';
import { MockPrescriptionsSource } from '../src/prescriptions/mock.ts';
import { RemotePrescriptionsSource } from '../src/prescriptions/remote.ts';
import {
  createQaPrescriptionsVerifier, createRemotePrescriptionsVerifier, PrescriptionsRepository,
} from '../src/prescriptions/repository.ts';
import { PrescriptionsFeature } from '../src/prescriptions/state.ts';

const baseTime = 1_800_000_000_000;
const keyA = '31'.repeat(32);
const keyB = '32'.repeat(32);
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
  const medicalRecordsRepo = new MedicalRecordsRepository(new MockMedicalRecordsSource('happy', 0));
  const profileRepo = new ProfileRepository(new MockProfileSource('happy', async () => {}, [unassignedDoctor]));
  const rxSource = new MockPrescriptionsSource(scenario, delay);
  const verifier = createQaPrescriptionsVerifier(encountersRepo, medicalRecordsRepo, profileRepo, qaDoctorEmployees);
  const repo = new PrescriptionsRepository(rxSource, verifier);
  const cache = new PrescriptionsCache(storage);
  const feature = new PrescriptionsFeature('mock', 'qa', repo, cache);
  return { clock, encountersRepo, medicalRecordsRepo, profileRepo, rxSource, repo, cache, storage, feature };
}

test('F18 source resolution, RBAC helpers, leading-zero ma_thuoc, STT 179 default rows and pure validation', () => {
  assert.equal(resolvePrescriptionsSource('remote'), 'remote');
  assert.equal(resolvePrescriptionsSource('mock'), 'mock');
  assert.equal(resolvePrescriptionsSource('remote', 'off'), 'off');
  assert.equal(resolvePrescriptionsSource('remote', 'mock'), 'mock');

  assert.equal(canReadPrescriptions('bac_si'), true);
  assert.equal(canReadPrescriptions('admin'), true);
  assert.equal(canReadPrescriptions('benh_nhan'), true);
  assert.equal(canReadPrescriptions('dieu_duong'), false);
  assert.equal(canWritePrescriptions('bac_si'), true);
  assert.equal(canWritePrescriptions('admin'), true);
  assert.equal(canWritePrescriptions('benh_nhan'), false);
  assert.equal(canManageMedicines('admin', 'mock'), true);
  assert.equal(canManageMedicines('admin', 'remote'), true);
  assert.equal(canManageMedicines('bac_si', 'mock'), false);

  assert.equal(normalizeMedicineCode(' 00123 '), '00123');
  assert.equal(normalizeMedicineCode('001'), '001');
  assert.equal(defaultTwoStopRows().length, 2);

  // Empty items -> validationErrorMessage
  const emptyCheck = validatePrescriptionDraft(
    { ngayKeDon: '', trangThaiDon: 'DANG_DIEU_TRI', ghiChuDieuTri: '', selectedGroups: [], items: [] },
    { requireItems: true },
  );
  assert.equal(emptyCheck.ok, false);
  assert.equal(emptyCheck.message, validationErrorMessage);

  // XOR violation (both ma_thuoc and ten_thuoc_bo_sung) -> validationErrorMessage
  const xorCheck = validatePrescriptionDraft({
    ngayKeDon: '',
    trangThaiDon: 'DANG_DIEU_TRI',
    ghiChuDieuTri: '',
    selectedGroups: [],
    items: [{ mode: 'catalog', maThuoc: '001', tenThuocBoSung: 'Bilastine', lieuDung: '1v', thoiGianDung: '7d', maKeHoachDieuTri: '' }],
  }, { requireItems: true });
  assert.equal(xorCheck.ok, false);
  assert.equal(xorCheck.message, validationErrorMessage);

  // Wire builders omit unused XOR key and omit items when includeItems=false
  const itemWire = buildItemWireBody({
    mode: 'catalog', maThuoc: '001', tenThuocBoSung: '', lieuDung: '1v', thoiGianDung: '14 ngày', maKeHoachDieuTri: '',
  });
  assert.equal(itemWire.ma_thuoc, '001');
  assert.equal('ten_thuoc_bo_sung' in itemWire, false);
  assert.equal('ma_ke_hoach_dieu_tri' in itemWire, false);

  const metaOnly = buildUpdatePrescriptionBody({
    ngayKeDon: '', trangThaiDon: 'HOAN_THANH', ghiChuDieuTri: 'Ghi chú mới', selectedGroups: [], items: [],
  }, false);
  assert.equal('items' in metaOnly, false);
  assert.equal(metaOnly.trang_thai_don, 'HOAN_THANH');

  // Stop validation: Khac requires muc_dich_khac_ghi_ro; non-Khac omits muc_dich_khac_ghi_ro
  const stopBad = validateStopDraft({
    ngungThuocLanSau: true,
    instructions: [{ thuocCanNgung: 'Cetirizine', ngungTuNgay: '2026-12-01', thoiGianNgungNgay: '5', mucDich: 'Khac', mucDichKhacGhiRo: '' }],
  });
  assert.equal(stopBad.ok, false);
  assert.equal(stopBad.message, validationErrorMessage);

  const stopWireNonOther = buildUpsertStopBody('1', {
    ngungThuocLanSau: true,
    instructions: [{ thuocCanNgung: 'Cetirizine', ngungTuNgay: '', thoiGianNgungNgay: '3', mucDich: 'Test kich thich', mucDichKhacGhiRo: 'phải bị bỏ' }],
  });
  assert.equal('muc_dich_khac_ghi_ro' in stopWireNonOther.instructions[0], false);

  const stopWireClear = buildUpsertStopBody('1', { ngungThuocLanSau: false, instructions: [] });
  assert.deepEqual(stopWireClear, { don_thuoc_id: 1, instructions: [] });
});

test('F18 create prescription with leading-zero code, PUT omitting items keeps items, PUT with items replaces all', async () => {
  const { clock, feature } = qaHarness();
  const doctor = { accountId: '42', role: 'bac_si', expiresAt: baseTime + 3_600_000 };
  feature.activate(makeAccess(doctor, clock), keyA, true);

  // Exam 81 starts empty
  await feature.open({ examId: '81', recordId: '61', origin: 'encounters' });
  assert.deepEqual(feature.getSnapshot().prescriptions, []);

  // Build prescription using STT 161-177 helpers + leading-zero code "001"
  feature.toggleGroup('Khang histamine H1 TH2');
  feature.addQuickDrug('Khang histamine H1 TH2', 'Bilastine 20mg', '001');
  feature.updateItem(0, { lieuDung: '20mg/ngày', thoiGianDung: '14 ngày' });
  feature.addQuickDrug('Sinh hoc/dich', 'Omalizumab');
  feature.updateItem(1, { lieuDung: '300mg/4 tuần', thoiGianDung: '3 tháng' });
  feature.updateDraft({ ghiChuDieuTri: 'Theo dõi đáp ứng lâm sàng.' });

  await feature.createPrescription();
  let snap = feature.getSnapshot();
  assert.equal(snap.writeIssue, undefined);
  assert.equal(snap.prescriptions.length, 1);
  assert.equal(snap.prescriptions[0].items[0].maThuoc, '001');
  assert.equal(snap.prescriptions[0].items[1].tenThuocBoSung, 'Omalizumab');

  // PUT omitting items: updates notes & status while preserving all 2 items
  feature.updateDraft({ trangThaiDon: 'HOAN_THANH', ghiChuDieuTri: 'Đã hoàn tất đợt 1.' });
  await feature.updatePrescription(false);
  snap = feature.getSnapshot();
  assert.equal(snap.prescriptions[0].trangThaiDon, 'HOAN_THANH');
  assert.equal(snap.prescriptions[0].ghiChuDieuTri, 'Đã hoàn tất đợt 1.');
  assert.equal(snap.prescriptions[0].items.length, 2);
  assert.equal(snap.prescriptions[0].items[0].maThuoc, '001');

  // PUT sending items: replaces the whole items list
  feature.removeItem(1);
  feature.updateItem(0, { lieuDung: '40mg/ngày' });
  await feature.updatePrescription(true);
  snap = feature.getSnapshot();
  assert.equal(snap.prescriptions[0].items.length, 1);
  assert.equal(snap.prescriptions[0].items[0].lieuDung, '40mg/ngày');

  feature.beginNewPrescription();
  assert.equal(feature.getSnapshot().creatingNew, true);
  assert.equal(feature.getSnapshot().draft.ghiChuDieuTri, '');
  assert.deepEqual(feature.getSnapshot().draft.selectedGroups, []);
  assert.equal(feature.getSnapshot().draft.items[0].maThuoc, '');
  assert.equal(feature.addQuickDrug('Uc che mien dich', 'Cyclosporin A'), 0);
  assert.equal(feature.addQuickDrug('Uc che mien dich', ''), 1);
  assert.deepEqual(feature.getSnapshot().draft.items.map((item) => item.tenThuocBoSung), ['Cyclosporin A', '']);
  await feature.selectPrescription(snap.prescriptions[0].prescriptionId);
  assert.equal(feature.getSnapshot().creatingNew, false);
  assert.equal(feature.getSnapshot().draft.items[0].lieuDung, '40mg/ngày');
});

test('F18 business errors 8001, 8003, 8004, 8005, 8201, 8202 and client validation zero-mutation guard', async () => {
  const { clock, repo, feature } = qaHarness();
  const doctor = { accountId: '42', role: 'bac_si', expiresAt: baseTime + 3_600_000 };
  const access = makeAccess(doctor, clock);
  const scope = { accountId: '42', role: 'bac_si', source: 'mock', environment: 'qa' };
  const signal = new AbortController().signal;

  // Direct server-side contract codes
  await assert.rejects(
    repo.createPrescription(access, scope, { record_id: 61, phien_kham_id: 81, items: [] }, signal),
    { issue: 'items-empty', code: '8001' },
  );
  await assert.rejects(
    repo.createPrescription(access, scope, {
      record_id: 61,
      phien_kham_id: 81,
      items: [{ ma_thuoc: '001', ten_thuoc_bo_sung: 'Trùng', lieu_dung: '1v', thoi_gian_dung: '7d' }],
    }, signal),
    { issue: 'item-conflict', code: '8004' },
  );
  await assert.rejects(
    repo.createPrescription(access, scope, {
      record_id: 61,
      phien_kham_id: 81,
      items: [{ ma_thuoc: 'KHONG_TON_TAI', lieu_dung: '1v', thoi_gian_dung: '7d' }],
    }, signal),
    { issue: 'med-not-found', code: '8005' },
  );
  await assert.rejects(
    repo.updatePrescription(access, scope, '9999', { ghi_chu_dieu_tri: 'x' }, signal),
    { issue: 'missing', code: '8003' },
  );
  await assert.rejects(
    repo.upsertStopMedication(access, scope, {
      don_thuoc_id: 1,
      instructions: [{ thuoc_can_ngung: 'Cetirizine', muc_dich: 'Khac' }],
    }, signal),
    { issue: 'stop-other-required', code: '8201' },
  );
  await assert.rejects(
    repo.upsertStopMedication(access, scope, {
      don_thuoc_id: 1,
      instructions: [{ thuoc_can_ngung: 'Cetirizine', muc_dich: 'SaiEnum' }],
    }, signal),
    { issue: 'stop-purpose-invalid', code: '8202' },
  );

  // Client-side validation emits 0 mutations and returns exact §3 message
  feature.activate(access, keyA, true);
  await feature.open({ examId: '81', recordId: '61', origin: 'encounters' });
  feature.removeItem(0);
  await feature.createPrescription();
  assert.equal(feature.getSnapshot().writeIssue, 'validation');
  assert.equal(feature.getSnapshot().notice, validationErrorMessage);
  assert.deepEqual(feature.getSnapshot().prescriptions, []);
});

test('F18 stop instructions default 2 rows, Khac toggle auto-clear, and instructions=[] preserves prescription items', async () => {
  const { clock, feature } = qaHarness();
  const doctor = { accountId: '42', role: 'bac_si', expiresAt: baseTime + 3_600_000 };
  feature.activate(makeAccess(doctor, clock), keyA, true);

  // Exam 82 has prescription #1 with 1 item (QA01) and 1 stop instruction
  await feature.open({ examId: '82', recordId: '61', origin: 'encounters' });
  let snap = feature.getSnapshot();
  assert.equal(snap.prescriptions[0].items.length, 1);
  assert.equal(snap.stops['1'].instructions.length, 1);

  // Clear all stop instructions using instructions=[] (toggle Không)
  feature.setStopEnabled(false);
  await feature.saveStopInstructions();
  await feature.refresh(true);
  snap = feature.getSnapshot();
  assert.equal(snap.prescriptions[0].ngungThuocLanSau, false);
  assert.deepEqual(snap.stops['1'].instructions, []);
  // Items must still be intact!
  assert.equal(snap.prescriptions[0].items.length, 1);
  assert.equal(snap.prescriptions[0].items[0].maThuoc, 'QA01');

  // Re-enabling Có when empty defaults to 2 rows (STT 179)
  feature.setStopEnabled(true);
  assert.equal(feature.getSnapshot().stopDraft.instructions.length, 2);
  feature.updateStopRow(0, { thuocCanNgung: 'Bilastine', mucDich: 'Khac', mucDichKhacGhiRo: 'Chuẩn bị test da' });
  feature.removeStopRow(1);
  await feature.saveStopInstructions();
  assert.equal(feature.getSnapshot().stops['1'].instructions[0].mucDichKhacGhiRo, 'Chuẩn bị test da');

  // Switching away from Khac auto-clears mucDichKhacGhiRo
  feature.updateStopRow(0, { mucDich: 'Test kich thich' });
  assert.equal(feature.getSnapshot().stopDraft.instructions[0].mucDichKhacGhiRo, '');
  await feature.saveStopInstructions();
  assert.equal(feature.getSnapshot().stops['1'].instructions[0].mucDich, 'Test kich thich');
  assert.equal(feature.getSnapshot().stops['1'].instructions[0].mucDichKhacGhiRo, null);
});

test('F18 QA medicine catalog CRUD preserves leading zeros, blocks 409 when referenced, and restricts to admin', async () => {
  const { clock, repo, feature } = qaHarness();
  const admin = { accountId: '44', role: 'admin', expiresAt: baseTime + 3_600_000 };
  const adminAccess = makeAccess(admin, clock);
  const adminScope = { accountId: '44', role: 'admin', source: 'mock', environment: 'qa' };
  const doctorScope = { accountId: '42', role: 'bac_si', source: 'mock', environment: 'qa' };
  const signal = new AbortController().signal;

  feature.activate(adminAccess, keyA, true);
  await feature.open({ examId: '82', recordId: '61', origin: 'encounters' });

  // Create medicine with leading zeros
  feature.updateMedicineDraft({ maThuoc: '0099', tenThuoc: 'Fexofenadine 180mg', hoatChat: 'Fexofenadine', nhomDieuTri: 'Khang histamine H1 TH2' });
  await feature.saveMedicine();
  const fetched = await repo.getMedicine(adminAccess, adminScope, '0099', signal);
  assert.equal(fetched.maThuoc, '0099');
  assert.equal(fetched.tenThuoc, 'Fexofenadine 180mg');

  // Duplicate code -> 409 conflict
  await assert.rejects(
    repo.createMedicine(adminAccess, adminScope, { ma_thuoc: '0099', ten_thuoc: 'Trùng' }, signal),
    { issue: 'conflict', status: 409 },
  );

  // Update preserves key
  feature.startEditMedicine(fetched);
  feature.updateMedicineDraft({ tenThuoc: 'Fexofenadine 180mg (Cập nhật)' });
  await feature.saveMedicine();
  assert.equal((await repo.getMedicine(adminAccess, adminScope, '0099', signal)).tenThuoc, 'Fexofenadine 180mg (Cập nhật)');

  // Delete referenced medicine QA01 -> 409 conflict
  await feature.deleteMedicine('QA01');
  assert.equal(feature.getSnapshot().writeIssue, 'conflict');
  assert.equal(feature.getSnapshot().medicines.some((m) => m.maThuoc === 'QA01'), true);

  // Delete unreferenced QA99 -> succeeds
  await feature.deleteMedicine('QA99');
  assert.equal(feature.getSnapshot().writeIssue, undefined);
  assert.equal(feature.getSnapshot().medicines.some((m) => m.maThuoc === 'QA99'), false);

  // Doctor cannot mutate catalog
  await assert.rejects(
    repo.deleteMedicine(makeAccess({ accountId: '42', role: 'bac_si', expiresAt: baseTime + 3_600_000 }, clock), doctorScope, '0099', signal),
    { issue: 'forbidden', code: '3102' },
  );
});

test('F18 remote adapter calls 5 real endpoints with Long IDs, covers 5 /medicines operations, never falls back to mock', async () => {
  const clock = { now: baseTime };
  const calls = [];
  const fakeFetch = async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method ?? 'GET', body: init.body ? JSON.parse(String(init.body)) : undefined });
    const text = String(url);
    if (text.endsWith('/api/v1/medical-records/by-patient/541/history')) {
      return new Response(JSON.stringify({
        code: '1000',
        message: 'OK',
        data: [{ record_id: 61, loai_benh_an: 'MAN', exam_id: 82, lan_kham_thu: 2, ngay_kham: '2026-11-25' }],
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (text.includes('/api/v1/prescriptions/stop-instructions') && (init.method ?? 'GET') === 'GET') {
      return new Response(JSON.stringify({
        code: '1000',
        message: 'OK',
        data: { don_thuoc_id: '10', ngung_thuoc_lan_sau: false, instructions: [] },
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (text.includes('/api/v1/prescriptions/stop-instructions') && init.method === 'PUT') {
      return new Response(JSON.stringify({
        code: '1000',
        message: 'OK',
        data: { don_thuoc_id: '10', ngung_thuoc_lan_sau: false, instructions: [] },
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (text.endsWith('/api/v1/prescriptions') && init.method === 'POST') {
      return new Response(JSON.stringify({
        code: '1001',
        message: 'Created',
        data: {
          prescription_id: '10', record_id: '61', phien_kham_id: '82', ngay_ke_don: '2026-11-27',
          trang_thai_don: 'DANG_DIEU_TRI', ghi_chu_dieu_tri: 'Remote', ngung_thuoc_lan_sau: false,
          items: [{ chi_tiet_id: '1', ma_thuoc: '001', lieu_dung: '1v', thoi_gian_dung: '7d' }],
        },
      }), { status: 201, headers: { 'content-type': 'application/json' } });
    }
    if (text.includes('/api/v1/prescriptions/10') && init.method === 'PUT') {
      return new Response(JSON.stringify({
        code: '1000',
        message: 'OK',
        data: {
          prescription_id: '10', record_id: '61', phien_kham_id: '82', ngay_ke_don: '2026-11-27',
          trang_thai_don: 'HOAN_THANH', ghi_chu_dieu_tri: 'Updated', ngung_thuoc_lan_sau: false,
          items: [{ chi_tiet_id: '1', ma_thuoc: '001', lieu_dung: '1v', thoi_gian_dung: '7d' }],
        },
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (text.includes('/api/v1/prescriptions?')) {
      return new Response(JSON.stringify({ code: '1000', message: 'OK', data: [] }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return new Response(JSON.stringify({ code: '9999', message: 'Unexpected' }), { status: 500 });
  };

  const remote = new RemotePrescriptionsSource('https://api.example.test', fakeFetch, false);
  const doctor = { accountId: '42', role: 'bac_si', expiresAt: baseTime + 3_600_000 };
  const access = makeAccess(doctor, clock);
  const scope = { accountId: '42', role: 'bac_si', source: 'remote', environment: 'https://api.example.test' };
  const signal = new AbortController().signal;

  await remote.listMedicines(access, scope, undefined, signal);
  await remote.getMedicine(access, scope, '001', signal);
  await remote.createMedicine(access, scope, { ma_thuoc: '001', ten_thuoc: 'A' }, signal);
  await remote.updateMedicine(access, scope, '001', { ten_thuoc: 'B' }, signal);
  await remote.deleteMedicine(access, scope, '001', signal);
  assert.deepEqual(calls.splice(0).map(({ url, method }) => [new URL(url).pathname, method]), [
    ['/api/v1/medicines', 'GET'],
    ['/api/v1/medicines/001', 'GET'],
    ['/api/v1/medicines', 'POST'],
    ['/api/v1/medicines/001', 'PUT'],
    ['/api/v1/medicines/001', 'DELETE'],
  ]);

  // 5 real endpoints serialize Long IDs and correct /prescriptions/stop-instructions path
  const medRepo = new MedicalRecordsRepository(new RemoteMedicalRecordsSource('https://api.example.test', fakeFetch, false));
  const profileRepo = new ProfileRepository(new MockProfileSource('happy', async () => {}));
  const repo = new PrescriptionsRepository(remote, createRemotePrescriptionsVerifier(medRepo, profileRepo));

  await repo.createPrescription(access, scope, {
    record_id: 61, phien_kham_id: 82, items: [{ ma_thuoc: '001', lieu_dung: '1v', thoi_gian_dung: '7d' }],
  }, signal);
  assert.equal(calls.at(-1).body.record_id, 61);
  assert.equal(calls.at(-1).body.phien_kham_id, 82);
  assert.equal(calls.at(-1).body.items[0].ma_thuoc, '001');

  await repo.updatePrescription(access, scope, '10', { trang_thai_don: 'HOAN_THANH', ghi_chu_dieu_tri: 'Updated' }, signal);
  assert.equal(calls.at(-1).url, 'https://api.example.test/api/v1/prescriptions/10');
  assert.equal('items' in calls.at(-1).body, false);

  await repo.upsertStopMedication(access, scope, { don_thuoc_id: 10, instructions: [] }, signal);
  assert.equal(calls.at(-1).url, 'https://api.example.test/api/v1/prescriptions/stop-instructions');
  assert.equal(calls.at(-1).body.don_thuoc_id, 10);

  await repo.getStopMedication(access, scope, '10', signal);
  assert.equal(calls.at(-1).url, 'https://api.example.test/api/v1/prescriptions/stop-instructions?don_thuoc_id=10');

  // Remote patient verifier uses personId (541), NOT accountId (41)
  const patient = { accountId: '41', role: 'benh_nhan', expiresAt: baseTime + 3_600_000 };
  const patientScope = { accountId: '41', role: 'benh_nhan', personId: '541', source: 'remote', environment: 'https://api.example.test' };
  const res = await repo.listPrescriptions(makeAccess(patient, clock), patientScope, { examId: '82', origin: 'records' }, signal);
  assert.equal(res.proof.personId, '541');
  assert.equal(calls.some((c) => c.url.endsWith('/by-patient/541/history')), true);
});

test('F18 opens F21 prescription notification (reference_id 83) via F08 -> F07 fallback verifier', async () => {
  const doctorScope = { accountId: '42', role: 'bac_si', installation: 'i1', device: 'ios' };
  const patientScope = { accountId: '41', role: 'benh_nhan', installation: 'i2', device: 'android' };
  const nurseScope = { accountId: '43', role: 'dieu_duong', installation: 'i3', device: 'android' };
  const docNotice = { id: '3', user_id: '42', type: 'prescription', reference_id: '83', title: 'Đơn thuốc', body: 'Mở', is_read: false, created_at: '2026-11-25T02:00:00Z' };
  const patNotice = { ...docNotice, user_id: '41' };
  assert.equal(resolveDestination(doctorScope, docNotice), 'prescription');
  assert.equal(resolveDestination(patientScope, patNotice), 'prescription');
  assert.equal(resolveDestination(nurseScope, { ...docNotice, user_id: '43' }), 'unverified');

  const { clock, feature } = qaHarness();
  const doctor = { accountId: '42', role: 'bac_si', expiresAt: baseTime + 3_600_000 };
  feature.activate(makeAccess(doctor, clock), keyA, true);
  await feature.open({ examId: '83', origin: 'notifications' });
  const snap = feature.getSnapshot();
  assert.equal(snap.issue, undefined);
  assert.equal(snap.proof.examId, '83');
  assert.equal(snap.proof.recordId, '61');
  assert.equal(snap.prescriptions.length, 1);
  assert.equal(snap.prescriptions[0].items[0].maThuoc, '001');
});

test('F18 RBAC, cross-patient 403, unassigned doctor 403, dieu_duong block and drmayday://prescriptions deep link', async () => {
  const { clock, feature } = qaHarness();

  // Patient 41 reads own exam 82 (read-only), blocked on exam 84 (patient 45)
  const patient = { accountId: '41', role: 'benh_nhan', expiresAt: baseTime + 3_600_000 };
  feature.activate(makeAccess(patient, clock), keyA, true);
  feature.setPersonId('541');
  await feature.open({ examId: '82', recordId: '61', origin: 'encounters' });
  assert.equal(feature.getSnapshot().prescriptions.length, 1);
  await feature.updatePrescription(false);
  assert.equal(feature.getSnapshot().writeIssue, 'forbidden');

  await feature.open({ examId: '84', recordId: '70', origin: 'link' });
  assert.equal(feature.getSnapshot().issue, 'forbidden');
  assert.equal(feature.getSnapshot().prescriptions, undefined);

  // Unassigned doctor 142 blocked
  const otherDoc = { accountId: '142', role: 'bac_si', expiresAt: baseTime + 3_600_000 };
  feature.activate(makeAccess(otherDoc, clock), keyB, true);
  await feature.open({ examId: '82', recordId: '61', origin: 'link' });
  assert.equal(feature.getSnapshot().issue, 'forbidden');

  // AuthSession deep link guard: blocks dieu_duong, allows bac_si
  let rawSession = null;
  const store = new SecureSessionStore({
    read: async () => rawSession,
    write: async (v) => { rawSession = v; },
    remove: async () => { rawSession = null; },
  }, 'test');
  const authClock = { now: () => Date.now(), monotonic: () => 0 };
  const authRepo = new AuthRepository(new MockDataSource());
  let openedTarget;
  const rxLifecycle = {
    supports: canReadPrescriptions,
    createKey: async () => keyA,
    activate: () => {},
    setOnline: () => {},
    open: async (t) => { openedTarget = t; },
    leave: () => {},
    refresh: async () => {},
    stop: () => {},
  };
  const session = new AuthSession(
    authRepo, store, authClock, undefined, undefined, undefined, undefined, undefined, undefined,
    undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    undefined, rxLifecycle,
  );
  await session.start();
  const nurseAccount = mockAccounts.find((a) => a.role === 'dieu_duong');
  await session.login({ phone: nurseAccount.phone, password: mockPassword });
  session.openLink('drmayday://prescriptions?examId=82&recordId=61');
  assert.equal(session.getSnapshot().route, 'home');
  assert.equal(openedTarget, undefined);

  await session.logout();
  const doctorAccount = mockAccounts.find((a) => a.role === 'bac_si');
  await session.login({ phone: doctorAccount.phone, password: mockPassword });
  session.openLink('drmayday://prescriptions?examId=82&recordId=61');
  assert.equal(session.getSnapshot().route, 'prescriptions');
  assert.deepEqual(openedTarget, { examId: '82', recordId: '61', origin: 'link' });
});

test('F18 double-submit guard on slow network and cancellation on stop/logout', async () => {
  const { clock, rxSource, feature } = qaHarness('happy', { delay: 40 });
  const doctor = { accountId: '42', role: 'bac_si', expiresAt: baseTime + 3_600_000 };
  feature.activate(makeAccess(doctor, clock), keyA, true);
  await feature.open({ examId: '81', recordId: '61', origin: 'encounters' });

  feature.updateItem(0, { mode: 'catalog', maThuoc: '001', lieuDung: '1v', thoiGianDung: '7d' });
  rxSource.setScenario('slow', 60);
  const p1 = feature.createPrescription();
  const p2 = feature.createPrescription();
  await Promise.all([p1, p2]);
  assert.equal(feature.getSnapshot().prescriptions.length, 1);

  // Stop mid-flight cancels update and wipes RAM
  const p3 = feature.updatePrescription(false);
  feature.stop();
  await p3;
  assert.equal(feature.getSnapshot().prescriptions, undefined);
  assert.equal(feature.getSnapshot().target, undefined);
});

test('F18 offline-before saves draft and offline-after reconciles via GET only without auto-replaying POST', async () => {
  const { clock, rxSource, feature } = qaHarness('happy', { delay: 0 });
  const doctor = { accountId: '42', role: 'bac_si', expiresAt: baseTime + 3_600_000 };
  feature.activate(makeAccess(doctor, clock), keyA, true);
  await feature.open({ examId: '81', recordId: '61', origin: 'encounters' });

  // offline-before -> unsent, draft preserved
  feature.updateItem(0, { mode: 'catalog', maThuoc: '001', lieuDung: '1v', thoiGianDung: '10 ngày' });
  rxSource.setScenario('offline-before', 0);
  await feature.createPrescription();
  assert.equal(feature.getSnapshot().writeIssue, 'unsent');
  assert.equal(feature.getSnapshot().prescriptions.length, 0);

  // offline-after -> server wrote, client marks uncertain, reconcilePending confirms via GET without re-POSTing
  rxSource.setScenario('offline-after', 0);
  await feature.createPrescription();
  assert.equal(feature.getSnapshot().writeIssue, 'uncertain');
  assert.ok(feature.getSnapshot().pendingCreate);

  rxSource.setScenario('happy', 0);
  await feature.reconcilePending();
  const snap = feature.getSnapshot();
  assert.equal(snap.pendingCreate, undefined);
  assert.equal(snap.prescriptions.length, 1);
  assert.equal(snap.prescriptions[0].items[0].maThuoc, '001');
});

test('F18 encrypted AES-256-GCM cache offline restore, TTL expiry and offline logout cleanup', async () => {
  const storage = encryptedStorage();
  const { clock, cache, feature } = qaHarness('happy', { delay: 0, storage });
  const patient = { accountId: '41', role: 'benh_nhan', expiresAt: baseTime + 48 * 3_600_000 };
  feature.activate(makeAccess(patient, clock), keyA, true);
  feature.setPersonId('541');
  await feature.open({ examId: '82', recordId: '61', origin: 'encounters' });
  assert.equal(feature.getSnapshot().prescriptions.length, 1);

  // Ciphertext is encrypted (not plaintext)
  assert.ok(storage.raw());
  assert.equal(storage.raw()[2].toString('utf8').includes('QA01'), false);

  // Cold-start offline restores cached prescription
  const h2 = qaHarness('happy', { delay: 0, storage });
  h2.clock.now = baseTime + 60_000;
  h2.feature.activate(makeAccess(patient, h2.clock), keyA, false);
  h2.feature.setPersonId('541');
  await h2.feature.open({ examId: '82', recordId: '61', origin: 'encounters' });
  assert.equal(h2.feature.getSnapshot().cached, true);
  assert.equal(h2.feature.getSnapshot().prescriptions.length, 1);

  // Past 24h retention -> tick() prunes expired cache
  h2.clock.now = baseTime + prescriptionsRetention + 10_000;
  h2.feature.tick();
  assert.equal(h2.feature.getSnapshot().prescriptions, undefined);

  // Offline logout wipes cache and RAM
  feature.stop();
  await cache.clear();
  assert.equal(storage.raw(), undefined);
});
