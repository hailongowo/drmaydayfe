import { ActivityError } from './contracts.ts';
import type { DataSource } from './contracts.ts';

export const unsupportedActivitySource: DataSource = {
  async request() { throw new ActivityError('unsupported'); },
};
