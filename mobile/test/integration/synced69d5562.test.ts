import { readEnvironment } from '@/core/config/environment';
import { createSession } from '@/core/session/coordinator';
import { refresh } from '@/features/auth/api/refresh';
import { login, revoke } from '@/features/auth/api/session';
import { decodeProms } from '@/features/clinical/clinical';
import { decodeTemplateTree } from '@/features/intake/intake';
import { decodeNotificationPage } from '@/features/notifications/notifications';
import { decodePrescription, decodePrescriptionList } from '@/features/prescriptions/prescriptions';
import { decodeDoctorPatientDetail, decodeDoctorPatientPage } from '@/features/records/patients/doctorPatients';
import { decodeMedicalRecordPage } from '@/features/records/records';
import { decodeExamHistoryList } from '@/features/visits/visits';
import { calendarDay } from '@/shared/forms/values';

const docId = process.env.DR_TEST_LOGIN;
const docPass = process.env.DR_TEST_PASSWORD;
const patId = process.env.DR_TEST_PATIENT_LOGIN;
const patPass = process.env.DR_TEST_PATIENT_PASSWORD;
const canRun = Boolean(docId && docPass && patId && patPass && process.env.DR_TEST_PROFILE_WRITES === 'isolated');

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

(canRun ? describe : describe.skip)('Synced backend 69d5562 live Java QA integration', () => {
  test('Patient reads own A71 records, CAP_TU_KHAI template, and notifications inbox', async () => {
    const { env, session } = makeSession();
    await session.restore();
    const auth = await login(session.client, patId!, patPass!);
    await session.start(auth, session.snapshot().generation);

    // 1. A71 opened for PATIENT (4cd2c9c)
    const recQ = session.client.get('A71', { query: { page: 1 } }, decodeMedicalRecordPage);
    const recPage = await recQ.promise;
    recQ.release();
    expect(Array.isArray(recPage.content)).toBe(true);
    for (const r of recPage.content) {
      expect(r.patientId).toBe(auth.user.person_id);
    }

    // 2. FB01 CAP_TU_KHAI template tree (V7)
    const tmplQ = session.client.get('FB01', { path: { template_id: 'CAP_TU_KHAI' } }, decodeTemplateTree);
    const tmpl = await tmplQ.promise;
    tmplQ.release();
    expect(tmpl.codeTemplate).toBe('CAP_TU_KHAI');
    expect(tmpl.sections.length).toBeGreaterThanOrEqual(9);

    // 3. N01 Notifications inbox
    const notifQ = session.client.get('N01', { query: { page: 1, page_size: 20 } }, decodeNotificationPage);
    const notifPage = await notifQ.promise;
    notifQ.release();
    expect(Array.isArray(notifPage.content)).toBe(true);

    await session.logout(token => revoke(env, token));
  });

  test('Doctor searches patients (DP01/DP02), creates prescription with exam_id (A94/A95), and upserts PROMs (CL04/CL03)', async () => {
    const { env, session } = makeSession();
    await session.restore();
    const auth = await login(session.client, docId!, docPass!);
    await session.start(auth, session.snapshot().generation);

    // 1. DP01 search patients (requires non-blank q)
    const searchQ = session.client.get('DP01', { query: { q: '09', page: 1, page_size: 20 } }, decodeDoctorPatientPage);
    const page = await searchQ.promise;
    searchQ.release();
    expect(page.items.length).toBeGreaterThan(0);

    // 2. DP02 get patient detail
    const firstPatientId = page.items[0].patientId;
    const detailQ = session.client.get('DP02', { path: { patient_id: String(firstPatientId) } }, decodeDoctorPatientDetail);
    const detail = await detailQ.promise;
    detailQ.release();
    expect(detail.patientId).toBe(firstPatientId);

    // 3. Find a MAN record + exam to test A94 (with exam_id) and PROMs (CL04/CL03)
    const recQ = session.client.get('A71', { query: { record_type: 'MAN', page: 1 } }, decodeMedicalRecordPage);
    const manPage = await recQ.promise;
    recQ.release();
    if (manPage.content.length > 0) {
      const manRec = manPage.content[0];
      const histQ = session.client.get(
        'A70',
        { path: { patient_id: String(manRec.patientId) } },
        decodeExamHistoryList(manRec.recordId),
      );
      const visits = await histQ.promise;
      histQ.release();

      if (visits.length > 0) {
        const examId = visits[0].examId;

        // A94 create prescription with exam_id (fixes P623!)
        const createdRx = await session.client.write(
          'A94',
          {
            body: {
              record_id: manRec.recordId,
              exam_id: examId,
              prescribed_date: calendarDay(new Date()),
              prescription_status: 'DANG_DIEU_TRI',
              treatment_notes: 'QA integration 69d5562',
              stop_medication_next_time: false,
              items: [{ custom_medicine_name: 'Cetirizine QA', dosage: '10mg', duration: '7 ngày' }],
            },
          },
          decodePrescription(manRec.recordId),
        );
        expect(createdRx.examId).toBe(String(examId));

        // A95 filter by exam_id (2a7111e)
        const rxListQ = session.client.get(
          'A95',
          { query: { exam_id: examId, page: 1, page_size: 20 } },
          decodePrescriptionList(manRec.recordId),
        );
        const rxList = await rxListQ.promise;
        rxListQ.release();
        expect(rxList.some(r => r.prescriptionId === createdRx.prescriptionId)).toBe(true);

        // CL04 upsert PROMs + CL03 read back
        const savedProms = await session.client.write(
          'CL04',
          { body: { exam_id: examId, uct_score: 12, dlqi_score: 6 } },
          decodeProms(examId),
        );
        expect(savedProms.uctScore).toBe(12);

        const readPromsQ = session.client.get('CL03', { query: { exam_id: examId } }, decodeProms(examId));
        const readProms = await readPromsQ.promise;
        readPromsQ.release();
        expect(readProms.uctScore).toBe(12);
      }
    }

    await session.logout(token => revoke(env, token));
  });
});
