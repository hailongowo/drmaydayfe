import { apiOrigin, requestApi } from '../auth/remote.ts';
import { AuthError } from '../auth/issues.ts';
import type { NotificationSource } from './contracts.ts';

export function remoteNotifications(
  origin: string | undefined, fetch: Parameters<typeof requestApi>[0], allowLocalHttp = false,
): NotificationSource {
  const endpoint = (path: string) => apiOrigin(origin, allowLocalHttp) + '/api/v1/notifications' + path;
  const current = (installation: string) => '/installations/current?installation_id=' + encodeURIComponent(installation);
  return {
    request(scope, request, signal) {
      if (!scope.authorize) throw new AuthError('expired');
      return scope.authorize((token) => {
        const send = (path: string, method: 'GET' | 'POST' | 'PUT' | 'DELETE', body?: object) =>
          requestApi(fetch, endpoint(path), 10_000, { method, token, body, signal });
        switch (request.op) {
          case 'register': return send('/token', 'POST', { ...request.body, installation_id: scope.installation });
          case 'list': return send('?' + new URLSearchParams(request.query).toString(), 'GET');
          case 'read': return send('/' + encodeURIComponent(request.id) + '/read', 'PUT');
          case 'delete': return send('/' + encodeURIComponent(request.id), 'DELETE');
          case 'remove': return send('/installations/' + encodeURIComponent(request.id), 'DELETE');
          case 'preferences': return send('/preferences', 'GET');
          case 'savePreferences': return send('/preferences', 'PUT', request.body);
        }
      }, signal);
    },
    inspectBinding(scope, signal) {
      if (!scope.authorize) throw new AuthError('expired');
      return scope.authorize(token => requestApi(fetch, endpoint(current(scope.installation)), 10_000,
        { method: 'GET', token, signal }), signal);
    },
    endSession() {},
    async detach(installation, token) {
      await requestApi(fetch, endpoint(current(installation)), 3000, { method: 'DELETE', token });
    },
  };
}
