import { act, fireEvent, render, screen } from '@testing-library/react-native';

import {
  DEFAULT_OFFLINE_MESSAGE,
  getOfflinePopupSnapshot,
  resetOfflinePopup,
  showOfflinePopup,
} from '@/core/network/offline';
import { OfflinePopup } from './OfflinePopup';

afterEach(() => {
  resetOfflinePopup();
});

test('OfflinePopup renders when triggered and closes on Đã hiểu', async () => {
  await render(<OfflinePopup />);
  expect(getOfflinePopupSnapshot().visible).toBe(false);

  await act(async () => {
    showOfflinePopup();
  });
  expect(screen.getByText('Đang ngoại tuyến')).toBeVisible();
  expect(screen.getByText(DEFAULT_OFFLINE_MESSAGE)).toBeVisible();

  await fireEvent.press(screen.getByRole('button', { name: 'Đã hiểu' }));
  expect(getOfflinePopupSnapshot().visible).toBe(false);
});

test('OfflinePopup displays custom detail and closes on requestClose', async () => {
  await render(<OfflinePopup />);
  await act(async () => {
    showOfflinePopup('Cần có kết nối mạng để lưu thay đổi.');
  });
  expect(screen.getByText('Cần có kết nối mạng để lưu thay đổi.')).toBeVisible();

  await fireEvent(screen.getByTestId('offline-popup'), 'requestClose');
  expect(getOfflinePopupSnapshot().visible).toBe(false);
});
