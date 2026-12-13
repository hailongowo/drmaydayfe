import assert from 'node:assert/strict';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { AuthSession } from '../src/auth/session.ts';
import { SecureSessionStore } from '../src/auth/sessionStore.ts';
import { AuthRepository } from '../src/auth/repository.ts';
import { MockDataSource, mockAccounts, mockPassword } from '../src/auth/mock.ts';
import { MockTopologySource } from '../src/topology/mock.ts';
import { TopologyRepository } from '../src/topology/repository.ts';
import { AdminRbacCache } from '../src/admin-rbac/cache.ts';
import {
  adminRbacRetention, adminRbacValidationMessage, buildRoleTree, canAccessAdminRbac,
  canReadOwnPermissions, resolveAdminRbacSource, resolveOwnRoleId,
} from '../src/admin-rbac/contracts.ts';
import { MockAdminRbacSource } from '../src/admin-rbac/mock.ts';
import { RemoteAdminRbacSource } from '../src/admin-rbac/remote.ts';
import { AdminRbacRepository } from '../src/admin-rbac/repository.ts';
import { AdminRbacFeature } from '../src/admin-rbac/state.ts';

const baseTime = 1_800_000_000_000;
const keyA = '41'.repeat(32);
const keyB = '42'.repeat(32);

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

function makeTopologyReader() {
  const topoRepo = new TopologyRepository(new MockTopologySource('happy', 0));
  const scope = (access) => ({
    environment: 'qa',
    source: 'mock',
    accountId: access.owner.accountId,
    role: access.owner.role,
  });
  return {
    listBranches: (access, signal) => topoRepo.listBranches(access, scope(access), signal),
    listDepartments: (access, branchId, signal) => topoRepo.listDepartments(access, scope(access), branchId, signal),
    listRooms: (access, branchId, signal) => topoRepo.listRooms(access, scope(access), branchId, signal),
  };
}

function qaHarness(scenario = 'happy', { delay = 0, storage = encryptedStorage() } = {}) {
  const clock = { now: baseTime };
  const source = new MockAdminRbacSource(scenario, delay);
  const repo = new AdminRbacRepository(source);
  const cache = new AdminRbacCache(storage);
  const feature = new AdminRbacFeature('mock', 'qa', repo, cache, makeTopologyReader());
  return { clock, source, repo, cache, storage, feature };
}

test('F24 source resolution, RBAC helpers, and buildRoleTree with parent_role_id', () => {
  assert.equal(resolveAdminRbacSource('remote'), 'remote');
  assert.equal(resolveAdminRbacSource('mock'), 'mock');
  assert.equal(resolveAdminRbacSource('remote', 'off'), 'off');
  assert.equal(resolveAdminRbacSource('remote', 'mock'), 'mock');
  assert.equal(resolveAdminRbacSource('mock', 'remote'), 'remote');

  assert.equal(canAccessAdminRbac('admin'), true);
  for (const role of ['benh_nhan', 'bac_si', 'dieu_duong', 'unknown']) {
    assert.equal(canAccessAdminRbac(role), false);
  }
  for (const role of ['benh_nhan', 'bac_si', 'dieu_duong', 'admin']) {
    assert.equal(canReadOwnPermissions(role), true);
  }
  assert.equal(canReadOwnPermissions('unknown'), false);
  assert.equal(resolveOwnRoleId('benh_nhan'), '4');
  assert.equal(resolveOwnRoleId('benh_nhan', 99), '99');

  const tree = buildRoleTree([
    { roleId: '1', roleName: 'admin', description: '', parentRoleId: null },
    { roleId: '2', roleName: 'bac_si', description: '', parentRoleId: '1' },
    { roleId: '3', roleName: 'dieu_duong', description: '', parentRoleId: '1' },
    { roleId: '4', roleName: 'benh_nhan', description: '', parentRoleId: null },
  ]);
  assert.equal(tree.length, 2);
  assert.equal(tree[0].role.roleId, '1');
  assert.deepEqual(tree[0].children.map((c) => c.role.roleId), ['2', '3']);
  assert.equal(tree[1].role.roleId, '4');
});

test('mock pagination page=1/2/3 limit=1, empty list, user details, edit, and delete', async () => {
  const { clock, feature } = qaHarness('happy');
  feature.activate(makeAccess({ accountId: '44', role: 'admin' }, clock), keyA, true, 1);
  await feature.open();

  await feature.loadUsers(1, 1);
  assert.equal(feature.getSnapshot().usersPage?.content.length, 1);
  assert.equal(feature.getSnapshot().usersPage?.content[0].userId, '41');
  assert.equal(feature.getSnapshot().usersPage?.totalElements, 2);
  assert.equal(feature.getSnapshot().usersPage?.totalPages, 2);

  await feature.loadUsers(2, 1);
  assert.equal(feature.getSnapshot().usersPage?.content.length, 1);
  assert.equal(feature.getSnapshot().usersPage?.content[0].userId, '42');

  await feature.loadUsers(3, 1);
  assert.equal(feature.getSnapshot().usersPage?.content.length, 0);
  assert.equal(feature.getSnapshot().usersPage?.totalElements, 2);

  const detail = await feature.inspectUser('41');
  assert.equal(detail?.userId, '41');
  assert.equal(detail?.isActive, true);

  const edited = await feature.editUser('41', { fullName: 'Nguyễn An Updated', roleId: '4', isActive: '0' });
  assert.equal(edited.ok, true);
  assert.equal(edited.user?.isActive, false);

  const deleted = await feature.deleteUser('41');
  assert.equal(deleted.ok, true);

  // Empty fixture
  const emptyHarness = qaHarness('empty');
  emptyHarness.feature.activate(makeAccess({ accountId: '44', role: 'admin' }, emptyHarness.clock), keyA, true, 1);
  await emptyHarness.feature.open();
  assert.deepEqual(emptyHarness.feature.getSnapshot().usersPage?.content, []);
  assert.equal(emptyHarness.feature.getSnapshot().usersPage?.totalElements, 0);
});

test('sequential onboarding preserves person_id on createUser failure and retries without re-creating person', async () => {
  let createPersonCalls = 0;
  let createUserCalls = 0;
  const { clock, source, cache } = qaHarness('user-create-fail');
  const spySource = new Proxy(source, {
    get(target, prop) {
      const value = target[prop];
      if (prop === 'createPerson') {
        return (...args) => {
          createPersonCalls += 1;
          return value.apply(target, args);
        };
      }
      if (prop === 'createUser') {
        return (...args) => {
          createUserCalls += 1;
          return value.apply(target, args);
        };
      }
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
  const feature = new AdminRbacFeature('mock', 'qa', new AdminRbacRepository(spySource), cache, makeTopologyReader());
  feature.activate(makeAccess({ accountId: '44', role: 'admin' }, clock), keyA, true, 1);
  await feature.open();

  // Step 1: Create person -> person_id = 52
  const pRes = await feature.createPerson({ fullName: 'Trần Bình (QA)', phoneNumber: '0900000099', gender: 'Nam' });
  assert.equal(pRes.ok, true);
  const personId = pRes.person.personId;
  assert.equal(createPersonCalls, 1);

  // Step 2 (attempt 1): Fails with 500 -> person_id must remain preserved
  const uFail = await feature.createUser({
    personId,
    roleId: '2',
    username: '0900000099',
    password: 'Demo-only-99',
  });
  assert.equal(uFail.ok, false);
  assert.equal(feature.getSnapshot().onboarding.person?.personId, personId);
  assert.equal(createPersonCalls, 1);
  assert.equal(createUserCalls, 1);

  // Step 2 (retry): Reuses preserved person_id, does NOT recreate person
  const uOk = await feature.createUser({
    personId: feature.getSnapshot().onboarding.person.personId,
    roleId: '2',
    username: '0900000099',
    password: 'Demo-only-99',
  });
  assert.equal(uOk.ok, true);
  assert.equal(uOk.user.personId, personId);
  assert.equal(createPersonCalls, 1);
  assert.equal(createUserCalls, 2);

  // Step 3: Create staff with active F23 branch_id='1'
  const staffRes = await feature.createStaff({ personId, branchId: '1' });
  assert.equal(staffRes.ok, true);
  assert.equal(staffRes.staff?.branchId, '1');

  // Step 4: Assign user to F23 branch/department/room (mock QA)
  const assignRes = await feature.assignUser({
    userId: uOk.user.userId,
    branchId: '1',
    departmentId: '101',
    roomId: '11',
  });
  assert.equal(assignRes.ok, true);
  assert.equal(assignRes.assignment?.roomId, '11');

  // Step 5: Set role permissions replaces entire set and reloads via GET
  const permRes = await feature.setRolePermissions('2', ['1', '2', '3']);
  assert.equal(permRes.ok, true);
  assert.equal(permRes.permissions?.length, 3);
});

test('POST /roles/{role_id}/permissions replaces full permission set and reload confirms removed permission is gone', async () => {
  const { clock, feature } = qaHarness('happy');
  feature.activate(makeAccess({ accountId: '44', role: 'admin' }, clock), keyA, true, 1);
  await feature.open();

  // Replace role 2 permissions ['1', '2'] -> ['2']
  const replaced = await feature.setRolePermissions('2', ['2']);
  assert.equal(replaced.ok, true);
  assert.deepEqual(replaced.permissions?.map((p) => p.permissionId), ['2']);
  assert.deepEqual(feature.getSnapshot().rolePermissions?.map((p) => p.permissionId), ['2']);

  // Create new role with parent_role_id='1' and verify tree
  const roleRes = await feature.createRole({ roleName: 'le_tan', description: 'Lễ tân', parentRoleId: '1' });
  assert.equal(roleRes.ok, true);
  const adminNode = feature.getSnapshot().roleTree.find((n) => n.role.roleId === '1');
  assert.equal(adminNode?.children.some((c) => c.role.roleName === 'le_tan'), true);

  // Create, edit, and delete permission; revoke single role permission
  const permCreate = await feature.createPermission({ permissionName: 'export_reports', description: 'Xuất báo cáo', groupName: 'REPORT' });
  assert.equal(permCreate.ok, true);
  const permEdit = await feature.editPermission(permCreate.permission.permissionId, { permissionName: 'export_reports_v2', description: 'Mới' });
  assert.equal(permEdit.ok, true);
  const permDel = await feature.deletePermission(permCreate.permission.permissionId);
  assert.equal(permDel.ok, true);

  const revoke = await feature.deleteRolePermission('2', '2');
  assert.equal(revoke.ok, true);
  assert.deepEqual(feature.getSnapshot().rolePermissions, []);
});

test('client validation returns exact message with 0 mutations on invalid person, role, duplicate permissions, or inactive F23 branch', async () => {
  let mutationCalls = 0;
  const { clock, source, cache } = qaHarness('happy');
  const spySource = new Proxy(source, {
    get(target, prop) {
      const value = target[prop];
      if (typeof value === 'function' && /^(create|edit|delete|assign|set)/.test(String(prop))) {
        return (...args) => {
          mutationCalls += 1;
          return value.apply(target, args);
        };
      }
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
  const feature = new AdminRbacFeature('mock', 'qa', new AdminRbacRepository(spySource), cache, makeTopologyReader());
  feature.activate(makeAccess({ accountId: '44', role: 'admin' }, clock), keyA, true, 1);
  await feature.open();

  // Invalid phone
  const p1 = await feature.createPerson({ fullName: 'A', phoneNumber: '123' });
  assert.equal(p1.ok, false);
  assert.equal(feature.getSnapshot().error, adminRbacValidationMessage);

  // Missing person_id / invalid role_id
  const u1 = await feature.createUser({ personId: '', roleId: '999', username: 'u1', password: 'p1' });
  assert.equal(u1.ok, false);
  assert.equal(feature.getSnapshot().error, adminRbacValidationMessage);

  // Duplicate permission_ids
  const rp1 = await feature.setRolePermissions('2', ['1', '1']);
  assert.equal(rp1.ok, false);
  assert.equal(feature.getSnapshot().error, adminRbacValidationMessage);

  // Inactive F23 branch '4' for staff
  const st1 = await feature.createStaff({ personId: '1041', branchId: '4' });
  assert.equal(st1.ok, false);
  assert.equal(feature.getSnapshot().error, adminRbacValidationMessage);

  assert.equal(mutationCalls, 0);
});

test('non-admin roles can read own role permissions but are blocked (403/3102) on other roles, admin mutations, and drmayday://admin-rbac', async () => {
  for (const [accountId, role, roleId] of [['41', 'benh_nhan', 4], ['42', 'bac_si', 2], ['43', 'dieu_duong', 3]]) {
    const { clock, repo, feature } = qaHarness('happy');
    const access = makeAccess({ accountId, role }, clock);
    const scope = { environment: 'qa', source: 'mock', accountId, role, roleId: String(roleId) };
    feature.activate(access, keyA, true, roleId);
    await feature.loadMyPermissions(true);

    // Can read own role permissions
    assert.equal((feature.getSnapshot().myPermissions?.length ?? 0) > 0, true);

    // Blocked from admin mutations via feature
    const res = await feature.setRolePermissions(String(roleId), ['1']);
    assert.equal(res.ok, false);
    assert.equal(res.issue, 'forbidden');

    // Blocked from reading another role's permissions via repository
    await assert.rejects(
      () => repo.getRolePermissions(access, scope, '1', new AbortController().signal),
      (err) => err.issue === 'forbidden' && err.code === '3102' && err.status === 403,
    );

    // Blocked from listing users via repository
    await assert.rejects(
      () => repo.listUsers(access, scope, 1, 20, new AbortController().signal),
      (err) => err.issue === 'forbidden' && err.code === '3102' && err.status === 403,
    );
  }
});

test('remote admin loads departments and rooms for the selected branch', async () => {
  const branchId = '3';
  const department = { departmentId: '12', branchId, name: 'QA department' };
  const room = { roomId: '19', branchId, departmentId: department.departmentId, name: 'QA room' };
  const repository = new AdminRbacRepository(new MockAdminRbacSource('happy', 0));
  const feature = new AdminRbacFeature('remote', 'qa', repository, new AdminRbacCache(encryptedStorage()), {
    listBranches: async () => [],
    listDepartments: async (_access, selected) => {
      assert.equal(selected, branchId);
      return [department];
    },
    listRooms: async (_access, selected) => {
      assert.equal(selected, branchId);
      return [room];
    },
  });
  feature.activate(makeAccess({ accountId: '44', role: 'admin' }, { now: baseTime }), keyA, true, 1);

  await feature.loadTopologyForBranch(branchId);

  assert.deepEqual(feature.getSnapshot().departments, [department]);
  assert.deepEqual(feature.getSnapshot().rooms, [room]);
});

test('remote mode uses the official F24 endpoints and propagates server errors', async () => {
  const calls = [];
  const assignment = { user_id: '41', branch_id: '1', department_id: '101', room_id: '11' };
  const role = { role_id: '88', role_name: 'qa_role', role_description: null, display_name: 'QA Role' };
  const permission = { permission_id: '89', permission_name: 'view_medical_records', description: null };
  const fakeFetch = async (url, options) => {
    calls.push({ url, method: options.method, body: options.body ? JSON.parse(options.body) : undefined });
    const parsed = new URL(url);
    const path = parsed.pathname;
    const { method } = options;
    const respond = (data, status = 200) => ({
      status, json: async () => ({ code: '1000', data }),
    });
    if (path === '/api/v1/admin/users/41' && method === 'DELETE') return respond({});
    if (path === '/api/v1/roles') return method === 'POST' ? respond(role, 201) : respond({ items: [role], page: 1, total_pages: 1 });
    if (path === '/api/v1/permissions') return method === 'POST' ? respond(permission, 201) : respond({ items: [permission], page: 1, total_pages: 1 });
    if (path === '/api/v1/roles/1/permissions') return respond({ permissions: [permission] });
    if (path === '/api/v1/admin/users/41/role' && method === 'PUT') return respond({});
    if (path === '/api/v1/admin/users' && options.method === 'GET') {
      return {
        status: 200,
        json: async () => ({
          code: '1000',
          message: 'Thành công',
          data: {
            items: [{ user_id: '41', full_name: 'Nguyễn An', phone: '0900000041', role_id: '4', is_active: '1', created_at: '2026-11-25 02:00:00', updated_at: '2026-11-25 02:00:00' }],
            page: 1,
            total_items: 1,
            total_pages: 1,
          },
        }),
      };
    }
    if (path === '/api/v1/admin/users/41' && options.method === 'GET') {
      return {
        status: 200,
        json: async () => ({
          code: '1000',
          message: 'Thành công',
          data: { user_id: '41', full_name: 'Nguyễn An', phone: '0900000041', role_id: '4', is_active: '1', created_at: '2026-11-25 02:00:00', updated_at: '2026-11-25 02:00:00' },
        }),
      };
    }
    if (path === '/api/v1/admin/persons' && options.method === 'POST') {
      return {
        status: 201,
        json: async () => ({
          code: '1000',
          message: 'Tạo thành công',
          data: { person_id: 52, full_name: 'Nguyễn An', phone_number: '0900000041', created_at: '2026-11-25T02:00:00Z', updated_at: '2026-11-25T02:00:00Z' },
        }),
      };
    }
    if (path === '/api/v1/admin/users' && options.method === 'POST') {
      return {
        status: 201,
        json: async () => ({
          code: '1000',
          message: 'Tạo thành công',
          data: { user_id: 41, person_id: 52, role_id: 4, username: 'qa41', is_active: true, created_at: '2026-11-25T02:00:00Z', updated_at: '2026-11-25T02:00:00Z' },
        }),
      };
    }
    if (path === '/api/v1/admin/patients' && options.method === 'POST') {
      return {
        status: 201,
        json: async () => ({ code: '1000', message: 'Tạo thành công', data: { person_id: 52, his_code: 'HIS-52', occupation: 'Khac' } }),
      };
    }
    if (path === '/api/v1/admin/staff' && options.method === 'POST') {
      return {
        status: 201,
        json: async () => ({ code: '1000', message: 'Tạo thành công', data: { person_id: 52, branch_id: 1 } }),
      };
    }
    if (path === '/api/v1/admin/users/41' && options.method === 'PUT') {
      return {
        status: 200,
        json: async () => ({
          code: '1000',
          message: 'Thành công',
          data: { user_id: '41', full_name: 'Updated', phone: '0900000041', role_id: '4', is_active: '1', created_at: '2026-11-25 02:00:00', updated_at: '2026-11-25 02:00:00' },
        }),
      };
    }
    if (path === '/api/v1/permissions/1' && options.method === 'PUT') {
      return {
        status: 200,
        json: async () => ({ code: '1000', message: 'Thành công', data: { permission_id: '1', permission_name: 'view_v2', description: 'D', group_name: 'G' } }),
      };
    }
    if (path === '/api/v1/permissions/1' && options.method === 'DELETE') {
      return { status: 200, json: async () => ({ code: '1000', message: 'Thành công' }) };
    }
    if (path === '/api/v1/roles/4/permissions' && options.method === 'PUT') {
      return { status: 200, json: async () => ({ code: '1000', message: 'Thành công' }) };
    }
    if (path === '/api/v1/roles/4/permissions' && options.method === 'GET') {
      return {
        status: 200,
        json: async () => ({ code: '1000', message: 'Thành công', data: [{ permission_id: '1', permission_name: 'view_medical_records', description: 'D', group_name: 'G' }] }),
      };
    }
    if (path === '/api/v1/roles/4/permissions/1' && options.method === 'DELETE') {
      return { status: 200, json: async () => ({ code: '1000', message: 'Thành công' }) };
    }
    return { status: 500, json: async () => ({ code: '9999', message: 'Lỗi hệ thống nội bộ' }) };
  };

  const clock = { now: baseTime };
  const remoteSource = new RemoteAdminRbacSource('https://api.example.test', fakeFetch, false);
  const repo = new AdminRbacRepository(remoteSource);
  const access = makeAccess({ accountId: '44', role: 'admin' }, clock);
  const scope = { environment: 'https://api.example.test', source: 'remote', accountId: '44', role: 'admin', roleId: '1' };
  const signal = new AbortController().signal;

  assert.equal((await repo.listUsers(access, scope, 1, 20, signal)).content.length, 1);
  assert.equal((await repo.getUserDetails(access, scope, '41', signal)).userId, '41');
  assert.equal((await repo.createPerson(access, scope, { full_name: 'Nguyễn An', phone_number: '0900000041' }, signal)).personId, '52');
  assert.equal((await repo.createUser(access, scope, { person_id: 52, role_id: 4, username: 'qa41', password: 'p', is_active: true }, signal)).userId, '41');
  assert.equal(typeof calls.at(-1).body.person_id, 'number');
  assert.equal(typeof calls.at(-1).body.is_active, 'boolean');
  assert.equal((await repo.createPatient(access, scope, { person_id: 52, his_code: 'HIS-52' }, signal)).personId, '52');
  assert.equal((await repo.createStaff(access, scope, { person_id: 52, branch_id: 1 }, signal)).branchId, '1');
  assert.equal((await repo.editUser(access, scope, '41', { role_id: '4', is_active: '1' }, signal)).fullName, 'Nguyễn An');
  assert.ok(calls.some(call => call.url.endsWith('/users/41/role') && call.method === 'PUT'));
  assert.ok(calls.some(call => call.url.endsWith('/users/41') && call.method === 'PUT' && call.body.is_active === true));
  assert.equal((await repo.editPermission(access, scope, '1', { permission_name: 'view_v2' }, signal)).permissionName, 'view_v2');
  await assert.rejects(() => repo.deletePermission(access, scope, '1', signal), { issue: 'forbidden' });
  await repo.setRolePermissions(access, scope, '4', { permission_ids: ['1'] }, signal);
  assert.equal((await repo.getRolePermissions(access, scope, '4', signal)).length, 1);
  await repo.deleteRolePermission(access, scope, '4', '1', signal);

  await repo.deleteUser(access, scope, '41', signal);
  await assert.rejects(() => repo.assignUser(access, scope, assignment, signal), { issue: 'forbidden' });
  assert.equal((await repo.createRole(access, scope, { role_name: role.role_name, parent_role_id: '2' }, signal)).parentRoleId, null);
  assert.equal((await repo.listRoles(access, scope, signal))[0].roleId, '88');
  await assert.rejects(() => repo.createPermission(access, scope, { permission_name: permission.permission_name }, signal), { issue: 'forbidden' });
  assert.equal((await repo.listPermissions(access, scope, signal))[0].permissionId, '89');
  assert.equal((await repo.getOwnPermissions(access, scope, signal))[0].permissionName, 'view_medical_records');
  assert.equal(calls.length, 18);
  await assert.rejects(() => repo.deleteUser(access, scope, '99', signal), (e) => e.issue === 'server');
  assert.equal(calls.length, 19);
});

test('BE error codes 3007/3011-3015/malformed preserve cache and 401 locks session', async () => {
  let invalidated = null;
  const storage = encryptedStorage();
  const clock = { now: baseTime };
  const okFeature = new AdminRbacFeature('mock', 'qa', new AdminRbacRepository(new MockAdminRbacSource('happy', 0)), new AdminRbacCache(storage));
  okFeature.activate(makeAccess({ accountId: '44', role: 'admin' }, clock), keyA, true, 1);
  await okFeature.open();

  // Duplicate patient (3012) & duplicate staff (3013) & person not found (3014)
  const dupPatient = await okFeature.createPatient({ personId: '1041', hisCode: 'HIS-NEW' });
  assert.equal(dupPatient.issue, 'person-has-patient');
  const dupStaff = await okFeature.createStaff({ personId: '1042', branchId: '1' });
  assert.equal(dupStaff.issue, 'person-has-staff');
  const missingPerson = await okFeature.createUser({ personId: '9999', roleId: '4', username: 'u9999', password: 'p' });
  assert.equal(missingPerson.issue, 'person-not-found');
  const dupAccount = await okFeature.createUser({ personId: '1041', roleId: '4', username: 'u1041', password: 'p' });
  assert.equal(dupAccount.issue, 'person-has-user');

  // Malformed response must keep confirmed cache
  const badFeature = new AdminRbacFeature('mock', 'qa', new AdminRbacRepository(new MockAdminRbacSource('malformed', 0)), new AdminRbacCache(storage));
  badFeature.activate(makeAccess({ accountId: '44', role: 'admin' }, clock), keyA, true, 1);
  await badFeature.open();
  await badFeature.refresh(true);
  assert.equal(badFeature.getSnapshot().usersPage?.content.length, 2);
  assert.match(badFeature.getSnapshot().error ?? '', /không đúng định dạng/i);

  // 401 locks session
  const unauthFeature = new AdminRbacFeature('mock', 'qa', new AdminRbacRepository(new MockAdminRbacSource('unauthorized', 0)), new AdminRbacCache(storage));
  unauthFeature.activate(makeAccess({ accountId: '44', role: 'admin' }, clock, (issue) => { invalidated = issue; }), keyA, true, 1);
  await unauthFeature.open();
  await unauthFeature.refresh(true);
  assert.equal(invalidated, 'expired');
});

test('slow double-submit applies once, offline blocks mutations, and offline-after reconciles strictly via GET', async () => {
  const { clock, feature } = qaHarness('slow', { delay: 30 });
  feature.activate(makeAccess({ accountId: '44', role: 'admin' }, clock), keyA, true, 1);
  await feature.open();
  const before = feature.getSnapshot().roles.length;

  const [first, second] = await Promise.all([
    feature.createRole({ roleName: 'role_slow', description: 'Slow' }),
    feature.createRole({ roleName: 'role_slow', description: 'Slow' }),
  ]);
  assert.equal(first.ok, true);
  assert.equal(second.ok, false);
  assert.equal(feature.getSnapshot().roles.length, before + 1);

  // Offline blocks role permission change & assignment immediately
  feature.setOnline(false);
  const offPerm = await feature.setRolePermissions('2', ['1']);
  assert.equal(offPerm.ok, false);
  assert.equal(offPerm.issue, 'unsent');
  const offAssign = await feature.assignUser({ userId: '42', branchId: '1', departmentId: '101', roomId: '11' });
  assert.equal(offAssign.ok, false);
  assert.equal(offAssign.issue, 'unsent');

  // offline-after reconciles strictly via GET (no replay of POST)
  let postCount = 0;
  const oa = qaHarness('offline-after', { delay: 0 });
  const spy = new Proxy(oa.source, {
    get(target, prop) {
      const value = target[prop];
      if (prop === 'setRolePermissions') {
        return (...args) => {
          postCount += 1;
          return value.apply(target, args);
        };
      }
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
  const oaFeature = new AdminRbacFeature('mock', 'qa', new AdminRbacRepository(spy), oa.cache);
  oaFeature.activate(makeAccess({ accountId: '44', role: 'admin' }, oa.clock), keyA, true, 1);
  await oaFeature.open();

  const res = await oaFeature.setRolePermissions('2', ['2']);
  assert.equal(res.ok, false);
  assert.equal(res.issue, 'offline-after');
  assert.equal(postCount, 1);

  const reconciled = await oaFeature.reconcilePending();
  assert.equal(reconciled, 'confirmed');
  assert.equal(postCount, 1);
  assert.deepEqual(oaFeature.getSnapshot().rolePermissions?.map((p) => p.permissionId), ['2']);
});

test('AES-256-GCM cache isolates by account/role, expires after 24h, and offline logout wipes RAM/cache and blocks drmayday://admin-rbac', async () => {
  let storedSession = null;
  const adminStorage = encryptedStorage();
  const clock = { now: baseTime };
  const adminCache = new AdminRbacCache(adminStorage);
  const adminFeature = new AdminRbacFeature('mock', 'qa', new AdminRbacRepository(new MockAdminRbacSource('happy', 0)), adminCache);

  const sessionStore = new SecureSessionStore(
    {
      read: async () => storedSession,
      write: async (v) => { storedSession = v; },
      remove: async () => { storedSession = null; },
    },
    'auth-login:mock',
    async () => { await adminCache.clear(); },
  );

  const auth = new AuthSession(
    new AuthRepository(new MockDataSource()),
    sessionStore,
    undefined,
    undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    undefined, undefined, undefined, undefined, undefined, undefined, undefined,
    undefined, undefined, undefined, undefined, undefined, undefined,
    {
      supports: canReadOwnPermissions,
      createKey: async () => keyA,
      activate: (access, key, online, roleId) => adminFeature.activate(access, key, online, roleId),
      setOnline: (online) => adminFeature.setOnline(online),
      open: () => adminFeature.open(),
      leave: () => adminFeature.leave(),
      refresh: () => adminFeature.refresh(),
      stop: () => adminFeature.stop(),
    },
  );

  await auth.start();

  // Non-admin (benh_nhan) is blocked from drmayday://admin-rbac
  const patient = mockAccounts.find((a) => a.role === 'benh_nhan');
  await auth.login({ phone: patient.phone, password: mockPassword });
  assert.equal(auth.getSnapshot().phase, 'private');
  assert.equal(auth.getSnapshot().account.roleId, 4);
  auth.openLink('drmayday://admin-rbac');
  assert.equal(auth.getSnapshot().route, 'home');
  await auth.logout();

  // Admin logs in, opens via deep link, caches admin users list
  const admin = mockAccounts.find((a) => a.role === 'admin');
  await auth.login({ phone: admin.phone, password: mockPassword });
  auth.openLink('drmayday://admin-rbac');
  assert.equal(auth.getSnapshot().route, 'admin-rbac');
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(adminFeature.getSnapshot().usersPage?.content.length, 2);
  assert.notEqual(adminStorage.raw(), undefined);

  // Different key/account cannot decrypt admin cache
  const otherFeature = new AdminRbacFeature('mock', 'qa', new AdminRbacRepository(new MockAdminRbacSource('offline-before', 0)), adminCache);
  otherFeature.activate(makeAccess({ accountId: '41', role: 'benh_nhan' }, clock), keyB, false, 4);
  await otherFeature.loadMyPermissions(false);
  assert.equal(otherFeature.getSnapshot().usersPage, undefined);

  // Offline logout wipes RAM & encrypted disk cache and blocks deep link
  auth.setOnline(false);
  await auth.logout();
  assert.equal(auth.getSnapshot().phase, 'public');
  assert.equal(adminFeature.getSnapshot().usersPage, undefined);
  assert.equal(adminStorage.raw(), undefined);
  auth.openLink('drmayday://admin-rbac');
  assert.equal(auth.getSnapshot().phase, 'public');

  // Verify 24h retention expiry on tick
  const retFeature = new AdminRbacFeature('mock', 'qa', new AdminRbacRepository(new MockAdminRbacSource('happy', 0)), new AdminRbacCache(encryptedStorage()));
  retFeature.activate(makeAccess({ accountId: '44', role: 'admin' }, clock), keyA, true, 1);
  await retFeature.open();
  assert.equal(retFeature.getSnapshot().usersPage?.content.length, 2);
  clock.now += adminRbacRetention + 1_000;
  retFeature.tick();
  assert.equal(retFeature.getSnapshot().usersPage, undefined);
});

test('admin catalog scopes search, detail, edit and role deletion to official routes', async () => {
  const calls = [];
  const source = new RemoteAdminRbacSource('https://api.example.test', async (url, request) => {
    const { pathname, searchParams } = new URL(url);
    calls.push([request.method, pathname]);
    const data = searchParams.has('page') ? { page: 1, total_pages: 1, items: [{ person_id: 8 }] } :
      request.method === 'DELETE' ? undefined : { person_id: 8 };
    return { status: 200, json: async () => ({ code: '1000', message: 'OK', data }) };
  });
  const repo = new AdminRbacRepository(source);
  const scope = { accountId: '44', role: 'admin', source: 'remote', environment: 'test' };
  const access = makeAccess(scope, { now: baseTime });
  const request = op => repo.catalog(access, scope, op, new AbortController().signal);
  for (const kind of ['patients', 'staff', 'persons', 'roles', 'permissions']) {
    await request({ method: 'GET', kind, page: 1, keyword: 'test' });
    await request({ method: 'GET', kind, id: '8' });
  }
  await request({ method: 'PUT', kind: 'staff', id: '8', body: { branch_id: 2 } });
  await request({ method: 'DELETE', kind: 'roles', id: '8' });
  assert.deepEqual(calls.slice(-2), [['PUT', '/api/v1/admin/staff/8'], ['DELETE', '/api/v1/roles/8']]);
  assert.deepEqual(calls[0], ['GET', '/api/v1/admin/patients']);
  assert.deepEqual(calls[9], ['GET', '/api/v1/permissions/8']);
});
