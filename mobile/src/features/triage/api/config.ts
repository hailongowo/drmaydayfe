import { object, RequestError } from '@/core/http/contracts/decode';

import { dialTarget } from '@/platform/dialer';
import stepZero from '../step-zero.vi.json';

export const keys = [
  'has_breathing_difficulty',
  'has_dizziness_or_chest_tightness',
  'has_lip_tongue_or_throat_swelling',
  'has_abdominal_pain_or_persistent_vomiting',
];

function text(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function decodeConfig(value: unknown) {
  const invalid = new RequestError('malformed');
  if (!object(value) || !text(value.questionnaire_version) ||
    value.questionnaire_version.trim() !== value.questionnaire_version || value.questionnaire_version.length > 30 ||
    !text(value.default_emergency_phone) || !text(value.emergency_warning_message) ||
    !Array.isArray(value.questions) || value.questions.length !== keys.length) throw invalid;

  const remaining = new Set(keys);
  for (const item of value.questions) {
    if (!object(item) || !text(item.field_key) || !remaining.delete(item.field_key) ||
      !text(item.label) || !text(item.description)) throw invalid;
  }
  return { version: value.questionnaire_version };
}

export type Pack = {
  questionnaire_version: string;
  default_emergency_phone: string;
  emergency_warning_message: string;
  questions: { field_key: string; label: string; description: string }[];
};

// Bundled A54 snapshot. Only a validated live response enables submission.
export function approvedPack(): Pack | undefined {
  return stepZero;
}

export function validatedPack(pack?: Pack) {
  if (!pack) return;
  try {
    decodeConfig(pack);
    if (dialTarget(pack.default_emergency_phone)) return pack;
  } catch { return; }
}

export function checkRemote(value: unknown): Pack {
  const result = decodeConfig(value);
  const remote = value as Pack;
  if (result.version !== 'APP_GD1_V1' || !dialTarget(remote.default_emergency_phone) ||
    remote.default_emergency_phone !== approvedPack()?.default_emergency_phone) {
    throw new RequestError('malformed');
  }
  return remote;
}

export function samePack(a: Pack, b: Pack) {
  return a.questionnaire_version === b.questionnaire_version &&
    a.default_emergency_phone === b.default_emergency_phone &&
    a.emergency_warning_message === b.emergency_warning_message &&
    a.questions.every(q => b.questions.some(r => r.field_key === q.field_key &&
      q.label === r.label && q.description === r.description));
}
