import assert from 'node:assert/strict';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { AuthSession } from '../src/auth/session.ts';
import { SecureSessionStore } from '../src/auth/sessionStore.ts';
import { AuthRepository } from '../src/auth/repository.ts';
import { MockDataSource, mockPassword } from '../src/auth/mock.ts';
import { EncountersCache } from '../src/encounters/cache.ts';
import {
  buildCreateExamBody, buildPatientFollowUpBody, buildUpdateExamBody,
  canViewEncounters, encountersEnabled, retention,
} from '../src/encounters/contracts.ts';
import { MockEncountersSource } from '../src/encounters/mock.ts';
import { EncountersRepository } from '../src/encounters/repository.ts';
import { editDraftKey, EncountersFeature } from '../src/encounters/state.ts';
import { resolveDestination } from '../src/notifications/destination.ts';

const doctorOwner = { accountId: '42', role: 'bac_si', expiresAt: 1_900_000_000_000 };
const patientOwner = { accountId: '41', role: 'benh_nhan', expiresAt: 1_900_000_000_000 };
const keyDoctor = '21'.repeat(32);
const keyPatient = '31'.repeat(32);
const baseTime = 1_800_000_000_000;

function encryptedStorage() {
  let sealed;
  return {
    raw: () => sealed,
    async decryptRaw(secret, aad) {
      if (!sealed) return null;
      const [nonce, tag, data] = sealed;
      const decipher = createDecipheriv('aes-256-gcm', Buffer.from(secret, 'hex'), nonce);
      decipher.setAAD(Buffer.from(aad));
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
    },
    async load(secret, aad) {
      return this.decryptRaw(secret, aad);
    },
    async save(secret, aad, value) {
      const nonce = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', Buffer.from(secret, 'hex'), nonce);
      cipher.setAAD(Buffer.from(aad));
      const data = Buffer.concat([cipher.update(value), cipher.final()]);
      sealed = [nonce, cipher.getAuthTag(), data];
    },
    async clear() {
      sealed = undefined;
    },
  };
}

function harness(scenario = 'happy', { delay = 0, source = new MockEncountersSource(scenario, delay), storage = encryptedStorage() } = {}) {
  const calls = [];
  for (const method of ['createExam', 'listExams', 'getExamDetail', 'updateExam', 'getPatientFollowUp', 'upsertPatientFollowUp']) {
    const original = source[method].bind(source);
    source[method] = (...args) => {
      calls.push({ method, args });
      return original(...args);
    };
  }
  const repo = new EncountersRepository(source);
  const cache = new EncountersCache(storage);
  const feature = new EncountersFeature('mock', 'qa', repo, cache);
  const clock = { now: baseTime };
  let invalidated;
  const access = (owner) => ({
    owner,
    now: () => clock.now,
    invalidate: (issue) => {
      invalidated = issue;
      feature.stop();
    },
  });
  return {
    source,
    calls,
    repo,
    cache,
    storage,
    feature,
    clock,
    access,
    invalidated: () => invalidated,
  };
}

test('F08 reads the official detail DTO and older visits without a type or clinic', async () => {
  const { readExamDetail } = await import('../src/encounters/repository.ts');
  const visit = {
    exam_id: 19, record_id: 13, record_type: 'CAP', visit_number: 1, exam_date: '2026-02-03',
    doctor: { doctor_id: 4, doctor_name: 'Bác sĩ QA' },
  };
  const detail = readExamDetail({
    ...visit, clinic_id: 8, exam_session_type: 'Kham lan dau', serum_sample_collected: true, has_fever: false,
  });
  assert.equal(detail.phongKham.maPhongKham, '8');
  assert.equal(detail.loaiPhienKham, 'Kham lan dau');
  assert.equal(detail.luuHuyetThanh, true);
  const older = readExamDetail({ ...visit, clinic: null, exam_session_type: null });
  assert.equal(older.phongKham, undefined);
  assert.equal(older.loaiPhienKham, undefined);
});

test('F08 is available remotely and requires explicit QA opt-in in mock mode', () => {
  assert.equal(encountersEnabled('mock', '1'), true);
  assert.equal(encountersEnabled('mock', '0'), false);
  assert.equal(encountersEnabled('mock', undefined), false);
  assert.equal(encountersEnabled('remote', '1'), true);
  assert.equal(canViewEncounters('bac_si'), true);
  assert.equal(canViewEncounters('admin'), true);
  assert.equal(canViewEncounters('benh_nhan'), true);
  assert.equal(canViewEncounters('dieu_duong'), false);
});

test('validation blocks follow-up before exam date, fever without positive temp, and strips temp when sot=false', async () => {
  const { feature, calls, access } = harness();
  feature.activate(access(doctorOwner), keyDoctor, true);

  assert.throws(() => buildCreateExamBody({
    recordId: '61',
    ngayKham: '2026-11-25',
    ngayHenTaiKham: '2026-11-24',
  }), { issue: 'validation' });

  assert.throws(() => buildCreateExamBody({
    recordId: '61',
    ngayKham: '2026-11-25',
    sot: true,
    sotNhietDoC: '0',
  }), { issue: 'validation' });

  const noFeverBody = buildCreateExamBody({
    recordId: '61',
    ngayKham: '2026-11-25',
    sot: false,
    sotNhietDoC: '38.5',
    ngayHenTaiKham: '2026-11-25',
  });
  assert.equal(noFeverBody.sot, false);
  assert.equal('sot_nhiet_do_c' in noFeverBody, false);

  const updateNoFever = buildUpdateExamBody({ sot: false, sotNhietDoC: '39.0' }, '2026-11-25');
  assert.equal('sot_nhiet_do_c' in updateNoFever, false);

  const invalidRes = await feature.createExam({
    recordId: '61',
    ngayKham: '2026-11-25',
    ngayHenTaiKham: '2026-11-20',
  });
  assert.equal(invalidRes, undefined);
  assert.equal(feature.getSnapshot().writeIssue, 'validation');
  assert.equal(calls.length, 0);
});

test('doctor creates exam, hits 409/4009 on duplicate sequence, and updates internal notes + patient instructions', async () => {
  const { feature, access } = harness();
  feature.activate(access(doctorOwner), keyDoctor, true);
  await feature.loadList('61');
  assert.deepEqual(feature.getSnapshot().list.items.map((item) => item.examId), ['82', '81']);

  const duplicate = await feature.createExam({
    recordId: '61',
    ngayKham: '2026-11-27',
    lanKhamThu: '2',
  });
  assert.equal(duplicate, undefined);
  assert.equal(feature.getSnapshot().writeIssue, 'duplicate-sequence');

  const created = await feature.createExam({
    recordId: '61',
    ngayKham: '2026-11-27',
    loaiPhienKham: 'Tai kham',
    sot: true,
    sotNhietDoC: '37.8',
    ngayHenTaiKham: '2026-12-10',
    tomTatBuoiKham: 'Ghi chú nội bộ phiên 3',
    huongXuTriLanSau: 'Kế hoạch nội bộ phiên 3',
    danDo: 'Uống thuốc đúng giờ phiên 3',
  });
  assert.ok(created);
  assert.equal(created.lanKhamThu, 3);
  assert.equal(created.sotNhietDoC, 37.8);

  await feature.openExam(created.examId, '61');
  const updated = await feature.updateExam(created.examId, {
    sot: false,
    sotNhietDoC: '39.1',
    danDo: 'Dặn dò đã cập nhật',
  });
  assert.ok(updated);
  assert.equal(updated.sot, false);
  assert.equal(updated.sotNhietDoC, undefined);
  assert.equal(updated.danDo, 'Dặn dò đã cập nhật');
});

test('patient view strips tom_tat_buoi_kham and huong_xu_tri_lan_sau from both state and encrypted cache', async () => {
  const sharedSource = new MockEncountersSource('happy', 0);
  const doctorRun = harness('happy', { source: sharedSource });
  doctorRun.feature.activate(doctorRun.access(doctorOwner), keyDoctor, true);
  await doctorRun.feature.openExam('82', '61');
  await doctorRun.feature.updateExam('82', {
    tomTatBuoiKham: 'BÍ MẬT NỘI BỘ BÁC SĨ',
    huongXuTriLanSau: 'KẾ HOẠCH NỘI BỘ BÁC SĨ',
    danDo: 'Dặn dò công khai cho bệnh nhân',
  });

  const patientRun = harness('happy', { source: sharedSource });
  patientRun.feature.activate(patientRun.access(patientOwner), keyPatient, true);
  await patientRun.feature.loadList('61');
  await patientRun.feature.openExam('82', '61');

  const detail = patientRun.feature.getSnapshot().detail;
  assert.equal(detail.danDo, 'Dặn dò công khai cho bệnh nhân');
  assert.equal('tomTatBuoiKham' in detail, false);
  assert.equal('huongXuTriLanSau' in detail, false);

  for (const item of patientRun.feature.getSnapshot().list.items) {
    assert.equal('tomTatBuoiKham' in item, false);
  }

  const aad = JSON.stringify(['encounters', 1, 'qa', 'mock', '41', 'benh_nhan']);
  const decryptedJson = await patientRun.storage.decryptRaw(keyPatient, aad);
  assert.ok(decryptedJson);
  assert.equal(decryptedJson.includes('BÍ MẬT NỘI BỘ BÁC SĨ'), false);
  assert.equal(decryptedJson.includes('KẾ HOẠCH NỘI BỘ BÁC SĨ'), false);
  assert.equal(decryptedJson.includes('tomTatBuoiKham'), false);
  assert.equal(decryptedJson.includes('huongXuTriLanSau'), false);
  assert.equal(decryptedJson.includes('Dặn dò công khai cho bệnh nhân'), true);

  // Patient cannot access another patient's record/exam or create/update exams.
  await patientRun.feature.openExam('84', '70');
  assert.equal(patientRun.feature.getSnapshot().detail, undefined);
  assert.equal(patientRun.feature.getSnapshot().detailIssue, 'forbidden');

  const blockedCreate = await patientRun.feature.createExam({ recordId: '61', ngayKham: '2026-11-27' });
  assert.equal(blockedCreate, undefined);
  assert.equal(patientRun.feature.getSnapshot().writeIssue, 'forbidden');
});

test('patient B.9/B.10 follow-up validates conditional fields, saves simulated attachments, and reloads offline', async () => {
  assert.throws(() => buildPatientFollowUpBody({
    tuanThu: 'Khong deu',
    lyDo: [],
    hasTacDungPhu: false,
    tacDungPhu: '',
    dapUng: 'Do mot phan',
    cauHoi: '',
    attachmentIds: [],
  }), { issue: 'validation' });

  const cleanBody = buildPatientFollowUpBody({
    tuanThu: 'Dung deu',
    lyDo: ['Quen uong'],
    hasTacDungPhu: false,
    tacDungPhu: 'Buồn ngủ',
    dapUng: 'Do nhieu',
    cauHoi: 'Có cần xét nghiệm lại không?',
    attachmentIds: ['91', '92'],
  });
  assert.deepEqual(cleanBody.ly_do, []);
  assert.equal(cleanBody.tac_dung_phu, null);

  const { feature, access } = harness();
  feature.activate(access(patientOwner), keyPatient, true);
  await feature.openExam('82', '61');

  const saved = await feature.savePatientFollowUp('82', {
    tuanThu: 'Khong deu',
    lyDo: ['Quen uong'],
    hasTacDungPhu: true,
    tacDungPhu: 'Buồn ngủ nhẹ',
    dapUng: 'Do mot phan',
    cauHoi: 'Nên uống buổi tối được không?',
    attachmentIds: ['91', '92'],
  });
  assert.equal(saved, true);
  assert.deepEqual(feature.getSnapshot().followUp.attachmentIds, ['91', '92']);

  feature.setOnline(false);
  await feature.openExam('82', '61');
  assert.equal(feature.getSnapshot().followUp.tacDungPhu, 'Buồn ngủ nhẹ');
  assert.equal(feature.getSnapshot().followUpCached, true);
});

test('slow double-submit sends only one mutation and stale session callbacks are discarded', async () => {
  const { feature, calls, access } = harness('slow', { delay: 40 });
  feature.activate(access(doctorOwner), keyDoctor, true);

  const p1 = feature.createExam({ recordId: '61', ngayKham: '2026-11-27' });
  const p2 = feature.createExam({ recordId: '61', ngayKham: '2026-11-27' });
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.ok(r1);
  assert.equal(r2, undefined);
  assert.equal(calls.filter((c) => c.method === 'createExam').length, 1);

  const inFlight = feature.openExam('82', '61', true);
  feature.stop();
  await inFlight;
  assert.equal(feature.getSnapshot().detail, undefined);
});

test('offline-after blocks duplicate writes until explicit GET reconciliation succeeds', async () => {
  let dropAfter = true;
  const base = new MockEncountersSource('happy', 0);
  const proxy = {
    async createExam(scope, body, signal) {
      const reply = await base.createExam(scope, body, signal);
      if (dropAfter) throw new (await import('../src/encounters/contracts.ts')).EncounterError('offline-after');
      return reply;
    },
    listExams: (scope, recordId, signal) => base.listExams(scope, recordId, signal),
    getExamDetail: (scope, examId, signal) => base.getExamDetail(scope, examId, signal),
    async updateExam(scope, examId, body, signal) {
      const reply = await base.updateExam(scope, examId, body, signal);
      if (dropAfter) throw new (await import('../src/encounters/contracts.ts')).EncounterError('offline-after');
      return reply;
    },
    getPatientFollowUp: (scope, examId, signal) => base.getPatientFollowUp(scope, examId, signal),
    upsertPatientFollowUp: (scope, examId, body, signal) => base.upsertPatientFollowUp(scope, examId, body, signal),
  };

  const { feature, calls, access } = harness('happy', { source: proxy });
  feature.activate(access(doctorOwner), keyDoctor, true);
  await feature.loadList('61');

  const res = await feature.createExam({ recordId: '61', ngayKham: '2026-11-27', lanKhamThu: '3' });
  assert.equal(res, undefined);
  assert.equal(feature.getSnapshot().unconfirmedCreate, true);

  // Blocked while unconfirmedCreate is active.
  await feature.createExam({ recordId: '61', ngayKham: '2026-11-27', lanKhamThu: '3' });
  assert.equal(calls.filter((c) => c.method === 'createExam').length, 1);

  dropAfter = false;
  const found = await feature.reconcileCreate();
  assert.equal(found, true);
  assert.equal(feature.getSnapshot().unconfirmedCreate, false);
  assert.ok(feature.getSnapshot().list.items.some((item) => item.lanKhamThu === 3));
});

test('error scenarios do not corrupt valid cache and 401 invalidates session', async () => {
  const { feature, access, invalidated } = harness('unauthorized');
  feature.activate(access(doctorOwner), keyDoctor, true);
  await feature.loadList('61');
  assert.equal(invalidated(), 'expired');

  const malformed = harness('malformed');
  malformed.feature.activate(malformed.access(doctorOwner), keyDoctor, true);
  await malformed.feature.loadList('61');
  assert.equal(malformed.feature.getSnapshot().listIssue, 'data');
  assert.equal(malformed.feature.getSnapshot().list, undefined);
});

test('local 4-tab draft persists encrypted, retention tick evicts after 24h, and offline logout wipes cache + blocks deep link', async () => {
  const storage = encryptedStorage();
  const encountersCache = new EncountersCache(storage);
  const encounters = new EncountersFeature('mock', 'qa', new EncountersRepository(new MockEncountersSource('happy', 0)), encountersCache);

  let storedSession = null;
  const sessionStore = new SecureSessionStore(
    {
      read: async () => storedSession,
      write: async (v) => { storedSession = v; },
      remove: async () => { storedSession = null; },
    },
    'auth-login:mock',
    async () => { await encountersCache.clear(); },
  );
  const clock = { now: baseTime, monotonic: 0 };
  const auth = new AuthSession(
    new AuthRepository(new MockDataSource('happy', () => clock.now)),
    sessionStore,
    { now: () => clock.now, monotonic: () => clock.monotonic },
    undefined,
    undefined,
    undefined,
    undefined,
    {
      supports: canViewEncounters,
      createKey: async () => keyDoctor,
      activate: (access, key, online) => encounters.activate(access, key, online),
      setOnline: (online) => encounters.setOnline(online),
      open: () => encounters.open(),
      leave: () => encounters.leave(),
      refresh: () => encounters.refresh(),
      stop: () => encounters.stop(),
    },
  );

  await auth.start();
  await auth.login({ phone: '0900000042', password: mockPassword });
  auth.openLink('drmayday://encounters');
  assert.equal(auth.getSnapshot().route, 'encounters');

  await encounters.openExam('82', '61');
  await encounters.saveExamDraft(editDraftKey('82'), {
    recordId: '61',
    examId: '82',
    maPhongKham: '1',
    ngayKham: '2026-11-25',
    lanKhamThu: '2',
    loaiPhienKham: 'Tai kham',
    luuHuyetThanh: true,
    sot: false,
    sotNhietDoC: '',
    ngayHenTaiKham: '2026-12-05',
    tomTatBuoiKham: 'Nháp 4 tab',
    huongXuTriLanSau: '',
    danDo: 'Dặn dò nháp',
  });
  assert.ok(storage.raw());
  assert.equal(encounters.getSnapshot().examDraft.tomTatBuoiKham, 'Nháp 4 tab');

  // Offline logout wipes RAM and encrypted cache, and blocks private deep link.
  auth.setOnline(false);
  await auth.logout();
  assert.equal(auth.getSnapshot().phase, 'public');
  assert.equal(storage.raw(), undefined);
  assert.equal(encounters.getSnapshot().detail, undefined);
  assert.equal(encounters.getSnapshot().examDraft, undefined);

  auth.openLink('drmayday://encounters');
  assert.equal(auth.getSnapshot().phase, 'public');

  // Verify 24h retention tick.
  const tickRun = harness();
  tickRun.feature.activate(tickRun.access(doctorOwner), keyDoctor, true);
  await tickRun.feature.openExam('82', '61');
  assert.ok(tickRun.feature.getSnapshot().detail);
  tickRun.clock.now += retention + 1;
  tickRun.feature.tick();
  assert.equal(tickRun.feature.getSnapshot().detail, undefined);
});

test('F21 appointment notification resolves to F08 encounter and opens seeded exam #81', async () => {
  const scope = { accountId: '41', role: 'benh_nhan', installation: 'dev-a', device: 'ios' };
  const apptNotice = {
    id: '2',
    user_id: '41',
    title: 'Lịch hẹn tái khám',
    body: 'Bạn có lịch tái khám.',
    type: 'appointment',
    reference_id: '81',
    is_read: false,
    created_at: '2026-11-25T08:00:00Z',
    updated_at: '2026-11-25T08:00:00Z',
  };
  assert.equal(resolveDestination(scope, apptNotice), 'encounter');

  const { feature, access } = harness();
  feature.activate(access(patientOwner), keyPatient, true);
  await feature.openExam(apptNotice.reference_id);
  const detail = feature.getSnapshot().detail;
  assert.equal(detail.examId, '81');
  assert.equal(detail.recordId, '61');
  assert.ok(detail.danDo);
  assert.equal('tomTatBuoiKham' in detail, false);
});
