import { object, RequestError } from '@/core/http/contracts/decode';

const keys = [
  'has_breathing_difficulty',
  'has_dizziness_or_chest_tightness',
  'has_lip_tongue_or_throat_swelling',
  'has_abdominal_pain_or_persistent_vomiting',
];

function text(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

// P23 only needs confirmation. Do not retain or display unapproved clinical content.
export function decodeConfig(value: unknown) {
  const invalid = new RequestError('malformed');
  if (!object(value) || !text(value.questionnaire_version) ||
    !text(value.default_emergency_phone) || !text(value.emergency_warning_message) ||
    !Array.isArray(value.questions) || value.questions.length !== keys.length) throw invalid;

  const remaining = new Set(keys);
  for (const item of value.questions) {
    if (!object(item) || !text(item.field_key) || !remaining.delete(item.field_key) ||
      !text(item.label) || !text(item.description)) throw invalid;
  }
  return { version: value.questionnaire_version };
}
