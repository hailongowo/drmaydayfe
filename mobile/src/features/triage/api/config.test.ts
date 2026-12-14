import { decodeConfig } from './config';

const fixture = {
  questionnaire_version: 'test',
  default_emergency_phone: 'test',
  emergency_warning_message: 'test',
  questions: [
    'has_breathing_difficulty',
    'has_dizziness_or_chest_tightness',
    'has_lip_tongue_or_throat_swelling',
    'has_abdominal_pain_or_persistent_vomiting',
  ].map(field_key => ({ field_key, label: 'test', description: 'test' })),
};

test('requires version, all unique A56 keys and complete question fields', () => {
  expect(decodeConfig(fixture)).toEqual({ version: 'test' });
  const questions = fixture.questions;
  for (const change of [
    { questionnaire_version: ' ' }, { questions: questions.slice(1) },
    { questions: [...questions.slice(1), questions[1]] },
    { questions: [...questions.slice(1), { ...questions[0], field_key: 'unknown' }] },
    { questions: [...questions.slice(1), { ...questions[0], label: null }] },
  ]) expect(() => decodeConfig({ ...fixture, ...change })).toThrow('malformed');
});
