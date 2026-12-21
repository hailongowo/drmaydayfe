import { countUnread, decodeNotificationPage, notificationTypeLabel } from './notifications';

describe('notifications inbox (F49)', () => {
  test('decodes notification page and computes unread count & type labels', () => {
    const page = decodeNotificationPage({
      content: [
        {
          id: 10,
          user_id: 2,
          title: 'Nhắc lịch tái khám',
          body: 'Bạn có lịch tái khám vào ngày mai.',
          type: 'appointment',
          reference_id: '55',
          is_read: false,
          read_at: null,
          created_at: '2026-12-21T07:00:00Z',
        },
        {
          id: 11,
          user_id: 2,
          title: 'Có kết quả cận lâm sàng',
          body: 'Bác sĩ đã cập nhật kết quả xét nghiệm.',
          type: 'lab_result',
          reference_id: '55',
          is_read: true,
          read_at: '2026-12-21T08:00:00Z',
          created_at: '2026-12-21T07:30:00Z',
        },
      ],
      page: 1,
      size: 20,
      total_elements: 2,
      total_pages: 1,
    });
    expect(page.content).toHaveLength(2);
    expect(countUnread(page.content)).toBe(1);
    expect(notificationTypeLabel(page.content[0].type)).toBe('Lịch tái khám');
    expect(notificationTypeLabel(page.content[1].type)).toBe('Kết quả xét nghiệm');
    expect(notificationTypeLabel('general')).toBe('Thông báo chung');
  });
});
