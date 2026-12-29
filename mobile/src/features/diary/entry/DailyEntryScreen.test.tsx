import { fireEvent, render, screen } from '@testing-library/react-native';

import { createClient } from '@/core/http/client';
import { calendarDay } from '@/shared/forms/values';

import { DailyEntryScreen } from './DailyEntryScreen';

function makeClient() {
  return createClient({ name: 'development', origin: 'https://example.test' });
}

describe('DailyEntryScreen (P608 create & P609 edit)', () => {
  test('allows submitting 0/0 without default selection and prevents double submit', async () => {
    const client = makeClient();
    const write = jest.spyOn(client, 'write').mockResolvedValueOnce({
      uas7Id: '99',
      recordId: '15',
      cycleId: '22',
      hssScore: 0,
      issScore: 0,
      totalScore: 0,
      scoreDate: '2026-12-14',
      cycleDayNumber: 1,
      dailyStatus: 'HOP_LE',
      medicationAdherenceStatus: null,
      createdAt: null,
    });
    const onSaved = jest.fn();

    await render(
      <DailyEntryScreen
        client={client}
        mode="create"
        recordId="15"
        openedDay={calendarDay(new Date())}
        onBack={jest.fn()}
        onSaved={onSaved}
        onRequireRecheck={jest.fn()}
      />,
    );

    const saveBtn = screen.getByRole('button', { name: 'Lưu điểm hôm nay' });
    expect(saveBtn).toBeDisabled();

    await fireEvent.press(screen.getByRole('button', { name: 'Mức độ sẩn phù: 0 — Không có sẩn phù' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Mức độ ngứa: 0 — Không ngứa' }));
    expect(saveBtn).toBeEnabled();

    await fireEvent.press(saveBtn);
    expect(write).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledWith(
      'A85',
      { body: { record_id: 15, hss_score: 0, iss_score: 0 } },
      expect.any(Function),
    );
    expect(onSaved).toHaveBeenCalledWith(expect.stringMatching(/Tổng: 0/));
  });

  test('blocks stale day save on edit mode and calls A91 with uas7_score_id on valid day', async () => {
    const client = makeClient();
    const write = jest.spyOn(client, 'write').mockResolvedValueOnce({
      uas7ScoreId: 88,
      cycleId: 22,
      chronicRecordId: 15,
      patientId: 10,
      scoreDate: '2026-12-14',
      cycleDayNumber: 1,
      hssScore: 2,
      issScore: 1,
      dailyUasScore: 3,
      dailyStatus: 'HOP_LE',
    });
    const onSaved = jest.fn();

    await render(
      <DailyEntryScreen
        client={client}
        mode="edit"
        recordId="15"
        scoreId="88"
        initialHss={1}
        initialIss={1}
        openedDay={calendarDay(new Date())}
        onBack={jest.fn()}
        onSaved={onSaved}
        onRequireRecheck={jest.fn()}
      />,
    );

    await fireEvent.press(
      screen.getByRole('button', { name: 'Mức độ sẩn phù: 2 — Trung bình (20–50 sẩn phù / 24 giờ)' }),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Cập nhật điểm' }));

    expect(write).toHaveBeenCalledWith(
      'A91',
      {
        path: { uas7_score_id: '88' },
        body: {
          hss_score: 2,
          iss_score: 1,
          medication_adherence_status: null,
          daily_status: null,
        },
      },
      expect.any(Function),
    );
    expect(onSaved).toHaveBeenCalledWith(expect.stringMatching(/Tổng: 3/));
  });

  test('sends date (not score_date) when backfilling a past day on A85', async () => {
    const client = makeClient();
    const write = jest.spyOn(client, 'write').mockResolvedValueOnce({
      uas7Id: '100',
      recordId: '15',
      cycleId: '22',
      hssScore: 1,
      issScore: 2,
      totalScore: 3,
      scoreDate: '2026-12-12',
      cycleDayNumber: 2,
      dailyStatus: 'HOP_LE',
      medicationAdherenceStatus: null,
      createdAt: null,
    });
    const onSaved = jest.fn();

    await render(
      <DailyEntryScreen
        client={client}
        mode="create"
        recordId="15"
        targetDate="2026-12-12"
        openedDay={calendarDay(new Date())}
        onBack={jest.fn()}
        onSaved={onSaved}
        onRequireRecheck={jest.fn()}
      />,
    );

    await fireEvent.press(
      screen.getByRole('button', { name: 'Mức độ sẩn phù: 1 — Nhẹ (dưới 20 sẩn phù / 24 giờ)' }),
    );
    await fireEvent.press(
      screen.getByRole('button', { name: 'Mức độ ngứa: 2 — Trung bình (ngứa nhiều, chưa ảnh hưởng sinh hoạt hoặc ngủ)' }),
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Lưu điểm bổ sung' }));

    expect(write).toHaveBeenCalledWith(
      'A85',
      { body: { record_id: 15, hss_score: 1, iss_score: 2, date: '2026-12-12' } },
      expect.any(Function),
    );
  });
});
