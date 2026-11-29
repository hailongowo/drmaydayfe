import { apiOrigin, requestApi } from '../auth/remote.ts';
import type { ScreeningSource } from './repository.ts';

export function remoteScreening(
  origin: string | undefined,
  fetch: Parameters<typeof requestApi>[0],
  allowLocalHttp = false,
): ScreeningSource {
  return (body, signal) => requestApi(
    fetch, apiOrigin(origin, allowLocalHttp) + '/api/v1/screenings/red-flags', 10_000,
    { method: 'POST', body, signal },
  );
}
