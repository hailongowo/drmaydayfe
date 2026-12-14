import * as environment from '@/core/config/environment';
import { useState } from 'react';
import { AppState, Text } from 'react-native';
import { join } from 'node:path';
import { renderRouter, screen, act, fireEvent } from 'expo-router/testing-library';
import { router } from 'expo-router';

import * as logout from '@/features/account/session/Logout';
import { FormSheet } from '@/shared/forms/FormSheet';
import { treeFor, permits } from '@/core/policy/access';
import { redirectSystemPath } from '../app/+native-intent';
import { href } from './routes';

jest.mock('@/platform/vault', () => ({ createVault: () => ({ read: async () => undefined, save: async () => { }, clear: async () => { } }) }));
jest.mock('expo-screen-capture', () => ({ enableAppSwitcherProtectionAsync: async () => { }, preventScreenCaptureAsync: async () => { } }));

beforeEach(() => { AppState.currentState = 'active'; });
afterEach(() => { jest.restoreAllMocks(); jest.useRealTimers(); });
test.each(['guest', 'restoring', 'expired', 'refreshing', 'storage'])('%s cannot access private tabs', phase => {
  expect(treeFor(phase, 'DOCTOR', 'staff')).toBe('public');
  expect(treeFor(phase, 'PATIENT', 'attached')).toBe('public');
});
test('entry cannot be inferred from role or URL', () => {
  expect(treeFor('active', 'PATIENT', 'staff')).toBe('public');
  expect(treeFor('active', 'DOCTOR', 'triage')).toBe('public');
  expect(treeFor('active', 'admin', 'staff')).toBe('public');
  expect(treeFor('active', 'DOCTOR', 'staff')).toBe('doctor');
  expect(treeFor('active', 'PATIENT', 'attached')).toBe('patient');
  expect(permits('patient', 'D')).toBe(false);
  expect(permits('doctor', 'H')).toBe(false);
  expect(permits('public', 'A')).toBe(false);
  for (const initial of [true, false]) expect(redirectSystemPath({ initial, path: '/records?role=DOCTOR' })).toBe('/');
});
const app = join(__dirname, '../app');
test('real provider starts on public T even for an external account URL', async () => {
  await renderRouter(app, { initialUrl: '/account' });
  expect(screen.getByText('DrMayDay')).toBeTruthy();
  expect(screen.queryByText('Tài khoản')).toBeNull();
  expect(router.canGoBack()).toBe(false);
});
test.each(['doctor', 'patient'] as const)('isolated %s stack denies cross-role tab and resets', async tree => {
  const provider = jest.requireActual<typeof import('./providers/SessionProvider')>('./providers/SessionProvider');
  const hook = jest.spyOn(provider, 'useSession');

  let signOut!: () => void;
  hook.mockImplementation(function useFixture() {
    const [signed, setSigned] = useState(true);
    signOut = () => setSigned(false);
    return signed ? { tree, phase: 'active', generation: 2 } : { tree: 'public', phase: 'guest', generation: 3 };
  });

  const result = await renderRouter(app);
  expect(screen.getAllByText(tree === 'doctor' ? 'Bệnh án' : 'Nhật ký').length).toBeGreaterThan(0);
  await act(async () => { jest.advanceTimersByTime(500); });
  expect(result.getPathname()).toBe(tree === 'doctor' ? '/records' : '/diary');
  await act(async () => { router.navigate(href(tree === 'doctor' ? 'H' : 'D')); });
  expect(screen.queryByText(tree === 'doctor' ? 'Lịch sử' : 'Bệnh án')).toBeNull();
  expect(router.canGoBack()).toBe(false);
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

test.each(['bac_si', 'PATIENT'])('staff entry checks %s with real coordinator and resets navigation', async role => {
  jest.spyOn(environment, 'readEnvironment').mockReturnValue({ name: 'development', origin: 'https://example.test' });
  const data = { token_type: 'Bearer', access_token: 'a', refresh_token: 'r', expires_in: 60, refresh_expires_in: 3600, user: { role_name: role, is_active: true, user_id: 1, person_id: 2 } };
  jest.spyOn(global, 'fetch').mockImplementation(async url => ({ status: 200, json: async () => ({ code: '1000', message: '', data: String(url).endsWith('/login') ? data : undefined }) } as Response));
  const result = await renderRouter(app);
  await fireEvent.press(screen.getByText('Dành cho nhân viên'));
  await fireEvent.changeText(screen.getByLabelText('Tên đăng nhập hoặc số điện thoại'), 'qa');
  await fireEvent.changeText(screen.getByLabelText('Mật khẩu'), 'test');
  await fireEvent.press(screen.getByText('Đăng nhập'));
  await act(async () => { jest.advanceTimersByTime(500); });
  if (role === 'bac_si') {
    expect(result.getPathname()).toBe('/records');
    expect(router.canGoBack()).toBe(false);
    await act(async () => { router.navigate(href('A')); });
    await fireEvent.press(screen.getByText('Đăng xuất'));
  }
  expect(result.getPathname()).toBe('/');
  expect(screen.queryByText('Nhật ký')).toBeNull();
  expect(router.canGoBack()).toBe(false);

});

test('real tab switch waits for discard and keeps the current tab on cancel', async () => {
  const provider = jest.requireActual<typeof import('./providers/SessionProvider')>('./providers/SessionProvider');
  jest.spyOn(provider, 'useSession').mockReturnValue({ tree: 'doctor', phase: 'active', generation: 2 });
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
  await fireEvent.press(screen.getByRole('tab', { name: 'Bệnh án' }));
  expect(result.getPathname()).toBe('/account');
  await fireEvent.press(screen.getByText('Tiếp tục chỉnh sửa'));
  expect(screen.getByText('Bản nháp')).toBeVisible();
  await fireEvent.press(screen.getByRole('tab', { name: 'Bệnh án' }));
  await fireEvent.press(screen.getByText('Bỏ thay đổi'));
  expect(result.getPathname()).toBe('/records');
});
