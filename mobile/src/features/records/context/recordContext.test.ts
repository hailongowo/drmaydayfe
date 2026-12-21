import {
  buildAcuteDiagnosisBody,
  buildAllergyContextBody,
  buildChronicDiagnosisBody,
  buildInfectionStatusBody,
  buildPreviousEpisodesBody,
  buildSelfHistoryBody,
  decodeMedicalRecordDetail,
} from './recordContext';

describe('P806 recordContext', () => {
  test('decodes A69 medical record detail with nested sections', () => {
    const detail = decodeMedicalRecordDetail({
      record_id: 12,
      patient_id: 34,
      record_type: 'CAP',
      status: 'DANG_DIEU_TRI',
      full_name: 'Nguyen Van A',
      template_id: 'CAP_TU_KHAI',
      diagnosis: { diagnosed_common_acute_urticaria: true },
      allergy_context: { suspected_food: 'Tôm' },
      infection_status: { cough: true },
      self_history: { drug_allergy: false },
    });
    expect(detail.recordId).toBe(12);
    expect(detail.templateId).toBe('CAP_TU_KHAI');
    expect(detail.diagnosis?.diagnosed_common_acute_urticaria).toBe(true);
    expect(detail.allergyContext?.suspected_food).toBe('Tôm');
  });

  test('builds independent payloads for A76, A78, A79, A81, A82, A83', () => {
    expect(
      buildAcuteDiagnosisBody(12, {
        hospitalized: 'false',
        diagnosedCommon: 'true',
        diagnosedSevere: '',
        diagnosedAnaphylaxis: '',
        suspectedTriggerGroup: 'Thức ăn',
        suspectedTriggerName: 'Hải sản',
      }),
    ).toEqual({
      record_id: 12,
      hospitalized: false,
      diagnosed_common_acute_urticaria: true,
      suspected_trigger_group: 'Thức ăn',
      suspected_trigger_name: 'Hải sản',
    });

    expect(
      buildChronicDiagnosisBody(15, {
        primaryDiagnosis: 'CSU',
        csuSubtype: 'Tự phát',
        dermographism: 'true',
        cholinergic: '',
        cold: 'false',
        otherInducibleDetails: '',
      }),
    ).toEqual({
      record_id: 15,
      primary_diagnosis: 'CSU',
      csu_subtype: 'Tự phát',
      dermographism: true,
      cold_urticaria: false,
    });

    expect(buildAllergyContextBody(12, { food: 'Tôm', medication: '', insect: '', other: '' })).toEqual({
      record_id: 12,
      suspected_food: 'Tôm',
    });

    expect(buildInfectionStatusBody(12, { cough: 'true', soreThroat: '', otherDetails: '' })).toEqual({
      record_id: 12,
      cough: true,
    });

    expect(buildPreviousEpisodesBody(15, { hadSimilar: 'true', episodeCount: '3', episodeCourse: 'Tái phát' })).toEqual({
      body: {
        record_id: 15,
        had_similar_previous_episodes: true,
        previous_episode_count: 3,
        episode_course: 'Tái phát',
      },
    });

    expect(
      buildSelfHistoryBody(15, {
        atopicHistory: 'Viêm mũi dị ứng',
        allergyHistory: '',
        drugAllergy: 'false',
        foodAllergy: '',
        anaphylaxisHistory: '',
        otherDiseaseDetails: '',
      }),
    ).toEqual({
      record_id: 15,
      atopic_history: 'Viêm mũi dị ứng',
      drug_allergy: false,
    });
  });
});
