import { render, screen } from '@testing-library/react-native';

import BootstrapScreen from './BootstrapScreen';

test('renders the local entry screen without API configuration', async () => {
  jest.replaceProperty(process, 'env', { ...process.env, EXPO_PUBLIC_API_BASE_URL: '' });
  try {
    await render(<BootstrapScreen />);
    expect(screen.getByRole('header', { name: 'DrMayDay' })).toBeVisible();
    expect(screen.getByText('Cần cấu hình địa chỉ API.')).toBeVisible();
  } finally {
    jest.restoreAllMocks();
  }
});
