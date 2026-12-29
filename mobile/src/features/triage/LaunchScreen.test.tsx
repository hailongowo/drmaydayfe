import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { LAUNCH_EXIT_MS, LAUNCH_HOLD_MS, LaunchScreen } from './LaunchScreen';

test('keeps default launch hold within the 400ms responsiveness threshold', () => {
  expect(LAUNCH_HOLD_MS).toBeLessThanOrEqual(400);
  expect(LAUNCH_EXIT_MS).toBeLessThanOrEqual(300);
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('renders branded launch overlay with app name and transitions to screening once ready and hold elapses', async () => {
  jest.useFakeTimers();
  const onFinish = jest.fn();

  const view = await render(
    <LaunchScreen ready={false} holdMs={1000} exitMs={300} onFinish={onFinish}>
      <Text>Màn sàng lọc</Text>
    </LaunchScreen>,
  );

  expect(screen.getByTestId('launch-screen')).toBeVisible();
  expect(screen.getByRole('header', { name: 'DrMayDay' })).toBeVisible();
  expect(screen.getByText('Sàng lọc an toàn & theo dõi mày đay')).toBeVisible();
  expect(screen.getByText('Đang chuẩn bị sàng lọc…')).toBeVisible();

  // Even after holdMs, overlay stays up while ready is false.
  await act(async () => {
    jest.advanceTimersByTime(1200);
  });
  expect(screen.getByTestId('launch-screen')).toBeVisible();
  expect(onFinish).not.toHaveBeenCalled();

  // Once ready becomes true, exit transition runs and unmounts the overlay.
  await view.rerender(
    <LaunchScreen ready holdMs={1000} exitMs={300} onFinish={onFinish}>
      <Text>Màn sàng lọc</Text>
    </LaunchScreen>,
  );

  await act(async () => {
    jest.advanceTimersByTime(350);
  });

  expect(screen.queryByTestId('launch-screen')).toBeNull();
  expect(screen.getByText('Màn sàng lọc')).toBeVisible();
  expect(onFinish).toHaveBeenCalledTimes(1);
});

test('does not replay launch screen if ready temporarily toggles false after finishing', async () => {
  jest.useFakeTimers();
  const view = await render(
    <LaunchScreen ready holdMs={200} exitMs={100}>
      <Text>Màn sàng lọc</Text>
    </LaunchScreen>,
  );

  await act(async () => {
    jest.advanceTimersByTime(250);
  });
  await act(async () => {
    jest.advanceTimersByTime(150);
  });
  expect(screen.queryByTestId('launch-screen')).toBeNull();

  await view.rerender(
    <LaunchScreen ready={false} holdMs={200} exitMs={100}>
      <Text>Màn sàng lọc</Text>
    </LaunchScreen>,
  );
  expect(screen.queryByTestId('launch-screen')).toBeNull();
});

test('instant mode unmounts overlay immediately once ready', async () => {
  const onFinish = jest.fn();
  const view = await render(
    <LaunchScreen ready={false} holdMs={0} exitMs={0} onFinish={onFinish}>
      <Text>Màn sàng lọc</Text>
    </LaunchScreen>,
  );
  expect(screen.getByTestId('launch-screen')).toBeVisible();

  await view.rerender(
    <LaunchScreen ready holdMs={0} exitMs={0} onFinish={onFinish}>
      <Text>Màn sàng lọc</Text>
    </LaunchScreen>,
  );
  expect(screen.queryByTestId('launch-screen')).toBeNull();
  expect(onFinish).toHaveBeenCalledTimes(1);
});

test('supports captionless preload reuse with custom testID and no extra status text', async () => {
  await render(
    <LaunchScreen ready={false} testID="session-preload-screen" caption={null} holdMs={0} exitMs={0} animateEnter={false}>
      <Text>Trang chủ</Text>
    </LaunchScreen>,
  );

  expect(screen.getByTestId('session-preload-screen')).toBeVisible();
  expect(screen.getByRole('header', { name: 'DrMayDay' })).toBeVisible();
  expect(screen.getByText('Sàng lọc an toàn & theo dõi mày đay')).toBeVisible();
  expect(screen.queryByText('Đang chuẩn bị sàng lọc…')).toBeNull();
});
