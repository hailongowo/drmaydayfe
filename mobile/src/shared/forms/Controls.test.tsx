import { useState } from 'react';
import { Platform, Text } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { ChoiceGroup } from './ChoiceGroup';
import { DateField } from './DateField';
import { Field } from './Field';
import { createSheetGuard, FormSheet, SheetGuard } from './FormSheet';

jest.mock('@react-native-community/datetimepicker', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return function Picker(props: object) { return <View testID="picker" {...props} />; };
});
afterEach(() => jest.restoreAllMocks());

test('field retains unparsed input and announces the error', async () => {
  const change = jest.fn();
  await render(<Field label="Giá trị" keyboardType="decimal-pad" value="1," onChange={change} error="Nhập đủ số" />);
  const field = screen.getByLabelText('Giá trị');
  expect(field.props.value).toBe('1,');
  await fireEvent.changeText(field, '1,25');
  expect(change).toHaveBeenCalledWith('1,25');
  expect(screen.getByRole('alert')).toBeVisible();
  if (Platform.OS === 'ios') expect(field.props.inputAccessoryViewButtonLabel).toBe('Xong');
});

test('choosing an exclusive answer clears other options in both directions', async () => {
  const items = [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'none', label: 'Không có', exclusive: true }];
  function Choices() {
    const [value, setValue] = useState<string[]>([]);
    return <ChoiceGroup label="Chọn" mode="multiple" items={items} value={value} onChange={setValue} />;
  }
  await render(<Choices />);
  for (const name of ['A', 'B', 'Không có']) await fireEvent.press(screen.getByRole('checkbox', { name }));
  expect(screen.getAllByRole('checkbox', { checked: true })).toHaveLength(1);
  await fireEvent.press(screen.getByRole('checkbox', { name: 'B' }));
  expect(screen.getByRole('checkbox', { name: 'Không có', checked: false })).toBeVisible();
  expect(screen.getByRole('checkbox', { name: 'B', checked: true })).toBeVisible();
  await fireEvent.press(screen.getByRole('checkbox', { name: 'B' }));
  expect(screen.queryByRole('checkbox', { checked: true })).toBeNull();
});

test.each(['ios', 'android'] as const)('%s date picker waits for final confirmation', async os => {
  jest.replaceProperty(Platform, 'OS', os);
  const change = jest.fn();
  await render(<DateField mode="datetime" label="Thời điểm" value="2024-02-29T01:25:00+07:00" onChange={change} />);
  const open = () => fireEvent.press(screen.getByText('01:25 29/02/2024 (+07:00)'));
  const select = () => fireEvent(screen.getByTestId('picker'), 'valueChange', {}, new Date(2024, 2, 1, 13, 45));
  await open();
  if (os === 'ios') expect(screen.getByTestId('picker').props.locale).toBe('vi-VN');
  await select();
  expect(change).not.toHaveBeenCalled();
  if (os === 'ios') await fireEvent.press(screen.getByText('Hủy'));
  else await fireEvent(screen.getByTestId('picker'), 'dismiss');
  expect(change).not.toHaveBeenCalled();
  await open();
  await select();
  if (os === 'ios') await fireEvent.press(screen.getByText('Xong'));
  else await select();
  expect(change).toHaveBeenCalledWith('2024-03-01T13:45:00+07:00');
});

test('dirty sheet intercepts tab switch, cancel retains the draft, busy blocks leaving', async () => {
  const guard = createSheetGuard();
  const navigate = jest.fn();
  const cancel = jest.fn();
  let finish!: () => void;
  const save = jest.fn(() => new Promise<void>(resolve => { finish = resolve; }));
  const sheet = (submitting: boolean) => <SheetGuard.Provider value={guard}>
    <FormSheet background={<Text>Nền</Text>} visible dirty submitting={submitting} heading="Chỉnh sửa" onSave={save} onCancel={cancel}>
      <Text>Bản nháp</Text>
    </FormSheet>
  </SheetGuard.Provider>;
  await render(sheet(false));
  await act(() => guard.request(navigate));
  expect(navigate).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Tiếp tục chỉnh sửa'));
  expect(screen.getByText('Bản nháp')).toBeVisible();
  expect(cancel).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Lưu'));
  await fireEvent.press(screen.getByText('Lưu'));
  expect(save).toHaveBeenCalledTimes(1);
  await screen.rerender(sheet(true));
  await act(() => guard.request(navigate));
  expect(screen.queryByText('Bỏ thay đổi')).toBeNull();
  expect(navigate).not.toHaveBeenCalled();
  await act(async () => { finish(); });
  await screen.rerender(sheet(false));
  await act(() => guard.request(navigate));
  await fireEvent.press(screen.getByText('Bỏ thay đổi'));
  expect(cancel).toHaveBeenCalledTimes(1);
  expect(navigate).toHaveBeenCalledTimes(1);
});

test('single selection and inactive options expose their state', async () => {
  const change = jest.fn();
  await render(<ChoiceGroup label="Chọn một" mode="single" value="a" onChange={change}
    items={[{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }, { id: 'c', label: 'C', disabled: true }]} />);
  expect(screen.getByRole('radio', { name: 'A', checked: true })).toBeVisible();
  await fireEvent.press(screen.getByRole('radio', { name: 'C', disabled: true }));
  expect(change).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('radio', { name: 'B' }));
  expect(change).toHaveBeenCalledWith('b');
});

test('required fields render (*) with a red asterisk while preserving input label', async () => {
  await render(
    <ChoiceGroup
      label="Trạng thái"
      required
      mode="single"
      value={null}
      onChange={jest.fn()}
      items={[{ id: 'a', label: 'A' }]}
    />,
  );
  expect(screen.getByText('Trạng thái (*)')).toBeVisible();
  expect(screen.getByText('*')).toHaveStyle({ color: '#B72936' });
});
