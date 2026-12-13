import assert from 'node:assert/strict';
import test from 'node:test';
import { MockDataSource, mockAccounts, mockPassword } from '../src/auth/mock.ts';
import { AuthRepository } from '../src/auth/repository.ts';
import { AuthSession } from '../src/auth/session.ts';
import { MockRecoverySource } from '../src/recovery/mock.ts';
import { RemoteRecoverySource } from '../src/recovery/remote.ts';
import { RecoveryRepository } from '../src/recovery/repository.ts';
import { RecoveryFlow } from '../src/recovery/state.ts';

const phone = mockAccounts[0].phone;
const secret = 'fixture-updated';
const nextPassword = { new_password: secret, confirm_password: secret };
const signal = new AbortController().signal;
const ok = { status: 200, body: { code: '1000', message: 'Thành công' } };

function makeAuth(source, lifecycle = []) {
  let stored;
  const repository = new AuthRepository(source);
  const auth = new AuthSession(repository, {
    load: async () => stored,
    save: async (value) => { stored = value; },
    clear: async () => { stored = undefined; lifecycle.push('clear'); },
  }, undefined, {
    supports: () => true,
    createKey: async () => 'profile-key',
    activate: () => {},
    setOnline: () => {},
    open: () => {},
    stop: () => lifecycle.push('profile'),
    refresh: async () => {},
  });
  return { auth, repository, stored: () => stored };
}

test('remote sends the approved paths, OTP string and JWT only on change', async () => {
  const sent = [];
  const source = new RemoteRecoverySource('https://example.invalid', async (url, request) => {
    sent.push({ url, ...request });
    const data = url.endsWith('/reset-password') ? {} : undefined;
    return { status: 200, json: async () => ({ ...ok.body, data }) };
  });
  const repository = new RecoveryRepository(source, true);
  await repository.forgot({ phone }, signal);
  await repository.reset({ phone, reset_token: '012345', ...nextPassword }, signal);
  await repository.change({ current_password: mockPassword, ...nextPassword }, 'qa-token', signal);
  assert.equal(repository.signupAvailable, true);
  assert.deepEqual(sent.map(({ url, method }) => [new URL(url).pathname, method]), [
    ['/api/v1/auth/forgot-password', 'POST'],
    ['/api/v1/auth/reset-password', 'POST'],
    ['/api/v1/auth/change-password', 'PUT'],
  ]);
  assert.deepEqual(sent.map(({ headers }) => headers.Authorization), [undefined, undefined, 'Bearer qa-token']);
  assert.deepEqual(Object.keys(JSON.parse(sent[0].body)), ['phone_number']);
  assert.equal(JSON.parse(sent[1].body).reset_token === '012345', true);
  assert.deepEqual(Object.keys(JSON.parse(sent[2].body)), ['current_password', 'new_password', 'confirm_password']);
  assert.equal(sent.length, 3);
});

test('signup validates fields and handles offline, duplicate, and unconfirmed writes', async () => {
  const { auth } = makeAuth(new MockDataSource());
  let calls = 0;
  const source = {
    signup: async (input) => {
      assert.equal(input.phone, '0900000088');
      assert.deepEqual(Object.keys(input), ['full_name', 'phone', 'password']);
      if (++calls === 1) return { status: 409, body: { code: '3006' } };
      throw new Error('Synthetic lost response');
    },
  };
  const flow = new RecoveryFlow(auth, new RecoveryRepository(source, true));
  await auth.start();
  flow.open('signup');
  const fields = { name: 'Synthetic Patient', phone: '+84900000088', password: secret, year: '' };
  await flow.signup({ ...fields, name: '', password: 'đ'.repeat(37), year: '9999' });
  assert.deepEqual(Object.keys(flow.getSnapshot().errors), ['name', 'password', 'year']);
  auth.setOnline(false);
  await flow.signup(fields);
  assert.equal(calls, 0);
  auth.setOnline(true);
  await flow.signup(fields);
  assert.ok(flow.getSnapshot().errors.phone);
  await flow.signup(fields);
  assert.equal(flow.getSnapshot().unconfirmed, true);
  await flow.signup(fields);
  assert.equal(calls, 2);
  flow.back();
  assert.equal(flow.getSnapshot().notice, 'signupUnconfirmed');
  assert.equal(auth.getSnapshot().phase, 'public');
});

test('mock OTP expires, resend replaces it, and reset revokes old tokens for the account', async () => {
  let time = Date.now();
  const clock = () => time;
  const source = new MockDataSource('happy', clock);
  const login = new AuthRepository(source);
  const mock = new MockRecoverySource(source, 'happy', clock);
  const repository = new RecoveryRepository(mock);
  const first = await login.login({ phone, password: mockPassword }, signal);
  const second = await login.login({ phone, password: mockPassword }, signal);
  await repository.forgot({ phone }, signal);
  const oldCode = mock.qaCode(phone);
  assert.equal(oldCode === '012345', true);
  const reset = (reset_token) => repository.reset({ phone, reset_token, ...nextPassword }, signal);
  time += 5 * 60 * 1000;
  await assert.rejects(reset(oldCode), { issue: 'otp' });
  await repository.forgot({ phone }, signal);
  await assert.rejects(reset(oldCode), { issue: 'otp' });
  const code = mock.qaCode(phone);
  await reset(code);
  await assert.rejects(reset(code), { issue: 'otp' });
  for (const { token } of [first, second]) await assert.rejects(login.profile(token, signal), { status: 401 });
  await assert.rejects(login.login({ phone, password: mockPassword }, signal), { status: 401, code: '3008' });
  assert.equal((await login.login({ phone, password: secret }, signal)).user.accountId, mockAccounts[0].id);
});

test('QA signup requires opt-in and creates a patient who can sign in through F01', async () => {
  const source = new MockDataSource();
  const mock = new MockRecoverySource(source);
  const data = { full_name: 'QA Patient', phone: '0900000088', password: secret, year_of_birth: 1998, gender: 'other' };
  await assert.rejects(new RecoveryRepository(mock).signup(data, signal), { issue: 'forbidden' });
  const repository = new RecoveryRepository(mock, true);
  const receipt = await repository.signup(data, signal);
  assert.equal(receipt.role_id, 4);
  assert.equal(receipt.gender, data.gender);
  await assert.rejects(repository.signup(data, signal), { issue: 'duplicate' });
  const signedIn = await new AuthRepository(source).login({ phone: data.phone, password: secret }, signal);
  assert.equal(signedIn.user.accountId, receipt.user_id);
});

test('signed change keeps the session for wrong credentials and uses existing cleanup for every seeded role', async () => {
  await Promise.all(mockAccounts.slice(0, 4).map(async ({ phone, role }) => {
    const source = new MockDataSource();
    const events = [];
    const { auth, stored, repository } = makeAuth(source, events);
    const flow = new RecoveryFlow(auth, new RecoveryRepository(new MockRecoverySource(source)));
    await auth.start();
    flow.open('change');
    assert.equal(flow.getSnapshot().screen, undefined);
    await auth.login({ phone, password: mockPassword });
    assert.equal(auth.getSnapshot().account.role, role);
    const token = stored().token;
    flow.open('change');
    await flow.change({ current_password: 'incorrect', ...nextPassword });
    assert.ok(flow.getSnapshot().errors.current);
    assert.equal(auth.getSnapshot().phase, 'private');
    await flow.change({ current_password: mockPassword, ...nextPassword });
    assert.equal(auth.getSnapshot().phase, 'public');
    assert.equal(flow.getSnapshot().notice, 'change');
    assert.equal(flow.getSnapshot().screen, undefined);
    assert.equal(stored(), undefined);
    assert.deepEqual(events, ['profile', 'clear']);
    await assert.rejects(repository.profile(token, signal), { status: 401 });
    await auth.login({ phone, password: secret });
    assert.equal(auth.getSnapshot().phase, 'private');
  }));
});

test('public validation, offline and pending guards avoid extra requests', async () => {
  const { auth } = makeAuth(new MockDataSource());
  let finish;
  let forgotCount = 0;
  let resetCount = 0;
  const flow = new RecoveryFlow(auth, new RecoveryRepository({
    forgot: () => {
      forgotCount++;
      return new Promise((resolve) => { finish = resolve; });
    },
    reset: async () => { resetCount++; return { ...ok, body: { ...ok.body, data: {} } }; },
  }));
  await auth.start();
  flow.open('forgot');
  auth.setOnline(false);
  await flow.forgot(phone);
  assert.equal(forgotCount, 0);
  auth.setOnline(true);
  const request = flow.forgot(phone);
  await flow.forgot(phone);
  assert.equal(forgotCount, 1);
  finish(ok);
  await request;
  assert.equal(flow.getSnapshot().screen, 'reset');
  await flow.reset({ reset_token: '12345', ...nextPassword, confirm_password: 'mismatch' });
  assert.ok(flow.getSnapshot().errors.otp);
  assert.ok(flow.getSnapshot().errors.confirm);
  assert.equal(resetCount, 0);
  await flow.reset({ reset_token: '012345', ...nextPassword });
  assert.equal(flow.getSnapshot().notice, 'reset');
});

test('late change after sign-out cannot close the next generation', async () => {
  const { auth } = makeAuth(new MockDataSource());
  let finish;
  const flow = new RecoveryFlow(auth, new RecoveryRepository({
    change: () => new Promise((resolve) => { finish = resolve; }),
  }));
  await auth.start();
  await auth.login({ phone, password: mockPassword });
  flow.open('change');
  const pending = flow.change({ current_password: mockPassword, ...nextPassword });
  await auth.logout();
  await auth.login({ phone: mockAccounts[1].phone, password: mockPassword });
  finish(ok);
  await pending;
  assert.equal(auth.getSnapshot().account.accountId, String(mockAccounts[1].id));
  assert.deepEqual(flow.getSnapshot(), {});
});

test('an unconfirmed mock change is applied once and returns to Login for verification', async () => {
  const source = new MockDataSource();
  const { auth } = makeAuth(source);
  const flow = new RecoveryFlow(auth, new RecoveryRepository(new MockRecoverySource(source, 'offline-after')));
  await auth.start();
  await auth.login({ phone, password: mockPassword });
  flow.open('change');
  await flow.change({ current_password: mockPassword, ...nextPassword });
  assert.equal(flow.getSnapshot().unconfirmed, true);
  await flow.back();
  assert.equal(auth.getSnapshot().phase, 'public');
  await auth.login({ phone, password: secret });
  assert.equal(auth.getSnapshot().phase, 'private');
});

test('malformed responses are unconfirmed and server rejections retain their error classification', async () => {
  const replies = [
    { status: 200, body: { ...ok.body, data: [] } },
    { status: 429, body: {} },
    { status: 403, body: { code: '3106' } },
    { status: 404, body: { code: '3007' } },
    { status: 500, body: { code: '9999' } },
  ];
  const repository = new RecoveryRepository({ forgot: async () => replies.shift() });
  for (const [issue, unconfirmed] of [
    ['data', true], ['rateLimited', false], ['forbidden', false], ['accountMissing', false], ['server', false],
  ]) {
    await assert.rejects(repository.forgot({ phone }, signal), { issue, unconfirmed });
  }
});

test('late reset cannot change the UI after F01 sign-in', async () => {
  const { auth } = makeAuth(new MockDataSource());
  let finish;
  let requestSignal;
  const flow = new RecoveryFlow(auth, new RecoveryRepository({
    forgot: async () => ok,
    reset: (_input, signal) => {
      requestSignal = signal;
      return new Promise((resolve) => { finish = resolve; });
    },
  }));
  await auth.start();
  flow.open('forgot');
  await flow.forgot(phone);
  const pending = flow.reset({ reset_token: '012345', ...nextPassword });
  await auth.login({ phone: mockAccounts[1].phone, password: mockPassword });
  assert.equal(requestSignal.aborted, true);
  finish({ ...ok, body: { ...ok.body, data: {} } });
  await pending;
  assert.equal(auth.getSnapshot().account.accountId, String(mockAccounts[1].id));
  assert.deepEqual(flow.getSnapshot(), {});
});

test('patient registration uses the official wire fields and boolean active flag', async () => {
  const source = new RemoteRecoverySource('https://example.invalid', async (url, req) => {
    assert.equal(new URL(url).pathname, '/api/v1/auth/register');
    assert.equal(req.method, 'POST');
    assert.deepEqual(JSON.parse(req.body), { username: 'demo', full_name: 'Demo', phone_number: phone,
      password: secret, confirm_password: secret, gender: 'Nu' });
    return { status: 201, json: async () => ({ ...ok.body, data: {
      user_id: 1, person_id: 2, username: 'demo', full_name: 'Demo', phone_number: phone,
      is_active: true, role_name: 'benh_nhan', created_at: '2026-01-01T00:00:00Z',
    } }) };
  });
  const result = await new RecoveryRepository(source, true).signup({
    username: 'demo', full_name: 'Demo', phone, password: secret, confirm_password: secret, gender: 'female',
  }, signal);
  assert.equal(result.person_id, 2);
});

test('forgot-password and reset-password normalize +84 phone numbers to 0-prefixed 10 digits', async () => {
  const bodies = [];
  const source = new RemoteRecoverySource('https://example.invalid', async (url, request) => {
    bodies.push({ path: new URL(url).pathname, body: JSON.parse(request.body) });
    const data = url.endsWith('/reset-password') ? {} : undefined;
    return { status: 200, json: async () => ({ ...ok.body, data }) };
  });
  const repository = new RecoveryRepository(source);
  const intlPhone = '+84' + phone.slice(1);
  await repository.forgot({ phone: intlPhone }, signal);
  await repository.reset({ phone: intlPhone, reset_token: '012345', ...nextPassword }, signal);
  assert.deepEqual(bodies.map((entry) => [entry.path, entry.body.phone_number]), [
    ['/api/v1/auth/forgot-password', phone],
    ['/api/v1/auth/reset-password', phone],
  ]);
});
