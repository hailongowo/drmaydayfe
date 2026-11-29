import { apiOrigin, requestApi } from '../auth/remote.ts';
import type { DataSource } from './contracts.ts';

export function remoteActivity(
  origin: string | undefined, fetch: Parameters<typeof requestApi>[0], allowLocalHttp = false,
): DataSource {
  return {
    request(access, operation, signal) {
      const path = operation.kind === 'activity' ? '/activity-assessments' : '/proms';
      const url = apiOrigin(origin, allowLocalHttp) + '/api/v1' + path;
      const body = operation.put && { ...operation.put, phien_kham_id: operation.examId };
      return access.authorize(token => requestApi(fetch,
        body ? url : url + '?phien_kham_id=' + encodeURIComponent(operation.examId), 10_000,
        { method: body ? 'PUT' : 'GET', token, signal, body }), signal);
    },
  };
}
