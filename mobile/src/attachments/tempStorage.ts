import type { LocalMediaFile } from './contracts.ts';

/**
 * App-private temporary media store for staged photos prior to upload confirmation.
 * Files must be deleted once upload is confirmed (201/1001) and wiped completely on logout (including offline logout).
 */
export interface TempMediaStore {
  saveTemp(sessionScope: string, file: LocalMediaFile): Promise<string>;
  removeTemp(tempUri: string): Promise<void>;
  hasTemp(tempUri: string): Promise<boolean>;
  listTemp(): Promise<string[]>;
  clearAll(): Promise<void>;
}

export class MemoryTempMediaStore implements TempMediaStore {
  private readonly files = new Map<string, { scope: string; fileName: string; sizeBytes: number }>();
  private seq = 0;

  async saveTemp(sessionScope: string, file: LocalMediaFile): Promise<string> {
    const safeName = file.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    const uri = `app-private://drmayday-attachments-temp/${++this.seq}-${safeName}`;
    this.files.set(uri, { scope: sessionScope, fileName: file.fileName, sizeBytes: file.sizeBytes });
    return uri;
  }

  async removeTemp(tempUri: string): Promise<void> {
    this.files.delete(tempUri);
  }

  async hasTemp(tempUri: string): Promise<boolean> {
    return this.files.has(tempUri);
  }

  async listTemp(): Promise<string[]> {
    return [...this.files.keys()];
  }

  async clearAll(): Promise<void> {
    this.files.clear();
  }
}
