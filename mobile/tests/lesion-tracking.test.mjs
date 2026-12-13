import assert from 'node:assert/strict';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { MockAttachmentsSource } from '../src/attachments/mock.ts';
import { createQaAttachmentsVerifier } from '../src/attachments/repository.ts';
import { MockDataSource, mockPassword } from '../src/auth/mock.ts';
import { AuthRepository } from '../src/auth/repository.ts';
import { AuthSession } from '../src/auth/session.ts';
import { SecureSessionStore } from '../src/auth/sessionStore.ts';
import { LesionTrackingCache } from '../src/lesion-tracking/cache.ts';
import {
  canViewLesionTracking,
  canWriteLesionTracking,
  groupPhotosForComparison,
  LESION_VALIDATION_MESSAGE,
  lesionTrackingEnabled,
  LesionTrackingError,
  lesionTrackingRetention,
} from '../src/lesion-tracking/contracts.ts';
import { MockLesionTrackingSource } from '../src/lesion-tracking/mock.ts';
import { remoteLesionTracking } from '../src/lesion-tracking/remote.ts';
import { createQaLesionTrackingVerifier, LesionTrackingRepository } from '../src/lesion-tracking/repository.ts';
import { LesionTrackingFeature } from '../src/lesion-tracking/state.ts';
import { MockMedicalRecordsSource } from '../src/medical-records/mock.ts';
import { MockProfileSource } from '../src/profile/mock.ts';
import { ProfileRepository } from '../src/profile/repository.ts';

const patient = { accountId: '41', role: 'benh_nhan' }; // personId = 1041 -> owns record 63, episodes 21 & 22
const otherPatient = { accountId: '45', role: 'benh_nhan' }; // personId = 1045 -> owns episode 23, NOT 21
const doctor = { accountId: '42', role: 'bac_si' }; // personId = 1042 -> assigned to 63 & 61
const unassignedDoctor = { accountId: '142', role: 'bac_si' }; // personId = 1142 -> unassigned
const admin = { accountId: '44', role: 'admin' };
const nurse = { accountId: '43', role: 'dieu_duong' };
const secret = '20'.repeat(32);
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

function createHarness({ scenario = 'happy', wait = instant, storage = encryptedStorage() } = {}) {
  const clock = { now: baseTime };
  const profile = new ProfileRepository(new MockProfileSource('happy', instant, [
    { id: 142, name: 'Bác sĩ không phân công (QA)', phone: '0900000142', role: 'bac_si', roleId: 2 },
  ]));
  const records = new MockMedicalRecordsSource('happy', 0);
  const attachmentsVerify = createQaAttachmentsVerifier(profile, records);
  const attachmentsSource = new MockAttachmentsSource(attachmentsVerify, 'happy', instant, () => clock.now);
  const verifier = createQaLesionTrackingVerifier(profile, records);
  const source = new MockLesionTrackingSource(
    verifier,
    (id) => attachmentsSource.getStoredAttachment(id),
    scenario,
    wait,
    () => clock.now,
  );
  const calls = [];
  const wrappedSource = {
    request(access, operation, signal) {
      calls.push(operation);
      return source.request(access, operation, signal);
    },
  };
  const repo = new LesionTrackingRepository(wrappedSource);
  const cache = new LesionTrackingCache(storage);
  const feature = new LesionTrackingFeature(repo, cache, 'mock', 'qa');
  let invalidated;
  const access = (owner = patient) => ({
    owner,
    now: () => clock.now,
    invalidate: (issue) => { invalidated = issue; },
    authorize: (send, signal) => send('mock-token', signal),
  });
  return {
    clock,
    profile,
    records,
    attachmentsSource,
    verifier,
    source,
    calls,
    repo,
    cache,
    storage,
    feature,
    access,
    get invalidated() { return invalidated; },
  };
}

test('F20.1: availability requires matching sources and remote episode requests use the record filter', async () => {
  assert.equal(lesionTrackingEnabled('remote', 'remote', false, '1'), false);
  assert.equal(lesionTrackingEnabled('remote', 'remote', true), true);
  assert.equal(lesionTrackingEnabled('remote', 'mock', true, '1'), false);
  assert.equal(lesionTrackingEnabled('mock', 'remote', true, '1'), false);
  assert.equal(lesionTrackingEnabled('mock', 'mock', false, '1'), false);
  assert.equal(lesionTrackingEnabled('mock', 'mock', true, undefined), false);
  assert.equal(lesionTrackingEnabled('mock', 'mock', true, '1'), true);

  const calls = [];
  const remote = remoteLesionTracking('https://qa.example.test', async (url, options) => {
    calls.push([url, options.method, options.body ? JSON.parse(options.body) : undefined]);
    return Response.json({ code: '1000', data: [] });
  });
  const access = { authorize: (send) => send('qa-token') };
  await remote.request(access, { kind: 'listEpisodes', hoSoManId: '63' }, new AbortController().signal);
  await remote.request(access, {
    kind: 'createPhoto',
    input: {
      attachmentId: '93',
      locationId: '31',
      thoiDiemChup: '2026-11-26T08:00:00Z',
      urlAnh: 'https://cdn.example.test/lesion-create.jpg',
    },
  }, new AbortController().signal);
  await remote.request(access, {
    kind: 'updatePhoto',
    id: '10',
    input: {
      urlAnh: 'https://cdn.example.test/lesion-edit.jpg',
    },
  }, new AbortController().signal);
  assert.deepEqual(calls, [
    ['https://qa.example.test/api/v1/lesion-episodes?chronic_record_id=63', 'GET', undefined],
    ['https://qa.example.test/api/v1/lesion-photos', 'POST', {
      attachment_id: '93',
      location_id: '31',
      captured_at: '2026-11-26T08:00:00Z',
      photo_url: 'https://cdn.example.test/lesion-create.jpg',
    }],
    ['https://qa.example.test/api/v1/lesion-photos/10', 'PUT', {
      photo_url: 'https://cdn.example.test/lesion-edit.jpg',
    }],
  ]);
});

test('F20.2: Patient happy path (personId !== accountId): episode -> location -> start/peak/normal comparison & no patient_id on GET', async () => {
  const h = createHarness();
  h.feature.activate(h.access(patient), secret, true);
  await h.feature.open({ hoSoManId: '63', origin: 'medical-records' });

  // GET /lesion-episodes never passes patient_id
  const listCall = h.calls.find((c) => c.kind === 'listEpisodes');
  assert.ok(listCall);
  assert.equal('patientId' in listCall, false);

  let snap = h.feature.getSnapshot();
  assert.equal(snap.episodes.length, 2); // #21 & #22 for personId 1041 (NOT #23 of 1045)
  assert.equal(snap.selectedEpisodeId, '21');
  assert.equal(snap.selectedLocationId, '31');
  assert.equal(snap.comparison.start.length, 1);
  assert.equal(snap.comparison.peak.length, 1);
  assert.equal(snap.comparison.normal.length, 0);

  // Add normal milestone photo using F19 attachment #93
  const createdPhoto = await h.feature.createPhoto({
    attachmentId: '93',
    locationId: '31',
    thoiDiemChup: '2026-11-26T08:00:00Z',
    mocTienTrien: 'normal',
    diemNguaNrs: 1,
    diemDauNrs: 0,
    diemBongRatNrs: 0,
    soLuongNotSan: 0,
  });
  assert.ok(createdPhoto);
  assert.equal(createdPhoto.episodeId, '21'); // derived from location #31
  assert.equal(createdPhoto.mocTienTrien, 'normal');

  snap = h.feature.getSnapshot();
  assert.equal(snap.comparison.start.length, 1);
  assert.equal(snap.comparison.peak.length, 1);
  assert.equal(snap.comparison.normal.length, 1);
  assert.deepEqual(
    snap.comparison.timeline.map((p) => p.mocTienTrien),
    ['start', 'peak', 'normal'],
  );

  // Create new episode with 'Khác' context & update it, create & update location
  const ep = await h.feature.createEpisode({
    tenDotTonThuongDa: 'Đợt mới tháng 11',
    hoSoManId: '63',
    hoanCanhXuatHien: 'Khác',
    hoanCanhXuatHienKhac: 'Sau tiếp xúc nước lạnh',
    donViThoiGian: 'hour',
  });
  assert.ok(ep);
  assert.equal(ep.patientId, '1041');
  assert.equal(ep.hoanCanhXuatHienKhac, 'Sau tiếp xúc nước lạnh');

  const updatedEp = await h.feature.updateEpisode(ep.episodeId, {
    tenDotTonThuongDa: 'Đợt mới cập nhật',
    hoanCanhXuatHien: 'Tự phát',
  });
  assert.ok(updatedEp);
  assert.equal(updatedEp.hoanCanhXuatHienKhac, null);

  const loc = await h.feature.createLocation({ episodeId: ep.episodeId, viTriCoThe: 'Cẳng tay trái' });
  assert.ok(loc);
  const updatedLoc = await h.feature.updateLocation(loc.locationId, { viTriCoThe: 'Cẳng tay phải' });
  assert.equal(updatedLoc?.viTriCoThe, 'Cẳng tay phải');

  const updatedPhoto = await h.feature.updatePhoto(createdPhoto.photoId, { diemNguaNrs: 0, soLuongNotSan: 0 });
  assert.equal(updatedPhoto?.diemNguaNrs, 0);
});

test('F20.3: Client validation returns exact message with 0 mutations & blocks F19 research angles', async () => {
  const h = createHarness();
  h.feature.activate(h.access(patient), secret, true);
  await h.feature.open({ origin: 'home' });
  const beforeCalls = h.calls.length;

  // Empty episode name
  assert.equal(await h.feature.createEpisode({ tenDotTonThuongDa: '   ' }), undefined);
  assert.equal(h.feature.getSnapshot().validationMessage, LESION_VALIDATION_MESSAGE);

  // 'Khác' without hoanCanhXuatHienKhac
  assert.equal(
    await h.feature.createEpisode({ tenDotTonThuongDa: 'Đợt A', hoanCanhXuatHien: 'Khác' }),
    undefined,
  );
  assert.equal(h.feature.getSnapshot().validationMessage, LESION_VALIDATION_MESSAGE);

  // Empty body part
  assert.equal(await h.feature.createLocation({ episodeId: '21', viTriCoThe: '' }), undefined);
  assert.equal(h.feature.getSnapshot().validationMessage, LESION_VALIDATION_MESSAGE);

  // Photo missing both episodeId and locationId
  assert.equal(
    await h.feature.createPhoto({ attachmentId: '93', thoiDiemChup: '2026-11-26T08:00:00Z' }),
    undefined,
  );
  assert.equal(h.feature.getSnapshot().validationMessage, LESION_VALIDATION_MESSAGE);

  // Photo with NRS out of range (11 or -1)
  assert.equal(
    await h.feature.createPhoto({
      attachmentId: '93',
      locationId: '31',
      thoiDiemChup: '2026-11-26T08:00:00Z',
      diemNguaNrs: 11,
    }),
    undefined,
  );
  assert.equal(h.feature.getSnapshot().validationMessage, LESION_VALIDATION_MESSAGE);

  // Photo with negative wheal count
  assert.equal(
    await h.feature.createPhoto({
      attachmentId: '93',
      locationId: '31',
      thoiDiemChup: '2026-11-26T08:00:00Z',
      soLuongNotSan: -1,
    }),
    undefined,
  );
  assert.equal(h.feature.getSnapshot().validationMessage, LESION_VALIDATION_MESSAGE);

  // Photo with F19 research angle ('toan_canh') instead of F20 milestone
  assert.equal(
    await h.feature.createPhoto({
      attachmentId: '93',
      locationId: '31',
      thoiDiemChup: '2026-11-26T08:00:00Z',
      mocTienTrien: /** @type {any} */ ('toan_canh'),
    }),
    undefined,
  );
  assert.equal(h.feature.getSnapshot().validationMessage, LESION_VALIDATION_MESSAGE);

  assert.equal(h.calls.length, beforeCalls); // 0 mutations sent!
});

test('F20.4: Server error codes (CAP -> 2003, 4001, 6005, 7001-7008, 401, 500, malformed) do not corrupt cache', async () => {
  const h = createHarness();
  // Create a CAP record in F07 mock for patient 1041 to test 2003 on ho_so_man_id
  const capReply = await h.records.create(
    { accountId: '42', role: 'bac_si', source: 'mock', environment: 'qa' },
    { patient_id: 1041, loai_benh_an: 'CAP' },
    new AbortController().signal,
  );
  // If patient already has active record (409/4006), create CAP for patient 542 and use custom verifier check
  const capRecordId = capReply.status === 201 ? String(capReply.body.data.record_id) : undefined;
  assert.equal(capRecordId, undefined); // patient 1041 already has active MAN #63

  // Test CAP check directly via repository with a mock verifier returning CAP
  const capSource = new MockLesionTrackingSource(
    {
      resolveActor: async () => ({ role: 'benh_nhan', accountId: '41', personId: '1041', assignedRecordIds: [], assignedPatientIds: [] }),
      verifyRecord: async (_a, id) => ({ recordId: id, patientId: '1041', loaiBenhAn: 'CAP' }),
    },
    (id) => h.attachmentsSource.getStoredAttachment(id),
    'happy',
    instant,
  );
  const capRepo = new LesionTrackingRepository(capSource);
  await assert.rejects(
    () => capRepo.createEpisode(h.access(patient), { tenDotTonThuongDa: 'Đợt CAP', hoSoManId: '99' }, new AbortController().signal),
    (err) => err instanceof LesionTrackingError && err.issue === 'record-not-chronic' && err.code === '2003',
  );

  // Missing medical record -> 4001
  await assert.rejects(
    () => h.repo.createEpisode(h.access(patient), { tenDotTonThuongDa: 'Đợt X', hoSoManId: '9999' }, new AbortController().signal),
    (err) => err instanceof LesionTrackingError && err.issue === 'record-not-found' && err.code === '4001',
  );

  // Missing attachment -> 6005
  await assert.rejects(
    () => h.repo.createPhoto(h.access(patient), { attachmentId: '999', locationId: '31', thoiDiemChup: '2026-11-26T08:00:00Z' }, new AbortController().signal),
    (err) => err instanceof LesionTrackingError && err.issue === 'attachment-not-found' && err.code === '6005',
  );

  // Missing both episode_id & location_id at server -> 7008
  await assert.rejects(
    () => h.repo.createPhoto(h.access(patient), { attachmentId: '93', thoiDiemChup: '2026-11-26T08:00:00Z' }, new AbortController().signal),
    (err) => err instanceof LesionTrackingError && err.issue === 'missing-parent' && err.code === '7008',
  );

  // Invalid milestone -> 7006, NRS out of range -> 7007
  await assert.rejects(
    () => h.repo.createPhoto(h.access(patient), {
      attachmentId: '93', locationId: '31', thoiDiemChup: '2026-11-26T08:00:00Z',
      mocTienTrien: /** @type {any} */ ('invalid'),
    }, new AbortController().signal),
    (err) => err instanceof LesionTrackingError && err.issue === 'invalid-milestone' && err.code === '7006',
  );
  await assert.rejects(
    () => h.repo.createPhoto(h.access(patient), {
      attachmentId: '93', locationId: '31', thoiDiemChup: '2026-11-26T08:00:00Z', diemDauNrs: 12,
    }, new AbortController().signal),
    (err) => err instanceof LesionTrackingError && err.issue === 'score-out-of-range' && err.code === '7007',
  );

  // 7001 / 7002 / 7003
  await assert.rejects(
    () => h.repo.getEpisode(h.access(patient), '999', new AbortController().signal),
    (err) => err instanceof LesionTrackingError && err.issue === 'episode-not-found' && err.code === '7001',
  );
  await assert.rejects(
    () => h.repo.deleteLocation(h.access(patient), '999', new AbortController().signal),
    (err) => err instanceof LesionTrackingError && err.issue === 'location-not-found' && err.code === '7002',
  );
  await assert.rejects(
    () => h.repo.deletePhoto(h.access(patient), '999', new AbortController().signal),
    (err) => err instanceof LesionTrackingError && err.issue === 'photo-not-found' && err.code === '7003',
  );

  // 500 & malformed preserve confirmed state; 401 invalidates session
  h.feature.activate(h.access(patient), secret, true);
  await h.feature.open({ origin: 'home' });
  const confirmedCount = h.feature.getSnapshot().episodes.length;

  h.source.setScenario('malformed');
  await h.feature.refresh(true);
  assert.equal(h.feature.getSnapshot().issue, 'data');
  assert.equal(h.feature.getSnapshot().episodes.length, confirmedCount);

  h.source.setScenario('server-error');
  await h.feature.refresh(true);
  assert.equal(h.feature.getSnapshot().issue, 'server');
  assert.equal(h.feature.getSnapshot().episodes.length, confirmedCount);

  h.source.setScenario('unauthorized');
  await h.feature.refresh(true);
  assert.equal(h.invalidated, 'expired');
});

test('F20.5: Delete constraints (409/7009) & deleting lesion photo preserves F19 attachment lifecycle', async () => {
  const h = createHarness();
  h.feature.activate(h.access(patient), secret, true);
  await h.feature.open({ origin: 'home' });

  // Episode #21 has child locations/photos -> 409/7009
  assert.equal(await h.feature.deleteEpisode('21'), false);
  assert.equal(h.feature.getSnapshot().issue, 'has-children');
  assert.equal(h.feature.getSnapshot().issueCode, '7009');

  // Location #31 has child photos #1 and #2 -> 409/7009
  assert.equal(await h.feature.deleteLocation('31'), false);
  assert.equal(h.feature.getSnapshot().issue, 'has-children');
  assert.equal(h.feature.getSnapshot().issueCode, '7009');

  // Delete photo #1 and #2 -> F19 attachments #91 and #92 MUST still exist
  assert.equal(await h.feature.deletePhoto('1'), true);
  assert.equal(await h.feature.deletePhoto('2'), true);
  assert.ok(h.attachmentsSource.getStoredAttachment('91'));
  assert.ok(h.attachmentsSource.getStoredAttachment('92'));

  // Now location #31 and #32 have 0 photos -> both can be deleted, then episode #21 can be deleted
  assert.equal(await h.feature.deleteLocation('31'), true);
  assert.equal(await h.feature.deleteLocation('32'), true);
  assert.equal(await h.feature.deleteEpisode('21'), true);
  assert.equal(h.feature.getSnapshot().episodes.some((e) => e.episodeId === '21'), false);

  // Empty episode #22 can also be deleted
  assert.equal(await h.feature.deleteEpisode('22'), true);
  assert.equal(h.feature.getSnapshot().episodes.length, 0);
});

test('F20.6: Standardized backend error codes 1001-1012 map cleanly', async () => {
  const cases = [
    [400, '1001', 'validation'],
    [401, '1002', 'expired'],
    [403, '1003', 'forbidden'],
    [404, '1004', 'episode-not-found'],
    [409, '1005', 'has-children'],
    [429, '1006', 'server'],
    [401, '1007', 'expired'],
    [401, '1008', 'expired'],
    [413, '1009', 'validation'],
    [415, '1010', 'validation'],
    [503, '1011', 'server'],
    [500, '1012', 'server'],
  ];
  for (const [status, code, expectedIssue] of cases) {
    const repo = new LesionTrackingRepository({
      async request() {
        return { status, body: { code, message: 'err' } };
      },
    });
    await assert.rejects(
      () => repo.listEpisodes({ owner: patient, now: () => baseTime, invalidate: () => {}, authorize: (s) => s('t') }, undefined, new AbortController().signal),
      (err) => err instanceof LesionTrackingError && err.issue === expectedIssue && err.code === code,
    );
  }
});

test('F20.7: RBAC (benh_nhan, assigned/unassigned bac_si, admin, dieu_duong) & deep link blocking', async () => {
  const h = createHarness();
  assert.equal(canViewLesionTracking('benh_nhan'), true);
  assert.equal(canWriteLesionTracking('benh_nhan'), true);
  assert.equal(canViewLesionTracking('bac_si'), true);
  assert.equal(canWriteLesionTracking('bac_si'), false);
  assert.equal(canViewLesionTracking('admin'), true);
  assert.equal(canWriteLesionTracking('admin'), false);
  assert.equal(canViewLesionTracking('dieu_duong'), false);

  // Other patient (45 / personId 1045) cannot access episode #21 (personId 1041)
  await assert.rejects(
    () => h.repo.getEpisode(h.access(otherPatient), '21', new AbortController().signal),
    (err) => err instanceof LesionTrackingError && err.issue === 'forbidden' && err.code === '3106',
  );

  // Assigned doctor (42) can read episodes of record #63, cannot write
  const docEpisodes = await h.repo.listEpisodes(h.access(doctor), '63', new AbortController().signal);
  assert.equal(docEpisodes.length, 2);
  await assert.rejects(
    () => h.repo.createEpisode(h.access(doctor), { tenDotTonThuongDa: 'Bác sĩ tạo' }, new AbortController().signal),
    (err) => err instanceof LesionTrackingError && err.issue === 'forbidden' && err.code === '3106',
  );

  // Unassigned doctor (142) blocked on record #63
  await assert.rejects(
    () => h.repo.listEpisodes(h.access(unassignedDoctor), '63', new AbortController().signal),
    (err) => err instanceof LesionTrackingError && err.issue === 'forbidden' && err.code === '3106',
  );

  // Admin can read all
  const adminEpisodes = await h.repo.listEpisodes(h.access(admin), undefined, new AbortController().signal);
  assert.equal(adminEpisodes.length, 3);

  // Nurse blocked at repository AND deep link level
  await assert.rejects(
    () => h.repo.listEpisodes(h.access(nurse), undefined, new AbortController().signal),
    (err) => err instanceof LesionTrackingError && err.issue === 'forbidden' && err.code === '3106',
  );

  let storedSession = null;
  const sessionStore = new SecureSessionStore(
    {
      read: async () => storedSession,
      write: async (v) => { storedSession = v; },
      remove: async () => { storedSession = null; },
    },
    'auth-login:mock',
  );
  const auth = new AuthSession(
    new AuthRepository(new MockDataSource('happy', () => baseTime)),
    sessionStore,
    { now: () => baseTime, monotonic: () => 0 },
    undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    undefined, undefined, undefined, undefined,
    {
      supports: canViewLesionTracking,
      createKey: async () => secret,
      activate: (acc, key, online) => h.feature.activate(acc, key, online),
      setOnline: (online) => h.feature.setOnline(online),
      open: (target) => h.feature.open(target),
      leave: () => h.feature.leave(),
      refresh: () => h.feature.refresh(),
      stop: () => h.feature.stop(),
    },
  );
  await auth.start();
  await auth.login({ phone: '0900000043', password: mockPassword }); // dieu_duong
  assert.equal(auth.getSnapshot().phase, 'private');
  auth.openLink('drmayday://lesion-tracking?ho_so_man_id=63');
  assert.equal(auth.getSnapshot().route, 'home'); // blocked!
});

test('F20.8: Slow scenario prevents double-submit and generation guard drops stale callbacks', async () => {
  const wait = (signal) => new Promise((resolve, reject) => {
    if (signal.aborted) { reject(new LesionTrackingError('scope')); return; }
    const onAbort = () => { clearTimeout(timer); reject(new LesionTrackingError('scope')); };
    const timer = setTimeout(() => { signal.removeEventListener('abort', onAbort); resolve(); }, 30);
    signal.addEventListener('abort', onAbort, { once: true });
  });

  const h = createHarness({ scenario: 'slow', wait });
  h.feature.activate(h.access(patient), secret, true);
  await h.feature.open({ origin: 'home' });

  const beforeCreates = h.calls.filter((c) => c.kind === 'createEpisode').length;
  const first = h.feature.createEpisode({ tenDotTonThuongDa: 'Đợt chậm 1' });
  const second = h.feature.createEpisode({ tenDotTonThuongDa: 'Đợt chậm 2' });
  assert.equal(await second, undefined); // blocked while busy!

  const created = await first;
  assert.ok(created);
  assert.equal(h.calls.filter((c) => c.kind === 'createEpisode').length, beforeCreates + 1);

  // Generation guard: stop() mid-flight drops stale callback
  const stale = h.feature.createEpisode({ tenDotTonThuongDa: 'Đợt phiên cũ' });
  h.feature.stop();
  assert.equal(await stale, undefined);
  assert.equal(h.feature.getSnapshot().episodes.length, 0);
});

test('F20.9: Encrypted AES-256-GCM cache (5m/24h) offline read & offline-after reconciliation via GET', async () => {
  const storage = encryptedStorage();
  const h = createHarness({ storage });
  h.feature.activate(h.access(patient), secret, true);
  await h.feature.open({ hoSoManId: '63', origin: 'medical-records' });
  assert.ok(storage.stored); // encrypted bytes written

  // Cold start offline with fresh feature instance sharing the same encrypted storage
  const h2 = createHarness({ storage });
  h2.feature.activate(h2.access(patient), secret, false);
  await h2.feature.open({ hoSoManId: '63', origin: 'medical-records' });
  assert.equal(h2.feature.getSnapshot().episodes.length, 2);
  assert.equal(h2.feature.getSnapshot().photos.length, 2);
  assert.ok(h2.feature.getSnapshot().fetchedAt);

  // After 24h retention, tick() clears expired offline cache
  h2.clock.now = baseTime + lesionTrackingRetention + 1000;
  h2.feature.tick();
  assert.equal(h2.feature.getSnapshot().episodes.length, 0);

  // offline-after marks uncertain and reconciles via GET (no replay of POST)
  h.source.setScenario('offline-after');
  const postResult = await h.feature.createEpisode({ tenDotTonThuongDa: 'Đợt mất phản hồi', hoSoManId: '63' });
  assert.equal(postResult, undefined);
  assert.equal(h.feature.getSnapshot().uncertain, true);
  assert.equal(h.feature.getSnapshot().issue, 'offline-after');

  const postsBeforeReconcile = h.calls.filter((c) => c.kind === 'createEpisode').length;
  h.source.setScenario('happy');
  await h.feature.reconcile();
  assert.equal(h.feature.getSnapshot().uncertain, false);
  assert.equal(h.calls.filter((c) => c.kind === 'createEpisode').length, postsBeforeReconcile);
  assert.equal(h.feature.getSnapshot().episodes.some((e) => e.tenDotTonThuongDa === 'Đợt mất phản hồi'), true);
});

test('F20.10: Offline logout clears RAM and encrypted cache and blocks deep link reopening', async () => {
  const storage = encryptedStorage();
  const h = createHarness({ storage });
  let storedSession = null;
  const sessionStore = new SecureSessionStore(
    {
      read: async () => storedSession,
      write: async (v) => { storedSession = v; },
      remove: async () => { storedSession = null; },
    },
    'auth-login:mock',
    async () => { await h.cache.clear(); },
  );
  const auth = new AuthSession(
    new AuthRepository(new MockDataSource('happy', () => baseTime)),
    sessionStore,
    { now: () => baseTime, monotonic: () => 0 },
    undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    undefined, undefined, undefined, undefined,
    {
      supports: canViewLesionTracking,
      createKey: async () => secret,
      activate: (acc, key, online) => h.feature.activate(acc, key, online),
      setOnline: (online) => h.feature.setOnline(online),
      open: (target) => h.feature.open(target),
      leave: () => h.feature.leave(),
      refresh: () => h.feature.refresh(),
      stop: () => h.feature.stop(),
    },
  );
  await auth.start();
  await auth.login({ phone: '0900000041', password: mockPassword });
  auth.openLink('drmayday://lesion-tracking?ho_so_man_id=63');
  // Wait briefly for open() to settle
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(auth.getSnapshot().route, 'lesion-tracking');
  assert.equal(h.feature.getSnapshot().episodes.length, 2);
  assert.ok(storage.stored);

  // Go offline and logout
  auth.setOnline(false);
  await auth.logout();
  assert.equal(auth.getSnapshot().phase, 'public');
  assert.equal(h.feature.getSnapshot().episodes.length, 0);
  assert.equal(storage.stored, undefined);

  // Deep link after offline logout stays public
  auth.openLink('drmayday://lesion-tracking?ho_so_man_id=63');
  assert.equal(auth.getSnapshot().phase, 'public');
});

test('F20.11: groupPhotosForComparison sorts ascending by thoi_diem_chup across start/peak/normal', () => {
  const grouped = groupPhotosForComparison([
    {
      photoId: '10', attachmentId: '93', episodeId: '21', locationId: '31',
      thoiDiemChup: '2026-11-26T08:00:00Z', mocTienTrien: 'normal',
      diemNguaNrs: 1, diemDauNrs: 0, diemBongRatNrs: 0, soLuongNotSan: 0, chiSoAuasCucBo: null, urlAnh: null, thoiDiemTao: null,
    },
    {
      photoId: '1', attachmentId: '91', episodeId: '21', locationId: '31',
      thoiDiemChup: '2026-11-25T02:00:00Z', mocTienTrien: 'start',
      diemNguaNrs: 4, diemDauNrs: 1, diemBongRatNrs: 2, soLuongNotSan: 1, chiSoAuasCucBo: null, urlAnh: null, thoiDiemTao: null,
    },
    {
      photoId: '2', attachmentId: '92', episodeId: '21', locationId: '31',
      thoiDiemChup: '2026-11-25T10:00:00Z', mocTienTrien: 'peak',
      diemNguaNrs: 8, diemDauNrs: 3, diemBongRatNrs: 5, soLuongNotSan: 6, chiSoAuasCucBo: null, urlAnh: null, thoiDiemTao: null,
    },
  ]);
  assert.deepEqual(grouped.timeline.map((p) => p.photoId), ['1', '2', '10']);
  assert.deepEqual(grouped.start.map((p) => p.photoId), ['1']);
  assert.deepEqual(grouped.peak.map((p) => p.photoId), ['2']);
  assert.deepEqual(grouped.normal.map((p) => p.photoId), ['10']);
});
