import { createSession } from './coordinator';
import { decodeCredentials, DoctorWebOnlyError, Credentials } from './credentials';

function pair(index = 1) {
  return decodeCredentials({
    access_token: 'a' + index, refresh_token: 'r' + index, token_type: 'Bearer', expires_in: 10, refresh_expires_in: 100,
    user: { user_id: 1, person_id: 2, is_active: true, role_name: 'PATIENT' }
  }, Date.now());
}
function setup(data: unknown = pair()) {
  const vault = { read: jest.fn(async () => data), save: jest.fn(async () => { }), clear: jest.fn(async () => { }) };
  const rotate = jest.fn(async (_token: string) => pair(2));
  const s = createSession({ name: 'development', origin: 'https://example.test' }, vault, rotate);
  return { ...s, vault, rotate };
}
beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); jest.restoreAllMocks(); });
test('simultaneous 401s share rotation and retry GET once', async () => {
  const s = setup();
  await s.restore();
  const fetch = jest.spyOn(global, 'fetch').mockImplementation(async (_, options) => {
    const ok = (options?.headers as Record<string, string>).Authorization === 'Bearer a2';
    return { status: ok ? 200 : 401, json: async () => ({ message: '', code: ok ? '1000' : '1002', data: {} }) } as Response;
  });
  await Promise.all((['A08', 'A12'] as const).map(id => s.client.get(id, {}, v => v).promise));
  expect(fetch).toHaveBeenCalledTimes(4);
  expect(s.rotate).toHaveBeenCalledTimes(1);
  expect(s.vault.save).toHaveBeenCalledWith(pair(2));
  expect(s.port.current()?.tokenVersion).toBe(2);
});
test.each(['success', 'expired', 'owner'])('A53 and GET share rotation without replaying POST on %s', async outcome => {
  const first = pair();
  first.user.role_name = 'PATIENT';
  const s = setup(first);
  await s.restore();
  const next = pair(2);
  next.user.role_name = 'PATIENT';
  if (outcome === 'owner') next.user.person_id++;
  if (outcome === 'expired') s.rotate.mockRejectedValue(Error());
  else s.rotate.mockResolvedValue(next);
  const fetch = jest.spyOn(global, 'fetch').mockImplementation(async (_, options) => {
    const ok = (options?.headers as Record<string, string>).Authorization === 'Bearer a2';
    return { status: ok ? 200 : 401, json: async () => ({ message: '', code: ok ? '1000' : '1002', data: {} }) } as Response;
  });
  const path = { session_id: 'a3456789-1234-4234-8234-123456789abc' };
  const write = s.client.write('A53', { path }, v => v);
  const read = s.client.get('A12', {}, v => v);
  const success = outcome === 'success';
  await Promise.all([
    expect(write).rejects.toThrow(success ? 'api' : 'session'),
    success ? expect(read.promise).resolves.toEqual({}) : expect(read.promise).rejects.toThrow('session'),
  ]);
  expect(s.rotate).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1);
  expect(s.snapshot().phase).toBe(success ? 'active' : 'expired');
});

test.each(['network', '1008', 'owner', 'reuse', 'disk'])('fails closed on %s', async reason => {
  const s = setup(); await s.restore();
  if (reason === 'owner') { const next = pair(2); next.user.person_id++; s.rotate.mockResolvedValue(next); }
  else if (reason === 'reuse') s.rotate.mockResolvedValue(pair());
  else if (reason === 'disk') s.vault.save.mockRejectedValue(Error());
  else s.rotate.mockRejectedValue(Error(reason));
  await expect(s.port.refresh(0, 1)).rejects.toThrow();
  expect(s.port.current()).toBeUndefined();
  expect(s.vault.clear).toHaveBeenCalled();
  expect(s.rotate).toHaveBeenCalledTimes(1);
});
test('late rotation cannot replace a new login', async () => {
  const s = setup(); await s.restore();
  let finish!: (v: Credentials) => void;
  s.rotate.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  const task = s.port.refresh(0, 1);
  await jest.advanceTimersByTimeAsync(0);
  await s.reset();
  await s.start(pair(3), 1);
  finish(pair(2));
  await expect(task).rejects.toThrow();
  expect(s.port.current()?.token).toBe('a3');
  expect(s.vault.save).toHaveBeenCalledTimes(1);
});
test('resume after refresh expiry clears without sending', async () => {
  const s = setup(); await s.restore(); s.focus(false);
  jest.advanceTimersByTime(101000); s.focus(true);
  expect(s.snapshot().phase).toBe('expired'); expect(s.rotate).not.toHaveBeenCalled();
});
test('timer locks until renewed', async () => {
  const s = setup(); await s.restore();
  jest.advanceTimersByTime(10000); expect(s.port.current()).toBeUndefined();
  await s.port.pending?.(); expect(s.port.current()?.token).toBe('a2');
});
test.each([{}, null, { started: 1, user: {} }])('invalid schema blocks read', async data => {
  const s = setup(data); await s.restore(); expect(s.snapshot().phase).toBe('storage');
});
test('failed delete stays locked and attempts cleanup', async () => {
  const s = setup(); await s.restore(); s.vault.clear.mockRejectedValue(Error()); await s.reset();
  expect(s.snapshot().phase).toBe('storage'); expect(s.vault.clear).toHaveBeenCalledTimes(2);
});
test('normalizes the Java patient alias', () => {
  const c = pair();
  expect(decodeCredentials({ ...c, user: { ...c.user, role_name: 'benh_nhan' } }, Date.now()).user.role_name).toBe('PATIENT');
});
test.each([{ role_name: 'admin' }, { role_name: 'BENH_NHAN' }, { is_active: false }, { person_id: 0 }])('rejects unverified identity', fields => {
  const c = pair(); expect(() => decodeCredentials({ ...c, user: { ...c.user, ...fields } }, Date.now())).toThrow();
});

test('rejects doctor role on mobile with DoctorWebOnlyError', () => {
  const c = pair();
  expect(() => decodeCredentials({ ...c, user: { ...c.user, role_name: 'DOCTOR' } }, Date.now())).toThrow(DoctorWebOnlyError);
  expect(() => decodeCredentials({ ...c, user: { ...c.user, role_name: 'bac_si' } }, Date.now())).toThrow(DoctorWebOnlyError);
});

test('session reset invalidates prior snapshots and opens a fresh cache', async () => {
  const s = setup();
  await s.restore();
  jest.spyOn(global, 'fetch').mockImplementation(async () => ({ status: 200, json: async () => ({ message: '', code: '1000', data: {} }) } as Response));
  const read = () => s.client.get('A12', {}, v => v);
  await read().promise;
  const previous = read();
  await previous.promise;
  expect(previous.snapshot()).toEqual({});
  await s.reset();
  await s.start(pair(2), s.snapshot().generation);
  expect(s.snapshot()).toMatchObject({ generation: 2, role: 'PATIENT' });
  expect(previous.snapshot).toThrow('session');
  const fresh = read();
  expect(fresh.snapshot()).toBeUndefined();
  await fresh.promise;
});

test('cold restore defers expired access in background until resume', async () => {
  const s = setup();
  s.focus(false);
  jest.advanceTimersByTime(11000);
  await s.restore();
  expect(s.snapshot().phase).toBe('refreshing');
  expect(s.rotate).not.toHaveBeenCalled();
  s.focus(true);
  await s.port.pending?.();
  expect(s.port.current()?.token).toBe('a2');
});
test('rejects backwards clock', async () => {
  const s = setup(); await s.restore();
  jest.setSystemTime(Date.now() - 5000);
  expect(s.port.current()).toBeUndefined();
  expect(s.snapshot().phase).toBe('expired');
});

test.each([true, false])('logout immediately removes owner and never queues remote revoke, online=%s', async online => {
  const s = setup();
  await s.restore();
  const revoke = jest.fn(async () => { if (!online) throw Error(); return true; });
  const task = s.logout(revoke);
  expect(s.port.current()).toBeUndefined();
  expect(s.snapshot().phase).toBe('guest');
  expect(await task).toBe(online);
  expect(s.vault.clear).toHaveBeenCalledTimes(1);
  s.focus(false); s.focus(true);
  await s.logout(revoke);
  expect(revoke).toHaveBeenCalledTimes(1);
});
test('delayed login cannot survive cancellation', async () => {
  const s = setup();
  await s.restore();
  await s.reset();
  const g = s.snapshot().generation;
  await s.reset();
  await expect(s.start(pair(), g)).rejects.toThrow('session');
  expect(s.vault.save).not.toHaveBeenCalled();
});

test('single-device replacement 401/1002 clears session immediately without rotating or retrying', async () => {
  const s = setup();
  await s.restore();
  const fetch = jest.spyOn(global, 'fetch').mockResolvedValue({
    status: 401,
    json: async () => ({
      code: '1002',
      message: 'Phiên đăng nhập đã hết hiệu lực do tài khoản được đăng nhập trên thiết bị khác hoặc mật khẩu đã thay đổi',
      data: {},
    }),
  } as Response);
  await expect(s.client.get('A12', {}, v => v).promise).rejects.toThrow('session');
  expect(s.rotate).not.toHaveBeenCalled();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(s.vault.clear).toHaveBeenCalled();
  expect(s.snapshot()).toMatchObject({ phase: 'expired', expiredReason: 'replaced' });
});
