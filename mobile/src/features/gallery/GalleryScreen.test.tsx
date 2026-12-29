import { fireEvent, render, screen, within } from '@testing-library/react-native';

import { createClient } from '@/core/http/client';
import { GalleryScreen } from './GalleryScreen';

jest.mock('@react-native-community/datetimepicker', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return function Picker(props: object) {
    return <View testID="date-picker" {...props} />;
  };
});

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

test('renders each episode as an individual card with header add button and navigates to detail screen', async () => {
  const episodes = [
    {
      episode_id: 5,
      patient_id: 2,
      chronic_record_id: 10,
      lesion_episode_name: 'Đợt tháng 12',
      onset_at: '2026-12-20T08:00:00+07:00',
      occurrence_context: 'Sau an',
      other_occurrence_context: null,
      medication_used_near_onset: 'Cetirizine',
      medication_duration_before_onset: '2',
      time_unit: 'day',
      episode_details: 'Nổi mẩn đỏ',
    },
    {
      episode_id: 6,
      patient_id: 2,
      chronic_record_id: 10,
      lesion_episode_name: 'Đợt tuần trước',
      onset_at: null,
      occurrence_context: null,
      other_occurrence_context: null,
      medication_used_near_onset: null,
      medication_duration_before_onset: null,
      time_unit: null,
      episode_details: null,
    },
  ];

  jest.spyOn(global, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    if (method === 'PUT' && url.includes('/api/v1/lesion-episodes/5')) {
      return ok({
        ...episodes[0],
        lesion_episode_name: 'Đợt tháng 12 (đã sửa)',
      });
    }
    if (url.includes('/api/v1/lesion-episodes')) return ok(episodes);
    if (url.includes('/api/v1/attachments')) return ok([]);
    if (url.includes('/api/v1/lesion-locations')) return ok([]);
    return ok([]);
  });

  const client = makeClient();
  const view = await render(<GalleryScreen client={client} recordId={10} onBack={jest.fn()} />);

  // Each episode renders as its own card; old combined "Đợt tổn thương" card header is gone.
  expect(await screen.findByText('Đợt tháng 12')).toBeVisible();
  expect(screen.getByText('Đợt tuần trước')).toBeVisible();
  expect(screen.queryByText('Đợt tổn thương')).toBeNull();
  expect(screen.queryByText('Thêm đợt')).toBeNull();

  // Header contains title and "+" icon button in the same row.
  const header = screen.getByTestId('screen-frame-header');
  expect(within(header).getByText('Album ảnh · #10')).toBeTruthy();
  const addEpisodeBtn = within(header).getByRole('button', { name: 'Thêm đợt tổn thương' });
  expect(addEpisodeBtn).toBeTruthy();

  // Opening "+" button shows the create episode FormSheet.
  await fireEvent.press(addEpisodeBtn);
  expect(await screen.findByText('Tạo đợt tổn thương')).toBeVisible();
  await fireEvent.press(screen.getByTestId('form-sheet-scrim'));

  // Pressing an episode card navigates to EpisodeDetailScreen with edit & add location actions.
  await fireEvent.press(await screen.findByRole('button', { name: 'Mở đợt tổn thương Đợt tháng 12' }));
  expect(await screen.findByText('Thông tin đợt tổn thương')).toBeVisible();
  expect(screen.getByText('Vị trí tổn thương')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Tạo vị trí tổn thương' })).toBeTruthy();

  // Open edit episode sheet and save updated name.
  await fireEvent.press(screen.getByRole('button', { name: 'Sửa đợt tổn thương' }));
  expect(await screen.findByText('Sửa đợt tổn thương')).toBeVisible();
  await fireEvent.changeText(screen.getByLabelText(/Tên đợt tổn thương/), 'Đợt tháng 12 (đã sửa)');
  await fireEvent.press(screen.getByRole('button', { name: 'Lưu' }));

  expect(await screen.findByText('Đã cập nhật đợt "Đợt tháng 12 (đã sửa)".')).toBeVisible();

  // Open create location sheet from episode detail screen.
  await fireEvent.press(screen.getByRole('button', { name: 'Tạo vị trí tổn thương' }));
  expect(await screen.findByText('Chọn vị trí trên cơ thể')).toBeVisible();
  await fireEvent.press(screen.getByTestId('form-sheet-scrim'));

  // Going back returns to the episode list with the updated episode card title.
  const backButtons = await screen.findAllByRole('button', { name: 'Quay lại' });
  await fireEvent.press(backButtons[backButtons.length - 1]);
  expect(await screen.findByRole('button', { name: 'Mở đợt tổn thương Đợt tháng 12 (đã sửa)' })).toBeVisible();

  await view.unmount();
  client.clear();
});

test('filters episode location photos using native date selection without example hint', async () => {
  jest.spyOn(global, 'fetch').mockImplementation(async input => {
    const url = String(input);
    if (url.includes('/api/v1/lesion-episodes')) {
      return ok([
        {
          episode_id: 5,
          patient_id: 2,
          chronic_record_id: 10,
          lesion_episode_name: 'Đợt tháng 12',
          onset_at: null,
          occurrence_context: null,
          other_occurrence_context: null,
          medication_used_near_onset: null,
          medication_duration_before_onset: null,
          time_unit: null,
          episode_details: null,
        },
      ]);
    }
    if (url.includes('/api/v1/attachments')) {
      return ok([
        { attachment_id: 1, record_id: 10, file_url: 'https://example.test/p1.jpg' },
        { attachment_id: 2, record_id: 10, file_url: 'https://example.test/p2.jpg' },
      ]);
    }
    if (url.includes('/api/v1/lesion-locations')) {
      return ok([{ location_id: 7, episode_id: 5, body_location: 'Cẳng tay trái (trước)', onset_at: null }]);
    }
    if (url.includes('/api/v1/lesion-photos')) {
      return ok([
        {
          photo_id: 101,
          attachment_id: 1,
          episode_id: 5,
          location_id: 7,
          captured_at: '2026-12-20T09:00:00+07:00',
          progression_stage: 'start',
        },
        {
          photo_id: 102,
          attachment_id: 2,
          episode_id: 5,
          location_id: 7,
          captured_at: '2026-12-21T14:30:00+07:00',
          progression_stage: 'peak',
        },
      ]);
    }
    return ok([]);
  });

  const client = makeClient();
  const view = await render(<GalleryScreen client={client} recordId={10} onBack={jest.fn()} />);

  await fireEvent.press(await screen.findByRole('button', { name: 'Mở đợt tổn thương Đợt tháng 12' }));
  expect(await screen.findByText('Lọc theo ngày chụp')).toBeVisible();
  expect(screen.queryByText(/vd:/i)).toBeNull();
  expect(await screen.findByText('Khởi phát')).toBeVisible();
  expect(screen.getByText('Đỉnh điểm')).toBeVisible();

  // Open date picker and select 21/12/2026
  await fireEvent.press(screen.getByRole('button', { name: 'Chọn ngày' }));
  const picker = await screen.findByTestId('date-picker');
  await fireEvent(picker, 'valueChange', {}, new Date(2026, 11, 21, 12, 0, 0));
  const doneBtn = screen.queryByRole('button', { name: 'Xong' });
  if (doneBtn) await fireEvent.press(doneBtn);

  expect(await screen.findByRole('button', { name: '21/12/2026' })).toBeVisible();
  expect(screen.queryByText('Khởi phát')).toBeNull();
  expect(screen.getByText('Đỉnh điểm')).toBeVisible();

  // Clear date filter restores both photos
  await fireEvent.press(screen.getByRole('button', { name: 'Xóa lọc ngày' }));
  expect(await screen.findByText('Khởi phát')).toBeVisible();
  expect(screen.getByText('Đỉnh điểm')).toBeVisible();

  await view.unmount();
  client.clear();
});
