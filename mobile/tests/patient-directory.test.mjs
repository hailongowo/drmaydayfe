import assert from 'node:assert/strict';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { MockDataSource, mockAccounts, mockPassword } from '../src/auth/mock.ts';
import { AuthRepository } from '../src/auth/repository.ts';
import { AuthSession } from '../src/auth/session.ts';
import { SecureSessionStore } from '../src/auth/sessionStore.ts';
import { DirectoryCache } from '../src/patient-directory/cache.ts';
import { createBody, directoryEnabled, firstPage, freshness, retention } from '../src/patient-directory/contracts.ts';
import { MockDirectorySource } from '../src/patient-directory/mock.ts';
import { DirectoryRepository } from '../src/patient-directory/repository.ts';
import { DirectoryFeature } from '../src/patient-directory/state.ts';

const doctor = { accountId: '42', role: 'bac_si', environment: 'qa', source: 'mock', canCreate: true };
const testKey = '13'.repeat(32);
const startTime = 1_800_000_000_000;
const form = { full_name: 'Người QA', phone: '+84900000999', password: 'QA-ephemeral', year: '', city_address: 'Tỉnh QA' };
const signal = () => new AbortController().signal;
const query = (keyword, page = 1, limit = 20) => ({ keyword, page, limit });

function encryptedStorage() {
  let sealed;
  return {
    raw: () => sealed,
    async load(secret, aad) {
      if (!sealed) return null;
      const decipher = createDecipheriv('aes-256-gcm', Buffer.from(secret, 'hex'), sealed.nonce);
      decipher.setAAD(Buffer.from(aad));
      decipher.setAuthTag(sealed.tag);
      return Buffer.concat([decipher.update(sealed.data), decipher.final()]).toString();
    },
    async save(secret, aad, value) {
      const nonce = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', Buffer.from(secret, 'hex'), nonce);
      cipher.setAAD(Buffer.from(aad));
      const data = Buffer.concat([cipher.update(value), cipher.final()]);
      sealed = { nonce, data, tag: cipher.getAuthTag() };
    },
    async clear() { sealed = undefined; },
  };
}

function harness(source = new MockDirectorySource('happy', 0, 1), storage = encryptedStorage()) {
  const repository = new DirectoryRepository(source);
  const cache = new DirectoryCache(storage);
  const feature = new DirectoryFeature(repository, cache);
  const time = { now: startTime };
  const invalidations = [];
  const access = { owner: doctor, now: () => time.now, invalidate: (issue) => invalidations.push(issue) };
  const snap = feature.getSnapshot;
  const start = async (online = true, canCreate = true) => {
    feature.activate(access, testKey, online, canCreate);
    feature.open();
    await until(feature, (state) => !state.reading);
  };
  return { repository, cache, feature, storage, time, invalidations, snap, start };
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
    const timer = setTimeout(() => { unsubscribe(); reject(new Error('Directory state did not settle')); }, 1500);
  });
}

test('F06 opts in only with mock Auth and separately checks search and create rights', async () => {
  assert.equal(directoryEnabled('mock', '1'), true);
  assert.equal(directoryEnabled('mock'), false);
  assert.equal(directoryEnabled('remote', '1'), false);
  const { repository, feature, snap, start } = harness();
  for (const role of ['admin', 'dieu_duong', 'le_tan', 'benh_nhan']) {
    await assert.rejects(repository.list({ ...doctor, role }, firstPage, signal()), { issue: 'forbidden' });
  }
  await assert.rejects(repository.create({ ...doctor, canCreate: false }, createBody(form), signal()), { issue: 'forbidden' });
  await start(true, false);
  assert.ok(snap().page.rows.length);
  assert.equal(snap().canCreate, false);
  assert.equal(await feature.create(form), false);
});

test('list maps the envelope, searches partial names and phones and preserves distinct rows by ID', async () => {
  const { repository } = harness();
  const search = (q) => repository.list(doctor, q, signal());
  assert.equal((await search(firstPage)).rows.length, 20);
  for (const [page, ids] of [[1, [41]], [2, [42]], [3, []]]) {
    const result = await search({ ...query('Nguyen An', page, 1), gender: 'male', max_year: 1998 });
    assert.deepEqual(result.rows.map((row) => row.userId), ids);
    assert.equal(result.total, 2);
  }
  assert.equal((await search(query('0041'))).total, 2);
  assert.equal((await search(query('+84900000041'))).total, 2);
  assert.equal((await search({ ...query('An'), min_year: 1999 })).total, 0);
  assert.equal((await search({ ...query('An'), gender: 'female' })).total, 0);
  await assert.rejects(search({ ...firstPage, min_year: 1999, max_year: 1998 }), { issue: 'validation' });
  await assert.rejects(search({ ...firstPage, page: 0 }), { issue: 'validation' });
});

test('handoff uses explicit person mappings, including a separately verified mapping after create', async () => {
  const { feature, start, snap, repository } = harness();
  await start();
  assert.deepEqual(feature.select(41), { userId: 41, personId: 541, source: 'mock' });
  assert.deepEqual(feature.select(42), { userId: 42, personId: 542, source: 'mock' });
  assert.equal(feature.select(43), undefined);
  assert.equal(snap().selected.userId, 43);
  assert.equal(snap().writeIssue, 'mapping');
  assert.equal(await feature.create(form), true);
  const { selected, handoff, created } = snap();
  assert.equal(created, true);
  assert.equal(selected.userId, handoff.userId);
  assert.notEqual(handoff.personId, handoff.userId);
  assert.equal(repository.handoff({ ...doctor, accountId: '99' }, handoff.userId), undefined);
  assert.equal(repository.handoff({ ...doctor, source: 'remote' }, handoff.userId), undefined);
  assert.doesNotMatch(JSON.stringify(snap()), /QA-ephemeral|password/);
});

test('create sends the wire fields once and gives existing candidates without merging shared phones', async () => {
  const source = new MockDirectorySource('happy', 0, 1);
  const create = source.create.bind(source);
  let writes = 0;
  source.create = async (scope, body, abort) => {
    writes++;
    assert.equal(body.phone, '0900000999');
    assert.equal(body.password, form.password);
    assert.equal(body.city_address, form.city_address);
    const reply = await create(scope, body, abort);
    assert.equal(reply.status, 201);
    assert.equal(reply.body.code, '1001');
    assert.equal(reply.body.data.role_id, 4);
    assert.equal(Object.hasOwn(reply.body.data, 'password'), false);
    assert.equal(Object.hasOwn(reply.body.data, 'person_id'), false);
    return reply;
  };
  const { feature, start, snap } = harness(source);
  await start();
  assert.equal(await feature.create({ ...form, phone: '+84900000041' }), false);
  assert.deepEqual(snap().matches.map((row) => row.userId), [41, 42]);
  assert.equal(writes, 0);
  assert.equal(await feature.create({ ...form, password: '' }), false);
  assert.equal(snap().writeIssue, 'validation');
  assert.deepEqual(await Promise.all([feature.create(form), feature.create(form)]), [true, false]);
  assert.equal(writes, 1);
  assert.equal((await create(doctor, createBody(form), signal())).status, 409);
});

test('write loss after commit uses a fresh exact lookup and never repeats POST', async () => {
  const source = new MockDirectorySource('offline-after', 0, 1);
  const create = source.create.bind(source);
  let writes = 0;
  source.create = (...args) => { writes++; return create(...args); };
  const { feature, snap, start, repository } = harness(source);
  await start();
  assert.equal(await feature.create(form), false);
  assert.equal(snap().unconfirmed, true);
  assert.equal(await feature.create(form), false);
  feature.setOnline(false);
  await feature.reconcile();
  assert.equal(snap().unconfirmed, true);
  feature.leave();
  feature.setOnline(true);
  feature.open();
  await feature.reconcile();
  assert.equal(snap().unconfirmed, false);
  assert.equal(snap().created, true);
  assert.equal(writes, 1);
  assert.equal((await repository.exactPhone(doctor, form.phone, signal())).length, 1);
});

test('loss before send and lookup-confirmed absence allow manual retry', async () => {
  const before = harness(new MockDirectorySource('offline-before', 0, 1));
  await before.start();
  assert.equal(await before.feature.create(form), false);
  assert.equal(before.snap().writeIssue, 'unsent');
  assert.equal(await before.feature.create(form), true);

  const source = new MockDirectorySource('happy', 0, 1);
  source.create = async () => { throw new Error('QA transport closed before confirmation'); };
  const unknown = harness(source);
  await unknown.start();
  await unknown.feature.create(form);
  assert.equal(unknown.snap().unconfirmed, true);
  await unknown.feature.reconcile();
  assert.equal(unknown.snap().unconfirmed, false);
  assert.equal(unknown.snap().writeIssue, 'unsent');
});

test('late search and callbacks from a stopped session cannot replace results or repopulate cache', async () => {
  const source = new MockDirectorySource('happy', 0, 1);
  const list = source.list.bind(source);
  const pending = [];
  source.list = async (scope, filter, requestSignal) => {
    if (filter.keyword === 'late') {
      await new Promise((resolve) => pending.push({ resolve, requestSignal }));
      return list(scope, { ...filter, keyword: 'Mai' }, signal());
    }
    return list(scope, filter, requestSignal);
  };
  const { feature, snap, start, cache, storage } = harness(source);
  const waitForRequest = async () => { while (!pending.length) await new Promise((resolve) => setImmediate(resolve)); };
  await start();
  const earlier = feature.search(query('late', 2));
  await waitForRequest();
  const first = pending.shift();
  await feature.search(query('An'));
  assert.equal(first.requestSignal.aborted, true);
  first.resolve();
  await earlier;
  assert.equal(snap().query.page, 1);
  assert.deepEqual(snap().page.rows.map((row) => row.userId), [41, 42]);
  const later = feature.search(query('late'));
  await waitForRequest();
  feature.stop();
  await cache.clear();
  pending.shift().resolve();
  await later;
  assert.equal(snap().page, undefined);
  assert.equal(storage.raw(), undefined);
});

test('encrypted cache keys each page and filter and rejects other accounts, roles, environments and sources', async () => {
  const { feature, snap, start, storage, cache, time } = harness();
  await start();
  await feature.search(query('An', 1, 1));
  await feature.search(query('An', 2, 1));
  await feature.search(query('Mai'));
  assert.doesNotMatch(storage.raw().data.toString(), /0900000041|Nguyễn An/);
  for (const changed of [{ accountId: '99' }, { role: 'dieu_duong' }, { source: 'remote' },
    { environment: 'prod' }, { canCreate: false }]) {
    await assert.rejects(cache.load(testKey, { ...doctor, ...changed }, firstPage, time.now));
  }
  const restored = harness(new MockDirectorySource('happy', 0, 1), storage);
  await restored.start(false);
  assert.equal(restored.snap().cached, true);
  await restored.feature.search(query('An', 2, 1));
  assert.equal(restored.snap().page.rows[0].userId, 42);
  await restored.feature.search(query('An', 3, 1));
  assert.equal(restored.snap().page, undefined);
  time.now += freshness;
  await feature.refresh();
  assert.equal(snap().page.fetchedAt, time.now);
  time.now += retention;
  feature.tick();
  assert.equal(snap().page, undefined);
  assert.equal(await cache.load(testKey, doctor, query('Mai'), time.now), undefined);
});

test('maps §4 HTTP and malformed results, invalidates expired sessions and blocks after a 403', async () => {
  for (const [scenario, issue] of [['bad-request', 'validation'], ['unauthorized', 'expired'], ['forbidden', 'forbidden'],
    ['not-found', 'missing'], ['server-error', 'server'], ['malformed', 'data']]) {
    const { start, repository, snap, invalidations, feature } = harness(new MockDirectorySource(scenario, 0, 1));
    await assert.rejects(repository.list(doctor, firstPage, signal()), { issue });
    await start();
    if (issue === 'expired') assert.deepEqual(invalidations, ['expired']);
    else assert.equal(snap().issue, issue);
    if (issue === 'forbidden') {
      await feature.search(query('An'));
      assert.equal(snap().canCreate, false);
      assert.equal(snap().issue, 'forbidden');
    }
  }
  const empty = harness(new MockDirectorySource('empty', 0, 1));
  await empty.start();
  assert.deepEqual(empty.snap().page.rows, []);
  assert.equal(empty.snap().page.total, 0);
});

test('Auth guards route and deep links, restores the key and clears F06 on offline logout', async () => {
  const { feature, cache, storage, snap } = harness();
  let stored = null;
  const store = new SecureSessionStore({ read: async () => stored, write: async (raw) => { stored = raw; },
    remove: async () => { stored = null; } }, 'auth-login:mock', () => cache.clear());
  const repository = new AuthRepository(new MockDataSource());
  const lifecycle = { supports: (role) => role === 'bac_si', createKey: async () => testKey,
    activate: (...args) => feature.activate(...args), setOnline: (online) => feature.setOnline(online),
    open: () => feature.open(), leave: () => feature.leave(), refresh: () => feature.refresh(), stop: () => feature.stop() };
  const shell = () => new AuthSession(repository, store, undefined, undefined, undefined, lifecycle);
  const login = (auth, role) => auth.login({ phone: mockAccounts.find((account) => account.role === role).phone, password: mockPassword });
  const link = 'drmayday://patient-directory';
  const auth = shell();
  await auth.start();
  await login(auth, 'dieu_duong');
  auth.open('patient-directory');
  auth.openLink(link);
  assert.equal(auth.getSnapshot().route, 'home');
  assert.equal((await store.load()).directoryKey, undefined);
  await auth.logout();
  await login(auth, 'bac_si');
  auth.openLink(link);
  assert.equal(auth.getSnapshot().route, 'patient-directory');
  auth.open('home');
  auth.openLink('drmayday:///patient-directory');
  assert.equal(auth.getSnapshot().route, 'patient-directory');
  await until(feature, (state) => state.page && !state.reading);
  assert.equal((await store.load()).directoryKey, testKey);
  assert.ok(storage.raw());
  const reopened = shell();
  reopened.setOnline(false);
  await reopened.start();
  reopened.open('patient-directory');
  await until(feature, (state) => state.page && !state.reading);
  assert.equal(snap().cached, true);
  await reopened.logout();
  reopened.openLink(link);
  assert.equal(reopened.getSnapshot().phase, 'public');
  assert.equal(snap().page, undefined);
  assert.equal(storage.raw(), undefined);
  assert.equal(stored, null);
});
