import { apiOrigin, requestApi } from '../auth/remote.ts';
import { ProvocationError } from './contracts.ts';
import type { DataSource } from './contracts.ts';

export const unsupportedSource: DataSource = {
  async request() { throw new ProvocationError('unsupported'); },
};

export function remoteProvocation(
  origin: string | undefined, fetch: Parameters<typeof requestApi>[0], allowLocalHttp = false,
): DataSource {
  return {
    async request(scope, operation, signal) {
      if (!scope.authorize) throw new ProvocationError('expired');
      const path = 'target' in operation ? '/provocation-tests' : '/provocation-test-types';
      const query = operation.kind === 'listSessions'
        ? `?phien_kham_id=${encodeURIComponent(operation.target.examId)}`
        : 'id' in operation ? `/${encodeURIComponent(operation.id)}` : '';
      const method = 'body' in operation ? ('id' in operation ? 'PUT' : 'POST')
        : operation.kind.startsWith('delete') ? 'DELETE' : 'GET';
      return scope.authorize(token => requestApi(fetch, apiOrigin(origin, allowLocalHttp) + '/api/v1' + path + query,
        10_000, { method, token, signal, body: 'body' in operation ? operation.body : undefined }), signal);
    },
  };
}
