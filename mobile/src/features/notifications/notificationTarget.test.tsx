import { render, screen } from '@testing-library/react-native';

import { createClient } from '@/core/http/client';
import { PrescriptionsScreen } from '@/features/prescriptions/list/PrescriptionsScreen';

import type { NotificationItem } from './notifications';
import {
  classifyNotificationTarget,
  notificationIconName,
  notificationTargetLabel,
  resolveNotificationTarget,
} from './notificationTarget';

function ok(data: unknown) {
  return { status: 200, json: async () => ({ code: '1000', message: '', data }) } as Response;
}

function makeClient() {
  return createClient({ name: 'development', origin: 'https://example.test' }, {
    current: () => ({ generation: 1, userId: '1', personId: '2', role: 'PATIENT', token: 'test', tokenVersion: 1 }),
    refresh: async () => { },
  });
}

function item(overrides: Partial<NotificationItem>): NotificationItem {
  return {
    id: 1,
    userId: 1,
    title: 'Thông báo',
    body: 'Nội dung',
    type: 'general',
    referenceId: null,
    isRead: false,
    readAt: null,
    createdAt: '2026-12-22T08:00:00Z',
    ...overrides,
  };
}

afterEach(() => {
  jest.restoreAllMocks();
});

test('classifyNotificationTarget distinguishes appointment, lab_result, prescription, and non-jumpable items', () => {
  expect(
    classifyNotificationTarget(item({ type: 'appointment', referenceId: '101', title: 'Lịch hẹn tái khám' })),
  ).toEqual({ kind: 'appointment', examId: 101 });

  expect(
    classifyNotificationTarget(item({ type: 'lab_result', referenceId: '202', title: 'Đã có kết quả cận lâm sàng' })),
  ).toEqual({ kind: 'lab_result', examId: 202 });

  const rxItem = item({
    type: 'general',
    referenceId: '77',
    title: 'Đơn thuốc mới',
    body: 'Bác sĩ đã kê đơn thuốc mới cho bạn.',
  });
  expect(classifyNotificationTarget(rxItem)).toEqual({ kind: 'prescription', prescriptionId: '77' });
  expect(notificationTargetLabel(rxItem)).toBe('Xem đơn thuốc');
  expect(notificationIconName(rxItem)).toBe('pill');

  // General notification without prescription text or without referenceId is not jumpable
  expect(classifyNotificationTarget(item({ type: 'general', referenceId: '99', title: 'Chào mừng' }))).toBeNull();
  expect(classifyNotificationTarget(item({ type: 'appointment', referenceId: null, title: 'Nhắc lịch khám' }))).toBeNull();
});

test('resolveNotificationTarget resolves appointment and lab_result via A65', async () => {
  const client = makeClient();
  jest.spyOn(global, 'fetch').mockImplementation(async url => {
    if (String(url).includes('/api/v1/exams/101')) {
      return ok({
        exam_id: 101,
        record_id: 10,
        record_type: 'MAN',
        visit_number: 2,
        exam_date: '2026-12-20',
      });
    }
    return { status: 404, json: async () => ({ code: '1004', message: 'not found', data: null }) } as Response;
  });

  const appt = await resolveNotificationTarget(
    client,
    item({ type: 'appointment', referenceId: '101', title: 'Lịch hẹn tái khám' }),
  );
  expect(appt).toEqual({ ok: true, screen: { kind: 'visit', recordId: 10, examId: 101 } });

  const lab = await resolveNotificationTarget(
    client,
    item({ type: 'lab_result', referenceId: '101', title: 'Đã có kết quả cận lâm sàng' }),
  );
  expect(lab).toEqual({
    ok: true,
    screen: { kind: 'clinicalData', recordId: 10, recordType: 'MAN', examId: 101 },
  });

  const missing = await resolveNotificationTarget(
    client,
    item({ type: 'appointment', referenceId: '999', title: 'Lịch hẹn tái khám' }),
  );
  expect(missing).toEqual({ ok: false, message: 'Không tìm thấy lần khám liên quan.' });

  client.clear();
});

test('resolveNotificationTarget resolves prescription recordId via A71 + A95 by record_id and handles missing prescription', async () => {
  const client = makeClient();
  const fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async url => {
    const u = String(url);
    if (u.includes('/api/v1/medical-records')) {
      return ok({
        content: [
          { record_id: 12, patient_id: 2, record_type: 'CAP', status: 'completed' },
          { record_id: 15, patient_id: 2, record_type: 'MAN', status: 'in_progress' },
        ],
      });
    }
    if (u.includes('/api/v1/prescriptions') && u.includes('record_id=12')) {
      return ok([]);
    }
    if (u.includes('/api/v1/prescriptions') && u.includes('record_id=15')) {
      return ok([
        {
          prescription_id: 77,
          record_id: 15,
          exam_id: 101,
          prescribed_date: '2026-12-22',
          prescription_status: 'DANG_DIEU_TRI',
          items: [],
        },
      ]);
    }
    return ok([]);
  });

  const found = await resolveNotificationTarget(
    client,
    item({ type: 'general', referenceId: '77', title: 'Đơn thuốc mới' }),
  );
  expect(found).toEqual({
    ok: true,
    screen: { kind: 'prescriptions', recordId: 15, prescriptionId: '77' },
  });
  expect(fetchSpy.mock.calls.some(([u]) => String(u).includes('prescribed_from'))).toBe(false);

  const missing = await resolveNotificationTarget(
    client,
    item({ type: 'general', referenceId: '888', title: 'Đơn thuốc mới' }),
  );
  expect(missing).toEqual({ ok: false, message: 'Không tìm thấy đơn thuốc liên quan.' });

  client.clear();
});

test('PrescriptionsScreen auto-expands initialExpandedId and loads its stop instructions', async () => {
  const client = makeClient();
  jest.spyOn(global, 'fetch').mockImplementation(async url => {
    const u = String(url);
    if (u.includes('/api/v1/prescriptions')) {
      return ok([
        {
          prescription_id: 77,
          record_id: 15,
          exam_id: 101,
          prescribed_date: '2026-12-22',
          prescription_status: 'DANG_DIEU_TRI',
          treatment_notes: 'Uống sau ăn tối',
          items: [
            {
              prescription_item_id: 1,
              medicine_id: 'M1',
              medicine_name: 'Cetirizine 10mg',
              dosage: '1 viên/ngày',
              duration: '14 ngày',
            },
          ],
        },
      ]);
    }
    if (u.includes('/api/v1/stop-instructions')) {
      return ok({
        prescription_id: 77,
        stop_medication_next_time: true,
        instructions: [
          {
            stop_instruction_id: 5,
            medication_to_stop: 'Cetirizine',
            stop_from_date: '2026-12-28',
            duration_off_days: 3,
            purpose: 'Test kich thich',
          },
        ],
      });
    }
    if (u.includes('/api/v1/medicines')) {
      return ok([]);
    }
    return ok({});
  });

  const view = await render(
    <PrescriptionsScreen
      client={client}
      role="PATIENT"
      recordId={15}
      initialExpandedId="77"
      onBack={jest.fn()}
    />,
  );

  expect(await screen.findByText('Cetirizine 10mg')).toBeVisible();
  expect(await screen.findByText('Cetirizine')).toBeVisible();
  expect(screen.getByText(/Uống sau ăn tối/)).toBeVisible();

  await view.unmount();
  client.clear();
});
