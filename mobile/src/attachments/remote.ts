import { AttachmentsError } from './contracts.ts';
import type { AttachmentsSource } from './contracts.ts';

/**
 * All 6 F19 endpoints (/api/v1/attachments* and /api/v1/answer-images*) are [MISSING] on backend.
 * Remote mode stays disabled and fails immediately with 0 HTTP calls.
 */
export const unsupportedAttachmentsSource: AttachmentsSource = {
  async request() {
    throw new AttachmentsError('unsupported');
  },
};
