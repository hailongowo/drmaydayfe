import { isObject } from './contracts.ts';
import { AuthError } from './issues.ts';

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const segment = /^[A-Za-z0-9_-]+$/;
const algorithms = ['HS256', 'HS384', 'HS512'];
export const clockTolerance = 5_000;

export type Claims = { subject: string; role: string; issuedAt: number; expiresAt: number };

function readSegment(input: string): unknown {
  if (input.length % 4 === 1) throw new AuthError('data');
  const bytes = new Uint8Array(Math.floor(input.length * 6 / 8));
  let bits = 0;
  let pending = 0;
  let offset = 0;
  for (const character of input) {
    pending = (pending << 6) | alphabet.indexOf(character);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes[offset++] = pending >> bits;
      pending &= (1 << bits) - 1;
    }
  }
  const escaped = Array.from(bytes, (byte) => `%${byte.toString(16).padStart(2, '0')}`).join('');
  return JSON.parse(decodeURIComponent(escaped));
}

// These claims select the local shell. The backend validates the JWT signature and API access.
export function readClaims(token: string, now: number): Claims {
  const parts = token.split('.');
  if (parts.length !== 3 || !parts.every((part) => segment.test(part))) {
    throw new AuthError('data');
  }
  let header: unknown;
  let payload: unknown;
  try {
    header = readSegment(parts[0]);
    payload = readSegment(parts[1]);
  } catch {
    throw new AuthError('data');
  }
  if (!isObject(header) || typeof header.alg !== 'string' || !algorithms.includes(header.alg) ||
      !isObject(payload) || typeof payload.sub !== 'string' || !/^[1-9][0-9]*$/.test(payload.sub) ||
      typeof payload.role !== 'string' || !payload.role.trim() ||
      typeof payload.exp !== 'number' || typeof payload.iat !== 'number') {
    throw new AuthError('data');
  }
  const expiresAt = payload.exp * 1000;
  const issuedAt = payload.iat * 1000;
  if (!Number.isSafeInteger(expiresAt) || !Number.isSafeInteger(issuedAt) ||
      issuedAt <= 0 || expiresAt <= issuedAt) {
    throw new AuthError('data');
  }
  if (issuedAt > now + clockTolerance) throw new AuthError('clock');
  if (expiresAt <= now) throw new AuthError('expired');
  return { subject: payload.sub, role: payload.role.toLowerCase(), issuedAt, expiresAt };
}
