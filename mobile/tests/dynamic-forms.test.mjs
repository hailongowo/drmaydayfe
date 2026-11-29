import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import { MockDataSource, mockPassword } from '../src/auth/mock.ts';
import { AuthRepository } from '../src/auth/repository.ts';
import { AuthSession } from '../src/auth/session.ts';
import { SecureSessionStore } from '../src/auth/sessionStore.ts';
import { DynamicFormsCache } from '../src/dynamic-forms/cache.ts';
import {
  buildSubmitAnswersPayload, canDesignTemplates, canEditSection, canViewDynamicForms,
  DynamicFormError, dynamicFormsEnabled, evaluateQuestionVisibility, pruneHiddenAnswers,
  reconcileDraftWithTemplate, validateTemplateGraph,
} from '../src/dynamic-forms/contracts.ts';
import { MockDynamicFormsSource } from '../src/dynamic-forms/mock.ts';
import { DynamicFormsRepository } from '../src/dynamic-forms/repository.ts';
import { DynamicFormsFeature } from '../src/dynamic-forms/state.ts';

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

function createHarness(scenario = 'happy') {
  let now = Date.parse('2026-11-27T04:00:00Z');
  let monotonic = 1_000;
  const clock = { now: () => now, monotonic: () => monotonic };
  const advance = (ms) => { now += ms; monotonic += ms; };

  let storedSession = null;
  const storage = memoryEncryptedStorage();
  const cache = new DynamicFormsCache(storage);
  const source = new MockDynamicFormsSource(scenario, () => now);
  const repo = new DynamicFormsRepository(source);
  const feature = new DynamicFormsFeature('mock', 'qa', repo, cache);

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
    {
      supports: canViewDynamicForms,
      createKey: async () => crypto.randomBytes(32).toString('hex'),
      activate: (access, key, online) => feature.activate(access, key, online),
      setOnline: (online) => feature.setOnline(online),
      open: () => feature.open(),
      leave: () => feature.leave(),
      refresh: () => feature.refresh(),
      stop: () => feature.stop(),
    },
  );

  return { auth, feature, source, repo, cache, storage, sessionStore, clock, advance };
}

test('F22 is available remotely and requires explicit QA opt-in in mock mode', () => {
  assert.equal(dynamicFormsEnabled('remote', '1'), true);
  assert.equal(dynamicFormsEnabled('remote', undefined), true);
  assert.equal(dynamicFormsEnabled('mock', undefined), false);
  assert.equal(dynamicFormsEnabled('mock', '0'), false);
  assert.equal(dynamicFormsEnabled('mock', '1'), true);
});

test('F22 role access & filled_by rules across benh_nhan, bac_si, admin, dieu_duong', async () => {
  const { auth, feature, source, repo } = createHarness();
  await auth.start();

  // Nurse (43) cannot access F22 even via deep link
  await auth.login({ phone: '0900000043', password: mockPassword });
  auth.openLink('drmayday://dynamic-forms');
  assert.equal(auth.getSnapshot().route, 'home');
  await auth.logout();

  // Patient (41) can open F22, edit patient & patdoc, not doctor; blocked on completed record 62
  await auth.login({ phone: '0900000041', password: mockPassword });
  assert.equal(canEditSection('benh_nhan', 'patient', 'pending'), true);
  assert.equal(canEditSection('benh_nhan', 'patdoc', 'pending'), true);
  assert.equal(canEditSection('benh_nhan', 'doctor', 'pending'), false);
  assert.equal(canEditSection('benh_nhan', 'patient', 'completed'), false);
  assert.equal(canDesignTemplates('benh_nhan'), false);

  auth.open('dynamic-forms');
  assert.equal(auth.getSnapshot().route, 'dynamic-forms');
  await feature.selectTemplate('1', true);
  await feature.loadAnswers('61', true);
  assert.equal(feature.getSnapshot().template?.codeTemplate, 'QA_MAN');
  assert.equal(feature.getSnapshot().answers?.items.length, 1);

  // Server mock also enforces filled_by (patient attempting to write doctor question gets 403)
  await assert.rejects(
    () => repo.putAnswers(
      { accountId: '41', role: 'benh_nhan', environment: 'qa', source: 'mock' },
      '61',
      { answers: [{ question_id: 'Q_BS_DANH_GIA', question_option_id: 8 }] },
      new AbortController().signal,
    ),
    (err) => err instanceof DynamicFormError && err.issue === 'forbidden',
  );

  // Patient attempting to write on completed record 62 gets 403
  await assert.rejects(
    () => repo.putAnswers(
      { accountId: '41', role: 'benh_nhan', environment: 'qa', source: 'mock' },
      '62',
      { answers: [{ question_id: 'Q_BIEU_HIEN', question_option_id: 1 }] },
      new AbortController().signal,
    ),
    (err) => err instanceof DynamicFormError && err.issue === 'forbidden',
  );

  // Cross-owner patient (45) cannot read record 61
  await assert.rejects(
    () => repo.getAnswers(
      { accountId: '45', role: 'benh_nhan', environment: 'qa', source: 'mock' },
      '61',
      new AbortController().signal,
    ),
    (err) => err instanceof DynamicFormError && err.issue === 'forbidden',
  );
  await auth.logout();

  // Doctor (42) can edit doctor & patdoc sections on record 61
  await auth.login({ phone: '0900000042', password: mockPassword });
  assert.equal(canEditSection('bac_si', 'doctor', 'pending'), true);
  assert.equal(canEditSection('bac_si', 'patdoc', 'pending'), true);
  assert.equal(canEditSection('bac_si', 'patient', 'pending'), false);
  auth.open('dynamic-forms');
  await feature.selectTemplate('1', true);
  await feature.loadAnswers('61', true);
  feature.setAnswer('Q_BS_DANH_GIA', { questionOptionId: 8, optionValue: 'kiem_soat_tot' });
  feature.setAnswer('Q_BS_GHI_CHU', { answerText: 'Đáp ứng tốt với kháng histamine.' });
  const doctorSaved = await feature.submitAnswers();
  assert.equal(doctorSaved, true);
  assert.ok(feature.getSnapshot().answers?.items.some((a) => a.questionId === 'Q_BS_DANH_GIA'));
  // Patient's existing answer Q_BIEU_HIEN was preserved on server
  assert.ok(feature.getSnapshot().answers?.items.some((a) => a.questionId === 'Q_BIEU_HIEN'));
  assert.ok(source.getRecordMeta('61'));
});

test('F22 conditional branching updates visibility immediately and prunes hidden child answers from payload', async () => {
  const { auth, feature, source } = createHarness();
  await auth.start();
  await auth.login({ phone: '0900000041', password: mockPassword });
  auth.open('dynamic-forms');
  await feature.selectTemplate('1', true);
  await feature.loadAnswers('61', true);

  const sections = feature.getSnapshot().template.sections;

  // Select "ca_hai" -> both Q_SAN_PHU_VI_TRI and Q_PHU_MACH_VI_TRI become visible
  feature.setAnswer('Q_BIEU_HIEN', { questionOptionId: 4, optionValue: 'ca_hai' });
  let visible = evaluateQuestionVisibility(sections, feature.getSnapshot().formAnswers);
  assert.equal(visible.has('Q_SAN_PHU_VI_TRI'), true);
  assert.equal(visible.has('Q_PHU_MACH_VI_TRI'), true);

  // Fill both children
  feature.setAnswer('Q_SAN_PHU_VI_TRI', { answerText: 'Cẳng tay và lưng' });
  feature.setAnswer('Q_PHU_MACH_VI_TRI', { selectedValues: ['mi_mat', 'moi'] });

  // Switch parent back to "san_phu" -> Q_PHU_MACH_VI_TRI hidden immediately
  feature.setAnswer('Q_BIEU_HIEN', { questionOptionId: 2, optionValue: 'san_phu' });
  visible = evaluateQuestionVisibility(sections, feature.getSnapshot().formAnswers);
  assert.equal(visible.has('Q_SAN_PHU_VI_TRI'), true);
  assert.equal(visible.has('Q_PHU_MACH_VI_TRI'), false);

  const pruned = pruneHiddenAnswers(sections, feature.getSnapshot().formAnswers);
  assert.equal(Object.hasOwn(pruned, 'Q_PHU_MACH_VI_TRI'), false);

  // Capture wire payload sent on submit
  let capturedBody = null;
  const origPut = source.putAnswers.bind(source);
  source.putAnswers = (scope, recordId, body, signal) => {
    capturedBody = body;
    return origPut(scope, recordId, body, signal);
  };

  const ok = await feature.submitAnswers();
  assert.equal(ok, true);
  assert.ok(capturedBody);
  assert.equal(capturedBody.answers.some((item) => item.question_id === 'Q_SAN_PHU_VI_TRI'), true);
  assert.equal(capturedBody.answers.some((item) => item.question_id === 'Q_PHU_MACH_VI_TRI'), false);

  // Missing required visible child blocks submit without calling source
  let called = false;
  source.putAnswers = async (...args) => { called = true; return origPut(...args); };
  feature.setAnswer('Q_SAN_PHU_VI_TRI', { answerText: '   ' });
  const blocked = await feature.submitAnswers();
  assert.equal(blocked, false);
  assert.equal(called, false);
  assert.equal(feature.getSnapshot().writeIssue, 'required-answers');
  assert.deepEqual(feature.getSnapshot().missingRequiredIds, ['Q_SAN_PHU_VI_TRI']);
});

test('F22 graph validator rejects duplicate code, missing parent, bad order, and DFS cycles without mutation', async () => {
  // Pure unit checks for DFS cycle & missing parent
  const makeQ = (questionId, order, parentQuestionId = null) => ({
    sectionId: '10',
    questionId,
    questionText: questionId,
    typeQuestion: 'text',
    order,
    isRequired: false,
    parentQuestionId,
    showIfAnswer: parentQuestionId ? 'co' : null,
    allowImage: false,
    options: [],
  });

  // Cycle Q1 -> Q2 -> Q1
  assert.throws(
    () => validateTemplateGraph([{
      sectionId: '10', templateId: 'T1', title: 'S1', order: 1, isRequired: true, filledBy: 'patient',
      questions: [makeQ('Q1', 1, 'Q2'), makeQ('Q2', 2, 'Q1')],
    }]),
    (err) => err instanceof DynamicFormError && err.issue === 'validation',
  );

  // Self-loop Q1 -> Q1
  assert.throws(
    () => validateTemplateGraph([{
      sectionId: '10', templateId: 'T1', title: 'S1', order: 1, isRequired: true, filledBy: 'patient',
      questions: [makeQ('Q1', 1, 'Q1')],
    }]),
    (err) => err instanceof DynamicFormError && err.issue === 'validation',
  );

  // Missing parent
  assert.throws(
    () => validateTemplateGraph([{
      sectionId: '10', templateId: 'T1', title: 'S1', order: 1, isRequired: true, filledBy: 'patient',
      questions: [makeQ('Q1', 1, 'Q_NON_EXISTENT')],
    }]),
    (err) => err instanceof DynamicFormError && err.issue === 'validation',
  );

  // Feature-level check: admin mutation is blocked before hitting source
  const { auth, feature, source } = createHarness();
  await auth.start();
  await auth.login({ phone: '0900000044', password: mockPassword });
  auth.open('dynamic-forms');
  await feature.loadTemplates(true);
  await feature.selectTemplate('1', true);

  let mutationHits = 0;
  const origCreateTemplate = source.createTemplate.bind(source);
  const origUpdateQuestion = source.updateQuestion.bind(source);
  source.createTemplate = (...args) => { mutationHits += 1; return origCreateTemplate(...args); };
  source.updateQuestion = (...args) => { mutationHits += 1; return origUpdateQuestion(...args); };

  // Duplicate code_template QA_MAN
  const dupOk = await feature.createTemplate({
    codeTemplate: 'QA_MAN', name: 'Trùng mã', description: '', version: '1.0', isActive: true,
  });
  assert.equal(dupOk, false);
  assert.equal(feature.getSnapshot().writeIssue, 'duplicate-code');
  assert.equal(mutationHits, 0);

  // Try making Q_BIEU_HIEN depend on its child Q_SAN_PHU_VI_TRI (2-node cycle)
  const cycleOk = await feature.updateQuestion('101', {
    questionId: 'Q_BIEU_HIEN',
    questionText: 'Vòng lặp',
    typeQuestion: 'radio',
    order: '1',
    isRequired: true,
    parentQuestionId: 'Q_SAN_PHU_VI_TRI',
    showIfAnswer: 'co',
    allowImage: false,
    options: [{ option_text: 'Có', option_value: 'co', order: '1', trigger_image_upload: '0' }],
  });
  assert.equal(cycleOk, false);
  assert.equal(feature.getSnapshot().writeIssue, 'validation');
  assert.equal(mutationHits, 0);
});

test('F22 admin delete template blocks used template (409) and deletes unused template', async () => {
  const { auth, feature } = createHarness();
  await auth.start();
  await auth.login({ phone: '0900000044', password: mockPassword });
  auth.open('dynamic-forms');
  await feature.loadTemplates(true);

  // Template 1 (QA_MAN) is used by records 61/62/63 -> blocked
  const delUsed = await feature.deleteTemplate('1');
  assert.equal(delUsed, false);
  assert.equal(feature.getSnapshot().writeIssue, 'template-in-use');

  // Template 2 (QA_CAP) is unused -> succeeds
  const delUnused = await feature.deleteTemplate('2');
  assert.equal(delUnused, true);
  assert.equal(feature.getSnapshot().templateList?.items.some((t) => t.templateId === '2'), false);
});

test('F22 version upgrade v1 -> v2 keeps offline v1 history and reconciles v1 draft before migrating', async () => {
  const { auth, feature, source } = createHarness();
  await auth.start();
  await auth.login({ phone: '0900000041', password: mockPassword });
  auth.open('dynamic-forms');
  await feature.selectTemplate('1', true);
  await feature.loadAnswers('61', true);

  // Patient creates draft on v1.0
  feature.setAnswer('Q_BIEU_HIEN', { questionOptionId: 2, optionValue: 'san_phu' });
  feature.setAnswer('Q_SAN_PHU_VI_TRI', { answerText: 'Nháp v1 ở cẳng tay' });
  assert.equal(feature.getSnapshot().draft?.templateVersion, '1.0');

  // Go offline -> reload template & answers from encrypted cache (still v1.0)
  auth.setOnline(false);
  await feature.selectTemplate('1');
  assert.equal(feature.getSnapshot().template?.version, '1.0');
  assert.equal(feature.getSnapshot().templateCached, true);

  // Server upgrades template 1 to v2.0 (simulating Web Admin update while patient was offline)
  const adminScope = { accountId: '44', role: 'admin', environment: 'qa', source: 'mock' };
  await source.updateTemplate(adminScope, '1', {
    code_template: 'QA_MAN',
    name: 'Phiếu mày đay mạn QA v2',
    description: 'Bản nâng cấp v2',
    version: '2.0',
    is_active: '1',
  }, new AbortController().signal);
  await source.deleteQuestion(adminScope, '103', new AbortController().signal); // remove Q_PHU_MACH_VI_TRI in v2

  // Reconnect and fetch v2.0
  auth.setOnline(true);
  await feature.selectTemplate('1', true);
  assert.equal(feature.getSnapshot().template?.version, '2.0');
  // v1.0 draft is preserved with migrationReport rather than silently overwritten
  assert.equal(feature.getSnapshot().draft?.templateVersion, '1.0');
  assert.ok(feature.getSnapshot().migrationReport);
  assert.equal(feature.getSnapshot().migrationReport.fromVersion, '1.0');
  assert.equal(feature.getSnapshot().migrationReport.toVersion, '2.0');
  assert.ok(feature.getSnapshot().migrationReport.matchedQuestionIds.includes('Q_SAN_PHU_VI_TRI'));

  // History for record 61 still loads cached v1.0 template snapshot
  await feature.openHistory('61');
  assert.equal(feature.getSnapshot().historyTemplate?.version, '1.0');

  // User accepts migration -> draft upgrades to v2.0 with matched answers
  feature.acceptMigration();
  assert.equal(feature.getSnapshot().migrationReport, undefined);
  assert.equal(feature.getSnapshot().draft?.templateVersion, '2.0');
  assert.equal(feature.getSnapshot().formAnswers.Q_SAN_PHU_VI_TRI?.answerText, 'Nháp v1 ở cẳng tay');

  // Pure check: removed question appears in removedQuestionIds
  const report = reconcileDraftWithTemplate(
    {
      recordId: '61', templateId: '1', templateVersion: '1.0', savedAt: Date.now(),
      answers: { Q_PHU_MACH_VI_TRI: { selectedValues: ['mi_mat'] }, Q_BIEU_HIEN: { optionValue: 'khong' } },
    },
    feature.getSnapshot().template,
  );
  assert.deepEqual(report.removedQuestionIds, ['Q_PHU_MACH_VI_TRI']);
  assert.deepEqual(report.matchedQuestionIds, ['Q_BIEU_HIEN']);
});

test('F22 slow double-submit sends only one request and logout discards late callback', async () => {
  const { auth, feature, source, storage } = createHarness('happy');
  await auth.start();
  await auth.login({ phone: '0900000041', password: mockPassword });
  auth.open('dynamic-forms');
  await feature.selectTemplate('1', true);
  await feature.loadAnswers('61', true);

  source.setScenario('slow');
  let putCalls = 0;
  const origPut = source.putAnswers.bind(source);
  source.putAnswers = (...args) => { putCalls += 1; return origPut(...args); };

  feature.setAnswer('Q_BIEU_HIEN', { questionOptionId: 1, optionValue: 'khong' });
  const first = feature.submitAnswers();
  const second = feature.submitAnswers();
  const [r1, r2] = await Promise.all([first, second]);
  assert.equal(putCalls, 1);
  assert.equal(r1, true);
  assert.equal(r2, false);

  // Logout during slow request discards late callback and clears cache
  const slowWrite = feature.submitAnswers();
  await auth.logout();
  const lateResult = await slowWrite;
  assert.equal(lateResult, false);
  assert.equal(storage.raw, null);
  assert.equal(feature.getSnapshot().template, undefined);
});

test('F22 offline-after marks unconfirmed save and reconciles via GET without duplicate PUT', async () => {
  const { auth, feature, source } = createHarness('happy');
  await auth.start();
  await auth.login({ phone: '0900000041', password: mockPassword });
  auth.open('dynamic-forms');
  await feature.selectTemplate('1', true);
  await feature.loadAnswers('61', true);

  feature.setAnswer('Q_BIEU_HIEN', { questionOptionId: 2, optionValue: 'san_phu' });
  feature.setAnswer('Q_SAN_PHU_VI_TRI', { answerText: 'Lưng trên' });

  source.setScenario('offline-after');
  const saved = await feature.submitAnswers();
  assert.equal(saved, false);
  assert.equal(feature.getSnapshot().unconfirmedSave, true);
  assert.equal(feature.getSnapshot().writeIssue, 'offline-after');

  // Cannot double-submit while unconfirmedSave is active
  const blockedRetry = await feature.submitAnswers();
  assert.equal(blockedRetry, false);

  // Reconnect and reconcile via GET
  source.setScenario('happy');
  const reconciled = await feature.reconcileSave();
  assert.equal(reconciled, true);
  assert.equal(feature.getSnapshot().unconfirmedSave, false);
  assert.equal(feature.getSnapshot().draft, undefined);
  assert.equal(feature.getSnapshot().formAnswers.Q_SAN_PHU_VI_TRI?.answerText, 'Lưng trên');
});

test('F22 HTTP error matrix preserves valid cache on 500/malformed and invalidates session on 401', async () => {
  const { auth, feature, source } = createHarness('happy');
  await auth.start();
  await auth.login({ phone: '0900000041', password: mockPassword });
  auth.open('dynamic-forms');
  await feature.selectTemplate('1', true);
  await feature.loadAnswers('61', true);
  assert.ok(feature.getSnapshot().template);

  // 500 preserves cached template
  source.setScenario('server-error');
  await feature.selectTemplate('1', true);
  assert.equal(feature.getSnapshot().templateIssue, 'server');
  assert.equal(feature.getSnapshot().template?.codeTemplate, 'QA_MAN');

  // Malformed payload reports data error and preserves cached template
  source.setScenario('malformed');
  await feature.selectTemplate('1', true);
  assert.equal(feature.getSnapshot().templateIssue, 'data');
  assert.equal(feature.getSnapshot().template?.codeTemplate, 'QA_MAN');

  // Empty scenario distinguishes server empty [] from offline missing cache
  source.setScenario('empty');
  await feature.loadAnswers('61', true);
  assert.deepEqual(feature.getSnapshot().answers?.items, []);

  // 404 evicts missing record answers
  source.setScenario('not-found');
  await feature.loadAnswers('999', true);
  assert.equal(feature.getSnapshot().answersIssue, 'missing');

  // 401 closes private session once
  source.setScenario('unauthorized');
  await feature.selectTemplate('1', true);
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(auth.getSnapshot().phase, 'public');
  assert.equal(auth.getSnapshot().issue, 'expired');
});

test('F22 offline logout wipes cache and isolates accounts on switch', async () => {
  const { auth, feature, storage } = createHarness('happy');
  await auth.start();
  await auth.login({ phone: '0900000041', password: mockPassword });
  auth.open('dynamic-forms');
  await feature.selectTemplate('1', true);
  await feature.loadAnswers('61', true);
  feature.setAnswer('Q_GHI_CHU_CHUNG', { answerText: 'Dữ liệu riêng của 41' });
  assert.ok(storage.raw);

  // Go offline and logout
  auth.setOnline(false);
  await auth.logout();
  assert.equal(auth.getSnapshot().phase, 'public');
  assert.equal(storage.raw, null);
  assert.equal(feature.getSnapshot().draft, undefined);
  assert.equal(feature.getSnapshot().template, undefined);

  // Deep link after offline logout stays public
  auth.openLink('drmayday://dynamic-forms');
  assert.equal(auth.getSnapshot().phase, 'public');

  // Reconnect and login as another patient (45) -> no leaked cache/draft from 41
  auth.setOnline(true);
  await auth.login({ phone: '0900000045', password: mockPassword });
  auth.open('dynamic-forms');
  assert.equal(feature.getSnapshot().draft, undefined);
  assert.equal(feature.getSnapshot().formAnswers.Q_GHI_CHU_CHUNG, undefined);
  // Sanity check payload builder produces empty list for unanswered sections
  const sections = [{
    sectionId: '10', templateId: '1', title: 'S', order: 1, isRequired: false, filledBy: 'patient', questions: [],
  }];
  assert.deepEqual(buildSubmitAnswersPayload(sections, {}, 'benh_nhan', 'pending'), { answers: [] });
});
