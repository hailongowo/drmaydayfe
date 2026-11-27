import { ProvocationError } from './contracts.ts';
import type { DataSource } from './contracts.ts';

export const unsupportedSource: DataSource = {
  async request() { throw new ProvocationError('unsupported'); },
};
