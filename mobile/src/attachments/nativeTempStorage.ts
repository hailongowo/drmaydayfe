import { Directory, File, Paths } from 'expo-file-system';
import type { LocalMediaFile } from './contracts';
import type { TempMediaStore } from './tempStorage';

const TEMP_DIR_NAME = 'drmayday-attachments-temp';

function tempDirectory() {
  return new Directory(Paths.cache, TEMP_DIR_NAME);
}

/**
 * Native app-private temporary photo storage backed by expo-file-system Paths.cache.
 * Excluded from cloud backup; wiped per-file after server confirmation and entirely on logout.
 */
export class NativeTempMediaStore implements TempMediaStore {
  private seq = 0;

  async saveTemp(sessionScope: string, file: LocalMediaFile): Promise<string> {
    const dir = tempDirectory();
    if (!dir.exists) {
      dir.create({ idempotent: true, intermediates: true });
    }
    const safeName = file.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const target = new File(dir, `${Date.now()}-${++this.seq}-${safeName}`);
    if (file.uri) {
      new File(file.uri).copy(target);
      return target.uri;
    }
    target.create({ overwrite: true });
    target.writeSync(
      JSON.stringify({
        scope: sessionScope,
        fileName: file.fileName,
        mimeType: file.mimeType,
        sizeBytes: file.sizeBytes,
        contentBase64: file.contentBase64 ?? '',
      }),
    );
    return target.uri;
  }

  async removeTemp(tempUri: string): Promise<void> {
    const file = new File(tempUri);
    if (file.exists) {
      try { file.delete(); } catch { /* Best-effort; full clear runs at logout. */ }
    }
  }

  async hasTemp(tempUri: string): Promise<boolean> {
    return new File(tempUri).exists;
  }

  async listTemp(): Promise<string[]> {
    const dir = tempDirectory();
    if (!dir.exists) return [];
    return dir.list().map((entry) => entry.uri);
  }

  async clearAll(): Promise<void> {
    const dir = tempDirectory();
    if (dir.exists) {
      dir.delete();
    }
  }
}

export const nativeTempMediaStore = new NativeTempMediaStore();
