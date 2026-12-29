import { render, screen } from '@testing-library/react-native';

import { createClient } from '@/core/http/client';
import { CycleHistorySection } from './CycleHistorySection';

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

test('CycleHistorySection shows skeleton on initial load and refreshSignal reload', async () => {
  let resolveCycles1!: (res: Response) => void;
  let resolveCycles2!: (res: Response) => void;
  let cycleCalls = 0;

  jest.spyOn(global, 'fetch').mockImplementation(url => {
    const u = String(url);
    if (u.includes('/uas7-cycles')) {
      cycleCalls += 1;
      if (cycleCalls === 1) return new Promise<Response>(r => { resolveCycles1 = r; });
      return new Promise<Response>(r => { resolveCycles2 = r; });
    }
    return Promise.resolve(ok([]));
  });

  const client = makeClient();
  const view = await render(<CycleHistorySection client={client} patientId={2} refreshSignal={0} />);

  expect(screen.getByTestId('skeleton-list', { includeHiddenElements: true })).toBeTruthy();

  resolveCycles1(ok([
    {
      cycle_id: '50',
      patient_id: 2,
      start_date: '2026-12-01',
      end_date: '2026-12-07',
      cycle_status: 'HOAN_THANH',
      eligible_day_count: 7,
      uas7_total: 14,
    },
  ]));
  expect(await screen.findByText('01/12/2026 – 07/12/2026')).toBeVisible();

  await view.rerender(<CycleHistorySection client={client} patientId={2} refreshSignal={1} />);
  expect(screen.getByTestId('skeleton-list', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.queryByText('01/12/2026 – 07/12/2026')).toBeNull();

  resolveCycles2(ok([
    {
      cycle_id: '51',
      patient_id: 2,
      start_date: '2026-12-08',
      end_date: '2026-12-14',
      cycle_status: 'DANG_THEO_DOI',
      eligible_day_count: 3,
    },
  ]));
  expect(await screen.findByText('08/12/2026 – 14/12/2026')).toBeVisible();
  expect(cycleCalls).toBe(2);

  await view.unmount();
  client.clear();
});
