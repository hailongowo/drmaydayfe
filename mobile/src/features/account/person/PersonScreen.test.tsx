import { act, fireEvent, render, screen } from '@testing-library/react-native';
import * as network from 'expo-network';
import { Text } from 'react-native';

import { createClient } from '@/core/http/client';
import { getOfflinePopupSnapshot, resetOfflinePopup } from '@/core/network/offline';
import { PersonScreen } from './PersonScreen';

const data = { person_id: 2, full_name: 'QA', phone_number: '0000000000', date_of_birth: 1990, gender: 'Nu' };
function reply(value: unknown = data, status = 200, code = '1000') {
  return { status, json: async () => ({ code, message: '', data: value }) } as Response;
}
function clientFor(role = 'DOCTOR') {
  return createClient({ name: 'development', origin: 'https://example.test' }, {
    current: () => ({ generation: 1, userId: '1', personId: '2', role, token: 'test', tokenVersion: 1 }),
    refresh: async () => { },
  });
}
const button = (name: string) => screen.getByRole('button', { name });
const press = (name: string) => fireEvent.press(button(name));
const edit = 'Sửa thông tin cá nhân';
const address = 'Số nhà, đường, thôn';
async function mount(client = clientFor()) {
  return render(<PersonScreen owner={2} client={client} logout={<Text>Thoát</Text>} />);
}
async function open() {
  await press(edit);
  await fireEvent.changeText(screen.getByLabelText(address), 'QA address');
}
beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { resetOfflinePopup(); jest.restoreAllMocks(); jest.useRealTimers(); });

test.each(['PATIENT', 'DOCTOR'])('%s reads, edits once and renders the new GET', async role => {
  let finish!: (value: Response) => void;
  const fetch = jest.spyOn(global, 'fetch').mockResolvedValueOnce(reply()).mockImplementationOnce(() => new Promise<Response>(resolve => { finish = resolve; }))
    .mockResolvedValueOnce(reply({ ...data, street_address: 'QA address', province_city: 'QA city' }));
  await mount(clientFor(role));
  expect(screen.getByText('Chưa cập nhật')).toBeVisible();
  await open();
  expect(button('Chọn ngày')).toBeVisible();
  await press('Lưu');
  expect(button('Đang lưu…')).toBeDisabled();
  await press('Đang lưu…');
  await act(async () => { finish(reply({ ...data, street_address: 'QA address' })); });
  expect(fetch.mock.calls.map(([, init]) => init?.method)).toEqual(['GET', 'PUT', 'GET']);
  expect(JSON.parse(String(fetch.mock.calls[1][1]?.body))).toEqual({ street_address: 'QA address' });
  expect(screen.getByText('QA address, QA city')).toBeVisible();
  expect(screen.getByText(/Hồ sơ đã thay đổi/)).toBeVisible();
  expect(screen.getByText('Năm sinh: 1990')).toBeVisible();
});

test('confirmed save followed by failed read keeps only the GET retry', async () => {
  const updated = { ...data, street_address: 'QA address' };
  const fetch = jest.spyOn(global, 'fetch').mockResolvedValueOnce(reply()).mockResolvedValueOnce(reply(updated))
    .mockResolvedValueOnce(reply({}, 500, '1012')).mockResolvedValueOnce(reply(updated));
  await mount();
  await open();
  await press('Lưu');
  expect(screen.queryByText('QA')).toBeNull();
  await press('Thử lại');
  expect(screen.getByText('Đã lưu thông tin cá nhân.')).toBeVisible();
  expect(screen.getByText('QA address')).toBeVisible();
  expect(fetch.mock.calls.map(([, init]) => init?.method)).toEqual(['GET', 'PUT', 'GET', 'GET']);
});

test('invalid input, discard confirmation and cancel do not write', async () => {
  const fetch = jest.spyOn(global, 'fetch').mockResolvedValue(reply());
  await mount();
  await press(edit);
  expect(button('Lưu')).toBeDisabled();
  await fireEvent.changeText(screen.getByLabelText('Họ và tên'), ' ');
  expect(button('Lưu')).toBeDisabled();
  await fireEvent.press(screen.getByTestId('form-sheet-scrim'));
  await press('Tiếp tục chỉnh sửa');
  expect(screen.getByLabelText('Họ và tên').props.value).toBe(' ');
  await fireEvent.press(screen.getByTestId('form-sheet-scrim'));
  await press('Bỏ thay đổi');
  expect(button(edit)).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('invalid owner, offline and 404 keep logout available and permit only GET retry', async () => {
  const fetch = jest.spyOn(global, 'fetch').mockResolvedValueOnce(reply({ ...data, person_id: 9 }))
    .mockRejectedValueOnce(Error()).mockResolvedValueOnce(reply({}, 404, '1004')).mockResolvedValueOnce(reply());
  await mount();
  expect(screen.queryByText('QA')).toBeNull();
  expect(screen.getByText('Thoát')).toBeVisible();
  await press('Thử lại');
  await press('Thử lại');
  expect(screen.getByText('Không tìm thấy hồ sơ cá nhân.')).toBeVisible();
  await press('Thử lại');
  expect(button(edit)).toBeVisible();
  expect(fetch.mock.calls.every(([, init]) => init?.method === 'GET')).toBe(true);
});

test('server field error retains draft', async () => {
  jest.spyOn(global, 'fetch').mockResolvedValueOnce(reply())
    .mockResolvedValueOnce(reply({ field_errors: [{ field: 'street_address', reason: 'too_long' }] }, 400, '1001'));
  await mount();
  await open();
  await press('Lưu');
  expect(screen.getByText('Thông tin quá dài.')).toBeVisible();
  expect(screen.getByLabelText(address).props.value).toBe('QA address');
  expect(button('Lưu')).toBeDisabled();
});

test.each(['timeout', 'foreign', 'server', 'network', 'mismatch'])('uncertain PUT %s only retries reads', async failure => {
  jest.useFakeTimers();
  const fetch = jest.spyOn(global, 'fetch').mockResolvedValueOnce(reply()).mockImplementationOnce(async () => {
    if (failure === 'timeout') return new Promise<Response>(() => { });
    if (failure === 'network') throw Error();
    if (failure === 'mismatch') return reply({ ...data, date_of_birth: 1991, street_address: 'QA address' });
    return failure === 'foreign' ? reply({ ...data, person_id: 9 }) : reply({}, 500, '1012');
  }).mockRejectedValueOnce(Error()).mockResolvedValueOnce(reply());
  await mount();
  await open();
  await press('Lưu');
  await act(async () => { jest.advanceTimersByTime(15001); });
  expect(screen.queryByText('QA')).toBeNull();
  expect(screen.getByText(/Chưa xác nhận/)).toBeVisible();
  await press('Thử lại');
  expect(fetch.mock.calls.map(([, init]) => init?.method)).toEqual(['GET', 'PUT', 'GET', 'GET']);
});

test('connection loss blocks saving with offline popup, reconnect does not dispatch', async () => {
  const state = jest.spyOn(network, 'useNetworkState').mockReturnValue({ isConnected: true });
  const fetch = jest.spyOn(global, 'fetch').mockResolvedValue(reply());
  const client = clientFor();
  const view = await mount(client);
  await open();
  state.mockReturnValue({ isConnected: false });
  await view.rerender(<PersonScreen owner={2} client={client} logout={null} />);
  await press('Lưu');
  expect(getOfflinePopupSnapshot().visible).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(1);
  resetOfflinePopup();
  state.mockReturnValue({ isConnected: true });
  await view.rerender(<PersonScreen owner={2} client={client} logout={null} />);
  expect(button('Lưu')).toBeEnabled();
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('tapping edit while offline shows offline popup and does not open sheet', async () => {
  jest.spyOn(network, 'useNetworkState').mockReturnValue({ isConnected: false });
  jest.spyOn(global, 'fetch').mockResolvedValue(reply());
  await mount();
  await press(edit);
  expect(getOfflinePopupSnapshot().visible).toBe(true);
  expect(screen.queryByLabelText(address)).toBeNull();
});

test('a new session offline never renders the previous owner or draft', async () => {
  const fetch = jest.spyOn(global, 'fetch').mockResolvedValueOnce(reply()).mockRejectedValueOnce(Error());
  const old = clientFor();
  const view = await mount(old);
  await open();
  old.clear();
  await view.rerender(<PersonScreen key="next" owner={3} client={clientFor('PATIENT')} logout={null} />);
  expect(screen.queryByText('QA')).toBeNull();
  expect(screen.queryByLabelText(address)).toBeNull();
  expect(button('Thử lại')).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(2);
});

test('403 hides the profile, 401 with failed refresh does not replay', async () => {
  const fetch = jest.spyOn(global, 'fetch').mockResolvedValueOnce(reply({}, 403, '1003'))
    .mockResolvedValueOnce(reply({}, 401, '1002'));
  const view = await mount();
  expect(screen.queryByText(edit)).toBeNull();
  expect(screen.queryByText('Thử lại')).toBeNull();
  const refresh = jest.fn(async () => { throw Error(); });
  const expired = createClient({ name: 'development', origin: 'https://example.test' }, {
    current: () => ({ generation: 2, userId: '1', personId: '2', role: 'DOCTOR', token: 'test', tokenVersion: 1 }),
    refresh,
  });
  await view.rerender(<PersonScreen key="expired" owner={2} client={expired} logout={null} />);
  expect(refresh).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(edit)).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(2);
});

test('a timed out write can commit after the first GET, require a new read before editing', async () => {
  const fetch = jest.spyOn(global, 'fetch').mockResolvedValueOnce(reply())
    .mockImplementationOnce(() => new Promise<Response>(() => { }))
    .mockResolvedValueOnce(reply()).mockResolvedValueOnce(reply({ ...data, street_address: 'QA address' }));
  await mount();
  await open();
  await press('Lưu');
  await act(async () => { jest.advanceTimersByTime(15001); });
  expect(screen.getByText(/Hệ thống có thể vẫn đang lưu/)).toBeVisible();
  expect(screen.queryByText(edit)).toBeNull();
  await press('Tải lại hồ sơ');
  expect(screen.getByText('QA address')).toBeVisible();
  expect(button(edit)).toBeEnabled();
  expect(fetch.mock.calls.map(([, init]) => init?.method)).toEqual(['GET', 'PUT', 'GET', 'GET']);
});

test('logout aborts a pending write without starting another read', async () => {
  const client = clientFor();
  const fetch = jest.spyOn(global, 'fetch').mockResolvedValueOnce(reply())
    .mockImplementationOnce(() => new Promise<Response>(() => { }));
  const view = await mount(client);
  await open();
  await press('Lưu');
  await view.unmount();
  await act(async () => { client.clear(); });
  expect(fetch.mock.calls[1][1]?.signal?.aborted).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(2);
});

test('tapping avatar opens fullscreen viewer with change avatar action', async () => {
  jest.spyOn(global, 'fetch').mockResolvedValueOnce(reply());
  await mount();
  expect(screen.queryByRole('button', { name: 'Tải ảnh đại diện' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Đổi ảnh đại diện' })).toBeNull();
  await press('Xem ảnh đại diện');
  expect(screen.getByTestId('avatar-viewer-modal')).toBeVisible();
  expect(button('Thay đổi ảnh đại diện')).toBeVisible();
  await press('Đóng');
});
