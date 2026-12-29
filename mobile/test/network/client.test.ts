import { createClient } from '@/core/http/client';
import { raw, resource } from '@/core/http/raw';
import { pages } from '@/core/query/pages';

const env = { name: 'development', origin: 'http://example.test' };
const identity = (value: unknown) => value;
const initial = { userId: '1', personId: '2', role: 'N', token: 'test', generation: 1, tokenVersion: 1 };
const response = (status = 200, code = '1000', data = {}) =>
  ({ status, json: async () => ({ code, message: 'test', data }) }) as Response;

function setup() {
  let session = initial;
  const refresh = jest.fn(async () => { session = { ...session, tokenVersion: 2 }; });
  const client = createClient(env, { current: () => session, refresh });
  const fetch = jest.spyOn(global, 'fetch').mockResolvedValue(response());
  return { client, fetch, refresh, switchUser: () => { session = { ...initial, personId: '3' }; } };
}

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('shares a GET until the last observer leaves and serves subsequent reads from cache', async () => {
  jest.useFakeTimers();
  const { client, fetch } = setup();
  const a = client.get('A12', {}, identity);
  const b = client.get('A12', {}, identity);
  a.release();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0][1]?.signal?.aborted).toBe(false);
  await expect(Promise.all([a.promise, b.promise])).resolves.toEqual([{}, {}]);
  b.release();

  // Cache survives beyond 5 minutes within the same session and does not trigger another fetch
  jest.advanceTimersByTime(600000);
  expect(client.hasCached('A12', {})).toBe(true);
  const c = client.get('A12', {}, identity);
  expect(c.cached).toBe(true);
  expect(c.snapshot()).toEqual({});
  await expect(c.promise).resolves.toEqual({});
  expect(fetch).toHaveBeenCalledTimes(1);
  c.release();

  // Explicit invalidation forces a fresh fetch
  client.invalidate('A12', {});
  expect(client.hasCached('A12', {})).toBe(false);
  const d = client.get('A12', {}, identity);
  expect(d.cached).toBe(false);
  await d.promise;
  expect(fetch).toHaveBeenCalledTimes(2);
  d.release();
  client.clear();
});

test('targeted invalidation preserves other cached resources of the same operation', async () => {
  const { client, fetch } = setup();
  fetch.mockResolvedValueOnce(response(200, '1000', { id: 10 }));
  fetch.mockResolvedValueOnce(response(200, '1000', { id: 11 }));
  const r10 = client.get('A69', { path: { id: '10' } }, identity);
  const r11 = client.get('A69', { path: { id: '11' } }, identity);
  await Promise.all([r10.promise, r11.promise]);
  r10.release();
  r11.release();

  client.invalidate('A69', { path: { id: '10' } });
  expect(client.hasCached('A69', { path: { id: '10' } })).toBe(false);
  expect(client.hasCached('A69', { path: { id: '11' } })).toBe(true);
  client.clear();
});

test('invalidation revokes an existing snapshot even after refilling the same key', async () => {
  const { client, fetch } = setup();
  const read = () => client.get('A12', {}, identity);
  await read().promise;
  const old = read();
  expect(old.snapshot()).toEqual({});
  await old.promise;
  client.invalidate('A12');
  expect(old.snapshot()).toBeUndefined();
  fetch.mockResolvedValue(response(200, '1000', { revision: 2 }));
  const fresh = read();
  await fresh.promise;
  expect(fresh.snapshot()).toEqual({ revision: 2 });
  expect(old.snapshot()).toBeUndefined();
  client.clear();
});

test('owner change rejects a late response', async () => {
  const { client, switchUser } = setup();
  const request = client.get('A12', {}, identity);
  switchUser();
  await expect(request.promise).rejects.toThrow('session');
  client.clear();
});

test('abort on final release and ignore stale response after logout', async () => {
  const { client, fetch } = setup();
  const a = client.get('A12', {}, identity);
  a.release();
  expect(fetch.mock.calls[0][1]?.signal?.aborted).toBe(true);
  await expect(a.promise).rejects.toThrow('aborted');
  const b = client.get('A12', {}, identity);
  client.clear();
  await expect(b.promise).rejects.toThrow('session');
});

test('lost PUT response is never replayed', async () => {
  const { client, fetch } = setup();
  fetch.mockRejectedValueOnce(new Error('offline'));
  await expect(client.write('A13', { body: {} }, identity)).rejects.toThrow('network');
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch.mock.calls[0][1]).toMatchObject({ method: 'PUT', headers: { 'Content-Type': 'application/json' } });
});

test('only authenticated GET retries 401/1002 once', async () => {
  const { client, fetch, refresh } = setup();
  fetch.mockResolvedValue(response(401, '1002'));
  await expect(client.get('A12', {}, identity).promise).rejects.toThrow('api');
  await expect(client.get('A54', {}, identity).promise).rejects.toThrow('api');
  await expect(client.write('A13', { body: {} }, identity)).rejects.toThrow('api');
  expect(fetch).toHaveBeenCalledTimes(4);
  expect(refresh).toHaveBeenCalledTimes(2);
  expect(fetch.mock.calls[2][1]?.headers).toEqual({ Accept: 'application/json' });
  client.clear();
});

test('normalizes validation errors without exposing server message', async () => {
  const { fetch } = setup();
  const fields = [{ field: 'x', reason: 'required' }];
  fetch.mockResolvedValue(response(400, '1001', { field_errors: fields, trace_id: 'id' }));
  await expect(raw(env, 'A54', {}, identity)).rejects.toMatchObject({
    message: 'api', status: 400, code: '1001', fieldErrors: fields, traceId: 'id',
  });
});

test('timeout settles even if native fetch ignores abort', async () => {
  jest.useFakeTimers();
  const { fetch } = setup();
  fetch.mockImplementation(() => new Promise(() => { }));
  const promise = raw(env, 'A54', {}, identity);
  jest.advanceTimersByTime(15000);
  await expect(promise).rejects.toThrow('timeout');
  expect(fetch.mock.calls[0][1]?.signal?.aborted).toBe(true);
});

test('only allowlisted resources and encoded normalized filters', () => {
  expect(resource('A71', { query: { status: false, record_type: ' ', patient_id: 0 } }))
    .toBe('/api/v1/medical-records?patient_id=0&status=false');
  expect(resource('A129', { query: { treatment_group: 'a&b' } })).toContain('a%26b');
  expect(() => resource('A71', { query: { page_size: 10 } })).toThrow();
  expect(() => resource('A65', { path: { exam_id: '../' } })).toThrow();
  expect(() => resource('A102', {})).toThrow();
});

test('multipart leaves boundary to native fetch and signed URLs never get a token', async () => {
  const { fetch } = setup();
  fetch.mockResolvedValueOnce(response(201));
  await raw(env, 'A99', { token: 'test', body: new FormData() }, identity);
  expect(fetch.mock.calls[0][1]?.headers).not.toHaveProperty('Content-Type');
  const signed = { storageOrigin: env.origin, url: env.origin + '/file?signature=test&expires=1' };
  fetch.mockResolvedValue({ status: 200, blob: async () => new Blob(['test']) } as Response);
  await raw(env, 'A102', { signed, token: 'test' }, identity);
  expect(fetch.mock.calls[1][1]?.headers).not.toHaveProperty('Authorization');
  await expect(raw(env, 'A102', { signed: { ...signed, storageOrigin: 'https://other.test' } }, identity))
    .rejects.toThrow('configuration');
});

test('A71 preserves earlier items on failure, deduplicates and stops', async () => {
  const list = pages<number>('A71', n => n);
  await list.next(async query => {
    expect(query).toEqual({ page: 1 });
    return { items: [1], number: 0, totalPages: 2 };
  });
  await expect(list.next(async () => { throw new Error(); })).rejects.toThrow();
  expect(list.values()).toEqual([1]);
  await list.next(async () => ({ items: [1, 2], number: 1, totalPages: 2 }));
  expect(list.values()).toEqual([1, 2]);
  expect(list.hasMore()).toBe(false);
});

test('A95 drops pages after filter reset and stops on a short page', async () => {
  const list = pages<number>('A95', n => n);
  const load = jest.fn(async () => ({ items: [1] }));
  const pending = list.next(load);
  const duplicate = list.next(load);
  expect(load).toHaveBeenCalledTimes(1);
  expect(load).toHaveBeenCalledWith({ page: 1, page_size: 20 });
  list.reset();
  await Promise.all([pending, duplicate]);
  await list.next(async () => ({ items: [2] }));
  expect(list.values()).toEqual([2]);
  expect(list.hasMore()).toBe(false);
});
