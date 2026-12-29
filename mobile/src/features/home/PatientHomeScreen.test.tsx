import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { createClient } from '@/core/http/client';
import { colors, space } from '@/design/tokens';
import { FloatingTabBarInsetContext } from '@/shared/ui/tabBarInset';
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

test('renders patient home overview and expands floating emergency pill before opening guidance modal', async () => {
  const onOpenDiary = jest.fn();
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
      onOpenHistory={onOpenHistory}
      onOpenNotifications={onOpenNotifications}
      onOpenAccount={onOpenAccount}
    />,
  );

  expect(await screen.findByText(/Nguyễn Văn A/)).toBeVisible();
  expect(screen.getByTestId('home-hero-banner')).toBeVisible();
  expect(screen.queryByText('Hành động nhanh')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Kho ảnh' })).toBeNull();
  expect(screen.getByText(/chưa ghi điểm triệu chứng hôm nay \(Ngày 3\/7\)/)).toBeVisible();
  expect(screen.getByText('30/12/2026')).toBeVisible();
  expect(screen.getByText('Nhắc tái khám')).toBeVisible();
  expect(screen.getByText('1 chưa đọc')).toBeVisible();

  expect(screen.queryByRole('button', { name: 'Nhật ký' })).toBeNull();

  const diaryCta = screen.getByRole('button', { name: 'Ghi điểm hôm nay' });
  expect(diaryCta).toHaveStyle({ backgroundColor: colors.primary });
  await fireEvent.press(diaryCta);
  expect(onOpenDiary).toHaveBeenCalledTimes(1);

  // Floating emergency button starts collapsed as an icon-only circular FAB
  const emergencyFab = screen.getByTestId('emergency-fab');
  expect(emergencyFab.props.accessibilityState).toEqual({ expanded: false, disabled: false });
  expect(screen.queryByText('Cấp cứu')).toBeNull();
  expect(screen.queryByText('Hướng dẫn sơ cứu & Gọi cấp cứu')).toBeNull();

  // First tap expands into a pill showing "Cấp cứu" without opening the modal yet
  await fireEvent.press(emergencyFab);
  expect(screen.getByTestId('emergency-fab').props.accessibilityState).toEqual({ expanded: true, disabled: false });
  expect(screen.getByText('Cấp cứu')).toBeTruthy();
  expect(screen.queryByText('Hướng dẫn sơ cứu & Gọi cấp cứu')).toBeNull();

  // Second tap opens the emergency guidance modal and collapses the pill back
  await fireEvent.press(screen.getByTestId('emergency-fab'));
  expect(screen.getByText('Hướng dẫn sơ cứu & Gọi cấp cứu')).toBeVisible();
  expect(screen.getByText('4 bước sơ cứu trong lúc chờ hỗ trợ')).toBeVisible();
  expect(screen.getByTestId('emergency-fab').props.accessibilityState).toEqual({ expanded: false, disabled: false });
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

test('collapses expanded emergency pill when tapping outside without opening modal', async () => {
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
    <FloatingTabBarInsetContext.Provider value={72}>
      <PatientHomeScreen
        client={client}
        owner={2}
        onOpenDiary={jest.fn()}
        onOpenIntake={jest.fn()}
        onOpenHistory={jest.fn()}
        onOpenNotifications={jest.fn()}
        onOpenAccount={jest.fn()}
      />
    </FloatingTabBarInsetContext.Provider>,
  );

  expect(await screen.findByText(/chưa có hồ sơ bệnh án nào đang theo dõi/)).toBeVisible();
  expect(screen.getByTestId('emergency-fab-anchor')).toHaveStyle({ bottom: 72 + space.padding });

  await fireEvent.press(screen.getByTestId('emergency-fab'));
  expect(screen.getByText('Cấp cứu')).toBeTruthy();

  await fireEvent.press(screen.getByTestId('emergency-fab-backdrop'));
  expect(screen.getByTestId('emergency-fab').props.accessibilityState).toEqual({ expanded: false, disabled: false });
  expect(screen.queryByText('Cấp cứu')).toBeNull();
  expect(screen.queryByText('Hướng dẫn sơ cứu & Gọi cấp cứu')).toBeNull();

  await view.unmount();
  client.clear();
});

test('silently refreshes home state when refreshSignal increments after creating a record', async () => {
  const client = makeClient();
  let hasRecord = false;

  jest.spyOn(global, 'fetch').mockImplementation(async url => {
    const u = String(url);
    if (u.endsWith('/profile/person')) {
      return ok({ person_id: 2, full_name: 'Nguyễn Văn C', phone_number: '0900000002', date_of_birth: 1995, gender: 'Nam' });
    }
    if (u.endsWith('/uas7-scores/eligibility')) {
      return ok(
        hasRecord
          ? { is_eligible: true, active_record_id: 42, active_cycle_id: null, scored_today: false }
          : { is_eligible: false, scored_today: false },
      );
    }
    if (u.includes('/medical-records/history')) {
      return ok([]);
    }
    if (u.includes('/medical-records?')) {
      return ok({
        content: hasRecord
          ? [{ record_id: 42, patient_id: 2, record_type: 'MAN', status: 'in_progress' }]
          : [],
      });
    }
    if (u.includes('/notifications')) {
      return ok({ content: [], page: 1, size: 5, total_elements: 0, total_pages: 0 });
    }
    return ok({});
  });

  const props = {
    client,
    owner: 2,
    onOpenDiary: jest.fn(),
    onOpenIntake: jest.fn(),
    onOpenHistory: jest.fn(),
    onOpenNotifications: jest.fn(),
    onOpenAccount: jest.fn(),
  };

  const view = await render(<PatientHomeScreen {...props} refreshSignal={0} />);
  expect(await screen.findByText(/chưa có hồ sơ bệnh án nào đang theo dõi/)).toBeVisible();

  hasRecord = true;
  client.invalidate('A71');
  client.invalidate('A87');
  await view.rerender(<PatientHomeScreen {...props} refreshSignal={1} />);

  expect(await screen.findByRole('button', { name: 'Ghi điểm hôm nay' })).toBeVisible();
  expect(screen.queryByText(/chưa có hồ sơ bệnh án nào đang theo dõi/)).toBeNull();

  await view.unmount();
  client.clear();
});

test('shows detail skeleton on initial load before home data resolves', async () => {
  const client = makeClient();
  let resolveFetch!: (res: Response) => void;

  jest.spyOn(global, 'fetch').mockImplementation(
    () => new Promise<Response>(resolve => { resolveFetch = resolve; }),
  );

  const view = await render(
    <PatientHomeScreen
      client={client}
      owner={2}
      onOpenDiary={jest.fn()}
      onOpenHistory={jest.fn()}
      onOpenNotifications={jest.fn()}
      onOpenAccount={jest.fn()}
    />,
  );

  expect(screen.getByTestId('skeleton-detail', { includeHiddenElements: true })).toBeTruthy();

  resolveFetch(ok({}));
  await view.unmount();
  client.clear();
});

test('tapping jumpable recent notification on home marks read and opens target screen, while non-jumpable falls back to inbox', async () => {
  const onOpenNotifications = jest.fn();
  const onOpenNotificationTarget = jest.fn();
  const client = makeClient();

  const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async (url, init) => {
    const u = String(url);
    if (u.endsWith('/profile/person')) {
      return ok({ person_id: 2, full_name: 'Nguyễn Văn D', phone_number: '0900000003', date_of_birth: 1995, gender: 'Nam' });
    }
    if (u.endsWith('/uas7-scores/eligibility')) {
      return ok({ is_eligible: false, scored_today: false });
    }
    if (u.includes('/medical-records/history')) {
      return ok([]);
    }
    if (u.includes('/medical-records?')) {
      return ok({ content: [{ record_id: 15, patient_id: 2, record_type: 'MAN', status: 'in_progress' }] });
    }
    if (init?.method === 'PUT' && u.includes('/notifications/91/read')) {
      return ok({
        id: 91,
        user_id: 1,
        title: 'Đơn thuốc mới',
        body: 'Bác sĩ đã kê đơn thuốc mới cho bạn.',
        type: 'general',
        reference_id: '88',
        is_read: true,
        created_at: '2026-12-22T09:00:00Z',
      });
    }
    if (u.includes('/api/v1/prescriptions') && u.includes('record_id=15')) {
      return ok([
        {
          prescription_id: 88,
          record_id: 15,
          exam_id: 101,
          prescribed_date: '2026-12-22',
          prescription_status: 'DANG_DIEU_TRI',
          items: [],
        },
      ]);
    }
    if (u.includes('/notifications')) {
      return ok({
        content: [
          {
            id: 91,
            user_id: 1,
            title: 'Đơn thuốc mới',
            body: 'Bác sĩ đã kê đơn thuốc mới cho bạn.',
            type: 'general',
            reference_id: '88',
            is_read: false,
            created_at: '2026-12-22T09:00:00Z',
          },
          {
            id: 92,
            user_id: 1,
            title: 'Chào mừng đến với DrMayDay',
            body: 'Cảm ơn bạn đã sử dụng ứng dụng.',
            type: 'general',
            reference_id: null,
            is_read: false,
            created_at: '2026-12-22T08:00:00Z',
          },
        ],
        page: 1,
        size: 20,
        total_elements: 2,
        total_pages: 1,
      });
    }
    return ok({});
  });

  const view = await render(
    <PatientHomeScreen
      client={client}
      owner={2}
      onOpenDiary={jest.fn()}
      onOpenHistory={jest.fn()}
      onOpenNotifications={onOpenNotifications}
      onOpenNotificationTarget={onOpenNotificationTarget}
      onOpenAccount={jest.fn()}
    />,
  );

  expect(await screen.findByText('Đơn thuốc mới')).toBeVisible();
  expect(screen.getByText('2 chưa đọc')).toBeVisible();

  await fireEvent.press(screen.getByText('Đơn thuốc mới'));
  await waitFor(() => {
    expect(onOpenNotificationTarget).toHaveBeenCalledWith({
      kind: 'prescriptions',
      recordId: 15,
      prescriptionId: '88',
    });
  });
  expect(onOpenNotifications).not.toHaveBeenCalled();
  expect(await screen.findByText('1 chưa đọc')).toBeVisible();

  const readCalls = fetchSpy.mock.calls.filter(([u, init]) => init?.method === 'PUT' && String(u).includes('/notifications/91/read'));
  expect(readCalls).toHaveLength(1);

  await fireEvent.press(screen.getByText('Chào mừng đến với DrMayDay'));
  expect(onOpenNotifications).toHaveBeenCalledTimes(1);

  await view.unmount();
  client.clear();
});
