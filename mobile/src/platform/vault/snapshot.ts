import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync, randomUUID } from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import * as Secure from 'expo-secure-store';

import { object } from '@/core/http/contracts/decode';
import type { Environment } from '@/core/http/raw';

export type ProfileSnapshotPayload = {
  userId: number;
  personId: number;
  role: 'PATIENT' | 'DOCTOR';
  expiresAt: number;
  syncedAt: string;
  person?: unknown;
  patient?: unknown;
  employee?: unknown;
};

export type SnapshotVault = {
  read(owner: { userId: number; personId: number; role: 'PATIENT' | 'DOCTOR' }, now?: number): Promise<ProfileSnapshotPayload | undefined>;
  save(snapshot: ProfileSnapshotPayload): Promise<void>;
  clear(): Promise<void>;
};

export function createSnapshotVault(env: Environment): SnapshotVault {
  const namespace = 'drmayday.snapshot.v1.' + env.name;
  const options = { keychainAccessible: Secure.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
  const folder = () => new Directory(Paths.document, namespace);
  const scope = JSON.stringify([namespace, env.origin]);

  async function open(file: File, key: AESEncryptionKey) {
    const sealed = AESSealedData.fromCombined(await file.bytes());
    const decrypted = await aesDecryptAsync(sealed, key);
    return new TextDecoder().decode(decrypted);
  }

  function prune(keep?: string) {
    const dir = folder();
    if (dir.exists) {
      for (const f of dir.list()) {
        if (f.name !== keep) f.delete();
      }
    }
  }

  async function clear() {
    try {
      await Secure.deleteItemAsync(namespace);
    } finally {
      prune();
    }
  }

  return {
    async read(owner, now = Date.now()) {
      try {
        const raw = await Secure.getItemAsync(namespace);
        if (raw === null) {
          prune();
          return undefined;
        }
        const pointer: unknown = JSON.parse(raw);
        if (
          !object(pointer) ||
          typeof pointer.id !== 'string' ||
          !/^[a-f0-9-]{36}$/i.test(pointer.id) ||
          typeof pointer.key !== 'string'
        ) {
          await clear();
          return undefined;
        }
        const text = await open(
          new File(folder(), pointer.id),
          await AESEncryptionKey.import(pointer.key, 'base64'),
        );
        const value: unknown = JSON.parse(text);
        if (!object(value) || value.scope !== scope || value.id !== pointer.id || !object(value.snapshot)) {
          await clear();
          return undefined;
        }
        const snap = value.snapshot as Record<string, unknown>;
        if (
          snap.userId !== owner.userId ||
          snap.personId !== owner.personId ||
          snap.role !== owner.role ||
          typeof snap.expiresAt !== 'number' ||
          snap.expiresAt <= now ||
          typeof snap.syncedAt !== 'string' ||
          !snap.syncedAt
        ) {
          await clear();
          return undefined;
        }
        prune(pointer.id);
        return snap as unknown as ProfileSnapshotPayload;
      } catch {
        await clear();
        return undefined;
      }
    },

    async save(snapshot) {
      const key = await AESEncryptionKey.generate();
      const id = randomUUID();
      const plain = JSON.stringify({ scope, id, snapshot });
      const sealed = await aesEncryptAsync(new TextEncoder().encode(plain), key);
      const dir = folder();
      if (!dir.exists) dir.create({ intermediates: true });
      const file = new File(dir, id);
      await file.write(await sealed.combined());
      if ((await open(file, key)) !== plain) throw Error('Snapshot verification failed');
      await Secure.setItemAsync(namespace, JSON.stringify({ id, key: await key.encoded('base64') }), options);
      prune(id);
    },

    clear,
  };
}
