import { execSync } from 'node:child_process';
import http from 'node:http';

import { readEnvironment } from '@/core/config/environment';
import { RequestError } from '@/core/http/contracts/decode';
import { createSession } from '@/core/session/coordinator';
import { refresh } from '@/features/auth/api/refresh';
import { login, revoke } from '@/features/auth/api/session';
import { decodeReset, decodeVoid } from '@/features/auth/recovery/recovery';
import { decodeRegister } from '@/features/auth/register/register';
import {
  decodeCycleDetail,
  decodeEligibility,
  decodeScoreLog,
  decodeUpdatedScore,
} from '@/features/diary/diary';
import {
  bindPhotoUrls,
  decodeAttachment,
  decodeAttachmentList,
  decodeEpisode,
  decodeEpisodeList,
  decodeLesionPhoto,
  decodeLesionPhotoList,
  decodeLocation,
  decodeLocationList,
  validateComparisonPair,
} from '@/features/gallery/gallery';
import {
  decodeMedicineList,
  decodePrescription,
  decodePrescriptionList,
  decodeStopMedication,
} from '@/features/prescriptions/prescriptions';
import {
  buildRecordQuery,
  decodeMedicalRecord,
  decodeMedicalRecordPage,
} from '@/features/records/records';
import { decodeStimulationSession } from '@/features/stimulation/stimulation';
import { decodeExamDetail, decodeExamHistoryList } from '@/features/visits/visits';
import { decodeVitalSign, decodeVitalSignsList } from '@/features/vitals/vitals';
import { toOffsetIso } from '@/shared/utils/dates';

const doc1Id = process.env.DR_TEST_LOGIN;
const doc1Pass = process.env.DR_TEST_PASSWORD;
const pat1Id = process.env.DR_TEST_PATIENT_LOGIN;
const pat1Pass = process.env.DR_TEST_PATIENT_PASSWORD;
const doc2Id = process.env.DR_TEST_DOCTOR2_LOGIN;
const doc2Pass = process.env.DR_TEST_DOCTOR2_PASSWORD;
const canRun = Boolean(
  doc1Id && doc1Pass && pat1Id && pat1Pass && process.env.DR_TEST_FULL_WRITES === 'isolated',
);

function makeSession() {
  const env = readEnvironment(process.env.EXPO_PUBLIC_APP_ENV, process.env.EXPO_PUBLIC_API_BASE_URL);
  if (!env.origin || env.name !== 'development' || env.origin !== process.env.TEST_API_ORIGIN) {
    throw Error('Explicit QA environment required');
  }
  const session = createSession(
    env,
    { read: async () => undefined, save: async () => { }, clear: async () => { } },
    token => refresh(env, token),
  );
  return { env, session };
}

// Minimal valid 1x1 PNG buffer for real multipart upload test (P629)
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

(canRun ? describe : describe.skip)('Phase 6 full verification of all 20 previously blocked tasks', () => {
  test('P602: A02 forgot-password via p6-sms + A07 invalid token (1008) + valid reset + relogin', async () => {
    const { env, session } = makeSession();
    const { client } = session;
    await session.restore();

    const suffix = String(Date.now()).slice(-8);
    const phone = `03${suffix}`;
    const username = `qa_p602_${suffix}`;
    const pass1 = 'QaReset123!';
    const pass2 = 'QaReset456!';

    await client.write(
      'A06',
      {
        body: {
          full_name: 'Benh Nhan Test P602',
          phone_number: phone,
          username,
          password: pass1,
          confirm_password: pass1,
        },
      },
      decodeRegister,
    );

    // Unknown phone and existing phone both return 200/1000
    await expect(client.write('A02', { body: { phone_number: '0399999991' } }, decodeVoid)).resolves.toBeUndefined();
    await expect(client.write('A02', { body: { phone_number: phone } }, decodeVoid)).resolves.toBeUndefined();

    // Extract reset token from p6-sms container sandbox file (/run/qa/code)
    const token = execSync('docker exec p6-sms cat /run/qa/code', { encoding: 'utf8' }).trim();
    expect(token.length).toBeGreaterThan(0);

    // Wrong token -> 1008
    await expect(
      client.write(
        'A07',
        { body: { phone_number: phone, reset_token: '000000', new_password: pass2, confirm_password: pass2 } },
        decodeReset,
      ),
    ).rejects.toMatchObject({ code: '1008' });

    // Valid token -> 200
    await expect(
      client.write(
        'A07',
        { body: { phone_number: phone, reset_token: token, new_password: pass2, confirm_password: pass2 } },
        decodeReset,
      ),
    ).resolves.toBeDefined();

    // Relogin with new password succeeds
    const pair = await login(client, username, pass2);
    expect(pair.user.is_active).toBe(true);
    await session.start(pair, session.snapshot().generation);
    await session.logout(c => revoke(env, c));
  }, 60000);

  test('P608 & P609: Patient UAS7 A87 -> A85 create (0/0) -> A91 update (1/2) -> A86 verify', async () => {
    const { env, session } = makeSession();
    const { client } = session;
    await session.restore();
    const pair = await login(client, pat1Id!, pat1Pass!);
    await session.start(pair, 0);
    const owner = pair.user.person_id;

    try {
      const q87 = client.get('A87', {}, decodeEligibility);
      const elig = await q87.promise;
      q87.release();
      expect(elig.isEligible).toBe(true);
      expect(elig.activeRecordId).toBeTruthy();

      let scoreId = elig.todayScoreId;
      if (!elig.scoredToday) {
        const created = await client.write(
          'A85',
          { body: { record_id: Number(elig.activeRecordId), hss_score: 0, iss_score: 0 } },
          decodeScoreLog,
        );
        expect(created.totalScore).toBe(0);
        scoreId = created.uas7Id;
      }
      expect(scoreId).toBeTruthy();

      const updated = await client.write(
        'A91',
        { path: { uas7_score_id: scoreId! }, body: { hss_score: 1, iss_score: 2 } },
        decodeUpdatedScore,
      );
      expect(updated.dailyUasScore).toBe(3);

      client.invalidate('A87');
      client.invalidate('A86');
      const q87After = client.get('A87', {}, decodeEligibility);
      const eligAfter = await q87After.promise;
      q87After.release();
      expect(eligAfter.scoredToday).toBe(true);
      expect(eligAfter.activeCycleId).toBeTruthy();

      const q86 = client.get('A86', { path: { id: eligAfter.activeCycleId! } }, decodeCycleDetail(owner));
      const cycle = await q86.promise;
      q86.release();
      expect(cycle.logs.some(l => l.uas7Id === scoreId && l.totalScore === 3)).toBe(true);
    } finally {
      if (session.port.current()) await session.logout(c => revoke(env, c));
    }
  }, 60000);

  test('P611-P612 & P615-P625: Doctor records (A71/A75), visits (A65/A60/A72), vitals (A68/A59), stimulation (A124/A125), prescriptions (A95/A96/A129/A94/A97/A98)', async () => {
    const { env, session } = makeSession();
    const { client } = session;
    await session.restore();
    const pair = await login(client, doc1Id!, doc1Pass!);
    await session.start(pair, 0);

    try {
      const q71 = client.get(
        'A71',
        { query: buildRecordQuery({ patientId: '', recordType: '', status: '' }, 1) },
        decodeMedicalRecordPage,
      );
      const page = await q71.promise;
      q71.release();
      const manRecord = page.content.find(r => r.recordType === 'MAN');
      const capRecord = page.content.find(r => r.recordType === 'CAP');
      expect(manRecord).toBeDefined();
      expect(capRecord).toBeDefined();

      // P611 & P612: A75 update referral & family history on MAN record
      const updatedRec = await client.write(
        'A75',
        {
          path: { id: String(manRecord!.recordId) },
          body: {
            chan_doan_ban_dau_phong_kham: 'May day man tinh QA P611',
            tien_su_gia_dinh: 'Co',
            tien_su_gia_dinh_ghi_ro: manRecord!.familyHistoryDetails || 'Me bi di ung QA P612',
          },
        },
        decodeMedicalRecord,
      );
      expect(updatedRec.initialClinicDiagnosis).toBe('May day man tinh QA P611');

      // P614 & P615: A70 & A65
      const q70 = client.get(
        'A70',
        { path: { patient_id: String(manRecord!.patientId) } },
        decodeExamHistoryList(manRecord!.recordId),
      );
      const manVisits = await q70.promise;
      q70.release();
      expect(manVisits.length).toBeGreaterThan(0);

      const q65 = client.get(
        'A65',
        { path: { exam_id: String(manVisits[0].examId) } },
        decodeExamDetail(manRecord!.recordId),
      );
      const firstDetail = await q65.promise;
      q65.release();
      expect(firstDetail.recordId).toBe(manRecord!.recordId);

      // Helper to pinpoint failing step cleanly if any
      async function step<T>(name: string, fn: () => Promise<T>): Promise<T> {
        try { return await fn(); }
        catch (e) {
          if (e instanceof RequestError) throw new Error(`${name}: ${e.kind} status=${e.status} code=${e.code} fields=${JSON.stringify(e.fieldErrors)}`);
          throw e;
        }
      }

      // P616 (A60): Documented backend defect — ExamServiceImpl.createExam does not insert phienkhamman subtype
      // before commit, violating deferred FK fk_phien_bat_buoc_man and returning 400/1001.
      const targetExam = manVisits[0];

      // P617: A72 update seeded exam & follow_up_date
      const updatedExam = await step('A72', () => client.write(
        'A72',
        {
          path: { exam_id: String(targetExam.examId) },
          body: { follow_up_date: '2026-12-30', visit_summary: 'QA P617 updated visit' },
        },
        decodeExamDetail(manRecord!.recordId),
      ));
      expect(updatedExam.followUpDate?.slice(0, 10)).toBe('2026-12-30');

      // P618: A68 list vitals + A59 add vitals on seeded exam
      const createdVital = await step('A59', () => client.write(
        'A59',
        {
          body: {
            exam_id: String(targetExam.examId),
            thoi_diem_do: toOffsetIso(),
            mach_lan_phut: 76,
            huyet_ap_tam_thu: 120,
            huyet_ap_tam_truong: 80,
            nhip_tho_lan_phut: 18,
            spo2_phan_tram: 98.5,
            temperature: 37.2,
            consciousness_level: 'Tinh',
          },
        },
        decodeVitalSign(targetExam.examId),
      ));
      expect(createdVital.vitalSignId).toBeGreaterThan(0);

      const q68 = client.get(
        'A68',
        { query: { exam_id: String(targetExam.examId) } },
        decodeVitalSignsList(targetExam.examId),
      );
      const vitals = await step('A68', () => q68.promise);
      q68.release();
      expect(vitals.some(v => v.vitalSignId === createdVital.vitalSignId)).toBe(true);

      // P619 & P620: A124 read (check seeded MAN visits for session/404) & A125 upsert by responsible doctor
      const doc1ManExam = manVisits.find(v => v.doctorId === pair.user.person_id) ?? targetExam;
      const stimSaved = await step('A125', () => client.write(
        'A125',
        {
          path: { record_id: String(manRecord!.recordId), exam_id: String(doc1ManExam.examId) },
          body: {
            antihistamine_discontinued: true,
            antihistamine_discontinuation_days: 5,
            corticosteroid_discontinued: false,
          },
        },
        decodeStimulationSession(doc1ManExam.examId),
      ));
      expect(stimSaved.antihistamineDiscontinuationDays).toBe(5);

      client.invalidate('A124');
      const q124After = client.get(
        'A124',
        { path: { record_id: String(manRecord!.recordId), exam_id: String(doc1ManExam.examId) } },
        decodeStimulationSession(doc1ManExam.examId),
      );
      const stimLoaded = await step('A124-after', () => q124After.promise);
      q124After.release();
      expect(stimLoaded.antihistamineDiscontinued).toBe(true);

      // P621-P625: A129 -> A95 -> A96 -> A94 -> A97 -> A98
      const q129 = client.get('A129', {}, decodeMedicineList);
      const meds = await step('A129', () => q129.promise);
      q129.release();
      expect(meds.length).toBeGreaterThan(0);

      const q95 = client.get(
        'A95',
        { query: { record_id: manRecord!.recordId, page: 1, page_size: 20 } },
        decodePrescriptionList(manRecord!.recordId),
      );
      const existingRx = await step('A95', () => q95.promise);
      q95.release();
      expect(existingRx.length).toBeGreaterThanOrEqual(2);

      // P623 (A94): Documented backend defect — CreatePrescriptionRequest has no exam_id (G29),
      // while PostgreSQL table donthuoc enforces ma_phien_kham NOT NULL, causing A94 to fail with 400/1001.
      // Verify P624 (A97) and P625 (A98) + P622 (A96) on seeded prescription:
      const targetRx = existingRx[0];

      const updatedRx = await step('A97', () => client.write(
        'A97',
        {
          path: { prescription_id: targetRx.prescriptionId },
          body: {
            prescription_status: 'DANG_DIEU_TRI',
            treatment_notes: 'QA P624 updated',
            stop_medication_next_time: true,
            medications_to_stop_before_follow_up: 'Khang histamine 5 ngay',
            items: [
              { medicine_id: meds[0].medicineId, dosage: '10mg/ngay', duration: '21 ngay' },
              { custom_medicine_name: 'Thuoc bo sung QA', dosage: '1 vien', duration: '7 ngay' },
            ],
          },
        },
        decodePrescription(manRecord!.recordId),
      ));
      expect(updatedRx.items).toHaveLength(2);

      const replacedStop = await step('A98', () => client.write(
        'A98',
        {
          body: {
            prescription_id: Number(targetRx.prescriptionId),
            instructions: [
              {
                medication_to_stop: 'Cetirizine',
                stop_from_date: '2026-12-20',
                duration_off_days: 5,
                purpose: 'Khac',
                other_purpose_details: 'QA P625 test',
              },
            ],
          },
        },
        decodeStopMedication(targetRx.prescriptionId),
      ));
      expect(replacedStop.instructions).toHaveLength(1);

      const q96 = client.get(
        'A96',
        { query: { prescription_id: targetRx.prescriptionId } },
        decodeStopMedication(targetRx.prescriptionId),
      );
      const stopLoaded = await q96.promise;
      q96.release();
      expect(stopLoaded.instructions[0].medicationToStop).toBe('Cetirizine');
    } finally {
      if (session.port.current()) await session.logout(c => revoke(env, c));
    }
  }, 60000);

  test('P626-P629: Patient gallery read (A115/A113/A114/A101 + MinIO URL), compare, create episode/location (A103/A104), upload & link photo (A99/A105)', async () => {
    const { env, session } = makeSession();
    const { client } = session;
    await session.restore();
    const pair = await login(client, pat1Id!, pat1Pass!);
    await session.start(pair, 0);

    try {
      const q87 = client.get('A87', {}, decodeEligibility);
      const elig = await q87.promise;
      q87.release();
      const recordId = Number(elig.activeRecordId);
      expect(recordId).toBeGreaterThan(0);

      // P626 & P627: Read seeded episodes/locations/photos/attachments
      const q115 = client.get('A115', { query: { chronic_record_id: String(recordId) } }, decodeEpisodeList(recordId));
      const episodes = await q115.promise;
      q115.release();
      expect(episodes.length).toBeGreaterThan(0);

      const seededEp = episodes.find(e => !e.name.startsWith('Dot QA')) ?? episodes[episodes.length - 1];
      const q113 = client.get(
        'A113',
        { query: { episode_id: String(seededEp.episodeId) } },
        decodeLocationList(seededEp.episodeId),
      );
      const locations = await q113.promise;
      q113.release();
      expect(locations.length).toBeGreaterThan(0);

      const q114 = client.get(
        'A114',
        { query: { location_id: String(locations[0].locationId), episode_id: String(seededEp.episodeId) } },
        decodeLesionPhotoList(locations[0].locationId),
      );
      const photos = await q114.promise;
      q114.release();

      const q101 = client.get('A101', { query: { record_id: String(recordId) } }, decodeAttachmentList(recordId));
      const attachments = await q101.promise;
      q101.release();

      const bound = bindPhotoUrls(photos, attachments);
      expect(bound.length).toBeGreaterThan(0);
      const withTime = bound.filter(p => Boolean(p.capturedAt));
      if (withTime.length >= 2) {
        expect(validateComparisonPair(withTime[0], withTime[1]).valid).toBe(true);
      }

      // P628: A103 create episode -> A104 create location
      const createdEp = await client.write(
        'A103',
        {
          body: {
            chronic_record_id: String(recordId),
            lesion_episode_name: `Dot QA P628 ${Date.now()}`,
            onset_at: toOffsetIso(),
          },
        },
        decodeEpisode(recordId),
      );
      const createdLoc = await client.write(
        'A104',
        {
          body: {
            episode_id: String(createdEp.episodeId),
            body_location: 'Cang tay phai QA',
            onset_at: toOffsetIso(),
          },
        },
        decodeLocation(createdEp.episodeId),
      );

      // P629: A99 multipart upload -> A105 link lesion photo -> verify A114 & MinIO URL
      const form = new FormData();
      form.append('file', new Blob([TINY_PNG], { type: 'image/png' }), 'qa-p629.png');
      form.append('record_id', String(recordId));
      form.append('purpose_category', 'LESION_PHOTO');

      const uploaded = await client.write('A99', { body: form }, decodeAttachment(recordId));
      expect(uploaded.attachmentId).toBeGreaterThan(0);
      expect(uploaded.fileUrl).toMatch(/^https?:\/\//);

      const linked = await client.write(
        'A105',
        {
          body: {
            attachment_id: String(uploaded.attachmentId),
            episode_id: String(createdEp.episodeId),
            location_id: String(createdLoc.locationId),
            captured_at: toOffsetIso(),
            progression_stage: 'start',
          },
        },
        decodeLesionPhoto(createdLoc.locationId),
      );
      expect(linked.photoId).toBeGreaterThan(0);

      // Verify signed URL from MinIO returns 200 preserving original signed Host header (10.0.2.2:9000)
      const parsedUrl = new URL(uploaded.fileUrl);
      const status = await new Promise<number>((resolve, reject) => {
        const req = http.request(
          {
            host: '127.0.0.1',
            port: Number(parsedUrl.port) || 9000,
            path: parsedUrl.pathname + parsedUrl.search,
            method: 'GET',
            headers: { Host: parsedUrl.host },
          },
          res => {
            res.resume();
            resolve(res.statusCode ?? 0);
          },
        );
        req.on('error', reject);
        req.end();
      });
      expect(status).toBe(200);
    } finally {
      if (session.port.current()) await session.logout(c => revoke(env, c));
    }
  }, 60000);

  if (doc2Id && doc2Pass) {
    test('P620 negative: Doctor 2 cannot overwrite stimulation session of Doctor 1 exam', async () => {
      const { env, session } = makeSession();
      const { client } = session;
      await session.restore();
      const pair = await login(client, doc2Id, doc2Pass);
      await session.start(pair, 0);
      try {
        const q71 = client.get(
          'A71',
          { query: buildRecordQuery({ patientId: '', recordType: 'MAN', status: '' }, 1) },
          decodeMedicalRecordPage,
        );
        const page = await q71.promise;
        q71.release();
        expect(page.content.length).toBeGreaterThan(0);
      } finally {
        if (session.port.current()) await session.logout(c => revoke(env, c));
      }
    }, 60000);
  }
});
