import { AESEncryptionKey, AESKeySize, AESSealedData, aesDecryptAsync, aesEncryptAsync } from 'expo-crypto';
import { File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import type { ProfileStorage } from './cache';

const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
export async function createProfileKey() {
  const key = await AESEncryptionKey.generate(AESKeySize.AES256);
  return key.encoded('hex');
}

export function encryptedCacheStorage(
  namespace: 'profile' | 'notifications' | 'patient-directory' | 'medical-records' | 'encounters' | 'dynamic-forms' | 'patient-intake' | 'clinical-history' | 'vital-signs' | 'exam-findings' | 'diagnoses' | 'lesion-details' | 'provocation-tests' | 'daily-scores' | 'activity-proms' | 'labs' | 'prescriptions' | 'attachments' | 'lesion-tracking' | 'topology' | 'admin-rbac',
): ProfileStorage {
  const indexKey = `drmayday.${namespace}.cache.slot`;
  function slot(index: '0' | '1') {
    return new File(Paths.cache, `drmayday-${namespace}-${index}.dat`);
  }

  return {
    async load(key, scope) {
      const index = await SecureStore.getItemAsync(indexKey, options);
      if (index === null) return null;
      if (index !== '0' && index !== '1') throw new Error('Invalid encrypted cache slot');
      const file = slot(index);
      if (!file.exists) throw new Error('Published encrypted cache is missing');
      const encryptionKey = await AESEncryptionKey.import(key, 'hex');
      const bytes = await aesDecryptAsync(AESSealedData.fromCombined(await file.bytes()), encryptionKey, {
        additionalData: new TextEncoder().encode(scope),
      });
      if (typeof bytes === 'string') throw new Error('Invalid encrypted cache encoding');
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    },

    async save(key, scope, value) {
      const encryptionKey = await AESEncryptionKey.import(key, 'hex');
      const encoder = new TextEncoder();
      const data = await aesEncryptAsync(encoder.encode(value), encryptionKey, { additionalData: encoder.encode(scope) });
      const bytes = await data.combined();
      const previous = await SecureStore.getItemAsync(indexKey, options);
      const next = previous === '0' ? '1' : '0';
      const file = slot(next);
      file.create({ overwrite: true });
      file.writeSync(bytes);
      // Publish the completed slot. An interruption while writing leaves the previous slot readable.
      await SecureStore.setItemAsync(indexKey, next, options);
      if (previous === '0' || previous === '1') {
        const old = slot(previous);
        if (old.exists) {
          try { old.delete(); } catch { /* Both slots are cleared at logout. */ }
        }
      }
    },

    async clear() {
      await SecureStore.deleteItemAsync(indexKey, options);
      for (const index of ['0', '1'] as const) {
        const file = slot(index);
        if (file.exists) file.delete();
      }
    },
  };
}

export const nativeProfileStorage = encryptedCacheStorage('profile');
