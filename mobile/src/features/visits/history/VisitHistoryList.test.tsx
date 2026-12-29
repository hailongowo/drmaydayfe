import { render, screen } from '@testing-library/react-native';

import { createClient } from '@/core/http/client';
import { VisitHistoryList } from './VisitHistoryList';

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

test('VisitHistoryList shows skeleton on initial load and reloadSignal refresh', async () => {
  let resolveFirst!: (res: Response) => void;
  let resolveSecond!: (res: Response) => void;
  const fetchSpy = jest.spyOn(global, 'fetch')
    .mockImplementationOnce(() => new Promise<Response>(r => { resolveFirst = r; }))
    .mockImplementationOnce(() => new Promise<Response>(r => { resolveSecond = r; }));

  const client = makeClient();
  const view = await render(
    <VisitHistoryList client={client} patientId={2} reloadSignal={0} onSelectVisit={jest.fn()} />,
  );

  expect(screen.getByTestId('skeleton-list', { includeHiddenElements: true })).toBeTruthy();

  resolveFirst(ok([
    {
      record_id: 10,
      record_type: 'MAN',
      exam_id: 101,
      visit_number: 1,
      exam_date: '2026-12-20',
    },
  ]));
  expect(await screen.findByText('Hồ sơ #10 · Mày đay mạn')).toBeVisible();

  await view.rerender(
    <VisitHistoryList client={client} patientId={2} reloadSignal={1} onSelectVisit={jest.fn()} />,
  );
  expect(screen.getByTestId('skeleton-list', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryByText('Hồ sơ #10 · Mày đay mạn')).toBeNull();

  resolveSecond(ok([
    {
      record_id: 11,
      record_type: 'CAP',
      exam_id: 102,
      visit_number: 1,
      exam_date: '2026-12-25',
    },
  ]));
  expect(await screen.findByText('Hồ sơ #11 · Mày đay cấp')).toBeVisible();
  expect(fetchSpy).toHaveBeenCalledTimes(2);

  await view.unmount();
  client.clear();
});
