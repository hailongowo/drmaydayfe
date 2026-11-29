import { apiOrigin, requestApi } from '../auth/remote.ts';
import { DynamicFormError } from './contracts.ts';
import type { DynamicFormsScope, DynamicFormsSource } from './contracts.ts';

const base = '/api/v1';
const id = encodeURIComponent;

export function remoteDynamicForms(
  origin: string | undefined,
  fetch: Parameters<typeof requestApi>[0],
  allowLocalHttp = false,
): DynamicFormsSource {
  function send(scope: DynamicFormsScope, path: string, method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    signal: AbortSignal, body?: object) {
    if (!scope.authorize) throw new DynamicFormError('expired');
    const url = apiOrigin(origin, allowLocalHttp) + base + path;
    return scope.authorize(token => requestApi(fetch, url, 10_000, { method, token, signal, body }), signal);
  }

  function query(scope: DynamicFormsScope, active?: string) {
    const params = new URLSearchParams();
    if (scope.recordId) params.set('record_id', scope.recordId);
    if (active !== undefined) params.set('is_active', active);
    return params.toString() ? '?' + params.toString() : '';
  }

  return {
    getAnswers: (s, r, signal) => send(s, `/medical-records/${id(r)}/answers`, 'GET', signal),
    putAnswers: (s, r, body, signal) => send(s, `/medical-records/${id(r)}/answers`, 'PUT', signal, body),
    createTemplate: (s, body, signal) => send(s, '/templates', 'POST', signal, body),
    listTemplates: (s, active, signal) => send(s, '/templates/all' + query(s, active), 'GET', signal),
    getTemplate: (s, code, signal) => send(s, `/templates/${id(code)}` + query(s), 'GET', signal),
    updateTemplate: (s, code, body, signal) => send(s, `/templates/${id(code)}`, 'PUT', signal, body),
    deleteTemplate: (s, code, signal) => send(s, `/templates/${id(code)}`, 'DELETE', signal),
    createSection: (s, code, body, signal) => send(s, `/templates/${id(code)}/sections`, 'POST', signal, body),
    updateSection: (s, section, body, signal) => send(s, `/templates/sections/${id(section)}`, 'PUT', signal, body),
    deleteSection: (s, section, signal) => send(s, `/templates/sections/${id(section)}`, 'DELETE', signal),
    createQuestion: (s, section, body, signal) => send(s, `/templates/sections/${id(section)}/questions`, 'POST', signal, body),
    updateQuestion: (s, item, body, signal) => send(s, `/templates/questions/${id(item)}`, 'PUT', signal, body),
    deleteQuestion: (s, item, signal) => send(s, `/templates/questions/${id(item)}`, 'DELETE', signal),
  };
}
