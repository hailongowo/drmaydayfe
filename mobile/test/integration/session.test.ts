import { readEnvironment } from '@/core/config/environment';
import { createSession } from '@/core/session/coordinator';
import { refresh } from '@/features/auth/api/refresh';
import { login, revoke } from '@/features/auth/api/session';

const id = process.env.DR_TEST_LOGIN;
const password = process.env.DR_TEST_PASSWORD;
const env = readEnvironment(process.env.EXPO_PUBLIC_APP_ENV, process.env.EXPO_PUBLIC_API_BASE_URL);
const run = id && password ? test : test.skip;
run('Java patient login, rotate and revoke in explicitly authorized development environment', async () => {
  if (!env.origin || env.name !== 'development' || env.origin !== process.env.TEST_API_ORIGIN || !id || !password) throw Error('Test environment required');
  const session = createSession(env, { save: async () => { }, clear: async () => { }, read: async () => undefined }, token => refresh(env, token));
  await session.restore();
  try {
    const pair = await login(session.client, id, password);
    await session.start(pair, 0);
    expect(session.snapshot().role === 'PATIENT').toBe(true);
    const first = session.port.current();
    if (!first) throw Error('Session missing');
    await session.port.refresh(first.generation, first.tokenVersion);
    expect(session.port.current()?.tokenVersion === 2).toBe(true);
  } catch {
    await session.logout(c => revoke(env, c));
    throw Error('Java session contract failed');
  }
  expect(await session.logout(c => revoke(env, c))).toBe(true);
  expect(session.port.current() === undefined).toBe(true);
}, 50000);
