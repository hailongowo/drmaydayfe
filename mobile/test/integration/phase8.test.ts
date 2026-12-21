import { decodeAvatarResponse, decodePerson } from '@/features/account/person/person';
import {
  buildExamFindingsBody,
  validateActivityAssessmentDraft,
  validateLabResultsDraft,
} from '@/features/clinical/clinical';
import {
  validateEpisodeRename,
  validateLocationRename,
  validatePhotoUpdate,
} from '@/features/gallery/gallery';
import {
  decodeAnswerImageCreated,
  decodeAnswerImageList,
  decodeStoredAnswers,
  decodeTemplateListPage,
  storedAnswersToMap,
} from '@/features/intake/intake';
import { buildDeviceTokenBody, decodeDeviceToken } from '@/features/notifications/notifications';
import {
  decodeTestTypes,
  validateStimulationResultDraft,
} from '@/features/stimulation/stimulation';
import { decodeRedAlertHistory } from '@/features/triage/redAlertHistory';

describe('Phase 8 contracts & validators (P801–P808)', () => {
  test('P801: A93 lab draft separates CAP vs MAN fields and validates CL02 & FB03', () => {
    const cap = validateLabResultsDraft(1, 2, 'CAP', {
      wbc: '7.5',
      crp: '2.1',
      totalIge: '120',
      lymphocytes: '30',
      neutrophils: '60',
      platelets: '250',
      acuteTryptase: '',
      baselineTryptase: '',
      asst: 'Duong tinh',
      antiTpo: '50',
      tsh: '',
      ft4: '',
      ft3: '',
      otherTests: '',
      otherLabNotes: '',
    });
    expect(cap.valid).toBe(true);
    expect(cap.body).toEqual({
      record_id: 1,
      exam_id: 2,
      wbc: 7.5,
      crp: 2.1,
      total_ige: 120,
      lymphocytes: 30,
      neutrophils: 60,
      platelets: 250,
    });

    const act = validateActivityAssessmentDraft(2, {
      hasSevenDaysData: 'true',
      uas7WithoutMed: '20',
      uas7RegularMed: '10',
      uas7IrregularMed: '',
      notes: 'Ổn định',
    });
    expect(act.valid).toBe(true);
    expect(act.body).toEqual({
      exam_id: 2,
      has_seven_days_data: true,
      uas7_total_without_medication: 20,
      uas7_total_with_regular_medication: 10,
      notes: 'Ổn định',
    });

    const stored = decodeStoredAnswers([
      { id: 101, medical_record_id: 1, question_id: 'Q1', question_option_id: 5, answer_text: 'Ghi chú', answer_value: null },
      { id: 102, medical_record_id: 1, question_id: 'Q2', question_option_id: null, answer_text: null, answer_value: ['A', 'B'] },
    ]);
    expect(storedAnswersToMap(stored)).toEqual({
      Q1: { optionId: 5, text: 'Ghi chú' },
      Q2: { multiValues: ['A', 'B'] },
    });
  });

  test('P802: decodes avatar_url on A12 and AV01', () => {
    const person = decodePerson(7)({
      person_id: 7,
      full_name: 'Tran B',
      phone_number: '0912345678',
      date_of_birth: 1995,
      gender: 'Nam',
      avatar_url: 'https://cdn.example.com/avatars/7.jpg?expires=1&signature=abc',
    });
    expect(person.avatarUrl).toBe('https://cdn.example.com/avatars/7.jpg?expires=1&signature=abc');
    expect(decodeAvatarResponse({ avatar_url: 'https://cdn.example.com/a.jpg' })).toBe('https://cdn.example.com/a.jpg');
  });

  test('P803: validates episode/location rename and photo NRS update (A109–111)', () => {
    expect(validateEpisodeRename('Đợt 2').valid).toBe(true);
    expect(validateLocationRename('Cánh tay trái').valid).toBe(true);
    const bad = validatePhotoUpdate({ progressionStage: '', itchNrs: '11', painNrs: '', burningNrs: '' });
    expect(bad.valid).toBe(false);
    const good = validatePhotoUpdate({ progressionStage: 'Giảm dần', itchNrs: '4', painNrs: '1', burningNrs: '0' });
    expect(good).toEqual({
      valid: true,
      body: { progression_stage: 'Giảm dần', diem_ngua_nrs: 4, diem_dau_nrs: 1, diem_bong_rat_nrs: 0 },
    });
  });

  test('P804: builds N04 device token body and decodes A55 red alert history', () => {
    expect(buildDeviceTokenBody('fcm_abc_123', 'android')).toEqual({ fcm_token: 'fcm_abc_123', device_type: 'android' });
    expect(buildDeviceTokenBody('has space', 'ios')).toBeNull();
    expect(decodeDeviceToken({ id: 1, user_id: 2, fcm_token: 'tok', device_type: 'ios' }).deviceType).toBe('ios');
    const hist = decodeRedAlertHistory([
      {
        screening_id: 55,
        application_session_id: '11111111-2222-3333-4444-555555555555',
        patient_id: 7,
        questionnaire_version: 'APP_GD1_V1',
        has_anaphylaxis_risk: true,
        routing_result: 'EMERGENCY',
        confirmed_emergency_call: false,
        emergency_call_button_pressed: true,
      },
    ]);
    expect(hist[0].hasAnaphylaxisRisk).toBe(true);
  });

  test('P805: decodes FB05 templates and AI01/AI02 answer images', () => {
    const templates = decodeTemplateListPage({
      content: [{ code_template: 'CAP_TU_KHAI', name: 'Tự khai cấp', is_active: true }],
    });
    expect(templates[0].codeTemplate).toBe('CAP_TU_KHAI');

    const created = decodeAnswerImageCreated({
      answer_image_id: 9,
      answer_id: 101,
      attachment_id: 33,
      file_url: 'https://cdn.example.com/a.jpg',
    });
    expect(created.id).toBe(9);

    const list = decodeAnswerImageList([
      { id: 9, option_value: 'co', attachment: { attachment_id: 33, file_url: 'https://cdn.example.com/a.jpg', file_name: 'a.jpg' } },
    ]);
    expect(list[0].fileName).toBe('a.jpg');
  });

  test('P807: builds CAP (A77) and MAN (A80) exam findings', () => {
    expect(
      buildExamFindingsBody(8, 'CAP', {
        hasWheals: 'true',
        skinSymptoms: 'Đỏ ngứa',
        respiratorySymptoms: '',
        cardiovascularSymptoms: '',
        gastrointestinalSymptoms: '',
        currentlyHasWheals: '',
        currentlyHasAngioedema: '',
        spontaneousPredominant: '',
        followUpDiagnosis: '',
        whealLocations: '',
      }),
    ).toEqual({ exam_id: '8', has_wheals: true, skin_symptoms: 'Đỏ ngứa' });
  });

  test('P808: enforces XOR threshold and NRS 0–10 on CIndU results (A119/A121–123)', () => {
    const types = decodeTestTypes([{ test_type_id: 3, test_type_name: 'TempTest', procedure_method: 'Lạnh', standard_duration: 5 }]);
    expect(types[0].testTypeName).toBe('TempTest');

    const xorFail = validateStimulationResultDraft({
      testTypeId: '3',
      result: 'Duong_tinh',
      otherTriggerName: '',
      numericThreshold: '10',
      textThreshold: 'Mức nhẹ',
      unit: '°C',
      itchNrs: '5',
      painNrs: '',
      burningNrs: '',
    });
    expect(xorFail.valid).toBe(false);

    const nrsFail = validateStimulationResultDraft({
      testTypeId: '3',
      result: 'Duong_tinh',
      otherTriggerName: '',
      numericThreshold: '10',
      textThreshold: '',
      unit: '°C',
      itchNrs: '12',
      painNrs: '',
      burningNrs: '',
    });
    expect(nrsFail.valid).toBe(false);

    const ok = validateStimulationResultDraft({
      testTypeId: '3',
      result: 'Duong_tinh',
      otherTriggerName: '',
      numericThreshold: '12',
      textThreshold: '',
      unit: '°C',
      itchNrs: '6',
      painNrs: '2',
      burningNrs: '0',
    });
    expect(ok).toEqual({
      valid: true,
      errors: [],
      body: {
        test_type_id: 3,
        result: 'Duong_tinh',
        numeric_threshold: 12,
        unit: '°C',
        itch_nrs_score: 6,
        pain_nrs_score: 2,
        burning_nrs_score: 0,
      },
    });
  });
});
