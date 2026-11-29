import { apiOrigin, requestApi } from '../auth/remote.ts';
import { PatientIntakeError } from './contracts.ts';
import type { PatientIntakeScope, PatientIntakeSource } from './contracts.ts';

export function remotePatientIntake(
  origin: string | undefined, fetch: Parameters<typeof requestApi>[0], allowLocalHttp = false,
): PatientIntakeSource {
  function send(scope: PatientIntakeScope, path: string, method: 'GET' | 'POST' | 'PUT',
    signal: AbortSignal, body?: object) {
    if (!scope.authorize) throw new PatientIntakeError('expired');
    return scope.authorize(token => requestApi(fetch, apiOrigin(origin, allowLocalHttp) + path, 10_000,
      { method, token, signal, body }), signal);
  }
  const answers = (id: string) => `/api/v1/medical-records/${encodeURIComponent(id)}/answers`;
  return {
    createMyRecord: (s, body, signal) => send(s, '/api/v1/me/medical-records', 'POST', signal, body),
    listRecords: (s, signal) => send(s, '/api/v1/me/medical-records', 'GET', signal),
    getAnswers: (s, id, signal) => send(s, answers(id), 'GET', signal),
    putAnswers: (s, id, body, signal) => send(s, answers(id), 'PUT', signal, { ...body, submit: true }),
  };
}
