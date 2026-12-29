import { fireEvent, render, screen } from '@testing-library/react-native';

import { createClient } from '@/core/http/client';
import { CaptureScreen } from './CaptureScreen';

function makeClient() {
  return createClient({ name: 'development', origin: 'https://example.test' }, {
    current: () => ({ generation: 1, userId: '1', personId: '2', role: 'PATIENT', token: 'test', tokenVersion: 1 }),
    refresh: async () => { },
  });
}

test('CaptureScreen renders 3 symptom sliders (0 to 10, step 1) on separate rows without 0-10 annotations', async () => {
  const client = makeClient();
  const view = await render(
    <CaptureScreen
      client={client}
      recordId={10}
      episodeId={5}
      locationId={7}
      locationLabel="Cẳng tay trái (trước)"
      onBack={jest.fn()}
      onSaved={jest.fn()}
    />,
  );

  expect(screen.getByText('Điểm triệu chứng tại vùng chụp')).toBeVisible();
  expect(screen.queryByText(/0[–-]10/)).toBeNull();

  const itchSlider = screen.getByRole('adjustable', { name: 'Ngứa' });
  const painSlider = screen.getByRole('adjustable', { name: 'Đau' });
  const burningSlider = screen.getByRole('adjustable', { name: 'Bỏng rát' });

  expect(itchSlider.props.accessibilityValue).toEqual({ min: 0, max: 10, now: 0 });
  expect(painSlider.props.accessibilityValue).toEqual({ min: 0, max: 10, now: 0 });
  expect(burningSlider.props.accessibilityValue).toEqual({ min: 0, max: 10, now: 0 });

  // Each of the 3 rows shows bounds 0 and 10
  expect(screen.getAllByText('10')).toHaveLength(3);

  // Step = 1 via accessibility increment/decrement
  await fireEvent(itchSlider, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
  expect(screen.getByRole('adjustable', { name: 'Ngứa' }).props.accessibilityValue).toEqual({ min: 0, max: 10, now: 1 });

  await fireEvent(itchSlider, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
  expect(screen.getByRole('adjustable', { name: 'Ngứa' }).props.accessibilityValue).toEqual({ min: 0, max: 10, now: 2 });

  await fireEvent(itchSlider, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
  expect(screen.getByRole('adjustable', { name: 'Ngứa' }).props.accessibilityValue).toEqual({ min: 0, max: 10, now: 1 });

  // Tapping along the track snaps to integer steps between 0 and 10
  await fireEvent(painSlider, 'layout', { nativeEvent: { layout: { width: 226 } } });
  // usableWidth = 226 - 26 = 200; center of thumb at 5/10 => locationX = 13 + 100 = 113
  await fireEvent(painSlider, 'press', { nativeEvent: { locationX: 113 } });
  expect(screen.getByRole('adjustable', { name: 'Đau' }).props.accessibilityValue).toEqual({ min: 0, max: 10, now: 5 });

  await view.unmount();
  client.clear();
});
