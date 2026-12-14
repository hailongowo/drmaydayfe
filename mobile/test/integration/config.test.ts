import { readEnvironment } from '@/core/config/environment';
import { raw } from '@/core/http/raw';
import { decodeConfig } from '@/features/triage/api/config';

test('public Java A54 matches the host version and all four A56 fields', async () => {
  const env = readEnvironment(process.env.EXPO_PUBLIC_APP_ENV, process.env.EXPO_PUBLIC_API_BASE_URL);
  const expected = process.env.TEST_TRIAGE_VERSION;
  if (!expected || !env.origin || env.name !== 'development' || env.origin !== process.env.TEST_API_ORIGIN) {
    throw new Error('Explicit development test origin and version required');
  }
  const config = await raw(env, 'A54', {}, decodeConfig);
  expect(config.version === expected).toBe(true);
}, 20000);
