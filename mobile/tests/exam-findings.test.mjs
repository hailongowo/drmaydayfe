import assert from 'node:assert/strict';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { MockDataSource, mockAccounts, mockPassword } from '../src/auth/mock.ts';
import { AuthRepository } from '../src/auth/repository.ts';
import { AuthSession } from '../src/auth/session.ts';
import { SecureSessionStore } from '../src/auth/sessionStore.ts';
import { ExamFindingsCache } from '../src/exam-findings/cache.ts';
import {
  buildAcuteFindingsBody, buildChronicFindingsBody, canManageExamFindings, emptyAcuteInput,
  emptyChronicInput, ExamFindingsError, resolveExamFindingsSource, retention, validationMessage,
} from '../src/exam-findings/contracts.ts';
import { MockExamFindingsSource } from '../src/exam-findings/mock.ts';
import { RemoteExamFindingsSource } from '../src/exam-findings/remote.ts';
import { ExamFindingsRepository } from '../src/exam-findings/repository.ts';
import { ExamFindingsFeature } from '../src/exam-findings/state.ts';

const testKey = '51'.repeat(32);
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
    const timer = setTimeout(() => { unsubscribe(); reject(new Error('ExamFindings state did not settle')); }, 1500);
  });
}

function harness({
  source = new MockExamFindingsSource('happy', 0),
  mode = 'mock',
  env = 'qa',
  storage = encryptedStorage(),
  owner = { accountId: '42', role: 'bac_si' },
} = {}) {
  const repository = new ExamFindingsRepository(source);
  const cache = new ExamFindingsCache(storage);
  const feature = new ExamFindingsFeature(mode, env, repository, cache);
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

test('F11 resolves source from auth mode with remote/mock/off override and enforces role permissions', () => {
  assert.equal(resolveExamFindingsSource('remote'), 'remote');
  assert.equal(resolveExamFindingsSource('mock'), 'mock');
  assert.equal(resolveExamFindingsSource('remote', 'mock'), 'mock');
  assert.equal(resolveExamFindingsSource('mock', 'remote'), 'remote');
  assert.equal(resolveExamFindingsSource('mock', 'off'), 'off');

  assert.equal(canManageExamFindings('bac_si'), true);
  assert.equal(canManageExamFindings('admin'), true);
  assert.equal(canManageExamFindings('benh_nhan'), false);
  assert.equal(canManageExamFindings('dieu_duong'), false);
});

test('F11 happy path CAP & MAN on mock and clears child fields to empty string when parent toggle turns off', async () => {
  const h = harness();
  await h.start(true);
  assert.equal(h.snap().examId, '83');
  assert.equal(h.snap().subtype, 'CAP');
  assert.equal(h.snap().confirmed?.data.loaiBenhAn, 'CAP');

  // Save CAP with GI symptoms & vomiting = 2
  const savedCap = await h.feature.saveAcute({
    ...emptyAcuteInput('83'),
    coSanPhu: true,
    coAnhSanPhu: true,
    trieuChungTieuHoa: true,
    trieuChungTieuHoaGhiRo: 'Đau bụng quặn',
    soLanNon: '2',
    trieuChungKhac: 'Ngứa nhiều',
  });
  assert.equal(savedCap?.loaiBenhAn, 'CAP');
  assert.equal(savedCap?.soLanNon, 2);
  assert.equal(savedCap?.trieuChungTieuHoaGhiRo, 'Đau bụng quặn');

  // Turning off parent toggle clears child field and sends "" on wire
  const clearedCapBody = buildAcuteFindingsBody({
    ...emptyAcuteInput('83'),
    trieuChungDaNiemMac: false,
    trieuChungDaGhiRo: 'Cũ cần xóa',
    trieuChungTieuHoa: false,
    trieuChungTieuHoaGhiRo: 'Cũ cần xóa',
    soLanNon: '3',
  });
  assert.equal(clearedCapBody.trieu_chung_da_ghi_ro, '');
  assert.equal(clearedCapBody.trieu_chung_tieu_hoa_ghi_ro, '');
  assert.equal('so_lan_non' in clearedCapBody, false);

  // Switch to MAN (#82) and save with phu_vi_tri_khac=true then toggle off
  await h.feature.openForExam('82');
  assert.equal(h.snap().subtype, 'MAN');
  const savedMan = await h.feature.saveChronic({
    ...emptyChronicInput('82'),
    hienTaiCoSanPhu: true,
    trongDotCoPhuMach: true,
    hienTaiCoPhuMach: true,
    phuViTriMoi: true,
    phuViTriKhac: true,
    phuViTriKhacGhiRo: 'Cẳng tay trái',
    diemAas7: '42',
    chanDoanTaiKham: 'CSU đáp ứng một phần',
  });
  assert.equal(savedMan?.loaiBenhAn, 'MAN');
  assert.equal(savedMan?.phuViTriKhac, true);
  assert.equal(savedMan?.phuViTriKhacGhiRo, 'Cẳng tay trái');
  assert.equal(savedMan?.diemAas7, 42);

  // Unchecking phu_vi_tri_khac clears phu_vi_tri_khac_ghi_ro and sends "" on wire
  const clearedManBody = buildChronicFindingsBody({
    ...emptyChronicInput('82'),
    trongDotCoPhuMach: true,
    phuViTriKhac: false,
    phuViTriKhacGhiRo: 'Cẳng tay trái',
  });
  assert.equal(clearedManBody.phu_vi_tri_khac, false);
  assert.equal(clearedManBody.phu_vi_tri_khac_ghi_ro, '');
  assert.equal('diem_aas7' in clearedManBody, false);

  const clearedSaved = await h.feature.saveChronic({
    ...emptyChronicInput('82'),
    trongDotCoPhuMach: true,
    phuViTriKhac: false,
    phuViTriKhacGhiRo: 'Cẳng tay trái',
  });
  assert.equal(clearedSaved?.loaiBenhAn, 'MAN');
  assert.equal(clearedSaved?.phuViTriKhac, false);
  assert.equal(clearedSaved?.phuViTriKhacGhiRo, undefined);
});

test('F11 validates CAP & MAN bounds with exact spec message, 0 mutations, and accepts boundaries 0 and 105', async () => {
  const h = harness();
  await h.start(true);

  // CAP invalid: so_lan_non < 0
  const badCap = await h.feature.saveAcute({
    ...emptyAcuteInput('83'),
    trieuChungTieuHoa: true,
    soLanNon: '-1',
  });
  assert.equal(badCap, undefined);
  assert.equal(h.snap().writeIssue, 'validation');
  assert.ok(h.snap().fieldErrors?.soLanNon);
  assert.equal(h.source.getCallCounts().putAcute, 0);

  // CAP valid boundary: so_lan_non = 0
  const zeroCap = await h.feature.saveAcute({
    ...emptyAcuteInput('83'),
    trieuChungTieuHoa: true,
    soLanNon: '0',
  });
  assert.equal(zeroCap?.loaiBenhAn, 'CAP');
  assert.equal(zeroCap?.soLanNon, 0);
  assert.equal(h.source.getCallCounts().putAcute, 1);

  // Switch to MAN (#82)
  await h.feature.openForExam('82');

  // MAN invalid: phu_vi_tri_khac=true without ghi_ro
  const badOther = await h.feature.saveChronic({
    ...emptyChronicInput('82'),
    trongDotCoPhuMach: true,
    phuViTriKhac: true,
    phuViTriKhacGhiRo: '   ',
  });
  assert.equal(badOther, undefined);
  assert.equal(h.snap().writeIssue, 'validation');
  assert.ok(h.snap().fieldErrors?.phuViTriKhacGhiRo);
  assert.equal(h.source.getCallCounts().putChronic, 0);

  // MAN invalid: diem_aas7 < 0 and > 105
  for (const invalidAas7 of ['-1', '106', '12.5']) {
    const res = await h.feature.saveChronic({
      ...emptyChronicInput('82'),
      diemAas7: invalidAas7,
    });
    assert.equal(res, undefined);
    assert.equal(h.snap().writeIssue, 'validation');
    assert.ok(h.snap().fieldErrors?.diemAas7);
  }
  assert.equal(h.source.getCallCounts().putChronic, 0);
  assert.equal(validationMessage, 'Kiểm tra trường phụ của biểu hiện đang chọn.');

  // MAN valid boundaries: diem_aas7 = 0 and 105
  const minAas7 = await h.feature.saveChronic({ ...emptyChronicInput('82'), diemAas7: '0' });
  assert.equal(minAas7?.loaiBenhAn, 'MAN');
  assert.equal(minAas7?.diemAas7, 0);
  const maxAas7 = await h.feature.saveChronic({ ...emptyChronicInput('82'), diemAas7: '105' });
  assert.equal(maxAas7?.loaiBenhAn, 'MAN');
  assert.equal(maxAas7?.diemAas7, 105);
  assert.equal(h.source.getCallCounts().putChronic, 2);
});

test('F11 switches subtype before showing form when changing exams (82 MAN <-> 83 CAP) and isolates drafts', async () => {
  const source = new MockExamFindingsSource('happy', 40);
  const h = harness({ source });
  await h.start(true);
  assert.equal(h.snap().examId, '83');
  assert.equal(h.snap().subtype, 'CAP');

  // Save a CAP draft on exam 83
  await h.feature.saveDraft('CAP', {
    ...emptyAcuteInput('83'),
    coSanPhu: true,
    trieuChungKhac: 'Nháp CAP 83',
  });
  assert.equal(h.snap().draft?.subtype, 'CAP');

  // Switch to exam 82 (MAN): immediately clears old subtype/confirmed/draft before async lookup resolves
  const switchPromise = h.feature.openForExam('82');
  assert.equal(h.snap().examId, '82');
  assert.equal(h.snap().subtype, undefined);
  assert.equal(h.snap().confirmed, undefined);
  assert.equal(h.snap().draft, undefined);

  await switchPromise;
  assert.equal(h.snap().subtype, 'MAN');
  assert.equal(h.snap().confirmed?.data.loaiBenhAn, 'MAN');
  assert.equal(h.snap().draft, undefined);

  // Switch back to 83 (CAP): CAP draft is restored cleanly without leaking MAN state
  await h.feature.openForExam('83');
  assert.equal(h.snap().subtype, 'CAP');
  assert.equal(h.snap().draft?.subtype, 'CAP');
  if (h.snap().draft?.subtype === 'CAP') {
    assert.equal(h.snap().draft.input.trieuChungKhac, 'Nháp CAP 83');
  }
});

test('F11 remote HTTP puts CAP & MAN accurately and surfaces BE 403 without falling back to mock', async () => {
  const requests = [];
  const fakeFetch = async (url, init) => {
    const body = init?.body ? JSON.parse(init.body) : undefined;
    requests.push({ url, method: init?.method, auth: init?.headers?.Authorization, body });
    if (body?.exam_id === '83' && body?.trieu_chung_khac === 'force-403') {
      return new Response(JSON.stringify({ code: '3102', message: 'Access Denied' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.endsWith('/api/v1/acute-exam-findings')) {
      return new Response(JSON.stringify({
        code: '1000',
        message: 'Cập nhật triệu chứng phiên khám cấp thành công',
        data: {
          exam_id: Number(body.exam_id),
          record_type: 'CAP',
          has_wheals: body.co_san_phu,
          has_wheal_photos: body.co_anh_san_phu,
          skin_symptoms: body.trieu_chung_da_ghi_ro || undefined,
          respiratory_symptoms: body.trieu_chung_ho_hap_ghi_ro || undefined,
          cardiovascular_symptoms: body.trieu_chung_tuan_hoan_ghi_ro || undefined,
          gastrointestinal_symptoms: body.trieu_chung_tieu_hoa_ghi_ro || undefined,
          vomiting_count: body.so_lan_non,
        },
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    if (url.includes('/api/v1/exams/82')) {
      return new Response(JSON.stringify({
        code: '1000',
        message: 'Thành công',
        data: { exam_id: 82, record_type: 'MAN', clinical_findings: null },
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response(JSON.stringify({
      code: '1000',
      message: 'Cập nhật triệu chứng phiên khám mạn thành công',
      data: {
        exam_id: Number(body.exam_id),
        record_type: 'MAN',
        currently_has_wheals: body.hien_tai_co_san_phu,
        spontaneous_urticaria_predominant: body.uu_the_ngau_nhien,
        angioedema_during_episode: body.trong_dot_co_phu_mach,
        currently_has_angioedema: body.hien_tai_co_phu_mach,
        eyelid_swelling: body.phu_vi_tri_mat,
        lip_swelling: body.phu_vi_tri_moi,
        tongue_swelling: body.phu_vi_tri_luoi,
        laryngeal_swelling: body.phu_vi_tri_thanh_quan,
        genital_swelling: body.phu_vi_tri_bo_phan_sinh_duc,
        swelling_at_other_sites: body.phu_vi_tri_khac,
        other_swelling_site_details: body.phu_vi_tri_khac_ghi_ro || undefined,
        angioedema_duration_without_medication: body.thoi_gian_ton_tai_phu_mach || undefined,
        aas7_score: body.diem_aas7,
        follow_up_diagnosis: body.chan_doan_tai_kham || undefined,
      },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  const remoteSource = new RemoteExamFindingsSource('https://api.example.test', fakeFetch, false);
  const h = harness({ source: remoteSource, mode: 'remote', env: 'https://api.example.test' });
  await h.start(true);
  assert.equal(requests.length, 0); // No undocumented GET on remote

  // Remote CAP PUT
  const capSaved = await h.feature.saveAcute({
    ...emptyAcuteInput('83'),
    coSanPhu: true,
    coAnhSanPhu: true,
    trieuChungDaNiemMac: true,
    trieuChungDaGhiRo: 'Ban đỏ toàn thân',
    trieuChungHoHap: true,
    trieuChungHoHapGhiRo: 'Khò khè',
    trieuChungTuanHoan: true,
    trieuChungTuanHoanGhiRo: 'Mạch nhanh',
    trieuChungTieuHoa: true,
    trieuChungTieuHoaGhiRo: 'Đau thượng vị',
    soLanNon: '1',
  });
  assert.equal(capSaved?.loaiBenhAn, 'CAP');
  assert.equal(capSaved?.coSanPhu, true);
  assert.equal(capSaved?.coAnhSanPhu, true);
  assert.equal(capSaved?.trieuChungDaGhiRo, 'Ban đỏ toàn thân');
  assert.equal(capSaved?.trieuChungHoHapGhiRo, 'Khò khè');
  assert.equal(capSaved?.trieuChungTuanHoanGhiRo, 'Mạch nhanh');
  assert.equal(capSaved?.trieuChungTieuHoaGhiRo, 'Đau thượng vị');
  assert.equal(capSaved?.soLanNon, 1);
  assert.equal(requests[0].method, 'PUT');
  assert.equal(requests[0].url, 'https://api.example.test/api/v1/acute-exam-findings');
  assert.equal(requests[0].auth, 'Bearer qa-token');

  // Remote 403 (BE ROLE_DOCTOR vs bac_si mismatch): does NOT fallback to mock, preserves confirmed cache
  const denied = await h.feature.saveAcute({
    ...emptyAcuteInput('83'),
    trieuChungKhac: 'force-403',
  });
  assert.equal(denied, undefined);
  assert.equal(h.snap().writeIssue, 'forbidden');
  assert.equal(h.snap().confirmed?.data.examId, '83');
  assert.equal(h.snap().confirmed?.data.loaiBenhAn, 'CAP');

  // Remote MAN PUT
  await h.feature.openForExam('82', 'MAN');
  const manSaved = await h.feature.saveChronic({
    ...emptyChronicInput('82'),
    hienTaiCoSanPhu: true,
    uuTheNgauNhien: true,
    trongDotCoPhuMach: true,
    hienTaiCoPhuMach: true,
    phuViTriMat: true,
    phuViTriMoi: true,
    phuViTriLuoi: false,
    phuViTriThanhQuan: false,
    phuViTriBoPhanSinhDuc: false,
    phuViTriKhac: true,
    phuViTriKhacGhiRo: 'Cổ tay phải',
    thoiGianTonTaiPhuMach: '24 giờ',
    diemAas7: '14',
    chanDoanTaiKham: 'CSU ổn định',
  });
  assert.equal(manSaved?.loaiBenhAn, 'MAN');
  assert.equal(manSaved?.hienTaiCoSanPhu, true);
  assert.equal(manSaved?.uuTheNgauNhien, true);
  assert.equal(manSaved?.trongDotCoPhuMach, true);
  assert.equal(manSaved?.hienTaiCoPhuMach, true);
  assert.equal(manSaved?.phuViTriMat, true);
  assert.equal(manSaved?.phuViTriMoi, true);
  assert.equal(manSaved?.phuViTriKhac, true);
  assert.equal(manSaved?.phuViTriKhacGhiRo, 'Cổ tay phải');
  assert.equal(manSaved?.thoiGianTonTaiPhuMach, '24 giờ');
  assert.equal(manSaved?.diemAas7, 14);
  assert.equal(manSaved?.chanDoanTaiKham, 'CSU ổn định');
  assert.equal(requests[2].url, 'https://api.example.test/api/v1/exams/82');
  assert.equal(requests[2].method, 'GET');
  assert.equal(requests[3].url, 'https://api.example.test/api/v1/chronic-exam-findings');
  assert.equal(requests[3].method, 'PUT');
});

test('F11 slow scenario blocks double-submit and ignores stale callbacks after stop', async () => {
  const source = new MockExamFindingsSource('slow', 60);
  const h = harness({ source });
  await h.start(true);

  const p1 = h.feature.saveAcute({ ...emptyAcuteInput('83'), coSanPhu: true });
  const p2 = h.feature.saveAcute({ ...emptyAcuteInput('83'), coSanPhu: false });
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.ok(r1);
  assert.equal(r2, undefined);
  assert.equal(source.getCallCounts().putAcute, 1);

  // Start another slow write and stop mid-flight: callback must be discarded
  const p3 = h.feature.saveAcute({ ...emptyAcuteInput('83'), trieuChungKhac: 'Should cancel' });
  h.feature.stop();
  const r3 = await p3;
  assert.equal(r3, undefined);
  assert.equal(h.snap().confirmed, undefined);
  assert.equal(h.snap().submitting, false);
});

test('F11 handles 400, 401, 403, 404, 409 (4008), 500, malformed, and offline-before without corrupting cache', async () => {
  const source = new MockExamFindingsSource('happy', 0);
  const h = harness({ source });
  await h.start(true);
  assert.equal(h.snap().confirmed?.data.examId, '83');

  // 409/4008: submitting MAN payload to CAP exam 83
  const mismatch = await h.feature.saveChronic({ ...emptyChronicInput('83'), hienTaiCoSanPhu: true });
  assert.equal(mismatch, undefined);
  assert.equal(h.snap().writeIssue, 'type-mismatch');
  assert.equal(h.snap().confirmed?.data.loaiBenhAn, 'CAP');

  // 400, 403, 404, 500, malformed, offline-before
  const cases = [
    ['bad-request', 'validation'],
    ['forbidden', 'forbidden'],
    ['not-found', 'missing'],
    ['server-error', 'server'],
    ['malformed', 'data'],
    ['offline-before', 'unsent'],
  ];
  for (const [scenario, expectedIssue] of cases) {
    source.setScenario(scenario);
    const res = await h.feature.saveAcute({ ...emptyAcuteInput('83'), coSanPhu: true });
    assert.equal(res, undefined);
    assert.equal(h.snap().writeIssue, expectedIssue);
    assert.equal(h.snap().confirmed?.data.examId, '83');
  }

  // Retry succeeds when recovered
  source.setScenario('happy');
  const recovered = await h.feature.saveAcute({ ...emptyAcuteInput('83'), coSanPhu: true });
  assert.equal(recovered?.coSanPhu, true);

  // 401 invalidates session
  source.setScenario('unauthorized');
  await h.feature.saveAcute({ ...emptyAcuteInput('83'), coSanPhu: false });
  assert.deepEqual(h.invalidations, ['expired']);
});

test('F11 offline-after reconciles via mock lookup, respects 24h cache retention, and remote requires manual check', async () => {
  const source = new MockExamFindingsSource('offline-after', 0);
  const storage = encryptedStorage();
  const h = harness({ source, storage });
  await h.start(true);

  const res = await h.feature.saveAcute({
    ...emptyAcuteInput('83'),
    coSanPhu: true,
    trieuChungKhac: 'Đã ghi trước khi rớt mạng',
  });
  assert.equal(res, undefined);
  assert.equal(h.snap().writeIssue, 'offline-after');
  assert.equal(h.snap().unconfirmedWrite?.examId, '83');

  // Reconcile on mock reads back server state without re-sending PUT
  source.setScenario('happy');
  await h.feature.reconcile();
  assert.equal(source.getCallCounts().putAcute, 1);
  assert.equal(h.snap().unconfirmedWrite, undefined);
  assert.equal(h.snap().confirmed?.data.loaiBenhAn, 'CAP');
  if (h.snap().confirmed?.data.loaiBenhAn === 'CAP') {
    assert.equal(h.snap().confirmed.data.trieuChungKhac, 'Đã ghi trước khi rớt mạng');
  }

  // Offline cold restore reads encrypted cache; after 24h retention it expires
  const h2 = harness({ source, storage });
  await h2.start(false);
  assert.equal(h2.snap().cached, true);
  assert.equal(h2.snap().confirmed?.data.examId, '83');

  h2.time.now += retention + 1000;
  h2.feature.tick();
  assert.equal(h2.snap().confirmed, undefined);

  // Remote offline-after/timeout (no lookupExam): reconcile unlocks without auto-retrying PUT
  let remotePutCalls = 0;
  const remoteNoLookupSource = {
    async upsertAcuteExamFindings() {
      remotePutCalls += 1;
      throw new ExamFindingsError('offline-after');
    },
    async upsertChronicExamFindings() {
      remotePutCalls += 1;
      throw new ExamFindingsError('offline-after');
    },
  };
  const remoteH = harness({
    source: remoteNoLookupSource,
    mode: 'remote',
    env: 'https://api.example.test',
  });
  await remoteH.start(true);
  await remoteH.feature.saveAcute({ ...emptyAcuteInput('83'), coSanPhu: true });
  assert.equal(remotePutCalls, 1);
  assert.equal(remoteH.snap().unconfirmedWrite?.examId, '83');
  await remoteH.feature.reconcile();
  assert.equal(remotePutCalls, 1);
  assert.equal(remoteH.snap().unconfirmedWrite, undefined);
});

test('F11 RBAC via AuthSession allows bac_si/admin, blocks benh_nhan/dieu_duong on deep link, and offline logout clears RAM + cache', async () => {
  const storage = encryptedStorage();
  const efCache = new ExamFindingsCache(storage);
  const efSource = new MockExamFindingsSource('happy', 0);
  const efFeature = new ExamFindingsFeature('mock', 'qa', new ExamFindingsRepository(efSource), efCache);

  const authSource = new MockDataSource('happy', () => startTime);
  const keyStore = memoryKeyStore();
  const sessionStore = new SecureSessionStore(keyStore, 'auth-login:mock', () => efCache.clear());
  const session = new AuthSession(
    new AuthRepository(authSource),
    sessionStore,
    { now: () => startTime, monotonic: () => 1000 },
    undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    {
      supports: canManageExamFindings,
      createKey: async () => testKey,
      activate: (access, key, online) => efFeature.activate(access, key, online),
      setOnline: (online) => efFeature.setOnline(online),
      open: () => efFeature.open(),
      leave: () => efFeature.leave(),
      refresh: () => efFeature.refresh(),
      stop: () => efFeature.stop(),
    },
  );
  await session.start();

  const phoneOf = (role) => mockAccounts.find((a) => a.role === role).phone;

  // Patient cannot open exam-findings even via deep link
  await session.login({ phone: phoneOf('benh_nhan'), password: mockPassword });
  session.openLink('drmayday://exam-findings');
  assert.equal(session.getSnapshot().route, 'home');
  await session.logout();

  // Nurse (dieu_duong) cannot open exam-findings even via deep link
  await session.login({ phone: phoneOf('dieu_duong'), password: mockPassword });
  session.openLink('drmayday://exam-findings');
  assert.equal(session.getSnapshot().route, 'home');
  await session.logout();

  // Admin can open exam-findings via deep link
  await session.login({ phone: phoneOf('admin'), password: mockPassword });
  session.openLink('drmayday://exam-findings');
  assert.equal(session.getSnapshot().route, 'exam-findings');
  await until(efFeature, (s) => !s.reading);
  assert.equal(efFeature.getSnapshot().confirmed?.data.examId, '83');
  await session.logout();

  // Doctor (bac_si) can open via deep link, write cache, then offline logout wipes RAM + encrypted cache
  await session.login({ phone: phoneOf('bac_si'), password: mockPassword });
  session.openLink('drmayday://exam-findings');
  assert.equal(session.getSnapshot().route, 'exam-findings');
  await until(efFeature, (s) => !s.reading);
  assert.equal(efFeature.getSnapshot().confirmed?.data.examId, '83');
  assert.ok(storage.raw());

  session.setOnline(false);
  await session.logout();
  assert.equal(session.getSnapshot().phase, 'public');
  assert.equal(efFeature.getSnapshot().confirmed, undefined);
  assert.equal(storage.raw(), undefined);

  // Deep link after offline logout stays public
  session.openLink('drmayday://exam-findings');
  assert.equal(session.getSnapshot().phase, 'public');
});
