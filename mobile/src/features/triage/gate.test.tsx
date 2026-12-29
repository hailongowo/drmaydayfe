import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Linking, Platform } from 'react-native';

import { getOfflinePopupSnapshot, resetOfflinePopup } from '@/core/network/offline';
import { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { OfflinePopup } from '@/shared/ui/OfflinePopup';
import { pack, response, result, uuid } from './__fixtures__/screening';
import * as config from './api/config';
import { createGate } from './gate';
import { Questionnaire } from './Questionnaire';

jest.mock('expo-crypto', () => ({ randomUUID: () => 'a3456789-1234-4234-8234-123456789abc' }));
const env = { name: 'development', origin: 'https://example.test' } as const;
function setup() {
  jest.spyOn(config, 'approvedPack').mockReturnValue(pack);
  const client = createClient(env, {
    current: () => ({ generation: 1, userId: '1', personId: '2', role: 'PATIENT', token: 'test', tokenVersion: 1 }),
    refresh: async () => { },
  });
  const fetch = jest.spyOn(global, 'fetch');
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  const gate = createGate(client);
  gate.configure(pack);
  return { gate, fetch, open, client };
}
afterEach(() => { resetOfflinePopup(); jest.clearAllMocks(); jest.restoreAllMocks(); jest.useRealTimers(); });

test('A54 requires a supported version, complete questions and the approved dial target', () => {
  const remote = { ...pack, default_emergency_phone: config.approvedPack()?.default_emergency_phone };
  expect(config.checkRemote(remote)).toEqual(remote);
  for (const change of [{ questionnaire_version: 'other' }, { emergency_warning_message: ' ' },
  { default_emergency_phone: '0000000000' }, { questions: pack.questions.slice(1) }]) {
    expect(() => config.checkRemote({ ...remote, ...change })).toThrow();
  }
  expect(config.validatedPack({ ...pack, default_emergency_phone: '000#000' })).toBeUndefined();
  const approved = config.approvedPack();
  expect(approved).toBeDefined();
  expect(createGate(createClient(env)).pack).toEqual(approved);
  jest.spyOn(config, 'approvedPack').mockReturnValue(undefined);
  expect(createGate(createClient(env)).pack).toBeUndefined();
});

test('a changed A54 clears a previous negative choice and a failed refresh blocks writing', async () => {
  const { gate, fetch } = setup();
  gate.select();
  gate.configure({ ...pack, questions: [...pack.questions].reverse() });
  expect(gate.snapshot().none).toBe(true);
  gate.configure({ ...pack, emergency_warning_message: 'New warning' });
  expect(gate.snapshot().none).toBe(false);
  gate.select();
  gate.configure();
  gate.select();
  await gate.send();
  expect(gate.canSubmit()).toBe(false);
  expect(fetch).not.toHaveBeenCalled();
});

test('refresh cannot replace an active warning or write the old answers with changed content', async () => {
  const { gate, fetch } = setup();
  gate.select(config.keys[0]);
  gate.confirm();
  const next = { ...pack, emergency_warning_message: 'New warning' };
  gate.configure(next);
  expect(gate.pack).toBe(pack);
  expect(gate.snapshot().overlay).toBe(true);
  gate.decide(false, true);
  expect(fetch).not.toHaveBeenCalled();
  gate.select(config.keys[0]);
  expect(gate.pack).toBe(next);
  expect(gate.snapshot().selected).toEqual([]);
});

test('offline rows allow multi-select before confirm, show offline popup on proceed-to-login, and none excludes signs', async () => {
  const { gate, fetch } = setup();
  await render(<>
    <Questionnaire gate={gate} pack={pack} online={false} message="Offline" />
    <OfflinePopup />
  </>);
  expect(screen.getAllByRole('checkbox', { checked: false })).toHaveLength(4);
  expect(screen.getByText('Hoặc')).toBeVisible();
  const confirmButton = screen.getByRole('button', { name: 'Xác nhận' });
  expect(confirmButton).toBeDisabled();
  await fireEvent.press(screen.getByText('Description 0'));
  await fireEvent.press(screen.getByText('Description 2'));
  expect(gate.snapshot()).toMatchObject({ selected: [config.keys[0], config.keys[2]], warning: false, overlay: false });
  expect(screen.queryByText(pack.emergency_warning_message)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Xác nhận' }));
  expect(screen.getByText(pack.emergency_warning_message)).toBeVisible();
  expect(screen.queryByText('Từ chối gọi')).toBeNull();
  expect(screen.queryByText('Quay lại')).toBeNull();
  expect(screen.queryByText('Mở trình gọi')).toBeNull();
  expect(screen.queryByText('Xem lại lựa chọn')).toBeNull();
  await fireEvent.press(screen.getByText('Đến đăng nhập'));
  expect(getOfflinePopupSnapshot().visible).toBe(true);
  expect(screen.getByText('Đang ngoại tuyến')).toBeVisible();
  expect(gate.snapshot()).toMatchObject({ warning: true, overlay: true, proceedToLogin: false });
  await fireEvent.press(screen.getByRole('button', { name: 'Đã hiểu' }));
  await fireEvent(screen.getByTestId('emergency-panel'), 'requestClose');
  await fireEvent.press(screen.getByText('Không có dấu hiệu nào'));
  expect(gate.snapshot()).toMatchObject({ selected: [], none: true, warning: false });
  expect(screen.getByText(/Chưa gửi lựa chọn/)).toBeVisible();
  await fireEvent.press(screen.getByText('Description 1'));
  expect(gate.snapshot().none).toBe(false);
  expect(gate.snapshot().warning).toBe(false);
  expect(fetch).not.toHaveBeenCalled();
});

test('reconnecting requires an explicit press and sends the negative choice once', async () => {
  const { gate, fetch } = setup();
  fetch.mockImplementation(async (_, init) => response(201, result(JSON.parse(String(init?.body)))));
  const view = await render(<Questionnaire gate={gate} pack={pack} online={false} message="Offline" />);
  const press = () => fireEvent.press(screen.getByRole('button', { name: 'Không có dấu hiệu nào' }));
  await press();
  await view.rerender(<Questionnaire gate={gate} pack={pack} online message="" />);
  expect(fetch).not.toHaveBeenCalled();
  await press();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(gate.snapshot()).toMatchObject({ none: true, write: 'saved' });
});

test('agreement opens the dialer, includes multiple signs in the first A56, and shows proceed-to-login instead of back', async () => {
  const { gate, fetch, open } = setup();
  fetch.mockImplementation(async (_, init) => response(201, result(JSON.parse(String(init?.body)))));
  await render(<Questionnaire gate={gate} pack={pack} online message="" />);
  await fireEvent.press(screen.getByText('Description 0'));
  await fireEvent.press(screen.getByText('Description 3'));
  expect(screen.queryByText(pack.emergency_warning_message)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Xác nhận' }));
  expect(open).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Đồng ý gọi'));
  expect(open).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toMatchObject({
    [config.keys[0]]: true,
    [config.keys[1]]: false,
    [config.keys[2]]: false,
    [config.keys[3]]: true,
    confirmed_emergency_call: true, emergency_call_button_pressed: true, emergency_phone_number: '0000000000',
  });
  expect(gate.snapshot().write).toBe('saved');
  expect(screen.queryByText('Quay lại')).toBeNull();
  expect(screen.getByText('Đến đăng nhập')).toBeVisible();
  await fireEvent.press(screen.getByText('Đến đăng nhập'));
  expect(gate.snapshot()).toMatchObject({ proceedToLogin: true, overlay: false, warning: true });
});

test.each(config.keys)('asks before opening the dialer after confirm for %s', async key => {
  const { gate, fetch, open } = setup();
  await render(<Questionnaire gate={gate} pack={pack} online={false} message="Offline" />);
  await fireEvent.press(screen.getByText(pack.questions.find(q => q.field_key === key)!.description));
  expect(screen.queryByText(pack.emergency_warning_message)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Xác nhận' }));
  const question = 'Bạn có muốn gọi cấp cứu ngay bây giờ không?';
  expect(screen.getByText(question)).toBeVisible();
  expect(screen.getByText(pack.default_emergency_phone)).toBeVisible();
  expect(screen.queryByText('Từ chối gọi')).toBeNull();
  expect(screen.getByText('Đến đăng nhập')).toBeVisible();
  expect(screen.queryByText('Mở trình gọi')).toBeNull();
  await fireEvent.press(screen.getByText('Đồng ý gọi'));
  expect(screen.queryByText(question)).toBeNull();
  expect(screen.getByText('Đến đăng nhập')).toBeVisible();
  expect(open).toHaveBeenCalledTimes(1);
  expect(open).toHaveBeenCalledWith('tel:0000000000');
  expect(fetch).not.toHaveBeenCalled();
});

test.each(['android', 'ios'] as const)('warning focus and return after Back on %s', async os => {
  jest.replaceProperty(Platform, 'OS', os);
  jest.useFakeTimers();
  const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => { });
  const { gate } = setup();
  await render(<Questionnaire gate={gate} pack={pack} online={false} message="Offline" />);
  await fireEvent.press(screen.getByText('Description 1'));
  await fireEvent.press(screen.getByRole('button', { name: 'Xác nhận' }));
  const panel = screen.getByTestId('emergency-panel');
  await fireEvent(panel, 'show');
  expect(focus).toHaveBeenCalledTimes(1);
  await fireEvent(panel, 'requestClose');
  if (os === 'ios') await act(() => panel.props.onDismiss());
  else await act(() => jest.advanceTimersByTime(32));
  expect(focus).toHaveBeenCalledTimes(2);
  expect(gate.snapshot()).toMatchObject({ overlay: false, warning: false, selected: [config.keys[1]] });
});

test('offline consent opens without network and a later explicit press can be included in A56', async () => {
  const { gate, open, fetch } = setup();
  fetch.mockImplementation(async (_, init) => response(201, result(JSON.parse(String(init?.body)))));
  gate.select(config.keys[1]);
  gate.confirm();
  gate.decide(true, false);
  expect(open).not.toHaveBeenCalled();
  await gate.dial(false);
  expect(open).toHaveBeenCalledTimes(1);
  expect(open).toHaveBeenCalledWith('tel:0000000000');
  expect(fetch).not.toHaveBeenCalled();
  await act(async () => { await gate.dial(true); });
  expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toMatchObject({
    confirmed_emergency_call: true, emergency_call_button_pressed: true, emergency_phone_number: pack.default_emergency_phone,
  });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(gate.snapshot().write).toBe('saved');
});

test('proceed-to-login without dialing sends both false flags, marks proceedToLogin, and never dials', async () => {
  const { gate, fetch, open } = setup();
  fetch.mockImplementation(async (_, init) => response(201, result(JSON.parse(String(init?.body)))));
  await render(<Questionnaire gate={gate} pack={pack} online message="" />);
  await fireEvent.press(screen.getByText('Description 0'));
  await fireEvent.press(screen.getByRole('button', { name: 'Xác nhận' }));
  await fireEvent.press(screen.getByText('Đến đăng nhập'));
  expect(gate.snapshot()).toMatchObject({ write: 'saved', warning: true, overlay: false, proceedToLogin: true });
  expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toMatchObject({
    confirmed_emergency_call: false, emergency_call_button_pressed: false,
  });
  expect(screen.getByText('Gọi 0000000000')).toBeVisible();
  expect(screen.getByText('Đến đăng nhập')).toBeVisible();
  expect(open).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Description 1'));
  expect(gate.snapshot().selected).toEqual(config.keys.slice(0, 2));
  expect(gate.snapshot().overlay).toBe(false);
  await fireEvent.press(screen.getByRole('button', { name: 'Xác nhận' }));
  expect(gate.snapshot().overlay).toBe(true);
});

test('changing to none after refusal ignores the late warning response', async () => {
  const { gate, fetch } = setup();
  let finish!: () => void;
  fetch.mockImplementationOnce((_, init) => new Promise(resolve => {
    finish = () => resolve(response(201, result(JSON.parse(String(init?.body)))));
  })).mockImplementationOnce(async (_, init) => response(201, result(JSON.parse(String(init?.body)))));
  await render(<Questionnaire gate={gate} pack={pack} online message="" />);
  await fireEvent.press(screen.getByText('Description 0'));
  await fireEvent.press(screen.getByRole('button', { name: 'Xác nhận' }));
  await act(async () => { gate.decide(false, true); gate.show(false); });
  await fireEvent.press(screen.getByText('Không có dấu hiệu nào'));
  expect(fetch).toHaveBeenCalledTimes(2);
  await act(async () => { finish(); });
  expect(gate.snapshot()).toMatchObject({ none: true, warning: false, write: 'saved' });
});

test.each([200, 500])('dial immediately before A56 completes, no handler, A57 status %i', async status => {
  const { gate, fetch, open } = setup();
  let finish!: () => void;
  fetch.mockImplementationOnce((_, init) => new Promise(resolve => {
    finish = () => resolve(response(201, result(JSON.parse(String(init?.body)))));
  })).mockImplementationOnce(async (_, init) => response(status, result({
    ...JSON.parse(String(fetch.mock.calls[0][1]?.body)), ...JSON.parse(String(init?.body)),
  })));
  open.mockRejectedValue(new Error());
  await render(<Questionnaire gate={gate} pack={pack} online message="" />);
  await fireEvent.press(screen.getByText('Description 0'));
  await fireEvent.press(screen.getByRole('button', { name: 'Xác nhận' }));
  await act(async () => { gate.decide(false, true); gate.show(false); });
  expect(open).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Gọi 0000000000'));
  expect(gate.snapshot().overlay).toBe(false);
  expect(open).toHaveBeenCalledWith('tel:' + pack.default_emergency_phone);
  expect(screen.getByText(/Không mở được/)).toBeVisible();
  expect(fetch).toHaveBeenCalledTimes(1);
  await act(async () => { finish(); });
  expect(fetch.mock.calls[1][0]).toContain('/' + uuid + '/emergency-call');
  expect(JSON.parse(String(fetch.mock.calls[1][1]?.body))).toEqual({
    emergency_call_button_pressed: true, confirmed_emergency_call: true,
    emergency_phone_number: pack.default_emergency_phone, emergency_call_pressed_at: expect.stringMatching(/Z$/),
  });
  expect(gate.snapshot().write).toBe(status === 200 ? 'saved' : 'unknown');
  expect(gate.snapshot().warning).toBe(true);
});

test.each([200, 201, 0])('ambiguous status %i, contradiction or timeout locks the same attempt', async status => {
  jest.useFakeTimers();
  const { gate, fetch } = setup();
  fetch.mockImplementation(async (_, init) => status ? response(status, {
    ...result(JSON.parse(String(init?.body))), ...(status === 201 && { has_anaphylaxis_risk: true }),
  }) : new Promise(() => { }));
  gate.select();
  const first = gate.send();
  await gate.send();
  if (!status) jest.advanceTimersByTime(16000);
  await first;
  gate.select();
  await gate.send();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(gate.snapshot()).toMatchObject({ write: 'unknown', warning: status !== 0 });
  if (!status) {
    gate.select(config.keys[1]);
    gate.confirm();
    gate.decide(true, true);
    await gate.dial(true);
    expect(gate.snapshot().warning).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
  }
});

test('a sign overrides pending negative A56 and discards late success after confirm', async () => {
  const { gate, fetch, open } = setup();
  const focus = jest.spyOn(AccessibilityInfo, 'sendAccessibilityEvent').mockImplementation(() => { });
  let finish!: () => void;
  fetch.mockImplementationOnce((_, init) => new Promise(resolve => {
    finish = () => resolve(response(201, result(JSON.parse(String(init?.body)))));
  }));
  await render(<Questionnaire gate={gate} pack={pack} online message="" />);
  await fireEvent.press(screen.getByText('Không có dấu hiệu nào'));
  expect(gate.snapshot().write).toBe('sending');
  await fireEvent.press(screen.getByText('Description 1'));
  await fireEvent.press(screen.getByRole('button', { name: 'Xác nhận' }));
  await fireEvent(screen.getByTestId('emergency-panel'), 'show');
  expect(focus).toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Đồng ý gọi'));
  expect(open).toHaveBeenCalledTimes(1);
  await act(async () => { finish(); });
  await gate.bind(2);
  expect(gate.snapshot()).toMatchObject({ write: 'unknown', warning: true, overlay: true, none: false });
  expect(gate.snapshot().binding).toBeUndefined();
  expect(fetch).toHaveBeenCalledTimes(1);
});

test.each([
  { application_session_id: 'other' }, { questionnaire_version: 'other' }, { patient_id: 2 },
  { screening_id: 0 }, { screening_id: '3' }, { routing_result: 'NGUY_CO_PHAN_VE' },
  ...config.keys.map(key => ({ [key]: true })),
  { recommended_emergency_phone: pack.default_emergency_phone }, { emergency_call_button_pressed: null },
  { emergency_call_button_pressed: 'false' }, { emergency_call_button_pressed: 0 },
  { emergency_call_button_pressed: false, emergency_call_pressed_at: new Date().toISOString() },
  { emergency_phone_number: pack.default_emergency_phone }, { confirmed_emergency_call: false },
])('rejects inconsistent negative response %#', async fields => {
  const { gate, fetch } = setup();
  fetch.mockImplementation(async (_, init) => response(201, { ...result(JSON.parse(String(init?.body))), ...fields }));
  gate.select();
  await gate.send();
  expect(gate.snapshot()).toMatchObject({ write: 'unknown', warning: true });
});

test.each([null, '2026-12-14T10:00:00', '2026-12-14T10:00:00Z'])('rejects missing or mismatched press time %#', async time => {
  const { gate, fetch } = setup();
  fetch.mockImplementation(async (_, init) => response(201, {
    ...result(JSON.parse(String(init?.body))), emergency_call_pressed_at: time,
  }));
  gate.select(config.keys[0]);
  await gate.send(true, '2026-12-14T10:00:00+07:00');
  expect(gate.snapshot()).toMatchObject({ write: 'unknown', warning: true });
});

test.each([[201, '1001'], [200, '1001'], [200, '1000'], [409, '1005']] as const)('A56 %i/%s cannot authorize binding', async (status, code) => {
  const { gate, fetch } = setup();
  fetch.mockImplementation(async (_, init) => response(status, {
    ...result(JSON.parse(String(init?.body))), ...(status === 200 && { patient_id: 2 }),
  }, code));
  gate.select();
  await gate.send();
  await gate.bind(2);
  expect(gate.snapshot()).toMatchObject({ write: 'unknown', warning: true });
  expect(fetch).toHaveBeenCalledTimes(1);
});

test.each([false, true])('mismatched screening_id blocks follow-up, risk=%s', async risk => {
  const { gate, fetch } = setup();
  let body: Record<string, unknown>;
  fetch.mockImplementationOnce(async (_, init) => {
    body = JSON.parse(String(init?.body));
    return response(201, result(body));
  }).mockImplementationOnce(async (_, init) => response(200, {
    ...result(body), ...(risk ? JSON.parse(String(init?.body)) : { patient_id: 2 }), screening_id: 4,
  }));
  gate.select(risk ? config.keys[0] : undefined);
  if (risk) gate.confirm();
  await gate.send(risk || undefined);
  if (risk) {
    await act(async () => { await gate.dial(true); });
    expect(gate.snapshot()).toMatchObject({ warning: true, write: 'unknown' });
  } else {
    await gate.bind(2);
    expect(gate.snapshot().binding).toBe('blocked');
  }
  expect(fetch).toHaveBeenCalledTimes(2);
});

test('red-alert screening binds to patient after proceeding to login (agreed or declined)', async () => {
  const { gate, fetch } = setup();
  let body: Record<string, unknown> = {};
  fetch.mockImplementationOnce(async (_, init) => {
    body = JSON.parse(String(init?.body));
    return response(201, result(body));
  }).mockImplementationOnce(async () => response(200, { ...result(body), patient_id: 2 }));
  gate.select(config.keys[0]);
  gate.select(config.keys[2]);
  gate.confirm();
  await act(async () => { await gate.dial(true); });
  expect(gate.snapshot().write).toBe('saved');
  gate.proceedToLogin(true);
  await gate.bind(2);
  expect(gate.snapshot().binding).toBe('attached');
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(fetch.mock.calls[1][0]).toContain('/' + uuid + '/attach-patient');
});

test('late creation cannot unlock another generation even with the same UUID', async () => {
  const { gate, fetch } = setup();
  let finish!: () => void;
  fetch.mockImplementationOnce((_, init) => new Promise(resolve => {
    finish = () => resolve(response(201, result(JSON.parse(String(init?.body)))));
  }));
  gate.claim(1);
  gate.select();
  const pending = gate.send();
  gate.reset();
  gate.claim(2);
  gate.select(config.keys[0]);
  gate.confirm();
  finish();
  await pending;
  expect(gate.snapshot()).toMatchObject({ generation: 2, warning: true, overlay: true });
  expect(gate.snapshot().write).toBeUndefined();
});

test('failed A56 cannot block dialing or trigger A57', async () => {
  const { gate, fetch, open } = setup();
  fetch.mockRejectedValue(new Error());
  gate.select(config.keys[0]);
  gate.confirm();
  await gate.send(true);
  await gate.dial(true);
  expect(open).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledTimes(1);
});

test('manual retry belongs to the first owner only, logout drops late completion', async () => {
  const { gate, fetch, client } = setup();
  fetch.mockImplementation(async (_, init) => response(201, result(JSON.parse(String(init?.body)))));
  gate.select();
  await gate.send();
  const write = jest.spyOn(client, 'write').mockRejectedValueOnce(new RequestError('network'));
  await gate.bind(2);
  await gate.bind(3);
  expect(write).toHaveBeenCalledTimes(1);
  let finish!: () => void;
  write.mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve(undefined); }));
  const pending = gate.bind(2);
  await gate.bind(2);
  gate.reset();
  finish();
  await pending;
  expect(write).toHaveBeenCalledTimes(2);
  expect(gate.snapshot().binding).toBeUndefined();
});
