import assert from 'node:assert/strict';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { AuthSession } from '../src/auth/session.ts';
import { SecureSessionStore } from '../src/auth/sessionStore.ts';
import { AuthRepository } from '../src/auth/repository.ts';
import { MockDataSource, mockAccounts, mockPassword } from '../src/auth/mock.ts';
import { TopologyCache } from '../src/topology/cache.ts';
import {
  canManageTopology, canReadTopology, resolveTopologySource, selectBranchClean,
  topologyRetention, topologyValidationMessage, validateBranchInput, validateDepartmentInput,
  validateRoomInput,
} from '../src/topology/contracts.ts';
import { MockTopologySource } from '../src/topology/mock.ts';
import { RemoteTopologySource } from '../src/topology/remote.ts';
import { TopologyRepository } from '../src/topology/repository.ts';
import { TopologyFeature } from '../src/topology/state.ts';

const baseTime = 1_800_000_000_000;
const keyA = '31'.repeat(32);
const keyB = '32'.repeat(32);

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

function makeAccess(owner, clock, onInvalidate = () => {}) {
  return {
    owner,
    now: () => clock.now,
    invalidate: onInvalidate,
    authorize: (send) => send(`token-${owner.accountId}`),
  };
}

function qaHarness(scenario = 'happy', { delay = 0, storage = encryptedStorage() } = {}) {
  const clock = { now: baseTime };
  const source = new MockTopologySource(scenario, delay);
  const repo = new TopologyRepository(source);
  const cache = new TopologyCache(storage);
  const feature = new TopologyFeature('mock', 'qa', repo, cache);
  return { clock, source, repo, cache, storage, feature };
}

test('F23 source resolution, RBAC helpers, and selectBranchClean clearing stale room/department', () => {
  assert.equal(resolveTopologySource('remote'), 'remote');
  assert.equal(resolveTopologySource('mock'), 'mock');
  assert.equal(resolveTopologySource('remote', 'off'), 'off');
  assert.equal(resolveTopologySource('remote', 'mock'), 'mock');
  assert.equal(resolveTopologySource('mock', 'remote'), 'remote');

  for (const role of ['benh_nhan', 'bac_si', 'dieu_duong', 'admin']) {
    assert.equal(canReadTopology(role), true);
  }
  assert.equal(canReadTopology('unknown_role'), false);
  assert.equal(canManageTopology('admin'), true);
  assert.equal(canManageTopology('bac_si'), false);
  assert.equal(canManageTopology('dieu_duong'), false);
  assert.equal(canManageTopology('benh_nhan'), false);

  const cleared = selectBranchClean({ branchId: '1', departmentId: '101', roomId: '11' }, '2');
  assert.deepEqual(cleared, { branchId: '2' });
  assert.equal(cleared.roomId, undefined);
  assert.equal(cleared.departmentId, undefined);

  const same = selectBranchClean({ branchId: '1', departmentId: '101', roomId: '11' }, '1');
  assert.deepEqual(same, { branchId: '1', departmentId: '101', roomId: '11' });
});

test('all authenticated roles can read, filter by branch_id, select place, and switching branch clears old room', async () => {
  for (const [accountId, role] of [['45', 'benh_nhan'], ['42', 'bac_si'], ['43', 'dieu_duong'], ['41', 'admin']]) {
    const { clock, feature } = qaHarness('happy');
    feature.activate(makeAccess({ accountId, role }, clock), keyA, true);
    await feature.open();
    assert.equal(feature.getSnapshot().branches?.length, 4);
    assert.equal(feature.getSnapshot().rooms?.length, 3);

    await feature.selectBranch('1');
    assert.equal(feature.getSnapshot().selection.branchId, '1');
    assert.equal(feature.getSnapshot().rooms?.every((r) => r.branchId === '1'), true);
    assert.equal(feature.getSnapshot().departments?.every((d) => d.branchId === '1'), true);

    feature.selectDepartment('101');
    feature.selectRoom('11');
    assert.deepEqual(feature.getSnapshot().selection, { branchId: '1', departmentId: '101', roomId: '11' });

    // Switching branch must immediately clear stale room and department
    await feature.selectBranch('2');
    assert.deepEqual(feature.getSnapshot().selection, { branchId: '2' });
    assert.equal(feature.getSnapshot().rooms?.length, 1);
    assert.equal(feature.getSnapshot().rooms?.[0].roomId, '21');
  }
});

test('admin completes all 15 CRUD operations on mock (branches, rooms, departments)', async () => {
  const { clock, feature } = qaHarness('happy');
  feature.activate(makeAccess({ accountId: '41', role: 'admin' }, clock), keyA, true);
  await feature.open();

  // Branch CRUD (5)
  const createdBranch = await feature.createBranch({
    name: 'Cơ sở 5 · Hà Đông',
    address: '100 Quang Trung, Hà Đông',
    phone: '02436667788',
  });
  assert.equal(createdBranch.ok, true);
  const newBranchId = createdBranch.branch.branchId;
  const branchDetail = await feature.inspectBranch(newBranchId);
  assert.equal(branchDetail?.name, 'Cơ sở 5 · Hà Đông');

  const editedBranch = await feature.editBranch(newBranchId, {
    name: 'Cơ sở 5 · Hà Đông (Mới)',
    address: '102 Quang Trung, Hà Đông',
    phone: '',
    status: true,
  });
  assert.equal(editedBranch.ok, true);
  assert.equal(editedBranch.branch?.phone, null);

  // Department CRUD (5)
  const createdDept = await feature.createDepartment({
    branchId: newBranchId,
    name: 'Khoa Khám mới',
    description: 'Tiếp nhận bệnh nhân mới',
  });
  assert.equal(createdDept.ok, true);
  const newDeptId = createdDept.department.departmentId;
  const deptDetail = await feature.inspectDepartment(newDeptId);
  assert.equal(deptDetail?.name, 'Khoa Khám mới');

  const editedDept = await feature.editDepartment(newDeptId, {
    branchId: newBranchId,
    name: 'Khoa Khám tổng hợp',
    description: 'Cập nhật mô tả',
  });
  assert.equal(editedDept.ok, true);
  assert.equal(editedDept.department?.name, 'Khoa Khám tổng hợp');

  // Room CRUD (5)
  const createdRoom = await feature.createRoom({
    branchId: newBranchId,
    departmentId: newDeptId,
    name: 'Phòng 501',
  });
  assert.equal(createdRoom.ok, true);
  const newRoomId = createdRoom.room.roomId;
  const roomDetail = await feature.inspectRoom(newRoomId);
  assert.equal(roomDetail?.name, 'Phòng 501');

  const editedRoom = await feature.editRoom(newRoomId, {
    branchId: newBranchId,
    departmentId: newDeptId,
    name: 'Phòng 501B',
  });
  assert.equal(editedRoom.ok, true);
  assert.equal(editedRoom.room?.name, 'Phòng 501B');

  // Delete in dependency order: room -> department -> branch
  assert.equal((await feature.deleteRoom(newRoomId)).ok, true);
  assert.equal((await feature.deleteDepartment(newDeptId)).ok, true);
  assert.equal((await feature.deleteBranch(newBranchId)).ok, true);
  assert.equal(feature.getSnapshot().branches?.some((b) => b.branchId === newBranchId), false);
});

test('client validation blocks invalid branch/room/department with exact message and 0 mutations', async () => {
  let mutationCalls = 0;
  const { clock, source, cache } = qaHarness('happy');
  const spySource = new Proxy(source, {
    get(target, prop) {
      const value = target[prop];
      if (typeof value === 'function' && /^(create|edit|delete)/.test(String(prop))) {
        return (...args) => {
          mutationCalls += 1;
          return value.apply(target, args);
        };
      }
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
  const feature = new TopologyFeature('mock', 'qa', new TopologyRepository(spySource), cache);
  feature.activate(makeAccess({ accountId: '41', role: 'admin' }, clock), keyA, true);
  await feature.open();

  const b1 = await feature.createBranch({ name: '', address: '123 Đường A' });
  assert.equal(b1.ok, false);
  assert.equal(feature.getSnapshot().error, topologyValidationMessage);

  const b2 = await feature.createBranch({ name: 'CS mới', address: '   ' });
  assert.equal(b2.ok, false);
  assert.equal(feature.getSnapshot().error, topologyValidationMessage);

  // Room with inactive branch '4' or missing branch
  const r1 = await feature.createRoom({ name: 'Phòng 401', branchId: '4' });
  assert.equal(r1.ok, false);
  assert.equal(feature.getSnapshot().error, topologyValidationMessage);

  const r2 = await feature.createRoom({ name: 'Phòng 402', branchId: '' });
  assert.equal(r2.ok, false);
  assert.equal(feature.getSnapshot().error, topologyValidationMessage);

  const d1 = await feature.createDepartment({ name: 'Khoa X', branchId: '4', description: '' });
  assert.equal(d1.ok, false);
  assert.equal(feature.getSnapshot().error, topologyValidationMessage);

  // Pure helper checks
  assert.equal(validateBranchInput({ name: 'A', address: 'B', phone: 'abc' }).ok, false);
  assert.equal(validateRoomInput({ name: 'P1', branchId: '4' }, feature.getSnapshot().branches ?? []).ok, false);
  assert.equal(validateDepartmentInput({ name: '', branchId: '1' }, feature.getSnapshot().branches ?? []).ok, false);
  assert.equal(mutationCalls, 0);
});

test('dependency constraints block deleting last branch (2107), branch with dependencies (2102), and room with exams (2105) while preserving list & cache', async () => {
  // 1. Last branch -> 2107
  const lastHarness = qaHarness('last-branch');
  lastHarness.feature.activate(makeAccess({ accountId: '41', role: 'admin' }, lastHarness.clock), keyA, true);
  await lastHarness.feature.open();
  const lastDelete = await lastHarness.feature.deleteBranch('1');
  assert.equal(lastDelete.ok, false);
  assert.equal(lastDelete.issue, 'last-branch');
  assert.equal(lastHarness.feature.getSnapshot().branches?.length, 1);

  // 2. Branch with dependencies -> 2102; Room with exam sessions -> 2105 (delete & move branch)
  const { clock, feature, cache } = qaHarness('happy');
  feature.activate(makeAccess({ accountId: '41', role: 'admin' }, clock), keyA, true);
  await feature.open();
  const initialBranchCount = feature.getSnapshot().branches.length;
  const initialRoomCount = feature.getSnapshot().rooms.length;

  const depDelete = await feature.deleteBranch('1');
  assert.equal(depDelete.ok, false);
  assert.equal(depDelete.issue, 'branch-dependencies');
  assert.equal(feature.getSnapshot().branches?.length, initialBranchCount);

  const examRoomDelete = await feature.deleteRoom('11');
  assert.equal(examRoomDelete.ok, false);
  assert.equal(examRoomDelete.issue, 'room-has-exams');
  assert.equal(feature.getSnapshot().rooms?.length, initialRoomCount);

  const examRoomMove = await feature.editRoom('11', { name: 'Phòng 101', branchId: '2' });
  assert.equal(examRoomMove.ok, false);
  assert.equal(examRoomMove.issue, 'room-has-exams');
  assert.equal(feature.getSnapshot().rooms?.find((r) => r.roomId === '11')?.branchId, '1');

  // Verify persisted cache still has intact lists
  const cached = await cache.load(
    keyA,
    { environment: 'qa', source: 'mock', accountId: '41', role: 'admin' },
    clock.now,
  );
  assert.equal(cached.branches?.value.length, initialBranchCount);
  assert.equal(cached.roomsByFilter?.ALL?.value.length, initialRoomCount);
});

test('non-admin roles are blocked from mutations (403/3102) on both UI state and repository', async () => {
  const { clock, repo, feature } = qaHarness('happy');
  const doctorAccess = makeAccess({ accountId: '42', role: 'bac_si' }, clock);
  const scope = { environment: 'qa', source: 'mock', accountId: '42', role: 'bac_si' };
  feature.activate(doctorAccess, keyA, true);
  await feature.open();

  const res = await feature.createBranch({ name: 'Không được phép', address: 'Hà Nội' });
  assert.equal(res.ok, false);
  assert.equal(res.issue, 'forbidden');

  await assert.rejects(
    () => repo.deleteBranch(doctorAccess, scope, '3', new AbortController().signal),
    (err) => err.issue === 'forbidden' && err.code === '3102' && err.status === 403,
  );
});

test('remote topology calls all 15 endpoints, selects the hierarchy, and keeps confirmed data on server error', async () => {
  const calls = [];
  let departmentListError;
  const fakeFetch = async (url, options) => {
    calls.push({ url, method: options.method, body: options.body ? JSON.parse(options.body) : undefined });
    const parsed = new URL(url);
    const path = parsed.pathname;
    if (path === '/api/v1/branches' && options.method === 'GET') {
      return {
        status: 200,
        json: async () => ({
          code: '1000',
          message: 'Thành công',
          data: [{ branch_id: '1', name: 'CS1 Remote', address: '15A Phương Mai', phone: '02438221100', status: true }],
        }),
      };
    }
    if (path === '/api/v1/branches' && options.method === 'POST') {
      return {
        status: 201,
        json: async () => ({
          code: '1001',
          message: 'Tạo thành công',
          data: { branch_id: '2', name: 'CS2 Remote', address: '88 Cầu Giấy', phone: null, status: true },
        }),
      };
    }
    if (path === '/api/v1/branches/1' && options.method === 'GET') {
      return {
        status: 200,
        json: async () => ({
          code: '1000',
          message: 'Thành công',
          data: { branch_id: '1', name: 'CS1 Remote', address: '15A Phương Mai', phone: '02438221100', status: true },
        }),
      };
    }
    if (path === '/api/v1/branches/1' && options.method === 'PUT') {
      return {
        status: 200,
        json: async () => ({
          code: '1000',
          message: 'Thành công',
          data: { branch_id: '1', name: 'CS1 Updated', address: '15A Phương Mai', phone: '02438221100', status: true },
        }),
      };
    }
    if (path === '/api/v1/branches/2' && options.method === 'DELETE') {
      return { status: 200, json: async () => ({ code: '1000', message: 'Thành công' }) };
    }
    if (path === '/api/v1/rooms' && options.method === 'GET') {
      return {
        status: 200,
        json: async () => ({
          code: '1000',
          message: 'Thành công',
          data: [
            { room_id: '11', branch_id: '1', branch_name: 'CS1 Remote', name: 'Phòng 101', department_id: '101' },
            { room_id: '13', branch_id: '1', branch_name: 'CS1 Remote', name: 'Phòng Legacy' },
          ],
        }),
      };
    }
    if (path === '/api/v1/rooms' && options.method === 'POST') {
      return {
        status: 201,
        json: async () => ({
          code: '1001',
          message: 'Tạo thành công',
          data: { room_id: '12', branch_id: '1', branch_name: 'CS1 Remote', name: 'Phòng 102' },
        }),
      };
    }
    if (path === '/api/v1/rooms/11' && options.method === 'GET') {
      return {
        status: 200,
        json: async () => ({
          code: '1000',
          message: 'Thành công',
          data: { room_id: '11', branch_id: '1', branch_name: 'CS1 Remote', name: 'Phòng 101' },
        }),
      };
    }
    if (path === '/api/v1/rooms/12' && options.method === 'PUT') {
      return {
        status: 200,
        json: async () => ({
          code: '1000',
          message: 'Thành công',
          data: { room_id: '12', branch_id: '1', branch_name: 'CS1 Remote', name: 'Phòng 102B' },
        }),
      };
    }
    if (path === '/api/v1/rooms/12' && options.method === 'DELETE') {
      return { status: 200, json: async () => ({ code: '1000', message: 'Thành công' }) };
    }
    if (path.startsWith('/api/v1/departments')) {
      if (departmentListError) return departmentListError;
      const department = { department_id: '101', branch_id: '1', name: 'Khoa QA', description: '' };
      const method = options.method;
      const data = method === 'GET' && path === '/api/v1/departments' ? [department] : department;
      const status = method === 'POST' ? 201 : 200;
      return { status, json: async () => ({ code: status === 201 ? '1001' : '1000', data }) };
    }
    return { status: 500, json: async () => ({ code: '9999', message: 'Lỗi hệ thống nội bộ' }) };
  };

  const clock = { now: baseTime };
  const remoteSource = new RemoteTopologySource('https://api.example.test', fakeFetch, false);
  const repo = new TopologyRepository(remoteSource);
  const access = makeAccess({ accountId: '41', role: 'admin' }, clock);
  const scope = { environment: 'https://api.example.test', source: 'remote', accountId: '41', role: 'admin' };
  const signal = new AbortController().signal;

  // All 10 real endpoints
  assert.equal((await repo.listBranches(access, scope, signal)).length, 1);
  assert.equal((await repo.createBranch(access, scope, { name: 'CS2 Remote', address: '88 Cầu Giấy' }, signal)).branchId, '2');
  assert.equal((await repo.getBranchDetail(access, scope, '1', signal)).branchId, '1');
  assert.equal((await repo.editBranch(access, scope, '1', { name: 'CS1 Updated' }, signal)).name, 'CS1 Updated');
  await repo.deleteBranch(access, scope, '2', signal);

  assert.equal((await repo.listRooms(access, scope, '1', signal)).length, 2);
  assert.equal(calls.at(-1).url, 'https://api.example.test/api/v1/rooms?branch_id=1');
  assert.equal((await repo.createRoom(access, scope, { branch_id: '1', name: 'Phòng 102', department_id: '101' }, signal)).roomId, '12');
  assert.deepEqual(calls.at(-1).body, { branch_id: '1', name: 'Phòng 102', department_id: '101' });
  assert.equal((await repo.getRoomDetail(access, scope, '11', signal)).roomId, '11');
  assert.equal((await repo.editRoom(access, scope, '12', { name: 'Phòng 102B', department_id: '101' }, signal)).name, 'Phòng 102B');
  assert.deepEqual(calls.at(-1).body, { name: 'Phòng 102B', department_id: '101' });
  await repo.deleteRoom(access, scope, '12', signal);

  const input = { branch_id: '1', name: 'Khoa QA', description: '' };
  assert.equal((await repo.createDepartment(access, scope, input, signal)).departmentId, '101');
  assert.equal((await repo.listDepartments(access, scope, '1', signal)).length, 1);
  assert.equal(calls.at(-1).url, 'https://api.example.test/api/v1/departments?branch_id=1');
  assert.equal((await repo.getDepartmentDetail(access, scope, '101', signal)).branchId, '1');
  assert.equal((await repo.editDepartment(access, scope, '101', input, signal)).name, 'Khoa QA');
  await repo.deleteDepartment(access, scope, '101', signal);
  assert.equal(calls.length, 15);

  const feature = new TopologyFeature('remote', 'https://api.example.test', repo, new TopologyCache(encryptedStorage()));
  feature.activate(access, keyA, true);
  await feature.open();
  await feature.selectBranch('1');
  feature.selectDepartment('101');
  feature.selectRoom('13');
  assert.equal(feature.getSnapshot().selection.roomId, undefined);
  feature.selectRoom('11');
  assert.deepEqual(feature.getSnapshot().selection, { branchId: '1', departmentId: '101', roomId: '11' });
  feature.selectDepartment(undefined);
  feature.selectRoom('13');
  assert.equal(feature.getSnapshot().selection.roomId, '13');

  const beforeMobileWrite = calls.length;
  assert.equal((await feature.createDepartment({ branchId: '1', name: 'Web Admin only', description: '' })).issue, 'forbidden');
  assert.equal(calls.length, beforeMobileWrite);
  departmentListError = { status: 500, json: async () => ({ code: '9999' }) };
  await feature.refresh();
  assert.equal(feature.getSnapshot().departments[0].name, 'Khoa QA');
  assert.equal(feature.getSnapshot().error, 'Lỗi dịch vụ. Vui lòng thử lại sau.');
  await feature.selectBranch(undefined);
  assert.deepEqual(feature.getSnapshot().selection, {});
  departmentListError = { status: 403, json: async () => ({ code: '3102' }) };
  await feature.refresh();
  assert.equal(feature.getSnapshot().branches, undefined);
  assert.equal(feature.getSnapshot().rooms, undefined);
  assert.equal(feature.getSnapshot().departments, undefined);
  feature.setOnline(false);
  await feature.open({ branchId: '1' });
  assert.equal(feature.getSnapshot().departments, undefined);
});

test('service errors keep confirmed cache intact and 401 locks session', async () => {
  let invalidated = null;
  const storage = encryptedStorage();
  const clock = { now: baseTime };
  // Seed valid cache first
  const okFeature = new TopologyFeature('mock', 'qa', new TopologyRepository(new MockTopologySource('happy', 0)), new TopologyCache(storage));
  okFeature.activate(makeAccess({ accountId: '41', role: 'admin' }, clock), keyA, true);
  await okFeature.open();
  assert.equal(okFeature.getSnapshot().branches?.length, 4);

  // Malformed response must not corrupt cache
  const badFeature = new TopologyFeature('mock', 'qa', new TopologyRepository(new MockTopologySource('malformed', 0)), new TopologyCache(storage));
  badFeature.activate(makeAccess({ accountId: '41', role: 'admin' }, clock), keyA, true);
  await badFeature.open();
  await badFeature.refresh(true);
  assert.equal(badFeature.getSnapshot().branches?.length, 4);
  assert.match(badFeature.getSnapshot().error ?? '', /không đúng định dạng/i);

  // 401 must lock session via access.invalidate('expired')
  const unauthFeature = new TopologyFeature('mock', 'qa', new TopologyRepository(new MockTopologySource('unauthorized', 0)), new TopologyCache(storage));
  unauthFeature.activate(makeAccess({ accountId: '41', role: 'admin' }, clock, (issue) => { invalidated = issue; }), keyA, true);
  await unauthFeature.open();
  await unauthFeature.refresh(true);
  assert.equal(invalidated, 'expired');
});

test('slow double-submit applies only once and stop() cancels stale callbacks', async () => {
  const { clock, feature } = qaHarness('slow', { delay: 40 });
  feature.activate(makeAccess({ accountId: '41', role: 'admin' }, clock), keyA, true);
  await feature.open();
  const beforeCount = feature.getSnapshot().branches.length;

  const [first, second] = await Promise.all([
    feature.createBranch({ name: 'Chi nhánh Slow', address: 'Số 1 Slow' }),
    feature.createBranch({ name: 'Chi nhánh Slow', address: 'Số 1 Slow' }),
  ]);
  assert.equal(first.ok, true);
  assert.equal(second.ok, false);
  assert.equal(feature.getSnapshot().branches.length, beforeCount + 1);

  // Stale callback after stop() must not repopulate RAM
  const pendingRefresh = feature.refresh(true);
  feature.stop();
  await pendingRefresh;
  assert.equal(feature.getSnapshot().branches, undefined);
  assert.equal(feature.getSnapshot().rooms, undefined);
});

test('offline-after marks pendingMutation and reconciles strictly via GET without replaying POST', async () => {
  let postCount = 0;
  const { clock, source, cache } = qaHarness('offline-after', { delay: 0 });
  const spySource = new Proxy(source, {
    get(target, prop) {
      const value = target[prop];
      if (prop === 'createBranch') {
        return (...args) => {
          postCount += 1;
          return value.apply(target, args);
        };
      }
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
  const feature = new TopologyFeature('mock', 'qa', new TopologyRepository(spySource), cache);
  feature.activate(makeAccess({ accountId: '41', role: 'admin' }, clock), keyA, true);
  await feature.open();

  const res = await feature.createBranch({ name: 'Cơ sở 9 · Đối soát', address: 'Số 9 Đường X' });
  assert.equal(res.ok, false);
  assert.equal(res.issue, 'offline-after');
  assert.equal(feature.getSnapshot().pendingMutation?.kind, 'create-branch');
  assert.equal(postCount, 1);

  const reconciled = await feature.reconcilePending();
  assert.equal(reconciled, 'confirmed');
  assert.equal(postCount, 1); // Strictly GET, never replayed POST
  assert.equal(feature.getSnapshot().pendingMutation, undefined);
  assert.equal(feature.getSnapshot().branches?.some((b) => b.name === 'Cơ sở 9 · Đối soát'), true);
});

test('AES-256-GCM cache isolates by account/role/filter branch_id and respects 24h retention offline', async () => {
  const storage = encryptedStorage();
  const clock = { now: baseTime };
  const feature = new TopologyFeature('mock', 'qa', new TopologyRepository(new MockTopologySource('happy', 0)), new TopologyCache(storage));
  feature.activate(makeAccess({ accountId: '42', role: 'bac_si' }, clock), keyA, true);
  await feature.open({ branchId: '2', origin: 'profile' });
  assert.equal(feature.getSnapshot().selection.branchId, '2');
  assert.equal(feature.getSnapshot().rooms?.length, 1);
  assert.equal(feature.getSnapshot().rooms?.[0].roomId, '21');

  // Reopen offline with same account -> restores cached branches and branch_id=2 rooms
  const offlineFeature = new TopologyFeature('mock', 'qa', new TopologyRepository(new MockTopologySource('offline-before', 0)), new TopologyCache(storage));
  offlineFeature.activate(makeAccess({ accountId: '42', role: 'bac_si' }, clock), keyA, false);
  await offlineFeature.open({ branchId: '2', origin: 'profile' });
  assert.equal(offlineFeature.getSnapshot().branches?.length, 4);
  assert.equal(offlineFeature.getSnapshot().rooms?.length, 1);
  assert.equal(offlineFeature.getSnapshot().rooms?.[0].roomId, '21');

  // Different account/key fails decryption cleanly and does not leak data
  const otherFeature = new TopologyFeature('mock', 'qa', new TopologyRepository(new MockTopologySource('offline-before', 0)), new TopologyCache(storage));
  otherFeature.activate(makeAccess({ accountId: '45', role: 'benh_nhan' }, clock), keyB, false);
  await otherFeature.open();
  assert.equal(otherFeature.getSnapshot().branches, undefined);

  // Retention expiry (>24h) clears stale cache on tick
  clock.now += topologyRetention + 1_000;
  offlineFeature.tick();
  assert.equal(offlineFeature.getSnapshot().branches, undefined);
  assert.equal(offlineFeature.getSnapshot().rooms, undefined);
});

test('offline logout via AuthSession wipes topology RAM & cache and blocks drmayday://topology deep link', async () => {
  let storedSession = null;
  const topologyStorage = encryptedStorage();
  const clock = { now: baseTime, monotonic: () => 0 };
  const topologyCache = new TopologyCache(topologyStorage);
  const topologyFeature = new TopologyFeature('mock', 'qa', new TopologyRepository(new MockTopologySource('happy', 0)), topologyCache);

  const sessionStore = new SecureSessionStore(
    {
      read: async () => storedSession,
      write: async (v) => { storedSession = v; },
      remove: async () => { storedSession = null; },
    },
    'auth-login:mock',
    async () => { await topologyCache.clear(); },
  );

  const authSource = new MockDataSource();
  const auth = new AuthSession(
    new AuthRepository(authSource),
    sessionStore,
    undefined,
    undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    undefined, undefined, undefined, undefined, undefined,
    {
      supports: canReadTopology,
      createKey: async () => keyA,
      activate: (access, key, online) => topologyFeature.activate(access, key, online),
      setOnline: (online) => topologyFeature.setOnline(online),
      open: (target) => topologyFeature.open(target),
      leave: () => topologyFeature.leave(),
      refresh: () => topologyFeature.refresh(),
      stop: () => topologyFeature.stop(),
    },
  );

  await auth.start();
  const doctor = mockAccounts.find((a) => a.role === 'bac_si');
  await auth.login({ phone: doctor.phone, password: mockPassword });
  assert.equal(auth.getSnapshot().phase, 'private');

  // Open via deep link drmayday://topology?branchId=1
  auth.openLink('drmayday://topology?branchId=1');
  assert.equal(auth.getSnapshot().route, 'topology');
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(topologyFeature.getSnapshot().selection.branchId, '1');
  assert.equal(topologyFeature.getSnapshot().branches?.length, 4);
  assert.notEqual(topologyStorage.raw(), undefined);

  // Go offline and logout -> wipes RAM and disk cache
  auth.setOnline(false);
  await auth.logout();
  assert.equal(auth.getSnapshot().phase, 'public');
  assert.equal(topologyFeature.getSnapshot().branches, undefined);
  assert.equal(topologyFeature.getSnapshot().rooms, undefined);
  assert.equal(topologyStorage.raw(), undefined);

  // Deep link after logout must stay on public screen
  auth.openLink('drmayday://topology?branchId=1');
  assert.equal(auth.getSnapshot().phase, 'public');
});
