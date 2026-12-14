import { readEnvironment } from '@/core/config/environment';
import { RequestError } from '@/core/http/contracts/decode';
import { createSession } from '@/core/session/coordinator';
import { decodeEmployeeProfile } from '@/features/account/doctor/doctor';
import { decodeChangePassword } from '@/features/account/password/changePassword';
import { decodePatientProfile } from '@/features/account/patient/patient';
import { decodeVoid } from '@/features/auth/recovery/recovery';
import { decodeRegister } from '@/features/auth/register/register';
import { login, revoke } from '@/features/auth/api/session';
import { refresh } from '@/features/auth/api/refresh';
import { decodeCycleDetail, decodeCycleList, decodeEligibility } from '@/features/diary/diary';
import { decodeAttachmentList, decodeEpisodeList } from '@/features/gallery/gallery';
import { decodeMedicineList, decodePrescriptionList } from '@/features/prescriptions/prescriptions';
import { buildRecordQuery, decodeMedicalRecordPage } from '@/features/records/records';
import { decodeExamDetail, decodeExamHistoryList } from '@/features/visits/visits';
import { decodeVitalSignsList } from '@/features/vitals/vitals';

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

(canRun ? describe : describe.skip)('Phase 6 real Java QA integration', () => {
  test('Group 1: A06 register, duplicate 409, A02 forgot-password, A01 change-password on ephemeral account', async () => {
    const { env, session } = makeSession();
    const { client } = session;
    await session.restore();

    const suffix = String(Date.now()).slice(-8);
    const phone = `03${suffix}`;
    const username = `qa_p6_${suffix}`;
    const pass1 = 'QaPass123!';
    const pass2 = 'QaPass456!';

    const reg = await client.write(
      'A06',
      {
        body: {
          full_name: 'Benh Nhan Thu P6',
          phone_number: phone,
          username,
          password: pass1,
          confirm_password: pass1,
          gender: 'Nam',
        },
      },
      decodeRegister,
    );
    expect(reg.role).toBe('PATIENT');
    expect(reg.userId).toBeGreaterThan(0);

    // Duplicate registration must fail with 409 / 1005
    await expect(
      client.write(
        'A06',
        {
          body: {
            full_name: 'Benh Nhan Thu P6',
            phone_number: phone,
            username,
            password: pass1,
            confirm_password: pass1,
          },
        },
        decodeRegister,
      ),
    ).rejects.toMatchObject({ status: 409 });

    // A02 forgot-password: on QA container without SMS provider (KT6), backend may return 500/503 or 200.
    try {
      await client.write('A02', { body: { phone_number: phone } }, decodeVoid);
    } catch (err) {
      expect(err).toBeInstanceOf(RequestError);
      const reqErr = err as RequestError;
      // Documented KT6: SMS gateway not configured in local Docker container
      expect([500, 503, 429]).toContain(reqErr.status);
    }

    // Login ephemeral user, test A01 wrong password (1007) then valid change
    const pair = await login(client, username, pass1);
    await session.start(pair, 0);
    try {
      await expect(
        client.write(
          'A01',
          { body: { current_password: 'WrongPassword1!', new_password: pass2, confirm_password: pass2 } },
          decodeChangePassword,
        ),
      ).rejects.toBeInstanceOf(RequestError);

      await expect(
        client.write(
          'A01',
          { body: { current_password: pass1, new_password: pass2, confirm_password: pass2 } },
          decodeChangePassword,
        ),
      ).resolves.toBeUndefined();
    } finally {
      if (session.port.current()) await session.logout(c => revoke(env, c));
    }

    // Verify new password works on login
    const relogin = await login(client, username, pass2);
    expect(relogin.user.user_id).toBe(reg.userId);
    await session.start(relogin, session.snapshot().generation);
    await session.logout(c => revoke(env, c));
  }, 60000);

  test('Group 2 & 3 & 5 (Patient): A10, A87, A88, A70 contracts against real QA backend', async () => {
    const { env, session } = makeSession();
    const { client } = session;
    await session.restore();
    const pair = await login(client, patId!, patPass!);
    await session.start(pair, 0);
    const owner = pair.user.person_id;

    try {
      const q10 = client.get('A10', {}, decodePatientProfile(owner));
      try {
        const patProfile = await q10.promise;
        expect(patProfile.personId).toBe(owner);
      } finally {
        q10.release();
      }

      const q87 = client.get('A87', {}, decodeEligibility);
      try {
        const elig = await q87.promise;
        expect(typeof elig.isEligible).toBe('boolean');
        if (elig.activeCycleId) {
          const q86 = client.get('A86', { path: { id: elig.activeCycleId } }, decodeCycleDetail(owner));
          try {
            const detail = await q86.promise;
            expect(detail.patientId).toBe(String(owner));
          } finally {
            q86.release();
          }
        }
      } catch (err) {
        // KT4: A87 returns 409/1005 when patient has no active MAN medical record
        expect(err).toBeInstanceOf(RequestError);
        expect((err as RequestError).code).toBe('1005');
      } finally {
        q87.release();
      }

      const q88 = client.get('A88', { path: { patient_id: String(owner) } }, decodeCycleList(owner));
      try {
        const cycles = await q88.promise;
        expect(Array.isArray(cycles)).toBe(true);
      } finally {
        q88.release();
      }

      const q70 = client.get('A70', { path: { patient_id: String(owner) } }, decodeExamHistoryList());
      try {
        const history = await q70.promise;
        expect(Array.isArray(history)).toBe(true);
      } finally {
        q70.release();
      }
    } finally {
      if (session.port.current()) await session.logout(c => revoke(env, c));
    }
  }, 60000);

  test('Group 2 & 4 & 5 & 7 & 8 (Doctor): A08, A71, A70, A65, A68, A129, A95, A115, A101 contracts', async () => {
    const { env, session } = makeSession();
    const { client } = session;
    await session.restore();
    const pair = await login(client, docId!, docPass!);
    await session.start(pair, 0);
    const owner = pair.user.person_id;

    try {
      const q08 = client.get('A08', {}, decodeEmployeeProfile(owner));
      try {
        const emp = await q08.promise;
        expect(emp.personId).toBe(owner);
      } finally {
        q08.release();
      }

      const q129 = client.get('A129', {}, decodeMedicineList);
      try {
        const meds = await q129.promise;
        expect(Array.isArray(meds)).toBe(true);
      } finally {
        q129.release();
      }

      const q71 = client.get(
        'A71',
        { query: buildRecordQuery({ patientId: '', recordType: '', status: '' }, 1) },
        decodeMedicalRecordPage,
      );
      let firstRecord;
      try {
        const page = await q71.promise;
        expect(Array.isArray(page.content)).toBe(true);
        firstRecord = page.content[0];
      } finally {
        q71.release();
      }

      if (firstRecord) {
        const q70 = client.get(
          'A70',
          { path: { patient_id: String(firstRecord.patientId) } },
          decodeExamHistoryList(firstRecord.recordId),
        );
        let firstExam;
        try {
          const hist = await q70.promise;
          expect(Array.isArray(hist)).toBe(true);
          firstExam = hist[0];
        } finally {
          q70.release();
        }

        if (firstExam) {
          const q65 = client.get(
            'A65',
            { path: { exam_id: String(firstExam.examId) } },
            decodeExamDetail(firstRecord.recordId),
          );
          try {
            const detail = await q65.promise;
            expect(detail.examId).toBe(firstExam.examId);
          } finally {
            q65.release();
          }

          const q68 = client.get(
            'A68',
            { query: { exam_id: String(firstExam.examId) } },
            decodeVitalSignsList(firstExam.examId),
          );
          try {
            const vitals = await q68.promise;
            expect(Array.isArray(vitals)).toBe(true);
          } finally {
            q68.release();
          }
        }

        const q95 = client.get(
          'A95',
          { query: { record_id: firstRecord.recordId, page: 1, page_size: 20 } },
          decodePrescriptionList(firstRecord.recordId),
        );
        try {
          const rx = await q95.promise;
          expect(Array.isArray(rx)).toBe(true);
        } finally {
          q95.release();
        }

        if (firstRecord.recordType === 'MAN') {
          const q115 = client.get(
            'A115',
            { query: { chronic_record_id: String(firstRecord.recordId) } },
            decodeEpisodeList(firstRecord.recordId),
          );
          try {
            const eps = await q115.promise;
            expect(Array.isArray(eps)).toBe(true);
          } finally {
            q115.release();
          }
        }

        const q101 = client.get(
          'A101',
          { query: { record_id: String(firstRecord.recordId) } },
          decodeAttachmentList(firstRecord.recordId),
        );
        try {
          const atts = await q101.promise;
          expect(Array.isArray(atts)).toBe(true);
        } finally {
          q101.release();
        }
      }
    } finally {
      if (session.port.current()) await session.logout(c => revoke(env, c));
    }
  }, 60000);
});
