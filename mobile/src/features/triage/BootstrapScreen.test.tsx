import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';
import * as Network from 'expo-network';

import * as environment from '@/core/config/environment';
import { createClient } from '@/core/http/client';

import { pack, response, result } from './__fixtures__/screening';
import BootstrapScreen from './BootstrapScreen';
import { createGate } from './gate';
import stepZero from './step-zero.vi.json';

jest.mock('expo-crypto', () => ({ randomUUID: () => 'a3456789-1234-4234-8234-123456789abc' }));
const remote = { ...pack, default_emergency_phone: stepZero.default_emergency_phone };

test('offline starts with all four local questions and waits for connectivity before A54', async () => {
  const env = { name: 'development', origin: 'https://example.test' } as const;
  jest.spyOn(environment, 'readEnvironment').mockReturnValue(env);
  const network = jest.spyOn(Network, 'useNetworkState').mockReturnValue({ isConnected: false });
  const fetch = jest.spyOn(global, 'fetch').mockResolvedValue(response(200, remote));
  try {
    const gate = createGate(createClient(env));
    const view = await render(<BootstrapScreen gate={gate} />);
    expect(screen.queryByText(/Đang tải/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Offline' }));
    expect(screen.getByText(/đánh giá sơ bộ/)).toBeVisible();
    await fireEvent.press(screen.getByText('Đã hiểu'));
    for (const item of stepZero.questions) expect(screen.getByText(item.description)).toBeVisible();
    network.mockReturnValue({ isConnected: true, isInternetReachable: false });
    await view.rerender(<BootstrapScreen gate={gate} />);
    expect(fetch).not.toHaveBeenCalled();
    expect(gate.canSubmit()).toBe(false);
    network.mockReturnValue({ isConnected: true });
    await view.rerender(<BootstrapScreen gate={gate} />);
    expect(await screen.findByText(remote.questions[0].description)).toBeVisible();
    await fireEvent.press(screen.getByRole('button', { name: 'Online' }));
    expect(screen.getByText(/gửi bản ghi đến hệ thống của bệnh viện/)).toBeVisible();
    await fireEvent.press(screen.getByText('Đã hiểu'));
    network.mockReturnValue({ isConnected: false });
    await view.rerender(<BootstrapScreen gate={gate} />);
    expect(screen.getByText(stepZero.questions[0].description)).toBeVisible();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(gate.canSubmit()).toBe(false);
  } finally { jest.restoreAllMocks(); }
});

test('A54 supplies the visible questions and the A56 version without requiring DOCX equality', async () => {
  const env = { name: 'development', origin: 'https://example.test' } as const;
  jest.spyOn(environment, 'readEnvironment').mockReturnValue(env);
  const fetch = jest.spyOn(global, 'fetch').mockResolvedValueOnce(response(200, remote))
    .mockImplementationOnce(async (_, init) => response(201, result(JSON.parse(String(init?.body)))));
  try {
    const gate = createGate(createClient(env));
    await render(<BootstrapScreen gate={gate} />);
    expect(await screen.findByText(remote.questions[0].description)).toBeVisible();
    expect(screen.queryByText(stepZero.questions[0].description)).toBeNull();
    for (const { label, description } of remote.questions) {
      expect(screen.queryByText(label)).toBeNull();
      expect(screen.getByRole('checkbox', { name: description })).toBeVisible();
    }
    await fireEvent.press(screen.getByText(remote.questions[0].description));
    expect(screen.queryByText(remote.emergency_warning_message)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Xác nhận' }));
    expect(screen.getByText(remote.emergency_warning_message)).toBeVisible();
    await fireEvent(screen.getByTestId('emergency-panel'), 'requestClose');
    await fireEvent.press(screen.getByText('Không có dấu hiệu nào'));
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(JSON.parse(String(fetch.mock.calls[1][1]?.body)).questionnaire_version).toBe(remote.questionnaire_version);
    expect(gate.snapshot().write).toBe('saved');
  } finally { jest.restoreAllMocks(); }
});

test('a late A54 cannot relabel a local warning or submit its answers', async () => {
  const env = { name: 'development', origin: 'https://example.test' } as const;
  jest.spyOn(environment, 'readEnvironment').mockReturnValue(env);
  let finish!: () => void;
  const fetch = jest.spyOn(global, 'fetch').mockImplementation(() => new Promise(resolve => {
    finish = () => resolve(response(200, remote));
  }));
  try {
    const gate = createGate(createClient(env));
    await render(<BootstrapScreen gate={gate} />);
    expect(screen.getByRole('button', { name: 'Offline' })).toBeVisible();
    expect(screen.queryByText(/Đang tải/)).toBeNull();
    await fireEvent.press(screen.getByText(stepZero.questions[0].description));
    await fireEvent.press(screen.getByRole('button', { name: 'Xác nhận' }));
    await act(async () => { finish(); });
    expect(screen.getByText(stepZero.emergency_warning_message)).toBeVisible();
    await fireEvent(screen.getByTestId('emergency-panel'), 'requestClose');
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(screen.getByText(remote.questions[0].description)).toBeVisible();
    expect(screen.queryByText('Tiếp tục')).toBeNull();
    expect(gate.snapshot().none).toBe(false);
  } finally { jest.restoreAllMocks(); }
});

test('an unapproved A54 phone keeps approved Step 0 local and stops at confirmation', async () => {
  const env = { name: 'development', origin: 'https://example.test' } as const;
  jest.spyOn(environment, 'readEnvironment').mockReturnValue(env);
  const fetch = jest.spyOn(global, 'fetch').mockResolvedValue(response(200, pack));
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  try {
    const gate = createGate(createClient(env));
    await render(<BootstrapScreen gate={gate} />);
    expect(await screen.findByText(/Vui lòng tải lại trước khi gửi kết quả/)).toBeVisible();
    expect(screen.getByText(stepZero.prompt)).toBeVisible();
    for (const item of stepZero.questions) expect(screen.getByText(item.description)).toBeVisible();
    await fireEvent.press(screen.getByText('Không có dấu hiệu nào'));
    expect(screen.queryByText('Tiếp tục')).toBeNull();
    await fireEvent.press(screen.getByText(stepZero.questions[1].description));
    expect(screen.queryByText(stepZero.emergency_warning_message)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Xác nhận' }));
    expect(screen.getByText(stepZero.emergency_warning_message)).toBeVisible();
    expect(screen.getByText(stepZero.confirmation)).toBeVisible();
    expect(screen.getByText(stepZero.default_emergency_phone)).toBeVisible();
    expect(screen.queryByText('Mở trình gọi')).toBeNull();
    expect(open).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(gate.snapshot().consent).toBeUndefined();
  } finally { jest.restoreAllMocks(); }
});

test('loads without a token and shows a safe offline message', async () => {
  jest.spyOn(environment, 'readEnvironment').mockReturnValue({
    name: 'development', origin: 'http://example.test',
  });
  let fail!: (error: Error) => void;
  const fetch = jest.spyOn(global, 'fetch').mockImplementation(() =>
    new Promise<Response>((_, reject) => { fail = reject; }));
  try {
    await render(<BootstrapScreen />);
    expect(screen.getByText(/Bạn đang ngoại tuyến/)).toBeVisible();
    expect(fetch.mock.calls[0][1]?.headers).toEqual({ Accept: 'application/json' });
    fail(new Error('hidden'));
    expect(await screen.findByText(/Không thể tải/)).toBeVisible();
    expect(screen.queryByText(/hidden/)).toBeNull();
  } finally {
    jest.restoreAllMocks();
  }
});

test('renders the local entry screen without API configuration', async () => {
  jest.spyOn(environment, 'readEnvironment').mockReturnValue({ name: null, origin: null });
  try {
    await render(<BootstrapScreen />);
    expect(screen.getByRole('header', { name: 'DrMayDay' })).toBeVisible();
    expect(screen.getByText('Ứng dụng chưa được kết nối hệ thống.')).toBeVisible();
  } finally {
    jest.restoreAllMocks();
  }
});
