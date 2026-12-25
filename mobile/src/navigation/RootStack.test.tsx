import { pack, response, result as screeningResult, uuid } from '@/features/triage/__fixtures__/screening';
import * as config from '@/features/triage/api/config';
import * as environment from '@/core/config/environment';
import { useState, useSyncExternalStore } from 'react';
import { AppState, Text } from 'react-native';
import { join } from 'node:path';
import { renderRouter, screen, act, fireEvent } from 'expo-router/testing-library';
import { router } from 'expo-router';

import * as logout from '@/features/account/session/Logout';
import { FormSheet } from '@/shared/forms/FormSheet';
import { treeFor, permits } from '@/core/policy/access';
import { redirectSystemPath } from '../app/+native-intent';
import { href } from './routes';

jest.mock('expo-crypto', () => ({ randomUUID: () => 'a3456789-1234-4234-8234-123456789abc' }));
const mockRead = jest.fn(async (): Promise<unknown> => undefined);
const mockSave = jest.fn(async (_value: unknown) => { });
jest.mock('@/platform/vault', () => ({ createVault: () => ({ read: mockRead, save: mockSave, clear: async () => { } }) }));
jest.mock('expo-screen-capture', () => ({ enableAppSwitcherProtectionAsync: async () => { }, preventScreenCaptureAsync: async () => { } }));

beforeEach(() => { AppState.currentState = 'active'; mockSave.mockClear(); });
afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });

test.each(['guest', 'restoring', 'expired', 'refreshing', 'storage'])('%s cannot access private tabs', phase => {
  expect(treeFor(phase, 'PATIENT', 'attached')).toBe('public');
});

test('entry cannot be inferred from role or URL and doctor role is rejected from mobile', () => {
  expect(treeFor('active', 'DOCTOR', 'attached')).toBe('public');
  expect(treeFor('active', 'DOCTOR', 'triage')).toBe('public');
  expect(treeFor('active', 'admin', 'attached')).toBe('public');
  expect(treeFor('active', 'PATIENT', 'triage')).toBe('public');
  expect(treeFor('active', 'PATIENT', 'attached')).toBe('patient');
  expect(permits('patient', 'HOME')).toBe(true);
  expect(permits('patient', 'J')).toBe(true);
  expect(permits('patient', 'H')).toBe(true);
  expect(permits('patient', 'N')).toBe(true);
  expect(permits('patient', 'A')).toBe(true);
  expect(permits('public', 'A')).toBe(false);
  for (const initial of [true, false]) expect(redirectSystemPath({ initial, path: '/records?role=DOCTOR' })).toBe('/');
});

const app = join(__dirname, '../app');

test.each([
  ['PATIENT', true, '/home'],
  ['PATIENT', undefined, '/'],
] as const)('cold launch restores %s with screening marker %s', async (role, screeningAttached, path) => {
  mockRead.mockResolvedValueOnce({
    token_type: 'Bearer', access_token: 'a', refresh_token: 'r', expires_in: 60,
    refresh_expires_in: 3600, started: Date.now(), screeningAttached,
    user: { role_name: role, is_active: true, user_id: 1, person_id: 2 }
  });
  const result = await renderRouter(app);
  await act(async () => { jest.advanceTimersByTime(500); });
  expect(result.getPathname()).toBe(path);
  if (path !== '/') expect(screen.queryByRole('header', { name: 'Sàng lọc' })).toBeNull();
});

test('real provider starts on public T even for an external account URL', async () => {
  await renderRouter(app, { initialUrl: '/account' });
  expect(screen.getByRole('header', { name: 'Sàng lọc' })).toBeVisible();
  expect(screen.getAllByRole('checkbox', { checked: false })).toHaveLength(4);
  expect(screen.getByRole('button', { name: 'Không có dấu hiệu nào' })).toBeVisible();
  expect(screen.queryByText('Tài khoản')).toBeNull();
  expect(router.canGoBack()).toBe(false);
});

test('isolated patient stack switches tabs and resets on logout', async () => {
  const provider = jest.requireActual<typeof import('./providers/SessionProvider')>('./providers/SessionProvider');
  const hook = jest.spyOn(provider, 'useSession');

  let signedIn = true;
  const listeners = new Set<() => void>();
  function signOut() {
    signedIn = false;
    listeners.forEach(notify => notify());
  }
  hook.mockImplementation(function useFixture() {
    const signed = useSyncExternalStore(notify => {
      listeners.add(notify);
      return () => { listeners.delete(notify); };
    }, () => signedIn);
    return signed
      ? ({ tree: 'patient', phase: 'active', generation: 2 } as unknown as ReturnType<typeof provider.useSession>)
      : ({ tree: 'public', phase: 'guest', generation: 3 } as unknown as ReturnType<typeof provider.useSession>);
  });

  const result = await renderRouter(app);
  expect(screen.getAllByText('Trang chủ').length).toBeGreaterThan(0);
  await act(async () => { jest.advanceTimersByTime(500); });
  expect(result.getPathname()).toBe('/home');
  await act(async () => { router.navigate(href('A')); });
  expect(result.getPathname()).toBe('/account');
  await act(async () => { signOut(); });
  expect(result.getPathname()).toBe('/');
  expect(router.canGoBack()).toBe(false);
  expect(screen.queryByText('Tài khoản')).toBeNull();
});

// test-renderer's reconciler lacks React 19.3 effect events.
jest.mock('react', () => {
  const react = jest.requireActual<typeof import('react')>('react');
  return {
    ...react, useEffectEvent: function useEvent(callback: (...args: unknown[]) => unknown) {
      const ref = react.useRef(callback);
      react.useLayoutEffect(() => { ref.current = callback; });
      return react.useCallback((...args: unknown[]) => ref.current(...args), []);
    }
  };
});

test('login remains available after declining a call', async () => {
  jest.spyOn(environment, 'readEnvironment').mockReturnValue({ name: 'development', origin: 'https://example.test' });
  jest.spyOn(config, 'approvedPack').mockReturnValue(pack);
  jest.spyOn(global, 'fetch').mockResolvedValueOnce(response(200, pack))
    .mockImplementationOnce(async (_, init) => response(201, screeningResult(JSON.parse(String(init?.body)))));
  await renderRouter(app);
  await fireEvent.press(screen.getByText('Description 0'));
  await fireEvent.press(screen.getByText('Từ chối gọi'));
  await fireEvent.press(screen.getByText('Đăng nhập ngay'));
  expect(screen.getByRole('header', { name: 'Đăng nhập' })).toBeVisible();
});

test('doctor login on mobile is rejected with Doctor Web App notice', async () => {
  jest.spyOn(environment, 'readEnvironment').mockReturnValue({ name: 'development', origin: 'https://example.test' });
  const data = { token_type: 'Bearer', access_token: 'a', refresh_token: 'r', expires_in: 60, refresh_expires_in: 3600, user: { role_name: 'bac_si', is_active: true, user_id: 1, person_id: 2 } };
  jest.spyOn(global, 'fetch').mockImplementation(async url => ({ status: 200, json: async () => ({ code: '1000', message: '', data: String(url).endsWith('/login') ? data : undefined }) } as Response));
  const result = await renderRouter(app);
  await fireEvent.press(screen.getByText('Đăng nhập ngay'));
  await fireEvent.changeText(screen.getByLabelText('Tên đăng nhập hoặc số điện thoại'), 'qa');
  await fireEvent.changeText(screen.getByLabelText('Mật khẩu'), 'test');
  await fireEvent.press(screen.getByRole('button', { name: 'Đăng nhập' }));
  await act(async () => { jest.advanceTimersByTime(500); });
  expect(screen.getByText(/ứng dụng Web dành cho bác sĩ/)).toBeVisible();
  expect(result.getPathname()).toBe('/login');
});

test('returning patient can sign in directly via Đăng nhập ngay when no red alert is selected', async () => {
  jest.spyOn(environment, 'readEnvironment').mockReturnValue({ name: 'development', origin: 'https://example.test' });
  const credentials = {
    token_type: 'Bearer', access_token: 'a', refresh_token: 'r', expires_in: 60, refresh_expires_in: 3600,
    user: { role_name: 'benh_nhan', is_active: true, user_id: 1, person_id: 2 }
  };
  const fetch = jest.spyOn(global, 'fetch').mockImplementation(async url => {
    if (String(url).endsWith('/config')) return response(200, pack);
    if (String(url).endsWith('/login')) return response(200, credentials);
    return response(200, {});
  });
  const result = await renderRouter(app);
  await fireEvent.press(screen.getByText('Đăng nhập ngay'));
  await fireEvent.changeText(screen.getByLabelText('Tên đăng nhập hoặc số điện thoại'), '0912345678');
  await fireEvent.changeText(screen.getByLabelText('Mật khẩu'), 'Secret123');
  await fireEvent.press(screen.getByRole('button', { name: 'Đăng nhập' }));
  await act(async () => { jest.advanceTimersByTime(500); });
  expect(result.getPathname()).toBe('/home');
  expect(fetch.mock.calls.filter(([url]) => String(url).endsWith('/red-alert'))).toHaveLength(0);
  expect(fetch.mock.calls.filter(([url]) => String(url).endsWith('/attach-patient'))).toHaveLength(0);
});

test('patient with red-alert warning cannot bypass triage via Đăng nhập ngay', async () => {
  jest.spyOn(environment, 'readEnvironment').mockReturnValue({ name: 'development', origin: 'https://example.test' });
  jest.spyOn(config, 'approvedPack').mockReturnValue(pack);
  const credentials = {
    token_type: 'Bearer', access_token: 'a', refresh_token: 'r', expires_in: 60, refresh_expires_in: 3600,
    user: { role_name: 'benh_nhan', is_active: true, user_id: 1, person_id: 2 }
  };
  jest.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
    if (String(url).endsWith('/config')) return response(200, pack);
    if (String(url).endsWith('/red-alert')) return response(201, screeningResult(JSON.parse(String(init?.body))));
    if (String(url).endsWith('/login')) return response(200, credentials);
    return response(200, {});
  });
  const result = await renderRouter(app);
  await fireEvent.press(screen.getByText('Description 0'));
  await fireEvent.press(screen.getByText('Từ chối gọi'));
  await fireEvent.press(screen.getByText('Đăng nhập ngay'));
  await fireEvent.changeText(screen.getByLabelText('Tên đăng nhập hoặc số điện thoại'), '0912345678');
  await fireEvent.changeText(screen.getByLabelText('Mật khẩu'), 'Secret123');
  await fireEvent.press(screen.getByRole('button', { name: 'Đăng nhập' }));
  await act(async () => { jest.advanceTimersByTime(500); });
  expect(result.getPathname()).toBe('/');
  expect(screen.getByText(/cảnh báo đỏ/i)).toBeVisible();
});

test.each(['PATIENT', 'restore', 'conflict', 'mismatch', 'leave', 'rotate', 'warning'])('negative route and owner guard %s', async mode => {
  jest.spyOn(environment, 'readEnvironment').mockReturnValue({ name: 'development', origin: 'https://example.test' });
  const remote = { ...pack, default_emergency_phone: config.approvedPack()?.default_emergency_phone };
  const credentials = {
    token_type: 'Bearer', access_token: 'a', refresh_token: 'r', expires_in: 60, refresh_expires_in: 3600,
    user: { role_name: 'benh_nhan', is_active: true, user_id: 1, person_id: 2 }
  };
  if (mode === 'restore') mockRead.mockResolvedValueOnce({ ...credentials, started: Date.now() });
  let body: Record<string, unknown> = {};
  let finish!: () => void;
  let rotated = false;
  const fetch = jest.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
    if (String(url).endsWith('/config')) return response(200, remote);
    if (String(url).endsWith('/login')) return response(200, credentials);
    if (String(url).endsWith('/refresh-token')) {
      rotated = true;
      return response(200, { ...credentials, access_token: 'a2', refresh_token: 'r2' });
    }
    if (String(url).endsWith('/red-alert')) {
      body = JSON.parse(String(init?.body));
      if (mode === 'warning') await new Promise<void>(resolve => { finish = resolve; });
      return response(201, screeningResult(body));
    }
    if (mode === 'rotate' && !rotated) return response(401, {}, '1002');
    return mode === 'conflict' ? response(409, {}, '1005') :
      response(200, { ...screeningResult(body), patient_id: mode === 'mismatch' ? 4 : 2 });
  });
  const result = await renderRouter(app, { initialUrl: '/diary' });
  expect(result.getPathname()).toBe('/');
  await fireEvent.press(screen.getByText('Không có dấu hiệu nào'));
  expect(screen.queryByText('Đăng nhập ngay')).toBeNull();
  await act(async () => { jest.advanceTimersByTime(500); });
  expect(body).toMatchObject({
    application_session_id: uuid, started_at: expect.stringMatching(/Z$/),
    completed_at: expect.stringMatching(/Z$/), ...Object.fromEntries(config.keys.map(key => [key, false]))
  });
  expect(body.confirmed_emergency_call).toBeUndefined();
  if (mode === 'warning') {
    await fireEvent.press(screen.getByText('Description 1'));
    await act(async () => { finish(); });
    expect(screen.getByText(pack.emergency_warning_message)).toBeVisible();
    expect(result.getPathname()).toBe('/');
    expect(fetch.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1);
    return;
  }
  if (mode === 'leave') {
    await fireEvent.press(screen.getByText('Về sàng lọc'));
    expect(result.getPathname()).toBe('/');
    expect(screen.getByText('Đăng nhập ngay')).toBeVisible();
    return;
  }
  if (mode !== 'restore') {
    await fireEvent.changeText(screen.getByLabelText('Tên đăng nhập hoặc số điện thoại'), 'qa');
    await fireEvent.changeText(screen.getByLabelText('Mật khẩu'), 'test');
    expect(screen.getByRole('header', { name: 'Đăng nhập' })).toBeVisible();
    await fireEvent.press(screen.getByRole('button', { name: 'Đăng nhập' }));
  }
  await act(async () => { jest.advanceTimersByTime(500); });
  const calls = fetch.mock.calls.filter(([url]) => String(url).endsWith('/attach-patient'));
  expect(calls).toHaveLength(1);
  expect(calls[0][0]).toContain('/' + uuid + '/attach-patient');
  if (mode === 'rotate') {
    expect(rotated).toBe(true);
    expect(result.getPathname()).toBe('/login');
    await fireEvent.press(screen.getByText('Thử lại'));
    expect(fetch.mock.calls.filter(([url]) => String(url).endsWith('/attach-patient'))).toHaveLength(2);
  }
  if (mode === 'conflict' || mode === 'mismatch') {
    expect(screen.getByText(/Không thể xác minh chủ/)).toBeVisible();
    expect(screen.queryByText('Thử lại')).toBeNull();
    expect(result.getPathname()).toBe('/login');
  } else {
    expect(result.getPathname()).toBe('/home');
    expect(mockSave).toHaveBeenLastCalledWith(expect.objectContaining({ screeningAttached: true }));
  }
  expect(router.canGoBack()).toBe(false);
});

test('real tab switch waits for discard and keeps the current tab on cancel', async () => {
  const provider = jest.requireActual<typeof import('./providers/SessionProvider')>('./providers/SessionProvider');
  jest.spyOn(provider, 'useSession').mockReturnValue({ tree: 'patient', phase: 'active', generation: 2 } as unknown as ReturnType<typeof provider.useSession>);
  jest.spyOn(logout, 'Logout').mockImplementation(function TestSheet() {
    const [visible, show] = useState(true);
    return <FormSheet visible={visible} heading="Sửa" dirty submitting={false}
      background={<Text>Nền</Text>} onCancel={() => show(false)} onSave={jest.fn()}>
      <Text>Bản nháp</Text>
    </FormSheet>;
  });
  const result = await renderRouter(app);
  await act(async () => { jest.advanceTimersByTime(500); });
  await fireEvent.press(screen.getByRole('tab', { name: 'Tài khoản' }));
  expect(result.getPathname()).toBe('/account');
  await fireEvent.press(screen.getByRole('tab', { name: 'Nhật ký' }));
  expect(result.getPathname()).toBe('/account');
  await fireEvent.press(screen.getByText('Tiếp tục chỉnh sửa'));
  expect(screen.getByText('Bản nháp')).toBeVisible();
  await fireEvent.press(screen.getByRole('tab', { name: 'Nhật ký' }));
  await fireEvent.press(screen.getByText('Bỏ thay đổi'));
  expect(result.getPathname()).toBe('/diary');
});
