import { randomUUID } from 'node:crypto';

import { readEnvironment } from '@/core/config/environment';
import { createClient } from '@/core/http/client';
import { raw } from '@/core/http/raw';
import { createSession } from '@/core/session/coordinator';
import { refresh } from '@/features/auth/api/refresh';
import { login, revoke } from '@/features/auth/api/session';
import { checkRemote, keys } from '@/features/triage/api/config';
import { attach, submit } from '@/features/triage/api/screening';

const run = process.env.DR_TEST_TRIAGE_WRITES === 'isolated' ? test : test.skip;
function development() {
  const env = readEnvironment(process.env.EXPO_PUBLIC_APP_ENV, process.env.EXPO_PUBLIC_API_BASE_URL);
  if (!env.origin || env.name !== 'development' || env.origin !== process.env.TEST_API_ORIGIN) throw Error('Test origin required');
  return env;
}

function config(client: ReturnType<typeof createClient>) {
  return client.get('A54', {}, value => {
    const pack = checkRemote(value);
    if (pack.questionnaire_version !== process.env.TEST_TRIAGE_VERSION) throw Error('Version mismatch');
    return pack;
  });
}

const id = process.env.DR_TEST_PATIENT_LOGIN;
const password = process.env.DR_TEST_PATIENT_PASSWORD;
const patient = id && password ? run : test.skip;
patient('isolated Java patient attaches one anonymous negative screening after rotation', async () => {
  if (!id || !password) throw Error('Patient credentials required');
  const env = development();
  const session = createSession(env, { read: async () => undefined, save: async () => { }, clear: async () => { } },
    token => refresh(env, token));
  await session.restore();
  const request = config(session.client);
  try {
    const attempt = { pack: await request.promise, id: randomUUID(), selected: [], started: Date.now() };
    const saved = await submit(session.client, attempt);
    const pair = await login(session.client, id, password);
    await session.start(pair, 0);
    const first = session.port.current();
    if (first?.role !== 'PATIENT') throw Error('Patient required');
    await session.port.refresh(first.generation, first.tokenVersion);
    const current = session.port.current();
    if (current?.role !== 'PATIENT' || current.personId !== first.personId ||
      current.userId !== first.userId || current.tokenVersion !== first.tokenVersion + 1) throw Error('Rotation mismatch');
    await attach(session.client, saved, pair.user.person_id);
  } finally {
    request.release();
    if (session.port.current()) expect(await session.logout(c => revoke(env, c))).toBe(true);
  }
}, 90000);

const other = process.env.DR_TEST_OTHER_LOGIN;
const secret = process.env.DR_TEST_OTHER_PASSWORD;
const ownership = other && secret ? patient : test.skip;
ownership('Java rejects invalid auth, cross-owner A53 and anonymous overwrite after binding', async () => {
  if (!id || !password || !other || !secret || other === id) throw Error('Distinct QA accounts required');
  const env = development();
  const client = createClient(env);
  const request = config(client);
  try {
    const attempt = { pack: await request.promise, id: randomUUID(), selected: [], started: Date.now() };
    const saved = await submit(client, attempt);
    const path = { session_id: saved.id };
    await expect(raw(env, 'A53', { path, token: 'invalid' }, () => true))
      .rejects.toMatchObject({ status: 401, code: '1002' });
    for (const [name, pass] of [[id, password], [other, secret]]) {
      const session = createSession(env, { read: async () => undefined, save: async () => { }, clear: async () => { } },
        token => refresh(env, token));
      await session.restore();
      try {
        const pair = await login(session.client, name, pass);
        await session.start(pair, 0);
        if (session.port.current()?.role !== 'PATIENT') throw Error('Patient required');
        const binding = attach(session.client, saved, pair.user.person_id);
        if (name === id) await binding;
        else await expect(binding).rejects.toMatchObject({ status: 409, code: '1005' });
      } finally {
        if (session.port.current()) expect(await session.logout(c => revoke(env, c))).toBe(true);
      }
    }
    await expect(submit(client, attempt).then(() => true)).rejects.toMatchObject({ status: 409, code: '1005' });
  } finally { request.release(); client.clear(); }
}, 90000);

run('isolated Java creates both branches, updates unpressed decision and rejects 200 as new', async () => {
  const client = createClient(development());
  const request = config(client);
  try {
    const pack = await request.promise;
    const attempt = { pack, id: randomUUID(), selected: [], started: Date.now() };
    await submit(client, attempt);
    // Explicit contract probe on an isolated test row only.
    await expect(submit(client, attempt).then(() => true)).rejects.toMatchObject({ status: 200, code: '1000' });
    const risk = { ...attempt, id: randomUUID(), selected: [keys[0]] };
    const created = await submit(client, risk, { confirmed: false });
    const ok = await client.write('A57', {
      path: { session_id: risk.id },
      body: { confirmed_emergency_call: false, emergency_call_button_pressed: false }
    }, value => {
      const result = value as Record<string, unknown>;
      return result.screening_id === created.screeningId && result.application_session_id === risk.id && result.has_anaphylaxis_risk === true &&
        result.confirmed_emergency_call === false && result.emergency_call_button_pressed === false;
    });
    expect(ok).toBe(true);
  } finally { request.release(); client.clear(); }
}, 60000);
