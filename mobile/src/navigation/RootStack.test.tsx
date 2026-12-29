import { pack, response, result as screeningResult, uuid } from '@/features/triage/__fixtures__/screening';
import * as config from '@/features/triage/api/config';
import * as environment from '@/core/config/environment';
import { useState, useSyncExternalStore } from 'react';
import { AppState, Linking, Text } from 'react-native';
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
  const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => { });
  const result = await renderRouter(app);
  await act(async () => { jest.advanceTimersByTime(500); });
  expect(result.getPathname()).toBe(path);
  if (path !== '/') expect(screen.queryByRole('header', { name: 'Sàng lọc' })).toBeNull();
  const redirectWarnings = warnSpy.mock.calls.filter(args => String(args[0] ?? '').includes('redirectTo'));
  expect(redirectWarnings).toHaveLength(0);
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

test('red-alert screening transitions to login on proceed and attaches red-alert session to patient', async () => {
  jest.spyOn(environment, 'readEnvironment').mockReturnValue({ name: 'development', origin: 'https://example.test' });
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  const remote = { ...pack, default_emergency_phone: config.approvedPack()?.default_emergency_phone };
  const credentials = {
    token_type: 'Bearer', access_token: 'a', refresh_token: 'r', expires_in: 60, refresh_expires_in: 3600,
    user: { role_name: 'benh_nhan', is_active: true, user_id: 1, person_id: 2 }
  };
  let body: Record<string, unknown> = {};
  const fetch = jest.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
    if (String(url).endsWith('/config')) return response(200, remote);
    if (String(url).endsWith('/login')) return response(200, credentials);
    if (String(url).endsWith('/red-alert')) {
      body = JSON.parse(String(init?.body));
      return response(201, { ...screeningResult(body), recommended_emergency_phone: remote.default_emergency_phone });
    }
    if (String(url).endsWith('/attach-patient')) {
      return response(200, { ...screeningResult(body), recommended_emergency_phone: remote.default_emergency_phone, patient_id: 2 });
    }
    return response(200, {});
  });
  const result = await renderRouter(app);
  expect(screen.queryByText('Đăng nhập ngay')).toBeNull();
  await fireEvent.press(screen.getByText('Description 0'));
  await fireEvent.press(screen.getByText('Description 2'));
  expect(screen.queryByText(remote.emergency_warning_message)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Xác nhận' }));
  expect(screen.getByText(remote.emergency_warning_message)).toBeVisible();
  await fireEvent.press(screen.getByText('Đồng ý gọi'));
  await act(async () => { jest.advanceTimersByTime(100); });
  expect(screen.queryByText('Quay lại')).toBeNull();
  await fireEvent.press(screen.getByText('Đến đăng nhập'));
  await act(async () => { jest.advanceTimersByTime(500); });
  expect(result.getPathname()).toBe('/login');
  await fireEvent.changeText(screen.getByLabelText('Tên đăng nhập hoặc số điện thoại'), 'qa');
  await fireEvent.changeText(screen.getByLabelText('Mật khẩu'), 'test');
  await fireEvent.press(screen.getByRole('button', { name: 'Đăng nhập' }));
  await act(async () => { jest.advanceTimersByTime(500); });
  const attachCalls = fetch.mock.calls.filter(([url]) => String(url).endsWith('/attach-patient'));
  expect(attachCalls).toHaveLength(1);
  expect(attachCalls[0][0]).toContain('/' + uuid + '/attach-patient');
  expect(body).toMatchObject({
    [config.keys[0]]: true,
    [config.keys[2]]: true,
    confirmed_emergency_call: true,
    emergency_call_button_pressed: true,
  });
  expect(result.getPathname()).toBe('/home');
  expect(mockSave).toHaveBeenLastCalledWith(expect.objectContaining({ screeningAttached: true }));
});

test('proceeding directly to login from warning without dialing records declined call and attaches red-alert session after login', async () => {
  jest.spyOn(environment, 'readEnvironment').mockReturnValue({ name: 'development', origin: 'https://example.test' });
  const remote = { ...pack, default_emergency_phone: config.approvedPack()?.default_emergency_phone };
  const credentials = {
    token_type: 'Bearer', access_token: 'a', refresh_token: 'r', expires_in: 60, refresh_expires_in: 3600,
    user: { role_name: 'benh_nhan', is_active: true, user_id: 1, person_id: 2 }
  };
  let body: Record<string, unknown> = {};
  const fetch = jest.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
    if (String(url).endsWith('/config')) return response(200, remote);
    if (String(url).endsWith('/login')) return response(200, credentials);
    if (String(url).endsWith('/red-alert')) {
      body = JSON.parse(String(init?.body));
      return response(201, { ...screeningResult(body), recommended_emergency_phone: remote.default_emergency_phone });
    }
    if (String(url).endsWith('/attach-patient')) {
      return response(200, { ...screeningResult(body), recommended_emergency_phone: remote.default_emergency_phone, patient_id: 2 });
    }
    return response(200, {});
  });
  const result = await renderRouter(app);
  await fireEvent.press(screen.getByText('Description 0'));
  await fireEvent.press(screen.getByRole('button', { name: 'Xác nhận' }));
  expect(screen.queryByText('Từ chối gọi')).toBeNull();
  await fireEvent.press(screen.getByText('Đến đăng nhập'));
  await act(async () => { jest.advanceTimersByTime(500); });
  expect(result.getPathname()).toBe('/login');
  await fireEvent.changeText(screen.getByLabelText('Tên đăng nhập hoặc số điện thoại'), 'qa');
  await fireEvent.changeText(screen.getByLabelText('Mật khẩu'), 'test');
  await fireEvent.press(screen.getByRole('button', { name: 'Đăng nhập' }));
  await act(async () => { jest.advanceTimersByTime(500); });
  expect(fetch.mock.calls.filter(([url]) => String(url).endsWith('/attach-patient'))).toHaveLength(1);
  expect(body).toMatchObject({
    [config.keys[0]]: true,
    confirmed_emergency_call: false,
    emergency_call_button_pressed: false,
  });
  expect(result.getPathname()).toBe('/home');
});

test('doctor login on mobile is rejected with Doctor Web App notice after passing screening', async () => {
  jest.spyOn(environment, 'readEnvironment').mockReturnValue({ name: 'development', origin: 'https://example.test' });
  const remote = { ...pack, default_emergency_phone: config.approvedPack()?.default_emergency_phone };
  const data = { token_type: 'Bearer', access_token: 'a', refresh_token: 'r', expires_in: 60, refresh_expires_in: 3600, user: { role_name: 'bac_si', is_active: true, user_id: 1, person_id: 2 } };
  jest.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
    if (String(url).endsWith('/config')) return response(200, remote);
    if (String(url).endsWith('/red-alert')) return response(201, screeningResult(JSON.parse(String(init?.body))));
    if (String(url).endsWith('/login')) return response(200, data);
    return response(200, {});
  });
  const result = await renderRouter(app);
  await fireEvent.press(screen.getByText('Không có dấu hiệu nào'));
  await act(async () => { jest.advanceTimersByTime(500); });
  expect(result.getPathname()).toBe('/login');
  await fireEvent.changeText(screen.getByLabelText('Tên đăng nhập hoặc số điện thoại'), 'qa');
  await fireEvent.changeText(screen.getByLabelText('Mật khẩu'), 'test');
  await fireEvent.press(screen.getByRole('button', { name: 'Đăng nhập' }));
  await act(async () => { jest.advanceTimersByTime(500); });
  expect(screen.getByText(/ứng dụng Web dành cho bác sĩ/)).toBeVisible();
  expect(result.getPathname()).toBe('/login');
});

test('direct login route redirects back to screening until screening is completed', async () => {
  jest.spyOn(environment, 'readEnvironment').mockReturnValue({ name: 'development', origin: 'https://example.test' });
  const result = await renderRouter(app, { initialUrl: '/login' });
  expect(result.getPathname()).toBe('/');
  expect(screen.getByRole('header', { name: 'Sàng lọc' })).toBeVisible();
  expect(screen.queryByText('Đăng nhập ngay')).toBeNull();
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
    await fireEvent.press(screen.getByRole('button', { name: 'Xác nhận' }));
    await act(async () => { finish(); });
    expect(screen.getByText(pack.emergency_warning_message)).toBeVisible();
    expect(result.getPathname()).toBe('/');
    expect(fetch.mock.calls.filter(([, init]) => init?.method === 'POST')).toHaveLength(1);
    return;
  }
  if (mode === 'leave') {
    await fireEvent.press(screen.getByText('Về sàng lọc'));
    expect(result.getPathname()).toBe('/');
    expect(screen.queryByText('Đăng nhập ngay')).toBeNull();
    expect(screen.getByRole('button', { name: 'Không có dấu hiệu nào' })).toBeVisible();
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

test('open form sheet hides tab bar, guards dirty discard, and restores tab bar on close', async () => {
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
  // While a form sheet is open, TabBar is hidden and non-interactive behind the overlay.
  expect(screen.queryByRole('tab', { name: 'Nhật ký' })).toBeNull();
  expect(screen.getByTestId('sheet-overlay-host')).toBeVisible();

  await fireEvent.press(screen.getByTestId('form-sheet-scrim'));
  await fireEvent.press(screen.getByText('Tiếp tục chỉnh sửa'));
  expect(screen.getByText('Bản nháp')).toBeVisible();
  expect(screen.queryByRole('tab', { name: 'Nhật ký' })).toBeNull();

  await fireEvent.press(screen.getByTestId('form-sheet-scrim'));
  await fireEvent.press(screen.getByText('Bỏ thay đổi'));
  // Once sheet is dismissed, TabBar reappears and allows switching tabs.
  await fireEvent.press(screen.getByRole('tab', { name: 'Nhật ký' }));
  expect(result.getPathname()).toBe('/diary');
});
