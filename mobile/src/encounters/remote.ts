import { apiOrigin, requestApi } from '../auth/remote.ts';
import { EncounterError } from './contracts.ts';
import type { EncountersScope, EncountersSource } from './contracts.ts';

export function remoteEncounters(
  origin: string | undefined, fetch: Parameters<typeof requestApi>[0], allowLocalHttp = false,
): EncountersSource {
  function send(scope: EncountersScope, path: string, method: 'GET' | 'POST' | 'PUT',
    signal: AbortSignal, body?: object) {
    if (!scope.authorize) throw new EncounterError('expired');
    const endpoint = apiOrigin(origin, allowLocalHttp) + '/api/v1/exams' + path;
    return scope.authorize(token => requestApi(fetch, endpoint, 10_000, { method, token, signal, body }), signal);
  }
  const id = encodeURIComponent;
  return {
    createExam: (s, body, sig) => send(s, '', 'POST', sig, body),
    listExams: (s, record, sig) => send(s, `?record_id=${id(record)}`, 'GET', sig),
    getExamDetail: (s, exam, sig) => send(s, `/${id(exam)}`, 'GET', sig),
    updateExam: (s, exam, body, sig) => send(s, `/${id(exam)}`, 'PUT', sig, body),
    getPatientFollowUp: (s, exam, sig) => send(s, `/${id(exam)}/patient-follow-up`, 'GET', sig),
    upsertPatientFollowUp: (s, exam, body, sig) => send(s, `/${id(exam)}/patient-follow-up`, 'PUT', sig, body),
  };
}
