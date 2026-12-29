import { useState } from 'react';
import { Platform, Text } from 'react-native';
import * as KeyboardController from 'react-native-keyboard-controller';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { FloatingTabBarInsetContext } from '@/shared/ui/tabBarInset';
import { ChoiceGroup } from './ChoiceGroup';
import { DateField } from './DateField';
import { Field } from './Field';
import { ScoreSlider } from './ScoreSlider';
import { SelectField } from './SelectField';
import {
  createSheetGuard,
  createSheetPortalStore,
  FormSheet,
  SheetGuard,
  SheetOverlayHost,
  SheetPortalContext,
} from './FormSheet';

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
  if (os === 'ios') {
    const modal = screen.getByTestId('date-picker-modal');
    expect(modal.props.transparent).toBe(true);
    expect(modal.props.presentationStyle).toBeUndefined();
    const picker = screen.getByTestId('picker');
    expect(picker.props.display).toBe('spinner');
    expect(picker.props.locale).toBe('vi-VN');
    expect(picker.props.themeVariant).toBe('light');
  }
  await select();
  expect(change).not.toHaveBeenCalled();
  if (os === 'ios') await fireEvent.press(screen.getByText('Hủy'));
  else await fireEvent(screen.getByTestId('picker'), 'dismiss');
  expect(change).not.toHaveBeenCalled();
  if (os === 'ios') {
    await open();
    await select();
    await fireEvent.press(screen.getByTestId('date-picker-scrim'));
    expect(change).not.toHaveBeenCalled();
    expect(screen.queryByTestId('date-picker-modal')).toBeNull();
  }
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

test('FormSheet places Save in header without close button and collapses closed bottom spacer when keyboard opens', async () => {
  const progress = { value: 0, get: () => progress.value, set: (v: number) => { progress.value = v; } };
  const height = { value: 0, get: () => height.value, set: (v: number) => { height.value = v; } };
  jest.spyOn(KeyboardController, 'useReanimatedKeyboardAnimation').mockReturnValue({
    progress: progress as never,
    height: height as never,
  });

  const renderSheet = (heading: string) => (
    <FloatingTabBarInsetContext.Provider value={100}>
      <FormSheet visible dirty submitting={false} heading={heading} onSave={jest.fn()} onCancel={jest.fn()}>
        <Text>Nội dung</Text>
      </FormSheet>
    </FloatingTabBarInsetContext.Provider>
  );

  const { rerender } = await render(renderSheet('Sửa hồ sơ'));
  expect(screen.getByRole('button', { name: 'Lưu' })).toBeEnabled();
  expect(screen.queryByRole('button', { name: 'Hủy' })).toBeNull();
  expect(screen.getByTestId('form-sheet-scroll').props.mode).toBe('layout');
  // Keyboard closed: closed spacer reserves tabBarInset (100) without double-counting insets.bottom.
  expect(screen.getByTestId('form-sheet-closed-pad')).toHaveStyle({ height: 100 });

  // Keyboard open: closed spacer collapses to 0 while KeyboardAwareScrollView mode="layout" handles keyboard height.
  progress.value = 1;
  await rerender(renderSheet('Sửa hồ sơ (bàn phím mở)'));
  expect(screen.getByTestId('form-sheet-closed-pad')).toHaveStyle({ height: 0 });
});

test('FormSheet portals above TabBar inside SheetOverlayHost and drops tabBarInset padding', async () => {
  const portal = createSheetPortalStore();
  const renderHost = (visible: boolean) => (
    <FloatingTabBarInsetContext.Provider value={100}>
      <SheetPortalContext.Provider value={portal}>
        <FormSheet visible={visible} dirty submitting={false} heading="Sửa thông tin" onSave={jest.fn()} onCancel={jest.fn()}>
          <Text>Nội dung form</Text>
        </FormSheet>
        <SheetOverlayHost />
      </SheetPortalContext.Provider>
    </FloatingTabBarInsetContext.Provider>
  );

  const { rerender } = await render(renderHost(true));
  const host = screen.getByTestId('sheet-overlay-host');
  expect(host).toHaveStyle({ zIndex: 1000, elevation: 1000 });
  expect(screen.getByText('Nội dung form')).toBeVisible();
  // Because the sheet covers TabBar, closed bottom spacer no longer reserves tabBarInset (100).
  expect(screen.getByTestId('form-sheet-closed-pad')).toHaveStyle({ height: 0 });

  await rerender(renderHost(false));
  expect(screen.queryByTestId('sheet-overlay-host')).toBeNull();
  expect(screen.queryByText('Nội dung form')).toBeNull();
});

test('iOS SelectField uses native PickerIOS wheel and commits only on Xong', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  const change = jest.fn();
  const items = [
    { id: 'Cong nhan', label: 'Công nhân' },
    { id: 'Nong dan', label: 'Nông dân' },
  ];

  await render(
    <SelectField
      label="Nghề nghiệp"
      placeholder="Chọn nghề nghiệp"
      items={items}
      value={null}
      onChange={change}
    />,
  );

  await fireEvent.press(screen.getByRole('button', { name: 'Nghề nghiệp: Chọn nghề nghiệp' }));
  const picker = screen.getByTestId('select-picker-ios');
  expect(picker.props.themeVariant).toBe('light');
  expect(picker.props.selectedValue).toBe('Cong nhan');

  await fireEvent(picker, 'valueChange', 'Nong dan', 1);
  expect(change).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByRole('button', { name: 'Hủy' }));
  expect(change).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByRole('button', { name: 'Nghề nghiệp: Chọn nghề nghiệp' }));
  await fireEvent(screen.getByTestId('select-picker-ios'), 'valueChange', 'Nong dan', 1);
  await fireEvent.press(screen.getByRole('button', { name: 'Xong' }));
  expect(change).toHaveBeenCalledWith('Nong dan');
});

test('Android SelectField uses native dialog Picker with placeholder sentinel when unset', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const change = jest.fn();
  const items = [
    { id: 'Cong nhan', label: 'Công nhân' },
    { id: 'Nong dan', label: 'Nông dân' },
  ];

  const { rerender } = await render(
    <SelectField
      label="Nghề nghiệp"
      placeholder="Chọn nghề nghiệp"
      items={items}
      value={null}
      onChange={change}
    />,
  );

  const picker = screen.getByTestId('select-picker-android');
  expect(picker.props.mode).toBe('dialog');
  expect(picker.props.prompt).toBe('Nghề nghiệp');
  expect(picker.props.enabled).toBe(true);
  expect(picker.props.selectedValue).toBe('__select_placeholder__');

  await fireEvent(picker, 'valueChange', '__select_placeholder__', 0);
  expect(change).not.toHaveBeenCalled();

  await fireEvent(picker, 'valueChange', 'Cong nhan', 1);
  expect(change).toHaveBeenCalledWith('Cong nhan');

  change.mockClear();
  await rerender(
    <SelectField
      label="Nghề nghiệp"
      placeholder="Chọn nghề nghiệp"
      items={items}
      value="Cong nhan"
      onChange={change}
    />,
  );
  expect(screen.getByTestId('select-picker-android').props.selectedValue).toBe('Cong nhan');
  await fireEvent(screen.getByTestId('select-picker-android'), 'valueChange', 'Cong nhan', 0);
  expect(change).not.toHaveBeenCalled();
});

test('ScoreSlider renders a single 4-stop slider with 0 only below and short labels above 1, 2, 3', async () => {
  const options = [
    { id: '0', label: '0 · Không khó chịu' },
    { id: '1', label: '1 · Nhẹ', shortLabel: 'Nhẹ' },
    { id: '2', label: '2 · Vừa', shortLabel: 'Vừa' },
    { id: '3', label: '3 · Nặng', shortLabel: 'Nặng' },
  ] as const;

  function Harness() {
    const [val, setVal] = useState('');
    return (
      <ScoreSlider
        label="Khó chịu về thể chất"
        required
        options={options}
        value={val}
        onChange={setVal}
      />
    );
  }

  await render(<Harness />);

  // Stop 0 has only the number 0 below; no "Không khó chịu" label above and no radio list
  expect(screen.queryByRole('radio')).toBeNull();
  expect(screen.queryByText('Không khó chịu')).toBeNull();
  expect(screen.queryByText('0 · Không khó chịu')).toBeNull();
  expect(screen.getByText('Chưa chọn')).toBeVisible();

  // Numbers 0..3 are rendered below and short labels Nhẹ/Vừa/Nặng above stops 1..3
  for (const num of ['0', '1', '2', '3']) {
    expect(screen.getByText(num)).toBeVisible();
  }
  for (const label of ['Nhẹ', 'Vừa', 'Nặng']) {
    expect(screen.getByText(label, { includeHiddenElements: true })).toBeTruthy();
  }

  // Pressing stop 0 selects 0/3
  await fireEvent.press(screen.getByRole('button', { name: 'Khó chịu về thể chất: 0 · Không khó chịu' }));
  expect(screen.getByText('0/3')).toBeVisible();

  // Pressing stop 2 selects 2/3
  await fireEvent.press(screen.getByRole('button', { name: 'Khó chịu về thể chất: 2 · Vừa' }));
  expect(screen.getByText('2/3')).toBeVisible();

  // Accessibility increment moves to 3/3
  const slider = screen.getByRole('adjustable', { name: 'Khó chịu về thể chất' });
  await fireEvent(slider, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
  expect(screen.getByText('3/3')).toBeVisible();
});
