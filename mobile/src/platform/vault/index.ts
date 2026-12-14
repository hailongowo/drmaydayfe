import * as Secure from 'expo-secure-store';
import { Directory, File, Paths } from 'expo-file-system';
import { AESEncryptionKey, AESSealedData, aesEncryptAsync, aesDecryptAsync, randomUUID } from 'expo-crypto';

import { object } from '@/core/http/contracts/decode';
import { Environment } from '@/core/http/raw';
import { Vault } from '@/core/session/credentials';

export function createVault(env: Environment): Vault {
  const namespace = 'drmayday.session.v1.' + env.name;
  const options = { keychainAccessible: Secure.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
  const folder = () => new Directory(Paths.document, namespace);
  const scope = JSON.stringify([namespace, env.origin]);
  async function open(file: File, key: AESEncryptionKey) {
    const sealed = AESSealedData.fromCombined(await file.bytes());
    const decrypted = await aesDecryptAsync(sealed, key); return new TextDecoder().decode(decrypted);
  }
  function prune(keep?: string) {
    const dir = folder();
    if (dir.exists) for (const f of dir.list()) if (f.name !== keep) f.delete();
  }
  return {
    async read() {
      const raw = await Secure.getItemAsync(namespace);
      if (raw === null) { prune(); return; }
      const p: unknown = JSON.parse(raw);
      if (!object(p) || typeof p.id !== 'string' || !/^[a-f0-9-]{36}$/i.test(p.id) || typeof p.key !== 'string') throw Error();
      const value: unknown = JSON.parse(await open(new File(folder(), p.id), await AESEncryptionKey.import(p.key, 'base64')));
      if (!object(value) || value.scope !== scope || value.id !== p.id || !object(value.session)) throw Error();
      prune(p.id);
      return value.session;
    },
    async save(session) {
      const key = await AESEncryptionKey.generate();
      const id = randomUUID();
      const plain = JSON.stringify({ scope, id, session });
      const sealed = await aesEncryptAsync(new TextEncoder().encode(plain), key);
      const dir = folder();
      if (!dir.exists) dir.create({ intermediates: true });
      const file = new File(dir, id);
      await file.write(await sealed.combined());
      if (await open(file, key) !== plain) throw Error();
      await Secure.setItemAsync(namespace, JSON.stringify({ id, key: await key.encoded('base64') }), options);
      prune(id);
    },
    async clear() {
      try { await Secure.deleteItemAsync(namespace); }
      finally { prune(); }
    }
  };
}
