import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { MockDataSource, mockPassword } from '../src/auth/mock.ts';
import { AuthRepository } from '../src/auth/repository.ts';
import { AuthSession } from '../src/auth/session.ts';
import { SecureSessionStore } from '../src/auth/sessionStore.ts';
import { PatientIntakeCache } from '../src/patient-intake/cache.ts';
import {
  buildIntakeSubmitPayload, canUsePatientIntake, incompleteVisibleMessage,
  patientIntakeEnabled,
} from '../src/patient-intake/contracts.ts';
import { MockPatientIntakeSource } from '../src/patient-intake/mock.ts';
import { PatientIntakeRepository } from '../src/patient-intake/repository.ts';
import { PatientIntakeFeature } from '../src/patient-intake/state.ts';
import { mockScreening } from '../src/triage/mock.ts';
import { ScreeningRepository } from '../src/triage/repository.ts';
import { TriageFlow } from '../src/triage/state.ts';

function memoryEncryptedStorage() {
  let blob = null;
  const encrypt = (keyHex, aad, plaintext) => {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', Buffer.from(keyHex, 'hex'), iv);
    cipher.setAAD(Buffer.from(aad, 'utf8'));
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return JSON.stringify({ iv: iv.toString('hex'), ct: encrypted.toString('hex'), tag: tag.toString('hex') });
  };
  const decrypt = (keyHex, aad, serialized) => {
    const { iv, ct, tag } = JSON.parse(serialized);
    const decipher = crypto.createDecipheriv('aes-256-gcm', Buffer.from(keyHex, 'hex'), Buffer.from(iv, 'hex'));
    decipher.setAAD(Buffer.from(aad, 'utf8'));
    decipher.setAuthTag(Buffer.from(tag, 'hex'));
    return Buffer.concat([decipher.update(Buffer.from(ct, 'hex')), decipher.final()]).toString('utf8');
  };
  return {
    get raw() { return blob; },
    async load(key, aad) {
      if (blob === null) return null;
      return decrypt(key, aad, blob);
    },
    async save(key, aad, plaintext) {
      blob = encrypt(key, aad, plaintext);
    },
    async clear() {
      blob = null;
    },
  };
}

function createHarness(scenario = 'happy', existingStorage = null, existingSession = null) {
  let now = Date.parse('2026-11-27T05:00:00Z');
  let monotonic = 1_000;
  const clock = { now: () => now, monotonic: () => monotonic };
  const advance = (ms) => { now += ms; monotonic += ms; };

  let storedSession = existingSession;
  const storage = existingStorage ?? memoryEncryptedStorage();
  const cache = new PatientIntakeCache(storage);
  const source = new MockPatientIntakeSource(scenario, () => now);
  const repo = new PatientIntakeRepository(source);
  const feature = new PatientIntakeFeature('mock', 'qa', repo, cache);

  const sessionStore = new SecureSessionStore(
    {
      read: async () => storedSession,
      write: async (value) => { storedSession = value; },
      remove: async () => { storedSession = null; },
    },
    'auth-login:mock',
    () => cache.clear(),
  );

  const auth = new AuthSession(
    new AuthRepository(new MockDataSource('happy', () => now)),
    sessionStore,
    clock,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    {
      supports: canUsePatientIntake,
      createKey: async () => crypto.randomBytes(32).toString('hex'),
      activate: (access, key, online) => feature.activate(access, key, online),
      setOnline: (online) => feature.setOnline(online),
      open: () => feature.open(),
      leave: () => feature.leave(),
      refresh: () => feature.refresh(),
      stop: () => feature.stop(),
    },
  );

  return {
    auth, feature, source, repo, cache, storage, sessionStore, clock, advance,
    getStoredSession: () => storedSession,
  };
}

test('F05 is available remotely and requires explicit QA opt-in in mock mode', () => {
  assert.equal(patientIntakeEnabled('remote', '1'), true);
  assert.equal(patientIntakeEnabled('remote', undefined), true);
  assert.equal(patientIntakeEnabled('mock', undefined), false);
  assert.equal(patientIntakeEnabled('mock', '0'), false);
  assert.equal(patientIntakeEnabled('mock', '1'), true);
});

test('F05 allows only benh_nhan and blocks bac_si, admin, dieu_duong including deep link', async () => {
  const { auth } = createHarness();
  await auth.start();

  for (const phone of ['0900000042', '0900000044', '0900000043']) {
    await auth.login({ phone, password: mockPassword });
    assert.equal(auth.getSnapshot().phase, 'private');
    auth.open('patient-intake');
    assert.equal(auth.getSnapshot().route, 'home');
    auth.openLink('drmayday://patient-intake');
    assert.equal(auth.getSnapshot().route, 'home');
    await auth.logout();
  }

  await auth.login({ phone: '0900000041', password: mockPassword });
  auth.openLink('drmayday://patient-intake');
  assert.equal(auth.getSnapshot().route, 'patient-intake');
});

test('F05 happy path on branch A (A.1-A.9) and branch B (B.1-B.8) creates record, submits and confirms via GET', async () => {
  const { auth, feature, source } = createHarness();
  await auth.start();
  await auth.login({ phone: '0900000041', password: mockPassword });
  auth.open('patient-intake');

  // Branch A
  await feature.startNew('A');
  feature.setText('A1_KHOI_PHAT', '3 ngày trước');
  feature.toggleCheckbox('A2_DA_TRIEU_CHUNG', 'san_phu_lan_rong');
  feature.setRadio('A2_DA_SO_VOI_THUONG_NGAY', 'moi_xuat_hien', 1);
  feature.toggleSimulatedPhoto('A2_DA_ANH', 'qa-img-a2');
  feature.setRadio('A7_DA_DUNG_THUOC', 'co', 1);
  feature.setText('A7_THUOC_CHI_TIET', 'Cetirizine 10mg, 1 viên/ngày, đỡ một phần');
  assert.equal(feature.goToReview(), true);
  assert.equal(feature.getSnapshot().view, 'review');

  const okA = await feature.submit();
  assert.equal(okA, true);
  assert.equal(feature.getSnapshot().view, 'submitted');
  assert.equal(feature.getSnapshot().lastSavedRecordId, '64');
  assert.equal(feature.getSnapshot().recordStatus, 'pending');
  assert.equal(feature.getSnapshot().records.find((record) => record.recordId === '64')?.status, 'pending');
  assert.ok((feature.getSnapshot().lastSavedCount ?? 0) >= 6);
  assert.equal(source.createCalls, 1);
  assert.equal(source.putCalls, 1);

  // Branch B
  feature.backToSelect();
  await feature.startNew('B');
  feature.setText('B2_SO_TUAN', '10');
  feature.setRadio('B2_BIEU_HIEN', 'san_phu', 1);
  feature.setRadio('B3_HIEN_TAI_CO_SAN_PHU', 'co', 1);
  feature.setRadio('B3_HOAN_CANH_SAN_PHU', 'ngau_nhien', 1);
  feature.setRadio('B3_VI_TRI_SAN_PHU', 'khap_co_the', 1);
  feature.setMatrixCell(
    'B3_DAC_DIEM_KHONG_THUOC',
    0,
    'Dạng tổn thương',
    'Hình tròn',
    ['Dạng tổn thương', 'Kích thước (≤5mm/>5mm)', 'Thời gian tồn tại', 'Thời điểm xuất hiện'],
  );
  assert.equal(feature.goToReview(), true);
  const okB = await feature.submit();
  assert.equal(okB, true);
  assert.equal(feature.getSnapshot().lastSavedRecordId, '65');
  assert.equal(source.createCalls, 2);
  assert.equal(source.putCalls, 2);
});

test('F05 validates required visible fields, shows exact message and fires 0 mutations', async () => {
  const { auth, feature, source } = createHarness();
  await auth.start();
  await auth.login({ phone: '0900000041', password: mockPassword });
  auth.open('patient-intake');

  await feature.startNew('A');
  assert.equal(feature.validateSection('A1'), false);
  assert.deepEqual(feature.getSnapshot().missingRequiredIds, ['A1_KHOI_PHAT']);
  feature.setText('A1_KHOI_PHAT', '2 ngày trước');
  assert.equal(feature.validateSection('A1'), true);
  assert.deepEqual(feature.getSnapshot().missingRequiredIds, []);

  await feature.startNew('B');
  feature.setText('B2_SO_TUAN', '8');
  feature.setRadio('B2_BIEU_HIEN', 'phu_mach', 2);
  // Missing required B.4 questions
  assert.equal(feature.goToReview(), false);
  assert.equal(feature.getSnapshot().errorMessage, incompleteVisibleMessage);
  assert.ok(feature.getSnapshot().missingRequiredIds.includes('B4_VI_TRI_PHU_MACH'));
  assert.equal(await feature.submit(), false);
  assert.equal(source.createCalls, 0);
  assert.equal(source.putCalls, 0);
});

test('F05 branching B.3/B.4 keeps B.3 when expanding to both, and prunes hidden B.4 from review & payload', async () => {
  const { auth, feature } = createHarness();
  await auth.start();
  await auth.login({ phone: '0900000041', password: mockPassword });
  auth.open('patient-intake');

  await feature.startNew('B');
  feature.setText('B2_SO_TUAN', '9');
  feature.setRadio('B2_BIEU_HIEN', 'san_phu', 1);
  assert.equal(feature.getVisibleQuestionIds().has('B3_HIEN_TAI_CO_SAN_PHU'), true);
  assert.equal(feature.getVisibleQuestionIds().has('B4_VI_TRI_PHU_MACH'), false);

  // Fill B.3
  feature.setRadio('B3_HIEN_TAI_CO_SAN_PHU', 'co', 1);
  feature.setRadio('B3_HOAN_CANH_SAN_PHU', 'ngau_nhien', 1);
  feature.setRadio('B3_VI_TRI_SAN_PHU', 'khap_co_the', 1);

  // Switch to both -> B.3 preserved and B.4 visible
  feature.setRadio('B2_BIEU_HIEN', 'ca_hai', 3);
  assert.equal(feature.getSnapshot().formAnswers.B3_VI_TRI_SAN_PHU?.optionValue, 'khap_co_the');
  assert.equal(feature.getVisibleQuestionIds().has('B4_VI_TRI_PHU_MACH'), true);

  // Fill B.4
  feature.setRadio('B4_TRONG_DOT_CO_PHU_MACH', 'co', 1);
  feature.setRadio('B4_HIEN_TAI_CO_PHU_MACH', 'co', 1);
  feature.toggleCheckbox('B4_VI_TRI_PHU_MACH', 'mi_mat');
  feature.setRadio('B4_PHU_MACH_1_TUAN', 'co', 1);

  // Switch back to only wheals (san_phu) -> B.4 hidden and pruned from review & payload
  feature.setRadio('B2_BIEU_HIEN', 'san_phu', 1);
  assert.equal(feature.getVisibleQuestionIds().has('B4_VI_TRI_PHU_MACH'), false);

  const reviewIds = feature.getReviewItems().map((item) => item.questionId);
  assert.ok(reviewIds.includes('B3_VI_TRI_SAN_PHU'));
  assert.equal(reviewIds.some((id) => id.startsWith('B4_')), false);

  const payload = buildIntakeSubmitPayload(
    feature.getSnapshot().template.sections,
    feature.getSnapshot().formAnswers,
    'benh_nhan',
    'draft',
  );
  assert.ok(payload.answers.some((a) => a.question_id === 'B3_VI_TRI_SAN_PHU'));
  assert.equal(payload.answers.some((a) => a.question_id.startsWith('B4_')), false);
});

test('F05 prefills chronic branch B from F04 step 2-3 handoff and allows editing before submit', async () => {
  const { auth, feature } = createHarness();
  await auth.start();
  await auth.login({ phone: '0900000041', password: mockPassword });

  const triage = new TriageFlow(auth, new ScreeningRepository(mockScreening()), () => 'qa-session-1');
  triage.start();
  triage.confirmNone();
  triage.continueScreening();
  triage.continueIdentity({ name: 'Nguyễn An (QA)' });
  triage.editDuration({ weeks: '8', manifestation: 'Mày đay', lesionDuration: '1-24 giờ' });
  triage.continueDuration();
  triage.editRisk({ food: 'Hải sản (30 phút)', medicine: 'Aspirin' });
  triage.selectHistory('Phản vệ (ghi rõ)');
  triage.editRisk({ historyDetail: 'Tôm cua' });
  triage.toggleCondition('Hen phế quản');
  triage.finish();

  const handoff = triage.getHandoffContext();
  assert.ok(handoff);
  assert.equal(handoff.branch, 'B');
  triage.close();
  assert.equal(triage.getHandoffContext(), undefined);

  auth.open('patient-intake');
  await feature.startFromTriage({
    branch: handoff.branch,
    weeks: handoff.duration.weeks,
    manifestation: handoff.duration.manifestation,
    lesionDuration: handoff.duration.lesionDuration,
    risk: handoff.risk,
    step3AttachmentIds: ['step3-photo-01'],
  });

  const answers = feature.getSnapshot().formAnswers;
  assert.equal(feature.getSnapshot().prefilledFromTriage, true);
  assert.equal(answers.B2_SO_TUAN?.answerText, '8');
  assert.equal(answers.B2_BIEU_HIEN?.optionValue, 'san_phu');
  assert.equal(answers.B7_DI_UNG?.optionValue, 'co');
  assert.ok(answers.B7_DI_UNG_GHI_RO?.answerText?.includes('Hải sản'));
  assert.equal(answers.B7_PHAN_VE?.optionValue, 'co');
  assert.equal(answers.B7_PHAN_VE_GHI_RO?.answerText, 'Tôm cua');
  assert.equal(answers.B7_CO_DIA?.optionValue, 'co');
  assert.deepEqual(answers.B3_ANH_SAN_PHU?.attachmentIds, ['step3-photo-01']);

  // Patient can review and adjust prefilled value before submitting
  feature.setText('B7_PHAN_VE_GHI_RO', 'Tôm cua (đã kiểm lại)');
  feature.setRadio('B3_HIEN_TAI_CO_SAN_PHU', 'co', 1);
  feature.setRadio('B3_HOAN_CANH_SAN_PHU', 'ngau_nhien', 1);
  feature.setRadio('B3_VI_TRI_SAN_PHU', 'khap_co_the', 1);
  assert.equal(feature.goToReview(), true);
  assert.equal(await feature.submit(), true);
});

test('F05 slow scenario collapses double-submit so only one mutation is sent', async () => {
  const { auth, feature, source } = createHarness('slow');
  await auth.start();
  await auth.login({ phone: '0900000041', password: mockPassword });
  auth.open('patient-intake');

  await feature.startNew('A');
  feature.setText('A1_KHOI_PHAT', '1 ngày trước');
  feature.toggleCheckbox('A2_DA_TRIEU_CHUNG', 'do_bung_da');
  feature.setRadio('A2_DA_SO_VOI_THUONG_NGAY', 'moi_xuat_hien', 1);
  feature.setRadio('A7_DA_DUNG_THUOC', 'khong', 2);

  const first = feature.submit();
  const second = feature.submit();
  const [res1, res2] = await Promise.all([first, second]);
  assert.equal(res1, true);
  assert.equal(res2, false);
  assert.equal(source.createCalls, 1);
  assert.equal(source.putCalls, 1);
});

test('F05 offline encrypted cache/draft survives cold restart and reconciles offline-after via GET', async () => {
  const h1 = createHarness('happy');
  await h1.auth.start();
  await h1.auth.login({ phone: '0900000041', password: mockPassword });
  h1.auth.open('patient-intake');

  // Open existing record 61 online to populate encrypted cache, then go offline and edit draft
  await h1.feature.openExistingRecord('61', 'B', 'pending');
  assert.equal(h1.feature.getSnapshot().confirmedAnswers?.items.length, 3);
  h1.auth.setOnline(false);
  h1.feature.setRadio('B3_HOAN_CANH_SAN_PHU', 'ngau_nhien', 1);
  h1.feature.setRadio('B3_VI_TRI_SAN_PHU', 'khap_co_the', 1);
  assert.equal(await h1.feature.submit(), false);
  assert.equal(h1.feature.getSnapshot().writeIssue, 'unsent');

  // Cold restart offline using the same encrypted storage & session
  const h2 = createHarness('happy', h1.storage, h1.getStoredSession());
  h2.auth.setOnline(false);
  await h2.auth.start();
  h2.auth.open('patient-intake');
  await h2.feature.openExistingRecord('61', 'B', 'pending');
  assert.equal(h2.feature.getSnapshot().answersCached, true);
  assert.equal(h2.feature.getSnapshot().formAnswers.B3_VI_TRI_SAN_PHU?.optionValue, 'khap_co_the');

  // Simulate offline-after on PUT, then reconcile via GET without repeating PUT
  h2.auth.setOnline(true);
  h2.source.setScenario('offline-after');
  assert.equal(await h2.feature.submit(), false);
  assert.equal(h2.feature.getSnapshot().unconfirmedSave, true);
  assert.equal(h2.feature.getSnapshot().writeIssue, 'offline-after');
  // Duplicate submit blocked while unconfirmed
  assert.equal(await h2.feature.submit(), false);

  h2.source.setScenario('happy');
  const reconciled = await h2.feature.reconcileUnconfirmed();
  assert.equal(reconciled, true);
  assert.equal(h2.feature.getSnapshot().view, 'submitted');
  assert.equal(h2.feature.getSnapshot().unconfirmedSave, false);
});

test('F05 offline logout clears RAM and encrypted cache and blocks deep link', async () => {
  const { auth, feature, storage } = createHarness();
  await auth.start();
  await auth.login({ phone: '0900000041', password: mockPassword });
  auth.open('patient-intake');
  await feature.openExistingRecord('61', 'B', 'pending');
  assert.ok(storage.raw !== null);

  auth.setOnline(false);
  await auth.logout();

  assert.equal(auth.getSnapshot().phase, 'public');
  assert.equal(storage.raw, null);
  assert.equal(feature.getSnapshot().recordId, undefined);
  assert.deepEqual(feature.getSnapshot().formAnswers, {});

  auth.openLink('drmayday://patient-intake');
  assert.equal(auth.getSnapshot().phase, 'public');
});

test('F05 handles HTTP 400/401/403/404/500/malformed without corrupting cache and allows retry', async () => {
  const { auth, feature, source } = createHarness();
  await auth.start();
  await auth.login({ phone: '0900000041', password: mockPassword });
  auth.open('patient-intake');

  // 403 on completed record 62
  await feature.openExistingRecord('62', 'B', 'completed');
  assert.equal(feature.goToReview(), false);
  assert.equal(feature.getSnapshot().writeIssue, 'forbidden');

  // 403 on another patient's record 69
  await feature.openExistingRecord('69', 'B', 'pending');
  assert.equal(feature.getSnapshot().answersIssue, 'forbidden');
  assert.equal(feature.getSnapshot().confirmedAnswers, undefined);

  // 404 on unknown record
  await feature.openExistingRecord('999', 'B', 'pending');
  assert.equal(feature.getSnapshot().answersIssue, 'missing');

  // 400 / 500 / malformed preserve form input and allow retry after recovery
  await feature.startNew('A');
  feature.setText('A1_KHOI_PHAT', '2 ngày');
  feature.toggleCheckbox('A2_DA_TRIEU_CHUNG', 'do_bung_da');
  feature.setRadio('A2_DA_SO_VOI_THUONG_NGAY', 'moi_xuat_hien', 1);
  feature.setRadio('A7_DA_DUNG_THUOC', 'khong', 2);

  for (const [scenario, expectedIssue] of [
    ['bad-request', 'validation'],
    ['server-error', 'server'],
    ['malformed', 'data'],
  ]) {
    source.setScenario(scenario);
    assert.equal(await feature.submit(), false);
    assert.equal(feature.getSnapshot().writeIssue, expectedIssue);
    assert.equal(feature.getSnapshot().formAnswers.A1_KHOI_PHAT?.answerText, '2 ngày');
  }

  // Recover and retry succeeds
  source.setScenario('happy');
  assert.equal(await feature.submit(), true);
  assert.equal(feature.getSnapshot().view, 'submitted');

  // 401 locks session back to login
  feature.backToSelect();
  source.setScenario('unauthorized');
  await feature.openExistingRecord('61', 'B', 'pending');
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(auth.getSnapshot().phase, 'public');
});
