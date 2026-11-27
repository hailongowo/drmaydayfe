import { DailyError } from './contracts.ts';
import type { DataSource } from './contracts.ts';

// The design routes have no backend handlers in this snapshot.
export const unsupportedSource: DataSource = {
  async request() { throw new DailyError('unsupported'); },
};
