import { Environment, raw } from '@/core/http/raw';
import { createClient } from '@/core/http/client';
import { Credentials, decodeCredentials } from '@/core/session/credentials';

export function login(client: ReturnType<typeof createClient>, login_identifier: string, password: string) {
  const started = Date.now();
  return client.write('A03', { body: { login_identifier: login_identifier.trim(), password } }, data => decodeCredentials(data, started));
}

export function revoke(env: Environment, c: Credentials) {
  return raw(env, 'A04', { token: c.access_token, body: { refresh_token: c.refresh_token } }, () => true);
}
