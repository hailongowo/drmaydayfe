import assert from 'node:assert/strict';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { AttachmentsCache } from '../src/attachments/cache.ts';
import {
  ATTACHMENT_VALIDATION_MESSAGE,
  attachmentsEnabled,
  AttachmentsError,
  attachmentsRetention,
  canUseAttachments,
  MAX_BATCH_FILES,
  MAX_FILE_BYTES,
  validateBatchInput,
} from '../src/attachments/contracts.ts';
import { createQaSampleFiles, qaMediaPicker } from '../src/attachments/fixtures.ts';
import { MockAttachmentsSource } from '../src/attachments/mock.ts';
import { unsupportedAttachmentsSource } from '../src/attachments/remote.ts';
import { AttachmentsRepository, createQaAttachmentsVerifier } from '../src/attachments/repository.ts';
import { AttachmentsFeature } from '../src/attachments/state.ts';
import { MemoryTempMediaStore } from '../src/attachments/tempStorage.ts';
import { MockDataSource, mockPassword } from '../src/auth/mock.ts';
import { AuthRepository } from '../src/auth/repository.ts';
import { AuthSession } from '../src/auth/session.ts';
import { SecureSessionStore } from '../src/auth/sessionStore.ts';
import { MockMedicalRecordsSource } from '../src/medical-records/mock.ts';
import { MockProfileSource } from '../src/profile/mock.ts';
import { ProfileRepository } from '../src/profile/repository.ts';

const patient = { accountId: '41', role: 'benh_nhan' }; // personId = 1041 -> owns record 63, NOT 61 (541)
const otherPatient = { accountId: '45', role: 'benh_nhan' }; // personId = 1045 -> does NOT own 63
const doctor = { accountId: '42', role: 'bac_si' }; // personId = 1042 -> assigned to 63 & 61
const unassignedDoctor = { accountId: '142', role: 'bac_si' }; // personId = 1142 -> unassigned
const admin = { accountId: '44', role: 'admin' };
const nurse = { accountId: '43', role: 'dieu_duong' };
const secret = '19'.repeat(32);
const baseTime = new Date('2026-11-27T12:00:00Z').getTime();
const instant = async () => {};

function encryptedStorage() {
  let stored;
  return {
    get stored() { return stored; },
    async load(key, scope) {
      if (!stored) return null;
      const decipher = createDecipheriv('aes-256-gcm', Buffer.from(key, 'hex'), stored.nonce);
      decipher.setAAD(Buffer.from(scope));
      decipher.setAuthTag(stored.tag);
      return Buffer.concat([decipher.update(stored.bytes), decipher.final()]).toString('utf8');
    },
    async save(key, scope, data) {
      const nonce = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', Buffer.from(key, 'hex'), nonce);
      cipher.setAAD(Buffer.from(scope));
      const bytes = Buffer.concat([cipher.update(data), cipher.final()]);
      stored = { nonce, tag: cipher.getAuthTag(), bytes };
    },
    async clear() { stored = undefined; },
  };
}

function createHarness({ scenario = 'happy', wait = instant, storage = encryptedStorage(), tempStore = new MemoryTempMediaStore() } = {}) {
  const clock = { now: baseTime };
  const profile = new ProfileRepository(new MockProfileSource('happy', instant, [
    { id: 142, name: 'Bác sĩ không phân công (QA)', phone: '0900000142', role: 'bac_si', roleId: 2 },
  ]));
  const records = new MockMedicalRecordsSource('happy', 0);
  const verify = createQaAttachmentsVerifier(profile, records);
  const source = new MockAttachmentsSource(verify, scenario, wait, () => clock.now);
  const calls = [];
  const wrappedSource = {
    request(access, operation, signal) {
      calls.push(operation);
      return source.request(access, operation, signal);
    },
  };
  const repo = new AttachmentsRepository(wrappedSource, verify);
  const cache = new AttachmentsCache(storage);
  const feature = new AttachmentsFeature(repo, cache, tempStore, qaMediaPicker);
  let invalidated;
  const access = (owner = patient) => ({
    owner,
    now: () => clock.now,
    invalidate(reason) { invalidated = reason; feature.stop(); },
    authorize() { throw new Error('Unexpected HTTP call in QA mock'); },
  });
  return {
    clock,
    source,
    calls,
    repo,
    cache,
    storage,
    tempStore,
    feature,
    access,
    activate: (owner = patient, online = true) => feature.activate(access(owner), secret, online),
    invalidated: () => invalidated,
  };
}

test('F19 availability follows the record source and an unsupported adapter makes no HTTP calls', async () => {
  assert.equal(attachmentsEnabled('remote', 'remote'), true);
  assert.equal(attachmentsEnabled('remote', 'off'), false);
  assert.equal(attachmentsEnabled('mock', 'remote', '1'), false);
  assert.equal(attachmentsEnabled('mock', 'mock', '0'), false);
  assert.equal(attachmentsEnabled('mock', 'mock', '1'), true);

  let fetchCalls = 0;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => { fetchCalls += 1; throw new Error('Unexpected fetch'); };
  try {
    const access = {
      owner: patient,
      now: () => baseTime,
      invalidate() {},
      authorize() { fetchCalls += 1; throw new Error('Unexpected authorize'); },
    };
    const signal = new AbortController().signal;
    const ops = [
      { kind: 'upload', recordId: '63', file: createQaSampleFiles(1)[0] },
      { kind: 'list', recordId: '63' },
      { kind: 'deleteAttachment', id: '91' },
      { kind: 'linkAnswer', answerId: 'ans-1', attachmentId: '91', optionValue: 'co' },
      { kind: 'listAnswerImages', answerId: 'ans-1' },
      { kind: 'unlinkAnswer', id: '1' },
    ];
    for (const op of ops) {
      await assert.rejects(
        () => unsupportedAttachmentsSource.request(access, op, signal),
        (err) => err instanceof AttachmentsError && err.issue === 'unsupported',
      );
    }
    assert.equal(fetchCalls, 0);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('F19 opens without requesting a fixture record when no record was selected in remote mode', async () => {
  const h = createHarness();
  const feature = new AttachmentsFeature(h.repo, h.cache, h.tempStore, qaMediaPicker, undefined, 'remote');
  feature.activate(h.access(), secret, true);

  await feature.open({ recordId: '', origin: 'home' });
  await feature.refresh(true);
  assert.equal(feature.getSnapshot().recordId, '');
  assert.deepEqual(h.calls, []);

  await feature.selectRecord('63');
  assert.equal(feature.getSnapshot().recordId, '63');
  assert.deepEqual(h.calls, [{ kind: 'list', recordId: '63' }]);
});

test('F19 batch 10/11 validation blocks >10 files or invalid input with 0 mutation', async () => {
  const h = createHarness();
  h.activate(patient, true);
  await h.feature.open({ recordId: '63' });
  const initialCalls = h.calls.length;

  // 11 files -> blocked with exact message and 0 mutation
  const eleven = createQaSampleFiles(11);
  const check11 = validateBatchInput('63', eleven);
  assert.deepEqual(check11, { ok: false, message: ATTACHMENT_VALIDATION_MESSAGE });
  const staged11 = await h.feature.stageFiles(eleven);
  assert.equal(staged11, false);
  assert.equal(h.feature.getSnapshot().issue, 'validation');
  assert.equal(h.feature.getSnapshot().batch.length, 0);
  assert.equal(h.calls.length, initialCalls);
  assert.equal((await h.tempStore.listTemp()).length, 0);

  // Unreadable file & empty record_id -> blocked
  assert.deepEqual(validateBatchInput('', createQaSampleFiles(1)), { ok: false, message: ATTACHMENT_VALIDATION_MESSAGE });
  assert.deepEqual(
    validateBatchInput('63', createQaSampleFiles(1, { readable: false })),
    { ok: false, message: ATTACHMENT_VALIDATION_MESSAGE },
  );

  // Exactly 10 files -> allowed, uploaded, and all temp files deleted after confirmation
  const ten = createQaSampleFiles(MAX_BATCH_FILES);
  assert.equal(await h.feature.stageFiles(ten), true);
  assert.equal((await h.tempStore.listTemp()).length, 10);
  await h.feature.uploadBatch(false);
  const snap = h.feature.getSnapshot();
  assert.equal(snap.issue, undefined);
  assert.equal(snap.batch.filter((b) => b.status === 'uploaded' && Boolean(b.attachmentId)).length, 10);
  assert.equal((await h.tempStore.listTemp()).length, 0);
});

test('F19 3-file batch with 1 error preserves 2 uploaded IDs and retries only failed file', async () => {
  const h = createHarness({ scenario: 'partial-fail' });
  h.activate(patient, true);
  await h.feature.open({ recordId: '63' });

  const files = createQaSampleFiles(3, { prefix: 'partial' });
  assert.equal(await h.feature.stageFiles(files), true);
  assert.equal((await h.tempStore.listTemp()).length, 3);

  await h.feature.uploadBatch(false);
  const afterFirst = h.feature.getSnapshot();
  const uploaded = afterFirst.batch.filter((b) => b.status === 'uploaded');
  const failed = afterFirst.batch.filter((b) => b.status === 'failed');
  assert.equal(uploaded.length, 2);
  assert.equal(failed.length, 1);
  const preservedIds = uploaded.map((b) => b.attachmentId);
  assert.ok(preservedIds.every(Boolean));
  // 2 succeeded temp files deleted; 1 failed temp file retained for retry
  assert.equal((await h.tempStore.listTemp()).length, 1);

  const uploadCallsBeforeRetry = h.calls.filter((c) => c.kind === 'upload').length;
  assert.equal(uploadCallsBeforeRetry, 3);

  await h.feature.uploadBatch(true);
  const uploadCallsAfterRetry = h.calls.filter((c) => c.kind === 'upload').length;
  assert.equal(uploadCallsAfterRetry, 4); // Only 1 retry upload sent!

  const afterRetry = h.feature.getSnapshot();
  assert.equal(afterRetry.batch.every((b) => b.status === 'uploaded'), true);
  assert.deepEqual(
    afterRetry.batch.filter((b) => preservedIds.includes(b.attachmentId)).map((b) => b.attachmentId),
    preservedIds,
  );
  assert.equal((await h.tempStore.listTemp()).length, 0);
});

test('F19 network drop after 2nd file preserves 2 uploaded IDs and resumes only 3rd file', async () => {
  const h = createHarness({ scenario: 'offline-after-2' });
  h.activate(patient, true);
  await h.feature.open({ recordId: '63' });

  const files = createQaSampleFiles(3, { prefix: 'drop2' });
  assert.equal(await h.feature.stageFiles(files), true);

  await h.feature.uploadBatch(false);
  const afterDrop = h.feature.getSnapshot();
  assert.equal(afterDrop.issue, 'offline');
  assert.equal(afterDrop.batch[0].status, 'uploaded');
  assert.equal(afterDrop.batch[1].status, 'uploaded');
  assert.equal(afterDrop.batch[2].status, 'failed');
  const firstTwoIds = [afterDrop.batch[0].attachmentId, afterDrop.batch[1].attachmentId];
  assert.ok(firstTwoIds[0] && firstTwoIds[1]);
  assert.equal((await h.tempStore.listTemp()).length, 1);

  // Reconnect and retry failed only
  h.source.setScenario('happy');
  await h.feature.uploadBatch(true);
  const afterResume = h.feature.getSnapshot();
  assert.equal(afterResume.batch.every((b) => b.status === 'uploaded'), true);
  assert.deepEqual([afterResume.batch[0].attachmentId, afterResume.batch[1].attachmentId], firstTwoIds);
  assert.equal((await h.tempStore.listTemp()).length, 0);
});

test('F19 unlinking image from one answer keeps original attachment available in another answer', async () => {
  const h = createHarness();
  h.activate(patient, true);
  await h.feature.open({ recordId: '63', answerId: 'ans-1', optionValue: 'co' });

  // Attachment 91 is linked to both ans-1 (id=1) and ans-2 (id=2)
  assert.equal(h.feature.getSnapshot().answerLinks.length, 1);
  assert.equal(h.feature.getSnapshot().answerLinks[0].attachmentId, '91');

  await h.feature.unlinkAnswerImage('1');
  assert.equal(h.feature.getSnapshot().answerLinks.length, 0);
  // Original file 91 still exists in record attachments!
  assert.ok(h.feature.getSnapshot().attachments.some((a) => a.attachmentId === '91'));

  // Open ans-2 -> attachment 91 is still linked and accessible
  await h.feature.open({ recordId: '63', answerId: 'ans-2', optionValue: 'co' });
  const ans2 = h.feature.getSnapshot();
  assert.equal(ans2.answerLinks.length, 1);
  assert.equal(ans2.answerLinks[0].attachmentId, '91');
  assert.ok(ans2.attachments.some((a) => a.attachmentId === '91'));
});

test('F19 delete referenced attachment returns 409/6007; handles 6001/6003/6005/4001/401/malformed', async () => {
  const h = createHarness();
  h.activate(patient, true);
  await h.feature.open({ recordId: '63' });

  // 92 is referenced by lesion photo -> 409/6007, kept in state
  await h.feature.deleteAttachment('92');
  assert.equal(h.feature.getSnapshot().issue, 'in-use');
  assert.equal(h.feature.getSnapshot().issueCode, '6007');
  assert.ok(h.feature.getSnapshot().attachments.some((a) => a.attachmentId === '92'));

  // 93 is unreferenced -> deletes cleanly
  await h.feature.deleteAttachment('93');
  assert.equal(h.feature.getSnapshot().issue, undefined);
  assert.equal(h.feature.getSnapshot().attachments.some((a) => a.attachmentId === '93'), false);

  // 6005 attachment not found
  await h.feature.deleteAttachment('999');
  assert.equal(h.feature.getSnapshot().issue, 'attachment-not-found');
  assert.equal(h.feature.getSnapshot().issueCode, '6005');

  // 6003 file size exceeds limit
  const huge = createQaSampleFiles(1, { sizeBytes: MAX_FILE_BYTES + 1 });
  assert.equal(await h.feature.stageFiles(huge), true);
  await h.feature.uploadBatch(false);
  assert.equal(h.feature.getSnapshot().issue, 'file-too-large');
  assert.equal(h.feature.getSnapshot().issueCode, '6003');

  // 6001 file required (via scenario)
  h.source.setScenario('file-required');
  await h.feature.stageFiles(createQaSampleFiles(1));
  await h.feature.uploadBatch(false);
  assert.equal(h.feature.getSnapshot().issue, 'file-required');
  assert.equal(h.feature.getSnapshot().issueCode, '6001');

  // Malformed payload keeps confirmed list intact
  h.source.setScenario('malformed');
  const beforeMalformed = h.feature.getSnapshot().attachments.length;
  await h.feature.refresh(true);
  assert.equal(h.feature.getSnapshot().issue, 'data');
  assert.equal(h.feature.getSnapshot().attachments.length, beforeMalformed);

  // 401/3002 invalidates session
  h.source.setScenario('unauthorized');
  await h.feature.refresh(true);
  assert.equal(h.invalidated(), 'expired');
});

test('F19 RBAC enforces accountId !== personId, assigned doctor, admin, and blocks dieu_duong', async () => {
  // Patient 41 (personId 1041) owns record 63, NOT record 61 (patient_id 541)
  const h = createHarness();
  h.activate(patient, true);
  await h.feature.open({ recordId: '63' });
  assert.equal(h.feature.getSnapshot().issue, undefined);
  assert.ok(h.feature.getSnapshot().attachments.length >= 3);

  await h.feature.open({ recordId: '61' });
  assert.equal(h.feature.getSnapshot().issue, 'forbidden');
  assert.equal(h.feature.getSnapshot().issueCode, '3106');
  assert.equal(h.feature.getSnapshot().attachments.length, 0);

  // Other patient 45 (personId 1045) denied on record 63
  h.activate(otherPatient, true);
  await h.feature.open({ recordId: '63' });
  assert.equal(h.feature.getSnapshot().issue, 'forbidden');

  // Assigned doctor 42 allowed on 63 & 61; unassigned doctor 142 denied
  h.activate(doctor, true);
  await h.feature.open({ recordId: '63' });
  assert.equal(h.feature.getSnapshot().issue, undefined);
  await h.feature.open({ recordId: '61' });
  assert.equal(h.feature.getSnapshot().issue, undefined);

  h.activate(unassignedDoctor, true);
  await h.feature.open({ recordId: '63' });
  assert.equal(h.feature.getSnapshot().issue, 'forbidden');

  // Admin allowed
  h.activate(admin, true);
  await h.feature.open({ recordId: '63' });
  assert.equal(h.feature.getSnapshot().issue, undefined);

  // Nurse (dieu_duong) blocked completely including deep link
  assert.equal(canUseAttachments('dieu_duong'), false);
  const signal = new AbortController().signal;
  await assert.rejects(
    () => h.repo.listAttachments(h.access(nurse), '63', signal),
    (err) => err instanceof AttachmentsError && err.issue === 'forbidden',
  );
});

test('F19 separates research angle axis from F20 timeline axis', async () => {
  const h = createHarness();
  h.activate(patient, true);
  await h.feature.open({ recordId: '63' });

  const file = createQaSampleFiles(1, { angle: 'can_canh', purpose: 'Anh san phu' })[0];
  assert.equal(await h.feature.stageFiles([file]), true);

  // Rejects F20 timeline values ('start' / 'peak' / 'normal')
  h.feature.updateStagedMetadata(file.localId, { angle: 'peak' });
  assert.equal(h.feature.getSnapshot().issue, 'validation');
  assert.equal(h.feature.getSnapshot().batch[0].file.angle, 'can_canh');

  await h.feature.uploadBatch(false);
  const created = h.feature.getSnapshot().attachments[0];
  assert.match(created.moTaTep ?? '', /can_canh/);
  assert.doesNotMatch(created.moTaTep ?? '', /\b(start|peak|normal)\b/i);
});

test('F19 slow double-submit sends only once and offline-after reconciles via GET', async () => {
  let release;
  const gate = () => new Promise((resolve) => { release = resolve; });
  const waitForGate = async () => {
    for (let i = 0; i < 20 && !release; i += 1) {
      await new Promise((r) => setTimeout(r, 5));
    }
    const fn = release;
    release = undefined;
    assert.equal(typeof fn, 'function');
    fn();
  };
  const h = createHarness({
    scenario: 'happy',
    wait: async (signal) => {
      if (signal.aborted) throw new AttachmentsError('scope');
      await gate();
    },
  });
  h.activate(patient, true);
  const openPromise = h.feature.open({ recordId: '63' });
  await waitForGate(); // listAttachments
  await openPromise;

  const file = createQaSampleFiles(1, { prefix: 'slow' })[0];
  assert.equal(await h.feature.stageFiles([file]), true);

  // Double-submit while slow upload is in-flight -> only 1 upload call
  const p1 = h.feature.uploadBatch(false);
  const p2 = h.feature.uploadBatch(false);
  await waitForGate();
  await Promise.all([p1, p2]);
  assert.equal(h.calls.filter((c) => c.kind === 'upload').length, 1);

  // offline-after -> marks unconfirmed, reconcile via GET confirms server write without duplicating
  const h2 = createHarness({ scenario: 'offline-after' });
  h2.activate(patient, true);
  await h2.feature.open({ recordId: '63' });
  const f2 = createQaSampleFiles(1, { prefix: 'reconcile', sizeBytes: 1777 })[0];
  assert.equal(await h2.feature.stageFiles([f2]), true);
  await h2.feature.uploadBatch(false);
  assert.equal(h2.feature.getSnapshot().issue, 'offline-after');
  assert.equal(h2.feature.getSnapshot().unconfirmed?.kind, 'upload');

  h2.source.setScenario('happy');
  await h2.feature.reconcile();
  assert.equal(h2.feature.getSnapshot().unconfirmed, undefined);
  assert.equal(h2.feature.getSnapshot().batch[0].status, 'uploaded');
  assert.ok(h2.feature.getSnapshot().batch[0].attachmentId);
  assert.equal((await h2.tempStore.listTemp()).length, 0);
});

test('F19 encrypted cache TTL, offline read, and offline logout wipe cache/temp and block deep link', async () => {
  const storage = encryptedStorage();
  const tempStore = new MemoryTempMediaStore();
  let sessionRaw = null;
  let opening;
  const h = createHarness({ storage, tempStore });
  const sessionStore = new SecureSessionStore(
    {
      read: async () => sessionRaw,
      write: async (v) => { sessionRaw = v; },
      remove: async () => { sessionRaw = null; },
    },
    'auth-login:mock',
    async () => {
      await h.cache.clear();
      await tempStore.clearAll();
    },
  );
  const auth = new AuthSession(
    new AuthRepository(new MockDataSource('happy', () => h.clock.now)),
    sessionStore,
    { now: () => h.clock.now, monotonic: () => 1000 },
    undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    undefined, undefined, undefined,
    {
      supports: canUseAttachments,
      createKey: async () => secret,
      activate: (access, key, online) => h.feature.activate(access, key, online),
      setOnline: (online) => h.feature.setOnline(online),
      open: (target) => { opening = h.feature.open(target); return opening; },
      leave: () => h.feature.leave(),
      refresh: () => h.feature.refresh(),
      stop: () => h.feature.stop(),
    },
  );

  await auth.start();
  // Nurse login -> deep link drmayday://attachments blocked
  await auth.login({ phone: '0900000043', password: mockPassword });
  assert.equal(auth.getSnapshot().phase, 'private');
  auth.openLink('drmayday://attachments?recordId=63');
  assert.equal(auth.getSnapshot().route, 'home');
  await auth.logout();

  // Patient login -> open via deep link, stage a temp file, verify cache + offline read
  await auth.login({ phone: '0900000041', password: mockPassword });
  auth.openLink('drmayday://attachments?recordId=63&answerId=ans-1');
  await opening;
  assert.equal(auth.getSnapshot().route, 'attachments');
  assert.ok(storage.stored);
  assert.equal(await h.feature.stageFiles(createQaSampleFiles(1)), true);
  assert.equal((await tempStore.listTemp()).length, 1);

  // Go offline -> cached attachments remain readable within 24h
  auth.setOnline(false);
  await h.feature.refresh(true);
  assert.ok(h.feature.getSnapshot().attachments.length >= 3);

  // Logout offline (while session is active) -> wipes encrypted cache AND temp files, blocks deep link
  await auth.logout();
  assert.equal(auth.getSnapshot().phase, 'public');
  assert.equal(storage.stored, undefined);
  assert.equal((await tempStore.listTemp()).length, 0);
  assert.equal(h.feature.getSnapshot().attachments.length, 0);

  auth.openLink('drmayday://attachments?recordId=63');
  assert.equal(auth.getSnapshot().phase, 'public');

  // Verify 24h cache retention expiry independently
  const hTtl = createHarness();
  hTtl.activate(patient, true);
  await hTtl.feature.open({ recordId: '63' });
  assert.ok(hTtl.feature.getSnapshot().attachments.length >= 3);
  hTtl.feature.setOnline(false);
  await hTtl.feature.refresh(true);
  assert.equal(hTtl.feature.getSnapshot().cached, true);
  hTtl.clock.now += attachmentsRetention + 1000;
  hTtl.feature.tick();
  assert.equal(hTtl.feature.getSnapshot().attachments.length, 0);
  assert.equal(hTtl.feature.getSnapshot().cached, false);
});
