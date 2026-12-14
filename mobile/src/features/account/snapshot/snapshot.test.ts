import { createSnapshotVault } from '@/platform/vault/snapshot';

const mockStore = new Map<string, string>();
const mockFiles = new Map<string, Uint8Array>();

jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1,
  getItemAsync: async (key: string) => mockStore.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => {
    mockStore.set(key, value);
  },
  deleteItemAsync: async (key: string) => {
    mockStore.delete(key);
  },
}));

jest.mock('expo-file-system', () => {
  class MockFile {
    name: string;
    constructor(_dir: unknown, name: string) {
      this.name = name;
    }
    async write(data: Uint8Array) {
      mockFiles.set(this.name, new Uint8Array(data));
    }
    async bytes() {
      const data = mockFiles.get(this.name);
      if (!data) throw new Error('ENOENT');
      return new Uint8Array(data);
    }
    delete() {
      mockFiles.delete(this.name);
    }
  }
  class MockDirectory {
    exists = true;
    create() { }
    list() {
      return [...mockFiles.keys()].map(name => new MockFile(this, name));
    }
  }
  return { Directory: MockDirectory, File: MockFile, Paths: { document: 'doc' } };
});

jest.mock('expo-crypto', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const nodeCrypto = require('node:crypto') as typeof import('node:crypto');
  class MockKey {
    raw: Buffer;
    constructor(raw: Buffer) {
      this.raw = raw;
    }
    static async generate() {
      return new MockKey(nodeCrypto.randomBytes(32));
    }
    static async import(b64: string) {
      return new MockKey(Buffer.from(b64, 'base64'));
    }
    async encoded() {
      return this.raw.toString('base64');
    }
  }
  class MockSealed {
    buf: Uint8Array;
    constructor(buf: Uint8Array) {
      this.buf = buf;
    }
    static fromCombined(buf: Uint8Array) {
      return new MockSealed(buf);
    }
    async combined() {
      return this.buf;
    }
  }
  return {
    AESEncryptionKey: MockKey,
    AESSealedData: MockSealed,
    randomUUID: () => nodeCrypto.randomUUID(),
    aesEncryptAsync: async (plain: Uint8Array, key: MockKey) => {
      const iv = nodeCrypto.randomBytes(12);
      const cipher = nodeCrypto.createCipheriv('aes-256-gcm', key.raw, iv);
      const enc = Buffer.concat([cipher.update(Buffer.from(plain)), cipher.final()]);
      const tag = cipher.getAuthTag();
      return new MockSealed(new Uint8Array(Buffer.concat([iv, tag, enc])));
    },
    aesDecryptAsync: async (sealed: MockSealed, key: MockKey) => {
      const buf = Buffer.from(sealed.buf);
      const iv = buf.subarray(0, 12);
      const tag = buf.subarray(12, 28);
      const enc = buf.subarray(28);
      const decipher = nodeCrypto.createDecipheriv('aes-256-gcm', key.raw, iv);
      decipher.setAuthTag(tag);
      return new Uint8Array(Buffer.concat([decipher.update(enc), decipher.final()]));
    },
  };
});

describe('createSnapshotVault (F13 / M03)', () => {
  const env = { name: 'development' as const, origin: 'https://example.test' };
  const owner = { userId: 1, personId: 2, role: 'PATIENT' as const };

  beforeEach(() => {
    mockStore.clear();
    mockFiles.clear();
  });

  test('saves and reads encrypted snapshot for matching owner before expiry', async () => {
    const vault = createSnapshotVault(env);
    await vault.save({
      ...owner,
      expiresAt: Date.now() + 60_000,
      syncedAt: '2026-12-14T10:00:00.000Z',
      person: { fullName: 'Nguyễn Văn A' },
    });
    const loaded = await vault.read(owner);
    expect(loaded?.syncedAt).toBe('2026-12-14T10:00:00.000Z');
    expect(loaded?.person).toEqual({ fullName: 'Nguyễn Văn A' });
  });

  test('purges snapshot on role change, owner mismatch, expiry, or corrupted ciphertext', async () => {
    const vault = createSnapshotVault(env);
    const future = Date.now() + 60_000;
    await vault.save({ ...owner, expiresAt: future, syncedAt: '2026-12-14T10:00:00.000Z', person: { fullName: 'A' } });

    expect(await vault.read({ ...owner, role: 'DOCTOR' })).toBeUndefined();
    expect(mockStore.size).toBe(0);
    expect(mockFiles.size).toBe(0);

    await vault.save({ ...owner, expiresAt: Date.now() - 1000, syncedAt: '2026-12-14T10:00:00.000Z' });
    expect(await vault.read(owner)).toBeUndefined();
    expect(mockStore.size).toBe(0);

    await vault.save({ ...owner, expiresAt: future, syncedAt: '2026-12-14T10:00:00.000Z' });
    for (const [name, buf] of mockFiles.entries()) {
      const corrupted = new Uint8Array(buf);
      corrupted[corrupted.length - 1] ^= 0xff;
      mockFiles.set(name, corrupted);
    }
    expect(await vault.read(owner)).toBeUndefined();
    expect(mockStore.size).toBe(0);
    expect(mockFiles.size).toBe(0);
  });
});
