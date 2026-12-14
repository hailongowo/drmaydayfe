import { render, screen } from '@testing-library/react-native';

import * as environment from '@/core/config/environment';

import BootstrapScreen from './BootstrapScreen';

test('loads without a token and shows a safe offline message', async () => {
  jest.spyOn(environment, 'readEnvironment').mockReturnValue({
    name: 'development', origin: 'http://example.test',
  });
  let fail!: (error: Error) => void;
  const fetch = jest.spyOn(global, 'fetch').mockImplementation(() =>
    new Promise<Response>((_, reject) => { fail = reject; }));
  try {
    await render(<BootstrapScreen />);
    expect(screen.getByText(/Đang tải/)).toBeVisible();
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
    expect(screen.getByText('Cần cấu hình địa chỉ API.')).toBeVisible();
  } finally {
    jest.restoreAllMocks();
  }
});
