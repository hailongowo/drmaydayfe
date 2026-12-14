import { randomUUID } from 'node:crypto';

import { readEnvironment } from '@/core/config/environment';
import { createSession } from '@/core/session/coordinator';
import { changes, decodePerson, initialDraft, matchesUpdate } from '@/features/account/person/person';
import { refresh } from '@/features/auth/api/refresh';
import { login, revoke } from '@/features/auth/api/session';
import { checkRemote } from '@/features/triage/api/config';
import { attach, submit } from '@/features/triage/api/screening';

for (const role of ['PATIENT', 'DOCTOR'] as const) {
  const patient = role === 'PATIENT';
  const id = patient ? process.env.DR_TEST_PATIENT_LOGIN : process.env.DR_TEST_LOGIN;
  const password = patient ? process.env.DR_TEST_PATIENT_PASSWORD : process.env.DR_TEST_PASSWORD;
  const run = id && password && process.env.DR_TEST_PROFILE_WRITES === 'isolated' &&
    (!patient || process.env.DR_TEST_TRIAGE_WRITES === 'isolated') ? test : test.skip;

  run('Java A12 → address-only A13 → A12 for ' + role, async () => {
    const env = readEnvironment(process.env.EXPO_PUBLIC_APP_ENV, process.env.EXPO_PUBLIC_API_BASE_URL);
    if (!id || !password || !env.origin || env.name !== 'development' || env.origin !== process.env.TEST_API_ORIGIN)
      throw Error('Explicit QA environment required');
    const session = createSession(env, { read: async () => undefined, save: async () => { }, clear: async () => { } },
      token => refresh(env, token));
    const { client } = session;
    await session.restore();
    try {
      async function screen() {
        const query = client.get('A54', {}, checkRemote);
        try {
          const pack = await query.promise;
          if (pack.questionnaire_version !== process.env.TEST_TRIAGE_VERSION) throw Error('Version mismatch');
          return await submit(client, { pack, id: randomUUID(), selected: [], started: Date.now() });
        } finally { query.release(); }
      }
      const saved = patient ? await screen() : undefined;
      const pair = await login(client, id, password);
      await session.start(pair, 0);
      if (pair.user.role_name !== role) throw Error('Role mismatch');
      if (saved) await attach(client, saved, pair.user.person_id);
      const decode = decodePerson(pair.user.person_id);
      async function read() {
        const query = client.get('A12', {}, decode);
        try { return await query.promise; } finally { query.release(); }
      }
      const before = await read();
      const streetAddress = before.streetAddress === 'QA P51' ? 'QA P51 B' : 'QA P51';
      const { body, valid } = changes(before, { ...initialDraft(before), streetAddress });
      expect(valid && Object.keys(body).join() === 'street_address').toBe(true);
      const updated = await client.write('A13', { body }, decode);
      client.invalidate('A12');
      const after = await read();
      const verified = [updated, after].every(p => matchesUpdate(before, body, p));
      if (after.streetAddress === streetAddress) {
        await client.write('A13', { body: { street_address: before.streetAddress } }, decode);
        client.invalidate('A12');
        const restored = await read();
        expect(restored.streetAddress === before.streetAddress && restored.birthYear === before.birthYear).toBe(true);
      }
      expect(verified).toBe(true);
    } finally {
      if (session.port.current()) expect(await session.logout(c => revoke(env, c))).toBe(true);
    }
  }, 90000);
}
