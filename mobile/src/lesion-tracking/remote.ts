import { LesionTrackingError } from './contracts.ts';
import type { LesionTrackingSource } from './contracts.ts';

// All 14 F20 endpoints are [MISSING] in backend. Remote mode is disabled and never makes HTTP calls.
export const unsupportedLesionTrackingSource: LesionTrackingSource = {
  async request() {
    throw new LesionTrackingError('unsupported');
  },
};
