import assert from 'node:assert/strict';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { AuthSession } from '../src/auth/session.ts';
import { SecureSessionStore } from '../src/auth/sessionStore.ts';
import { AuthRepository } from '../src/auth/repository.ts';
import { MockDataSource, mockAccounts, mockPassword } from '../src/auth/mock.ts';
import { AuthError } from '../src/auth/issues.ts';
import { NotificationCache } from '../src/notifications/cache.ts';
import { notificationsEnabled, retention } from '../src/notifications/contracts.ts';
import { matchesPush, resolveDestination, verifiedTarget } from '../src/notifications/destination.ts';
import { demoPush, MockNotificationSource } from '../src/notifications/mock.ts';
import { NotificationRepository } from '../src/notifications/repository.ts';
import { NotificationFeature } from '../src/notifications/state.ts';

const patient = { accountId: '41', role: 'benh_nhan', installation: 'device-a', device: 'ios' };
const doctor = { accountId: '42', role: 'bac_si', installation: 'device-b', device: 'android' };
const key = '14'.repeat(32);
const profileKey = '64'.repeat(32);
const time = 1_800_000_000_000;
const signal = () => new AbortController().signal;

function encryptedStorage() {
  let sealed;
  return {
    raw: () => sealed,
    async load(secret, aad) {
      if (!sealed) return null;
      const [nonce, tag, data] = sealed;
      const decipher = createDecipheriv('aes-256-gcm', Buffer.from(secret, 'hex'), nonce);
      decipher.setAAD(Buffer.from(aad));
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(data), decipher.final()]).toString();
    },
    async save(secret, aad, value) {
      const nonce = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', Buffer.from(secret, 'hex'), nonce);
      cipher.setAAD(Buffer.from(aad));
      const data = Buffer.concat([cipher.update(value), cipher.final()]);
      sealed = [nonce, cipher.getAuthTag(), data];
    },
    async clear() { sealed = undefined; },
  };
}

function harness(scenario = 'happy', { source = new MockNotificationSource(scenario, 0), storage = encryptedStorage() } = {}) {
  const requests = [];
  const original = source.request.bind(source);
  source.request = (scope, request, abort) => {
    requests.push(request.op);
    return original(scope, request, abort);
  };
  const repository = new NotificationRepository(source);
  const cache = new NotificationCache(storage);
  const feature = new NotificationFeature(repository, cache, async () => patient.installation, patient.device);
  const clock = { now: time };
  const access = (owner) => ({ owner, now: () => clock.now, invalidate: () => feature.stop() });
  return { source, requests, repository, storage, cache, feature, clock, access,
    start: (online = true) => feature.activate(access(patient), key, online) };
}

function until(feature, predicate) {
  if (predicate(feature.getSnapshot())) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const unsubscribe = feature.subscribe(() => {
      if (!predicate(feature.getSnapshot())) return;
      clearTimeout(timer);
      unsubscribe();
      resolve();
    });
    const timer = setTimeout(() => {
      unsubscribe();
      reject(new Error('Notification state did not settle'));
    }, 1000);
  });
}

test('F21 is available remotely and requires explicit QA opt-in in mock mode', () => {
  assert.equal(notificationsEnabled('mock', '1'), true);
  assert.equal(notificationsEnabled('remote'), true);
  for (const args of [['mock'], ['mock', '0']]) {
    assert.equal(notificationsEnabled(...args), false);
  }
});

test('inbox pages terminate on empty data, read is idempotent and deleting shifts offsets', async () => {
  const { feature, start } = harness();
  await start();
  const snapshot = () => feature.getSnapshot();
  assert.deepEqual(snapshot().inbox.rows.map((row) => row.id), ['1']);
  await feature.more();
  await feature.more();
  assert.deepEqual(snapshot().inbox.rows.map((row) => row.id), ['1', '2']);
  assert.equal(snapshot().inbox.done, true);
  await feature.openNotice('1');
  await feature.openNotice('1');
  assert.equal(snapshot().inbox.rows[0].is_read, true);
  assert.equal(snapshot().destination, 'lab-result');
  await feature.delete('1');
  await feature.more();
  assert.deepEqual(snapshot().inbox.rows.map((row) => row.id), ['2']);
  assert.equal(snapshot().opened, undefined);
  await feature.delete('2');
  await feature.more();
  assert.deepEqual(snapshot().inbox.rows, []);
  assert.equal(snapshot().inbox.done, true);
});

test('seven operations keep wire fields and enforce owner/installation on reads and mutations', async () => {
  const { repository, requests } = harness();
  const secondDevice = { ...patient, installation: 'device-b' };
  await assert.rejects(repository.register(patient, '', 'ios', signal()), { status: 400, code: '9101' });
  await assert.rejects(repository.register(patient, 'fixture', 'android', signal()), { status: 400 });
  assert.deepEqual(requests, []);
  const a = await repository.register(patient, 'fixture-a', 'ios', signal());
  const b = await repository.register(secondDevice, 'fixture-b', 'ios', signal());
  assert.notEqual(a.id, b.id);
  assert.deepEqual(await repository.register(patient, 'fixture-rotated', 'ios', signal()), a);
  await assert.rejects(repository.remove(secondDevice, a.id, signal()), { status: 403 });
  await assert.rejects(repository.read(doctor, '1', signal()), { status: 403 });
  await assert.rejects(repository.delete(patient, '3', signal()), { status: 403 });
  await assert.rejects(repository.read(patient, 'missing', signal()), { status: 404, code: '9102' });
  await assert.rejects(repository.list({ ...patient, role: 'unknown' }, 1, signal()), { status: 403 });
  assert.deepEqual(await repository.list({ ...patient, accountId: '45' }, 1, signal()), []);
  const value = { push_enabled: false, sound_enabled: true };
  assert.deepEqual(await repository.savePreferences(patient, value, signal()), value);
  assert.deepEqual(await repository.getPreferences(secondDevice, signal()), value);
  assert.notDeepEqual(await repository.getPreferences(doctor, signal()), value);
  repository.endSession(patient);
  assert.equal(await repository.inspectBinding(patient, signal()), undefined);
  assert.equal((await repository.inspectBinding(secondDevice, signal())).id, b.id);
  await repository.remove(secondDevice, b.id, signal());
  assert.equal(await repository.inspectBinding(secondDevice, signal()), undefined);
});

test('mock drop after each mutation reconciles with reads and sends each mutation only once', async () => {
  const { feature, start, requests } = harness('offline-after');
  await start();
  await feature.setPermission('granted');
  const snapshot = () => feature.getSnapshot();
  assert.ok(snapshot().binding);
  await feature.openNotice('1');
  assert.equal(snapshot().inbox.rows[0].is_read, true);
  await feature.delete('1');
  assert.equal(snapshot().inbox.rows.some((row) => row.id === '1'), false);
  await feature.savePreferences({ push_enabled: true, sound_enabled: true });
  assert.equal(snapshot().preferences.sound_enabled, true);
  await feature.removeBinding();
  assert.equal(snapshot().binding, undefined);
  assert.equal(snapshot().uncertain, false);
  for (const op of ['register', 'read', 'delete', 'savePreferences', 'remove']) {
    assert.equal(requests.filter((value) => value === op).length, 1, op);
  }
});

test('drop before write confirms current server value and does not replay automatically', async () => {
  const { feature, start, requests } = harness('offline-before');
  await start();
  await feature.openNotice('1');
  assert.equal(feature.getSnapshot().issue, 'unconfirmed');
  assert.equal(feature.getSnapshot().inbox.rows[0].is_read, false);
  assert.equal(feature.getSnapshot().uncertain, false);
  assert.equal(requests.filter((op) => op === 'read').length, 1);
});

test('failed reconciliation blocks mutation until explicit GET succeeds', async () => {
  class Source extends MockNotificationSource {
    blockRead = false;
    writes = 0;
    async request(scope, request, signal) {
      if (request.op === 'list' && this.blockRead) throw new AuthError('offline');
      if (request.op === 'delete') {
        this.writes++;
        await super.request(scope, request, signal);
        this.blockRead = true;
        throw new AuthError('timeout');
      }
      return super.request(scope, request, signal);
    }
  }
  const source = new Source('happy', 0);
  const { feature, start } = harness('happy', { source });
  await start();
  await feature.delete('1');
  assert.equal(feature.getSnapshot().uncertain, true);
  await feature.delete('1');
  assert.equal(source.writes, 1);
  source.blockRead = false;
  await feature.refresh();
  assert.equal(feature.getSnapshot().uncertain, false);
  assert.equal(feature.getSnapshot().inbox.rows[0].id, '2');
  assert.equal(source.writes, 1);
});

test('denied permission still permits inbox, push merges during refresh, and a stale tap cannot reopen', async () => {
  const { feature, start, access } = harness();
  await start();
  await feature.setPermission('denied');
  await feature.receive(demoPush);
  assert.equal(feature.getSnapshot().banner, undefined);
  assert.ok(feature.getSnapshot().inbox.rows.length);
  await feature.setPermission('granted');
  await feature.receive({ ...demoPush, type: 'appointment' });
  assert.equal(feature.getSnapshot().banner, undefined);
  const loading = feature.refresh();
  await feature.receive(demoPush);
  await feature.receive(demoPush);
  await loading;
  await until(feature, (state) => state.banner && !state.pending);
  const delivered = feature.getSnapshot().banner;
  assert.equal(feature.getSnapshot().inbox.rows.filter((row) => row.id === '1').length, 1);
  await feature.openPush(delivered);
  assert.equal(feature.getSnapshot().opened.id, '1');
  assert.equal(feature.getSnapshot().inbox.rows[0].is_read, true);
  await feature.receive(demoPush);
  assert.equal(feature.getSnapshot().banner, undefined);
  feature.stop();
  await feature.activate(access(patient), key, true);
  await feature.setPermission('granted');
  await feature.receive(demoPush);
  await feature.openPush(delivered);
  assert.equal(feature.getSnapshot().opened, undefined);
});

test('temporary destination requires exact ID/type, owner and clinician assignment', async () => {
  const { repository } = harness();
  const [row] = await repository.list(patient, 1, signal());
  const target = { type: 'lab_result', referenceId: '82', patientAccountId: '41', assignedClinicianId: '42' };
  assert.equal(matchesPush(row, demoPush), true);
  assert.equal(matchesPush(row, { ...demoPush, reference_id: '99' }), false);
  assert.equal(verifiedTarget(patient, row, target), target);
  assert.equal(verifiedTarget(doctor, row, target), undefined);
  assert.equal(verifiedTarget(doctor, { ...row, user_id: '42' }, target), target);
  assert.equal(verifiedTarget({ ...doctor, role: 'dieu_duong' }, { ...row, user_id: '42' }, target), undefined);
  assert.equal(verifiedTarget(patient, row, { ...target, referenceId: '81' }), undefined);
  assert.equal(verifiedTarget(patient, row, { ...target, type: 'appointment' }), undefined);
  assert.equal(resolveDestination(patient, row), 'lab-result');
  const rxRow = { ...row, user_id: '42', type: 'prescription', reference_id: '83' };
  assert.equal(resolveDestination(doctor, rxRow), 'prescription');
  assert.equal(resolveDestination(patient, { ...rxRow, user_id: '41' }), 'prescription');
});

test('repo reports fixture HTTP and malformed schema independently', async () => {
  for (const [scenario, issue] of Object.entries({
    'bad-request': 'validation', unauthorized: 'expired', forbidden: 'forbidden',
    'not-found': 'missing', 'server-error': 'server', malformed: 'data',
  })) {
    const { repository } = harness(scenario);
    await assert.rejects(repository.list(patient, 1, signal()), { issue });
  }
  const corrupt = {
    request: async () => ({ status: 200, body: { code: '1000', message: 'OK', data: [{}] } }),
  };
  await assert.rejects(new NotificationRepository(corrupt).list(patient, 1, signal()), { issue: 'data' });
});

test('offline restores ciphertext only in the owner scope; expiry and clear remove access', async () => {
  const { feature, start, clock, cache, storage } = harness();
  await start();
  assert.ok(storage.raw());
  assert.equal(Buffer.concat(storage.raw()).includes(Buffer.from('Có cập nhật')), false);
  await assert.rejects(cache.load(key, { ...patient, role: 'bac_si' }, clock.now));
  await assert.rejects(cache.load(key, { ...patient, installation: 'device-b' }, clock.now));
  await assert.rejects(cache.load(profileKey, patient, clock.now));
  feature.stop();
  await start(false);
  assert.deepEqual(feature.getSnapshot().inbox.rows.map((row) => row.id), ['1']);
  clock.now += retention;
  feature.tick();
  assert.equal(feature.getSnapshot().inbox, undefined);
  await cache.clear();
  assert.equal(storage.raw(), undefined);
});

test('logout ignores late responses after the next owner signs in', async () => {
  let releaseResponse;
  let entered;
  const enteredRequest = new Promise((resolve) => { entered = resolve; });
  class Source extends MockNotificationSource {
    hold = false;
    async request(scope, request, signal) {
      if (this.hold && request.op === 'list') {
        this.hold = false;
        const reply = await super.request(scope, request, signal);
        return new Promise((resolve) => { releaseResponse = () => resolve(reply); entered(); });
      }
      return super.request(scope, request, signal);
    }
  }
  const source = new Source('happy', 0);
  const { feature, start, access, cache, storage } = harness('happy', { source });
  await start();
  source.hold = true;
  const stale = feature.refresh();
  await enteredRequest;
  feature.stop();
  await cache.clear();
  assert.equal(storage.raw(), undefined);
  await feature.activate(access(doctor), profileKey, true);
  releaseResponse();
  await stale;
  assert.deepEqual(feature.getSnapshot().inbox.rows.map((row) => row.id), ['3']);
});

test('logout clear follows a cache write already in flight and skips obsolete queued writes', async () => {
  const base = encryptedStorage();
  let release;
  let entered;
  const enteredWrite = new Promise((resolve) => { entered = resolve; });
  let writes = 0;
  const cache = new NotificationCache({
    ...base,
    async save(...args) {
      writes++;
      await new Promise((resolve) => { release = resolve; entered(); });
      await base.save(...args);
    },
  });
  let active = true;
  const inbox = { rows: [], nextPage: 1, fetchedAt: time, done: true };
  const writing = cache.save(key, patient, inbox, () => active);
  await enteredWrite;
  const queued = cache.save(key, patient, inbox, () => active);
  active = false;
  const clearing = cache.clear();
  release();
  await Promise.all([writing, queued, clearing]);
  assert.equal(writes, 1);
  assert.equal(base.raw(), undefined);
});

test('401 closes F21 access instead of leaving cached inbox visible', async () => {
  const { feature, start } = harness('unauthorized');
  await start();
  assert.equal(feature.getSnapshot().inbox, undefined);
  assert.equal(feature.getSnapshot().binding, undefined);
  await feature.refresh();
  assert.equal(feature.getSnapshot().pending, false);
});

test('legacy stored F01/F03 session gains a separate F21 key and offline logout clears both keys', async () => {
  const { feature, storage, cache, repository } = harness();
  let raw = null;
  const backing = {
    read: async () => raw,
    write: async (value) => { raw = value; },
    remove: async () => { raw = null; },
  };
  const store = new SecureSessionStore(backing, 'auth-login:mock', () => cache.clear());
  const authRepository = new AuthRepository(new MockDataSource());
  const profile = {
    supports: () => true, createKey: async () => profileKey,
    activate() {}, open() {}, stop() {}, setOnline() {}, refresh: async () => {},
  };
  const legacy = new AuthSession(authRepository, store, undefined, profile);
  await legacy.start();
  await legacy.login({ phone: mockAccounts[0].phone, password: mockPassword });
  assert.equal((await store.load()).profileKey, profileKey);
  assert.equal((await store.load()).notificationsKey, undefined);
  const f21 = {
    supports: () => true, createKey: async () => key,
    activate: (access, secret, online) => void feature.activate(access, secret, online),
    setOnline: (online) => feature.setOnline(online), stop: () => feature.stop(),
  };
  const auth = new AuthSession(authRepository, store, undefined, profile, f21);
  await auth.start();
  assert.equal(auth.getSnapshot().phase, 'private');
  assert.equal((await store.load()).profileKey, profileKey);
  assert.equal((await store.load()).notificationsKey, key);
  await until(feature, (state) => state.preferences && !state.pending);
  await feature.setPermission('granted');
  assert.ok(storage.raw());
  auth.open('notifications');
  assert.equal(auth.getSnapshot().route, 'notifications');
  auth.setOnline(false);
  await auth.logout();
  assert.equal(auth.getSnapshot().phase, 'public');
  assert.equal(raw, null);
  assert.equal(storage.raw(), undefined);
  assert.equal(feature.getSnapshot().binding, undefined);
  assert.equal(await repository.inspectBinding(patient, signal()), undefined);
  await feature.openPush(demoPush);
  assert.equal(feature.getSnapshot().opened, undefined);
});

test('closing a notice clears its destination and keeps the inbox and read status', async () => {
  const { feature, start, requests } = harness();
  await start();
  await feature.openNotice('1');
  const inbox = feature.getSnapshot().inbox;
  const operations = requests.length;
  assert.equal(feature.getSnapshot().opened.id, '1');
  assert.equal(inbox.rows.find(({ id }) => id === '1').is_read, true);
  feature.closeNotice();
  assert.equal(feature.getSnapshot().opened, undefined);
  assert.equal(feature.getSnapshot().destination, undefined);
  assert.equal(feature.getSnapshot().inbox, inbox);
  assert.equal(requests.length, operations);
});
