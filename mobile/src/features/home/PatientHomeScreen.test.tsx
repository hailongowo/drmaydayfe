import { fireEvent, render, screen } from '@testing-library/react-native';

import { createClient } from '@/core/http/client';
import { colors } from '@/design/tokens';
import { PatientHomeScreen } from './PatientHomeScreen';

function ok(data: unknown) {
  return { status: 200, json: async () => ({ code: '1000', message: '', data }) } as Response;
}

function makeClient() {
  return createClient({ name: 'development', origin: 'https://example.test' }, {
    current: () => ({ generation: 1, userId: '1', personId: '2', role: 'PATIENT', token: 'test', tokenVersion: 1 }),
    refresh: async () => { },
  });
}

afterEach(() => {
  jest.restoreAllMocks();
});

test('renders patient home overview and routes quick actions', async () => {
  const onOpenDiary = jest.fn();
  const onOpenGallery = jest.fn();
  const onOpenHistory = jest.fn();
  const onOpenNotifications = jest.fn();
  const onOpenAccount = jest.fn();
  const client = makeClient();

  jest.spyOn(global, 'fetch').mockImplementation(async url => {
    const u = String(url);
    if (u.endsWith('/profile/person')) {
      return ok({ person_id: 2, full_name: 'Nguyễn Văn A', phone_number: '0900000000', date_of_birth: 1995, gender: 'Nam' });
    }
    if (u.endsWith('/uas7-scores/eligibility')) {
      return ok({ is_eligible: true, active_record_id: 10, active_cycle_id: 20, scored_today: false, current_day_in_cycle: 3 });
    }
    if (u.includes('/medical-records/history')) {
      return ok([
        {
          record_id: 10,
          record_type: 'chronic',
          exam_id: 101,
          visit_number: 2,
          exam_date: '2026-12-20',
          follow_up_date: '2026-12-30',
          doctor: { doctor_id: 5, doctor_name: 'Trần B' },
          clinic: { clinic_id: 1, clinic_name: 'Phòng khám Da liễu' },
        },
      ]);
    }
    if (u.includes('/notifications')) {
      return ok({
        content: [
          {
            id: 1,
            user_id: 1,
            title: 'Nhắc tái khám',
            body: 'Bạn có lịch tái khám tuần sau',
            type: 'appointment',
            is_read: false,
            created_at: '2026-12-22T08:00:00Z',
          },
        ],
        page: 1,
        size: 5,
        total_elements: 1,
        total_pages: 1,
      });
    }
    return ok({});
  });

  const view = await render(
    <PatientHomeScreen
      client={client}
      owner={2}
      onOpenDiary={onOpenDiary}
      onOpenGallery={onOpenGallery}
      onOpenHistory={onOpenHistory}
      onOpenNotifications={onOpenNotifications}
      onOpenAccount={onOpenAccount}
    />,
  );

  expect(await screen.findByText(/Nguyễn Văn A/)).toBeVisible();
  expect(screen.getByTestId('home-hero-banner')).toBeVisible();
  expect(screen.getByText('Hành động nhanh')).toBeVisible();
  expect(screen.getByText(/chưa ghi điểm triệu chứng hôm nay \(Ngày 3\/7\)/)).toBeVisible();
  expect(screen.getByText('30/12/2026')).toBeVisible();
  expect(screen.getByText('Nhắc tái khám')).toBeVisible();
  expect(screen.getByText('1 chưa đọc')).toBeVisible();

  expect(screen.queryByRole('button', { name: 'Nhật ký' })).toBeNull();

  const diaryCta = screen.getByRole('button', { name: 'Ghi điểm hôm nay' });
  expect(diaryCta).toHaveStyle({ backgroundColor: colors.primary });
  await fireEvent.press(diaryCta);
  expect(onOpenDiary).toHaveBeenCalledTimes(1);

  await fireEvent.press(screen.getByRole('button', { name: 'Kho ảnh' }));
  expect(onOpenGallery).toHaveBeenCalledWith('10');

  await fireEvent.press(screen.getByRole('button', { name: 'Cấp cứu' }));
  expect(screen.getByText('Hướng dẫn sơ cứu & Gọi cấp cứu')).toBeVisible();
  expect(screen.getByText('4 bước sơ cứu trong lúc chờ hỗ trợ')).toBeVisible();
  await fireEvent.press(screen.getByRole('button', { name: 'Đóng' }));

  await fireEvent.press(screen.getByRole('button', { name: 'Xem lịch sử khám' }));
  expect(onOpenHistory).toHaveBeenCalledTimes(1);

  await fireEvent.press(screen.getByRole('button', { name: 'Xem tất cả thông báo' }));
  expect(onOpenNotifications).toHaveBeenCalledTimes(1);

  await fireEvent.press(screen.getByRole('button', { name: 'Mở hồ sơ tài khoản' }));
  expect(onOpenAccount).toHaveBeenCalledTimes(1);

  await view.unmount();
  client.clear();
});

test('keeps only intake CTA as primary when patient has no open record', async () => {
  const onOpenIntake = jest.fn();
  const client = makeClient();

  jest.spyOn(global, 'fetch').mockImplementation(async url => {
    const u = String(url);
    if (u.endsWith('/profile/person')) {
      return ok({ person_id: 2, full_name: 'Nguyễn Văn B', phone_number: '0900000001', date_of_birth: 1995, gender: 'Nam' });
    }
    if (u.endsWith('/uas7-scores/eligibility')) {
      return ok({ is_eligible: false, scored_today: false });
    }
    if (u.includes('/medical-records/history')) {
      return ok([]);
    }
    if (u.includes('/medical-records?')) {
      return ok({ content: [] });
    }
    if (u.includes('/notifications')) {
      return ok({ content: [], page: 1, size: 5, total_elements: 0, total_pages: 0 });
    }
    return ok({});
  });

  const view = await render(
    <PatientHomeScreen
      client={client}
      owner={2}
      onOpenDiary={jest.fn()}
      onOpenIntake={onOpenIntake}
      onOpenHistory={jest.fn()}
      onOpenNotifications={jest.fn()}
      onOpenAccount={jest.fn()}
    />,
  );

  const intakeCta = await screen.findByRole('button', { name: 'Bắt đầu khai báo bệnh' });
  const diaryCta = screen.getByRole('button', { name: 'Mở Nhật ký' });
  expect(intakeCta).toHaveStyle({ backgroundColor: colors.primary });
  expect(diaryCta).toHaveStyle({ backgroundColor: colors.surface });

  await fireEvent.press(intakeCta);
  expect(onOpenIntake).toHaveBeenCalledTimes(1);

  await view.unmount();
  client.clear();
});
