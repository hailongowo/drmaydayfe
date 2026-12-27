import { fireEvent, render, screen } from '@testing-library/react-native';

import { createClient } from '@/core/http/client';
import { IntakeFlowScreen } from './IntakeFlowScreen';

function makeClient() {
  return createClient({ name: 'development', origin: 'https://example.test' }, {
    current: () => ({ generation: 1, userId: '1', personId: '2', role: 'PATIENT', token: 'test', tokenVersion: 1 }),
    refresh: async () => { },
  });
}

afterEach(() => {
  jest.restoreAllMocks();
});

test('shows endowed progress across chronic intake flow and celebrates completion with primary diary CTA', async () => {
  const client = makeClient();
  const onOpenDiary = jest.fn();
  const onOpenRecord = jest.fn();
  const onCompleted = jest.fn();

  jest.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
    const u = String(url);
    if (u.includes('/medical-records') && (!init?.method || init.method === 'GET')) {
      return { status: 200, json: async () => ({ code: '1000', message: '', data: { content: [] } }) } as Response;
    }
    if (init?.method === 'POST') {
      return {
        status: 201,
        json: async () => ({
          code: '1000',
          message: '',
          data: {
            medical_record_id: 88,
            patient_id: 2,
            record_type: 'MAN',
            status: 'open',
          },
        }),
      } as Response;
    }
    return { status: 200, json: async () => ({ code: '1000', message: '', data: {} }) } as Response;
  });

  await render(
    <IntakeFlowScreen
      client={client}
      onBack={jest.fn()}
      onCompleted={onCompleted}
      onOpenDiary={onOpenDiary}
      onOpenRecord={onOpenRecord}
    />,
  );

  // Step 2 starts partially filled (> 0%)
  const p1 = (await screen.findByTestId('intake-progress')).props.accessibilityValue.now as number;
  expect(p1).toBeGreaterThan(0);

  await fireEvent.press(screen.getByText('Chỉ nổi sẩn đỏ ngứa (mày đay)'));
  await fireEvent.press(screen.getByText('Đã kéo dài từ 6 tuần trở lên'));
  await fireEvent.press(screen.getByRole('button', { name: 'Tiếp tục' }));

  const p2 = screen.getByTestId('intake-progress').props.accessibilityValue.now as number;
  expect(p2).toBeGreaterThan(p1);

  await fireEvent.press(screen.getByRole('button', { name: 'Tiếp tục khai báo bệnh án' }));

  const p3 = screen.getByTestId('intake-progress').props.accessibilityValue.now as number;
  expect(p3).toBeGreaterThan(p2);

  await fireEvent.press(screen.getByRole('button', { name: 'Tạo hồ sơ theo dõi mạn tính' }));

  expect(await screen.findByTestId('intake-success-card')).toBeVisible();
  expect(screen.getByText('Hồ sơ theo dõi đã sẵn sàng!')).toBeVisible();
  expect(screen.getByTestId('intake-progress').props.accessibilityValue.now).toBe(100);
  expect(onCompleted).toHaveBeenCalledWith(88, 'MAN');

  await fireEvent.press(screen.getByRole('button', { name: 'Ghi nhật ký hôm nay' }));
  expect(onOpenDiary).toHaveBeenCalledTimes(1);

  await fireEvent.press(screen.getByRole('button', { name: 'Mở hồ sơ #88' }));
  expect(onOpenRecord).toHaveBeenCalledWith(88);

  client.clear();
});
