import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AuthError } from '../src/auth/issues.ts';
import { readClaims } from '../src/auth/jwt.ts';
import { MockDataSource, mockAccounts, mockPassword } from '../src/auth/mock.ts';
import { apiOrigin, RemoteDataSource } from '../src/auth/remote.ts';
import { AuthRepository } from '../src/auth/repository.ts';
import { AuthSession } from '../src/auth/session.ts';
import { SecureSessionStore } from '../src/auth/sessionStore.ts';

const initialTime = 1_800_000_000_000;
const phone = '0900000041';
const credentials = { phone, password: ' test password ' };
const success = (data) => ({ status: 200, body: { code: '1000', message: 'OK', data } });
const error = (status, code) => ({ status, body: { code, message: 'Error' } });
const profile = (full_name = 'Nguyễn An', person_id = 1041) => success({ person_id, full_name });

function jwt(changes = {}, header = { alg: 'HS512' }) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const iat = initialTime / 1000;
  return `${encode(header)}.${encode({ sub: '41', role: 'benh_nhan', iat, exp: iat + 3600, ...changes })}.c2ln`;
}

function loginReply(token = jwt(), user = {}) {
  return success({ token, user_info: {
    user_id: 41, full_name: 'Nguyễn An', phone, role_id: 4, ...user,
  } });
}

function environment(overrides = {}, raw = null) {
  const calls = { login: [], logout: [], profile: [] };
  const source = {
    login: (input) => { calls.login.push(input); return Promise.resolve(loginReply()); },
    logout: (token) => { calls.logout.push(token); return Promise.resolve(success()); },
    profile: (token, signal) => { calls.profile.push({ token, signal }); return Promise.resolve(profile()); },
    ...overrides,
  };
  const keys = {
    read: async () => raw,
    write: async (value) => { raw = value; },
    remove: async () => { raw = null; },
  };
  const newStore = (scope = 'remote:test') => new SecureSessionStore(keys, scope);
  const store = newStore();
  const clock = { wall: initialTime, elapsed: 0, now: () => clock.wall, monotonic: () => clock.elapsed };
  const repo = new AuthRepository(source);
  const newSession = (sessionStore = store) => new AuthSession(repo, sessionStore, clock);
  return { auth: newSession(), calls, repo, store, newSession, newStore, clock, keys };
}

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

const settled = () => new Promise((resolve) => setImmediate(resolve));

test('remote username sign-in accepts accounts without a phone and checks the returned identity', async () => {
  const username = 'clinic.qa';
  const fixture = environment({
    supportsUsername: true,
    login: async () => loginReply(jwt(), { username, phone: undefined }),
  });
  await fixture.auth.start();
  await fixture.auth.login({ phone: username, password: 'fixture-password' });
  assert.equal(fixture.auth.getSnapshot().phase, 'private');
  const mismatch = environment({
    supportsUsername: true,
    login: async () => loginReply(jwt(), { username: 'another-account', phone: undefined }),
  });
  await mismatch.auth.start();
  await mismatch.auth.login({ phone: username, password: 'fixture-password' });
  assert.equal(mismatch.auth.getSnapshot().issue, 'data');
});

test('real HTTP adapter sends the backend DTO and Bearer headers to the correct routes', async () => {
  const calls = [];
  const fixture = loginReply();
  const user = fixture.body.data.user_info;
  const replies = [{ ...fixture, body: { ...fixture.body, data: {
    access_token: fixture.body.data.token,
    user: { user_id: user.user_id, full_name: user.full_name, phone_number: user.phone, role_id: user.role_id },
  } } }, profile(), success()];
  const source = new RemoteDataSource('https://api.example.invalid/', async (url, options) => {
    calls.push({ url, ...options });
    const reply = replies.shift();
    return { status: reply.status, json: async () => reply.body };
  });
  const repository = new AuthRepository(source);
  const signal = new AbortController().signal;
  const signedIn = await repository.login(credentials, signal);
  assert.deepEqual(signedIn.user, { accountId: 41, fullName: 'Nguyễn An', phone, roleId: 4 });
  assert.deepEqual(await repository.profile(signedIn.token, signal), { personId: 1041, fullName: 'Nguyễn An' });
  await repository.logout(signedIn.token);
  assert.deepEqual(calls.map(({ url, method }) => [url, method]), [
    ['https://api.example.invalid/api/v1/auth/login', 'POST'],
    ['https://api.example.invalid/api/v1/profile/person', 'GET'],
    ['https://api.example.invalid/api/v1/auth/logout', 'POST'],
  ]);
  assert.deepEqual(JSON.parse(calls[0].body), { login_identifier: credentials.phone, password: credentials.password });
  assert.equal(calls[0].headers['Content-Type'], 'application/json');
  assert.equal(calls[0].headers.Authorization, undefined);
  assert.equal(calls[0].redirect, 'error');
  assert.equal(calls[0].credentials, 'omit');
  for (const call of calls.slice(1)) {
    assert.equal(call.headers.Authorization, `Bearer ${signedIn.token}`);
    assert.equal(call.body, undefined);
  }
});

test('validates origin and restricts plaintext requests to development LAN hosts', () => {
  assert.equal(apiOrigin('http://192.168.0.1:8080', true), 'http://192.168.0.1:8080');
  for (const value of ['http://api.example.invalid', 'https://user@host', 'https://host/api/v1', 'https://host?x=1']) {
    assert.throws(() => apiOrigin(value, true), { issue: 'config' });
  }
  assert.throws(() => apiOrigin('http://192.168.0.1:8080', false), { issue: 'config' });
});

test('rejects invalid input locally and leaves credentials unchanged on transport', async () => {
  const { auth, calls, store } = environment();
  await auth.start();
  await auth.login({ phone: '01234', password: 'wrong' });
  await auth.login({ phone, password: '  ' });
  assert.equal(calls.login.length, 0);
  assert.equal(auth.getSnapshot().issue, 'validation');
  await auth.login({ phone: `  ${phone}  `, password: credentials.password });
  assert.deepEqual(calls.login, [credentials]);
  assert.equal(auth.getSnapshot().phase, 'private');
  assert.equal((await store.load()).token, jwt());
});

test('accepts the +84 prefix and trims only the phone number', async () => {
  const internationalPhone = '+84900000041';
  const submissions = [];
  const { auth } = environment({
    login: async (input) => {
      submissions.push(input);
      return loginReply(jwt(), { phone: internationalPhone });
    },
  });
  await auth.start();
  await auth.login({ phone: `  ${internationalPhone}  `, password: credentials.password });
  assert.deepEqual(submissions, [{ phone: internationalPhone, password: credentials.password }]);
  assert.equal(auth.getSnapshot().phase, 'private');
});

for (const [http, code, expected] of [
  [400, '2001', 'formValidation'], [400, '2002', 'formValidation'], [400, '2003', 'formValidation'],
  [400, '2004', 'phoneFormat'], [401, '3008', 'credentials'], [404, '3007', 'credentials'],
  [401, '3002', 'expired'],
  [403, '3106', 'forbidden'], [404, '2006', 'missing'], [500, '9999', 'server'],
]) {
  test(`maps login ${http}/${code} and permits retry`, async () => {
    let reply = error(http, code);
    const { auth, store } = environment({ login: async () => reply });
    await auth.start();
    await auth.login(credentials);
    assert.equal(auth.getSnapshot().issue, expected);
    assert.equal(auth.getSnapshot().pending, false);
    assert.equal(await store.load(), null);
    reply = loginReply();
    await auth.login(credentials);
    assert.equal(auth.getSnapshot().phase, 'private');
  });
}

test('handles malformed JSON separately and still honors a private 401 from a gateway', async () => {
  let status = 200;
  const repo = new AuthRepository(new RemoteDataSource('https://api.example.invalid', async () => ({
    status, json: async () => { throw new SyntaxError(); },
  })));
  const signal = new AbortController().signal;
  await assert.rejects(repo.login(credentials, signal), { issue: 'data' });
  status = 401;
  await assert.rejects(repo.profile(jwt(), signal), { issue: 'expired' });
});

test('aborts logout if the backend does not reply within three seconds', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const source = new RemoteDataSource('https://api.example.invalid', async (_url, { signal }) =>
    new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true });
    }));
  const request = source.logout(jwt());
  const assertion = assert.rejects(request, { issue: 'timeout' });
  t.mock.timers.tick(3_000);
  await assertion;
});

test('checks claims, real role names, expiry, and account identity before storing a JWT', async () => {
  assert.equal(readClaims(jwt({ role: 'Bac_Si' }), initialTime).role, 'bac_si');
  assert.equal(readClaims(jwt({ role: 'điều dưỡng' }), initialTime).role, 'điều dưỡng');
  for (const [reply, issue] of [
    [loginReply(jwt({ sub: '1041' })), 'data'],
    [loginReply(jwt(), { role_id: '4' }), 'data'],
    [loginReply(jwt({}, { alg: 'none' })), 'data'],
    [loginReply(jwt({ exp: initialTime / 1000, iat: initialTime / 1000 - 1 })), 'expired'],
    [loginReply(jwt({ iat: initialTime / 1000 + 10 })), 'clock'],
  ]) {
    const { auth, store } = environment({ login: async () => reply });
    await auth.start();
    await auth.login(credentials);
    assert.equal(auth.getSnapshot().issue, issue);
    assert.equal(await store.load(), null);
  }
});

test('uses the role claim despite deployment-specific role IDs, and limits unknown roles', async () => {
  const { auth, calls } = environment({
    login: async () => loginReply(jwt({ role: 'other_role' }), { role_id: 4 }),
  });
  await auth.start();
  await auth.login(credentials);
  const state = auth.getSnapshot();
  assert.equal(state.account.role, 'other_role');
  assert.equal(state.name, undefined);
  assert.equal(calls.profile.length, 0);
  auth.open('settings');
  assert.equal(auth.getSnapshot().route, 'settings');
  await auth.logout();
  assert.equal(auth.getSnapshot().phase, 'public');
});

test('locks a slow form submission and does not unlock navigation until the JWT is saved', async () => {
  const result = deferred();
  const write = deferred();
  const { auth, calls, keys } = environment({
    login: (input) => { calls.login.push(input); return result.promise; },
  });
  const originalWrite = keys.write;
  keys.write = async (value) => { await write.promise; return originalWrite(value); };
  await auth.start();
  const login = auth.login(credentials);
  await auth.foreground();
  await auth.login(credentials);
  result.resolve(loginReply());
  await settled();
  assert.equal(auth.getSnapshot().pending, 'login');
  assert.equal(calls.login.length, 1);
  write.resolve();
  await login;
  assert.equal(auth.getSnapshot().route, 'home');
  assert.equal(auth.getSnapshot().account.role, 'benh_nhan');
});

test('restores an unexpired session offline, skips HTTP, and logs out across restarts', async () => {
  const { calls, store, newSession, newStore } = environment();
  await store.save({ token: jwt(), checkedAt: initialTime });
  const readBefore = await store.load();
  assert.deepEqual(Object.keys(readBefore).sort(), ['checkedAt', 'token']);
  const auth = newSession();
  auth.setOnline(false);
  await auth.start();
  assert.equal(auth.getSnapshot().route, 'home');
  assert.equal(auth.getSnapshot().profile, undefined);
  assert.equal(calls.profile.length, 0);
  auth.openLink('drmayday://settings');
  assert.equal(auth.getSnapshot().route, 'settings');
  await auth.logout();
  auth.openLink('drmayday://settings');
  auth.open('home');
  await auth.login(credentials);
  assert.equal(auth.getSnapshot().issue, 'offline');
  assert.equal(calls.login.length, 0);
  assert.equal(calls.logout.length, 0);
  assert.equal(await store.load(), null);
  const restarted = newSession(newStore());
  restarted.setOnline(false);
  await restarted.start();
  restarted.openLink('drmayday://home');
  restarted.setOnline(true);
  assert.equal(restarted.getSnapshot().phase, 'public');
  assert.equal(calls.logout.length, 0);
});

test('does not replay a private link received before session restore finishes', async () => {
  const { auth, store, keys } = environment();
  await store.save({ token: jwt(), checkedAt: initialTime });
  const read = deferred();
  const originalRead = keys.read;
  keys.read = async () => {
    await read.promise;
    return originalRead();
  };
  auth.setOnline(false);
  const restoring = auth.start();
  auth.openLink('drmayday://settings');
  assert.equal(auth.getSnapshot().phase, 'starting');
  read.resolve();
  await restoring;
  assert.equal(auth.getSnapshot().route, 'home');
  auth.openLink('drmayday://settings');
  assert.equal(auth.getSnapshot().route, 'settings');
});

test('logout immediately clears local state while revocation runs separately', async () => {
  const revoke = deferred();
  const { auth, calls, store } = environment({
    logout: (token) => { calls.logout.push(token); return revoke.promise; },
  });
  await auth.start();
  await auth.login(credentials);
  await settled();
  assert.equal(auth.getSnapshot().profile.data.personId, 1041);
  const loggedOut = auth.logout();
  assert.equal(auth.getSnapshot().phase, 'public');
  assert.equal(auth.getSnapshot().profile, undefined);
  await loggedOut;
  assert.deepEqual(calls.logout, [jwt()]);
  assert.equal(await store.load(), null);
  revoke.reject(new AuthError('server'));
  await settled();
  assert.equal(auth.getSnapshot().phase, 'public');
});

for (const stale of [profile('Previous session'), error(401, '3001')]) {
  test(`ignores a late profile ${stale.status} after logout and another login`, async () => {
    const oldProfile = deferred();
    const { auth, calls } = environment({
      profile: (token, signal) => {
        calls.profile.push({ signal });
        return calls.profile.length === 1 ? oldProfile.promise : Promise.resolve(profile('New session'));
      },
    });
    await auth.start();
    await auth.login(credentials);
    auth.setOnline(false);
    await auth.logout();
    assert.equal(calls.profile[0].signal.aborted, true);
    auth.setOnline(true);
    await auth.login(credentials);
    oldProfile.resolve(stale);
    await settled();
    assert.equal(auth.getSnapshot().profile.data.fullName, 'New session');
  });
}

test('keeps accepted profile data on decode errors and clears it on 403 or 404', async () => {
  let reply = profile();
  const { auth } = environment({ profile: async () => reply });
  await auth.start();
  await auth.login(credentials);
  await settled();
  reply = success({ person_id: '1041', full_name: 'Wrong type' });
  await auth.loadProfile(true);
  assert.equal(auth.getSnapshot().profile.data.personId, 1041);
  assert.equal(auth.getSnapshot().profileIssue, 'data');
  for (const [status, code, issue] of [[403, '3102', 'forbidden'], [404, '2006', 'missing']]) {
    reply = profile();
    await auth.loadProfile(true);
    assert.equal(auth.getSnapshot().profile.data.personId, 1041);
    reply = error(status, code);
    await auth.loadProfile(true);
    auth.openLink('drmayday://home');
    assert.equal(auth.getSnapshot().profileIssue, issue);
    assert.equal(auth.getSnapshot().profile, undefined);
    assert.equal(auth.getSnapshot().name, undefined);
  }
});

test('refreshes an aged profile and expires its offline cache within a longer session', async () => {
  const { auth, calls, clock } = environment({
    login: async () => loginReply(jwt({ exp: initialTime / 1000 + 48 * 3600 })),
  });
  await auth.start();
  await auth.login(credentials);
  await settled();
  const advance = (ms) => {
    clock.wall += ms;
    clock.elapsed += ms;
  };
  const fiveMinutes = 5 * 60 * 1_000;
  advance(fiveMinutes - 1);
  await auth.loadProfile();
  assert.equal(calls.profile.length, 1);
  advance(1);
  await auth.loadProfile();
  assert.equal(calls.profile.length, 2);
  assert.equal(auth.getSnapshot().profile.fetchedAt, clock.wall);

  auth.setOnline(false);
  advance(24 * 3600 * 1_000 - 1);
  assert.equal(auth.check(), true);
  assert.equal(auth.getSnapshot().profile.data.personId, 1041);
  advance(1);
  assert.equal(auth.check(), true);
  assert.equal(auth.getSnapshot().profile, undefined);
  assert.equal(calls.profile.length, 2);
});

test('a 401 on the active private route closes only the current session', async () => {
  const { auth, store, calls } = environment({ profile: async () => error(401, '3003') });
  await auth.start();
  await auth.login(credentials);
  await settled();
  assert.equal(auth.getSnapshot().phase, 'public');
  assert.equal(auth.getSnapshot().issue, 'expired');
  assert.equal(await store.load(), null);
  assert.equal(calls.logout.length, 0);
});

test('rejects expired and rolled-back sessions on cold start and foreground', async () => {
  const { auth, store, clock, calls, newSession } = environment();
  await store.save({ token: jwt(), checkedAt: initialTime });
  clock.wall = initialTime + 3_600_000;
  auth.setOnline(false);
  await auth.start();
  assert.equal(auth.getSnapshot().issue, 'expired');
  assert.equal(await store.load(), null);

  await store.save({ token: jwt(), checkedAt: initialTime + 60_000 });
  clock.wall = initialTime;
  const restarted = newSession();
  restarted.setOnline(false);
  await restarted.start();
  assert.equal(restarted.getSnapshot().issue, 'clock');

  const foreground = newSession();
  await foreground.start();
  await foreground.login(credentials);
  clock.elapsed += 30_000;
  await foreground.foreground();
  await settled();
  assert.equal(foreground.getSnapshot().issue, 'clock');
  assert.equal(await store.load(), null);
  assert.equal(calls.logout.length, 0);
});

test('foreground preserves the elapsed-time deadline when the wall clock lags within tolerance', async () => {
  const { auth, store, clock, newSession } = environment();
  const ttl = 3_600_000;
  await auth.start();
  await auth.login(credentials);
  auth.setOnline(false);
  clock.elapsed = ttl - 500.5;
  clock.wall = initialTime + ttl - 4_000;
  await auth.foreground();
  assert.equal(auth.getSnapshot().phase, 'private');
  assert.equal((await store.load()).checkedAt, initialTime + ttl - 501);

  clock.elapsed = ttl;
  clock.wall += 501;
  assert.equal(auth.check(), false);
  await settled();
  assert.equal(auth.getSnapshot().issue, 'expired');

  const restarted = newSession();
  restarted.setOnline(false);
  await restarted.start();
  assert.equal(restarted.getSnapshot().phase, 'public');
});

test('logout clears a foreground checkpoint even when its write finishes late', async () => {
  const { auth, store, clock, keys, newSession } = environment();
  await auth.start();
  await auth.login(credentials);
  auth.setOnline(false);
  const originalWrite = keys.write;
  const checkpointWrite = deferred();
  const checkpointStarted = deferred();
  keys.write = async (value) => {
    if (value !== 'closed') {
      checkpointStarted.resolve();
      await checkpointWrite.promise;
    }
    return originalWrite(value);
  };
  clock.elapsed = 1_000;
  clock.wall += 1_000;
  const foreground = auth.foreground();
  await checkpointStarted.promise;
  const logout = auth.logout();
  assert.equal(auth.getSnapshot().phase, 'public');
  auth.openLink('drmayday://settings');
  checkpointWrite.resolve();
  await Promise.all([foreground, logout]);
  assert.equal(await store.load(), null);
  const restarted = newSession();
  restarted.setOnline(false);
  await restarted.start();
  restarted.openLink('drmayday://settings');
  assert.equal(restarted.getSnapshot().phase, 'public');
});

test('a logout tombstone survives interrupted deletion, and mismatched source sessions fail closed', async () => {
  const { store, keys, newSession, newStore } = environment();
  await store.save({ token: jwt(), checkedAt: initialTime });
  const differentSource = newSession(newStore('mock:test'));
  differentSource.setOnline(false);
  await differentSource.start();
  assert.equal(differentSource.getSnapshot().phase, 'public');
  await store.save({ token: jwt(), checkedAt: initialTime });
  keys.remove = async () => { throw new Error('interrupted before delete'); };
  await store.clear();
  assert.equal(await keys.read(), 'closed');
  const restarted = newSession(newStore());
  restarted.setOnline(false);
  await restarted.start();
  assert.equal(restarted.getSnapshot().phase, 'public');
});

test('blocks a new login until an unsuccessful secure-store cleanup can be retried', async () => {
  const { auth, calls, keys, store } = environment();
  const { remove, write } = keys;
  await auth.start();
  await auth.login(credentials);
  keys.remove = keys.write = async () => { throw new Error('secure storage unavailable'); };
  await auth.logout();
  assert.equal(auth.getSnapshot().cleanupFailed, true);
  await auth.login(credentials);
  assert.equal(calls.login.length, 1);
  Object.assign(keys, { remove, write });
  await auth.retryCleanup();
  assert.equal(auth.getSnapshot().cleanupFailed, undefined);
  assert.equal(await store.load(), null);
});

test('mock fixtures cover all seeded roles and keep account IDs distinct from person IDs', async () => {
  const source = new MockDataSource('happy', () => initialTime);
  const repo = new AuthRepository(source);
  const signal = new AbortController().signal;
  const results = await Promise.all(mockAccounts.map(async (account) => {
    const { token, user } = await repo.login({ phone: account.phone, password: mockPassword }, signal);
    assert.equal(user.accountId, account.id);
    assert.equal(readClaims(token, initialTime).role, account.role);
    const data = await repo.profile(token, signal);
    assert.notEqual(data.personId, user.accountId);
    return token;
  }));
  assert.equal((await source.emailLogin('qa@example.invalid', mockPassword, signal)).status, 200);
  await assert.rejects(repo.login({ phone, password: 'wrong' }, signal), { status: 401, code: '3008' });
  await assert.rejects(repo.login({ phone: '0900000000', password: mockPassword }, signal), { status: 404, code: '3007' });
  await repo.logout(results[0]);
  await assert.rejects(repo.profile(results[0], signal), { status: 401, code: '3002' });
});

test('mock transport supports slow abort and connection loss before or after submission', async () => {
  const controller = new AbortController();
  const slow = new MockDataSource('slow').login(credentials, controller.signal);
  controller.abort();
  await assert.rejects(slow, { issue: 'network' });
  const signal = new AbortController().signal;
  await assert.rejects(new MockDataSource('offline-before').login(credentials, signal), { issue: 'offline' });
  await assert.rejects(new MockDataSource('offline-after').login(credentials, signal), { issue: 'network' });
});

test('Back restores the previous entry even when two entries use the same screen', async () => {
  const { auth } = environment();
  await auth.start();
  await auth.login(credentials);
  const home = auth.getSnapshot().navigationKey;
  let selected = 'first';
  auth.bindNavigationContext((route) => {
    if (route !== 'settings') return;
    const previous = selected;
    return { restore: () => { selected = previous; } };
  });
  auth.open('settings');
  const first = auth.getSnapshot().navigationKey;
  auth.openContext('settings', () => { selected = 'second'; });
  assert.notEqual(auth.getSnapshot().navigationKey, first);
  assert.equal(selected, 'second');
  assert.equal(auth.back(), true);
  assert.equal(auth.getSnapshot().navigationKey, first);
  assert.equal(selected, 'first');
  assert.equal(auth.back(), true);
  assert.equal(auth.getSnapshot().navigationKey, home);
  assert.equal(auth.back(), false);
});

test('a deferred navigation loses its scope after logout and a new login', async () => {
  const { auth } = environment();
  await auth.start();
  await auth.login(credentials);
  auth.open('settings');
  let confirm;
  let prepared = false;
  const unbind = auth.bindNavigationGuard((continueNavigation) => {
    confirm = continueNavigation;
    return false;
  });
  auth.openContext('change-password', () => { prepared = true; });
  assert.equal(auth.getSnapshot().route, 'settings');
  assert.equal(prepared, false);
  await auth.logout();
  assert.equal(auth.back(), false);
  unbind();
  await auth.login(credentials);
  confirm();
  assert.equal(auth.getSnapshot().route, 'home');
  assert.equal(prepared, false);
  assert.equal(auth.navigationKeys().length, 1);
});

test('in-app links return to their origin and a tab switch resets to Home', async () => {
  const { auth } = environment();
  await auth.start();
  await auth.login(credentials);
  auth.open('settings');
  auth.openLink('drmayday://admin-rbac');
  assert.equal(auth.getSnapshot().route, 'settings');
  auth.open('change-password');
  assert.equal(auth.back(), true);
  assert.equal(auth.getSnapshot().route, 'settings');
  auth.open('change-password');
  auth.openRoot('settings');
  assert.equal(auth.back(), true);
  assert.equal(auth.getSnapshot().route, 'home');
});

test('refresh rotates once, persists the replacement and logs out with it', async () => {
  const response = (token, refresh_token) => {
    const reply = loginReply(token);
    reply.body.data.refresh_token = refresh_token;
    return reply;
  };
  const calls = [];
  const next = jwt({ iat: initialTime / 1000 + 3550, exp: initialTime / 1000 + 7150 });
  const h = environment({
    login: async () => response(jwt(), 'first'),
    refresh: async value => { calls.push(value); return response(next, 'second'); },
    logout: async (token, value) => { calls.push(value); return success(); },
  });
  await h.auth.start();
  await h.auth.login(credentials);
  h.clock.wall += 3550000;
  await Promise.all([h.auth.renewIfNeeded(), h.auth.renewIfNeeded()]);
  assert.deepEqual(calls, ['first']);
  assert.equal((await h.store.load()).refreshToken, 'second');
  assert.equal(h.auth.getSnapshot().account.expiresAt, initialTime + 7150000);
  await h.auth.logout();
  await settled();
  assert.deepEqual(calls, ['first', 'second']);
});

test('cold start refreshes an expired access token before opening private screens', async () => {
  const next = jwt({ iat: initialTime / 1000 + 3700, exp: initialTime / 1000 + 7300 });
  const h = environment({ refresh: async value => {
    assert.equal(value, 'first');
    const reply = loginReply(next);
    reply.body.data.refresh_token = 'second';
    return reply;
  } });
  await h.store.save({ token: jwt(), refreshToken: 'first', checkedAt: initialTime, roleId: 4 });
  h.clock.wall += 3700000;
  await h.auth.start();
  assert.equal(h.auth.getSnapshot().phase, 'private');
  assert.equal((await h.store.load()).token, next);
});
