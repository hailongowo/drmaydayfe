import { render, screen } from '@testing-library/react-native';

import { createClient } from '@/core/http/client';
import { Aas7Section } from './Aas7Section';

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

test('Aas7Section renders skeleton on initial load and when refreshSignal reloads', async () => {
  let resolveFirst!: (res: Response) => void;
  let resolveSecond!: (res: Response) => void;
  const fetchSpy = jest.spyOn(global, 'fetch')
    .mockImplementationOnce(() => new Promise<Response>(r => { resolveFirst = r; }))
    .mockImplementationOnce(() => new Promise<Response>(r => { resolveSecond = r; }));

  const client = makeClient();
  const view = await render(<Aas7Section client={client} patientId={2} refreshSignal={0} />);

  expect(screen.getByTestId('skeleton-list', { includeHiddenElements: true })).toBeTruthy();

  resolveFirst(ok([
    {
      aas7_score_id: 1,
      patient_id: 2,
      tracking_date: '2026-12-28',
      has_swelling_episode: false,
      daily_aas_score: 0,
      updated_at: '2026-12-28T08:00:00Z',
    },
  ]));
  expect(await screen.findByText('28/12/2026')).toBeVisible();
  expect(screen.queryByTestId('skeleton-list', { includeHiddenElements: true })).toBeNull();

  await view.rerender(<Aas7Section client={client} patientId={2} refreshSignal={1} />);
  expect(screen.getByTestId('skeleton-list', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryByText('28/12/2026')).toBeNull();

  resolveSecond(ok([
    {
      aas7_score_id: 2,
      patient_id: 2,
      tracking_date: '2026-12-27',
      has_swelling_episode: true,
      daily_aas_score: 6,
      updated_at: '2026-12-27T08:00:00Z',
    },
  ]));
  expect(await screen.findByText('27/12/2026')).toBeVisible();
  expect(fetchSpy).toHaveBeenCalledTimes(2);

  await view.unmount();
  client.clear();
});
