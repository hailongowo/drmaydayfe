import { AuthError } from '../auth/issues.ts';
import { apiOrigin, requestApi } from '../auth/remote.ts';
import { DailyError } from './contracts.ts';
import type { DataSource, Operation } from './contracts.ts';

function route(operation: Operation) {
  switch (operation.kind) {
    case 'eligibility': return '/uas7-scores/eligibility';
    case 'score': return '/uas7-scores';
    case 'history': return `/uas7-scores/patient/${encodeURIComponent(operation.patientId)}`;
    case 'cycles':
    case 'start': return `/patients/${encodeURIComponent(operation.patientId)}/uas7-cycles`;
    case 'detail':
    case 'status': return `/uas7-cycles/${encodeURIComponent(operation.id)}`;
    case 'aasFixture': return `/aas7-scores/patient/${encodeURIComponent(operation.patientId)}`;
    case 'aasCreate': return '/aas7-scores';
    case 'aasUpdate': return `/aas7-scores/${encodeURIComponent(operation.id)}`;
  }
}

export function remoteDailyScores(
  origin: string | undefined, fetch: Parameters<typeof requestApi>[0], allowLocalHttp = false,
): DataSource {
  return {
    async request(access, operation, signal, recordId) {
      const query = new URLSearchParams();
      if (recordId) query.set('record_id', recordId);
      if (operation.kind === 'history') {
        for (const [key, value] of Object.entries(operation.query)) if (value) query.set(key, value);
      }
      const suffix = query.toString();
      const method = operation.kind === 'status' || operation.kind === 'aasUpdate' ? 'PUT'
        : 'body' in operation ? 'POST' : 'GET';
      try {
        return await access.authorize(token => requestApi(fetch,
          apiOrigin(origin, allowLocalHttp) + '/api/v1' + route(operation) + (suffix ? '?' + suffix : ''),
          10_000, { method, token, signal, body: 'body' in operation ? operation.body : undefined }), signal);
      } catch (error) {
        if (error instanceof AuthError && (error.issue === 'offline' || error.issue === 'timeout')) {
          throw new DailyError('offline');
        }
        throw error;
      }
    },
  };
}
