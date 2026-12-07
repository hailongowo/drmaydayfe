import { AuthError } from '../auth/issues.ts';
import { apiOrigin, requestApi } from '../auth/remote.ts';
import { ProfileError } from './contracts.ts';
import type { ProfileAccess, ProfileRequest, ProfileSource } from './contracts.ts';

const paths = {
  person: '/api/v1/profile/person',
  patient: '/api/v1/profile/patient',
  employee: '/api/v1/profile/employee',
} as const;

export class RemoteProfileSource implements ProfileSource {
  private readonly origin: string | undefined;
  private readonly fetch: Parameters<typeof requestApi>[0];
  private readonly allowLocalHttp: boolean;

  constructor(origin: string | undefined, fetch: Parameters<typeof requestApi>[0], allowLocalHttp = false) {
    this.origin = origin;
    this.fetch = fetch;
    this.allowLocalHttp = allowLocalHttp;
  }

  request(access: ProfileAccess, { section, body }: ProfileRequest, signal: AbortSignal) {
    if (!body) return this.send(access, paths[section], signal);
    const { address_line, emergency_contact_name_address, emergency_contact_phone, ...fields } = body;
    return this.send(access, paths[section], signal, {
      ...fields,
      street_address: address_line,
      emergency_contact_name_and_address: emergency_contact_name_address,
      emergency_contact_phone_number: emergency_contact_phone,
    });
  }

  private async send(access: ProfileAccess, path: string, signal: AbortSignal, body?: ProfileRequest['body']) {
    try {
      const url = apiOrigin(this.origin, this.allowLocalHttp) + path;
      return await access.authorize((token) => requestApi(this.fetch, url, 10_000, {
        method: body ? 'PUT' : 'GET', token, signal, body,
      }), signal);
    } catch (error) {
      if (error instanceof AuthError) {
        throw new ProfileError(error.issue === 'timeout' ? 'timeout' : error.issue === 'config' ? 'scope' : 'network');
      }
      throw error;
    }
  }
}
