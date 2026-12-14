import { createVault } from './index';
import { createSession } from '@/core/session/coordinator';
import { decodeCredentials } from '@/core/session/credentials';

const mockFiles = new Map<string, Uint8Array>();
let mockPointer: string | null = null;
jest.mock('expo-secure-store', () => ({
  getItemAsync: async () => mockPointer,
  setItemAsync: async (_: string, value: string) => { mockPointer = value; },
  deleteItemAsync: async () => { mockPointer = null; }
}));
jest.mock('expo-file-system', () => ({
  Paths: { document: '' },
  Directory: class { exists = true; create() { } list() { return [...mockFiles.keys()].map(name => ({ name, delete: () => mockFiles.delete(name) })); } },
  File: class { constructor(_: unknown, readonly mockName: string) { } async write(bytes: Uint8Array) { await Promise.resolve(); mockFiles.set(this.mockName, bytes); } bytes() { return mockFiles.get(this.mockName); } }
}));
jest.mock('expo-crypto', () => {
  const crypto = jest.requireActual<typeof import('node:crypto')>('node:crypto');
  return {
    randomUUID: crypto.randomUUID,
    AESEncryptionKey: { generate: () => { const key = crypto.randomBytes(32); return { key, encoded: () => key.toString('base64') }; }, import: (s: string) => ({ key: Buffer.from(s, 'base64') }) },
    AESSealedData: { fromCombined: (b: Buffer) => b },
    aesEncryptAsync: (bytes: Uint8Array, { key }: { key: Buffer }) => {
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
      return { combined: () => Buffer.concat([iv, cipher.update(bytes), cipher.final(), cipher.getAuthTag()]) };
    },
    aesDecryptAsync: (bytes: Buffer, { key }: { key: Buffer }) => {
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, bytes.subarray(0, 12));
      decipher.setAuthTag(bytes.subarray(-16));
      return Buffer.concat([decipher.update(bytes.subarray(12, -16)), decipher.final()]);
    }
  };
});
test.each(['tag', 'missing', 'pointer', 'origin'])('authenticated roundtrip then corrupt %s', async mode => {
  const env = { name: 'development', origin: 'https://example.test' };
  const vault = createVault(env);
  const c = decodeCredentials({
    token_type: 'Bearer', access_token: 'a', refresh_token: 'r', expires_in: 10, refresh_expires_in: 100,
    user: { user_id: 1, person_id: 2, is_active: true, role_name: 'PATIENT' }
  }, Date.now());
  await vault.save(c);
  expect(await vault.read()).toEqual(c);
  const [bytes] = mockFiles.values();
  if (mode === 'tag') bytes[bytes.length - 1] ^= 1;
  if (mode === 'missing') mockFiles.clear();
  if (mode === 'pointer') mockPointer = '{';
  if (mode === 'origin') env.origin = 'https://other.test';
  const session = createSession(env, createVault(env), jest.fn());
  await session.restore();
  expect(session.snapshot().phase).toBe('storage');
  expect(mockPointer).toBeNull(); expect(mockFiles.size).toBe(0);
});
