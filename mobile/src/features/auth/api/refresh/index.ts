import { Environment, raw } from '@/core/http/raw';
import { decodeCredentials } from '@/core/session/credentials';

export function refresh(env: Environment, refresh_token: string) {
  const start = Date.now();
  return raw(env, 'A05', { body: { refresh_token } }, data => decodeCredentials(data, start));
}
