import { apiOrigin, requestApi } from '../auth/remote.ts';
import type { ProfileAccess } from '../profile/contracts.ts';
import { DirectoryError } from './contracts.ts';
import type { Create, DirectorySource, Query, Scope } from './contracts.ts';

export class RemoteDirectorySource implements DirectorySource {
  private readonly origin: string | undefined;
  private readonly fetch: Parameters<typeof requestApi>[0];
  private readonly allowLocalHttp: boolean;

  constructor(origin: string | undefined, fetch: Parameters<typeof requestApi>[0], allowLocalHttp = false) {
    this.origin = origin;
    this.fetch = fetch;
    this.allowLocalHttp = allowLocalHttp;
  }

  list(_scope: Scope, query: Query, signal: AbortSignal, access?: ProfileAccess) {
    const params = new URLSearchParams();
    for (const [name, value] of Object.entries(query)) {
      if (value !== undefined) params.set(name, String(value));
    }
    return this.send(access, '?' + params.toString(), 'GET', signal);
  }

  create(_scope: Scope, body: Create, signal: AbortSignal, access?: ProfileAccess) {
    return this.send(access, '', 'POST', signal, body);
  }

  private async send(access: ProfileAccess | undefined, query: string, method: 'GET' | 'POST', signal: AbortSignal, body?: Create) {
    if (!access) throw new DirectoryError('expired');
    const endpoint = apiOrigin(this.origin, this.allowLocalHttp) + '/api/v1/doctor/patients' + query;
    return access.authorize((token) => requestApi(this.fetch, endpoint, 10_000, { method, token, signal, body }), signal);
  }
}
