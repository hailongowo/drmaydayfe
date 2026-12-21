import { object, RequestError } from '@/core/http/contracts/decode';
import { decodeMedicalRecord, type MedicalRecordItem } from '@/features/records/records';

export type MedicalRecordDetail = MedicalRecordItem & {
  templateId: string | null;
  diagnosis: Record<string, unknown> | null;
  selfHistory: Record<string, unknown> | null;
  allergyContext: Record<string, unknown> | null;
  previousEpisodes: Record<string, unknown> | null;
  infectionStatus: Record<string, unknown> | null;
};

function optObj(v: unknown): Record<string, unknown> | null {
  return object(v) ? v : null;
}

export function decodeMedicalRecordDetail(data: unknown): MedicalRecordDetail {
  const base = decodeMedicalRecord(data);
  if (!object(data)) throw new RequestError('malformed');
  return {
    ...base,
    templateId: typeof data.template_id === 'string' ? data.template_id : null,
    diagnosis: optObj(data.diagnosis),
    selfHistory: optObj(data.self_history),
    allergyContext: optObj(data.allergy_context),
    previousEpisodes: optObj(data.previous_episodes),
    infectionStatus: optObj(data.infection_status),
  };
}

export function strVal(obj: Record<string, unknown> | null | undefined, key: string): string {
  const v = obj?.[key];
  return typeof v === 'string' ? v : v != null ? String(v) : '';
}

export function boolChoice(obj: Record<string, unknown> | null | undefined, key: string): '' | 'true' | 'false' {
  const v = obj?.[key];
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  return '';
}

export function buildAllergyContextBody(
  recordId: number,
  draft: { food: string; medication: string; insect: string; other: string },
) {
  const body: Record<string, unknown> = { record_id: recordId };
  if (draft.food.trim()) body.suspected_food = draft.food.trim();
  if (draft.medication.trim()) body.suspected_medication = draft.medication.trim();
  if (draft.insect.trim()) body.suspected_insect = draft.insect.trim();
  if (draft.other.trim()) body.other_suspected_trigger = draft.other.trim();
  return Object.keys(body).length > 1 ? body : null;
}

export function buildInfectionStatusBody(
  recordId: number,
  draft: { cough: '' | 'true' | 'false'; soreThroat: '' | 'true' | 'false'; otherDetails: string },
) {
  const body: Record<string, unknown> = { record_id: recordId };
  if (draft.cough) body.cough = draft.cough === 'true';
  if (draft.soreThroat) body.sore_throat = draft.soreThroat === 'true';
  if (draft.otherDetails.trim()) body.other_infection_details = draft.otherDetails.trim();
  return Object.keys(body).length > 1 ? body : null;
}

export function buildPreviousEpisodesBody(
  recordId: number,
  draft: { hadSimilar: '' | 'true' | 'false'; episodeCount: string; episodeCourse: string },
) {
  const body: Record<string, unknown> = { record_id: recordId };
  if (draft.hadSimilar) body.had_similar_previous_episodes = draft.hadSimilar === 'true';
  if (draft.episodeCount.trim()) {
    if (!/^\d+$/.test(draft.episodeCount.trim())) return { error: 'Số đợt cũ phải là số nguyên không âm.' };
    body.previous_episode_count = Number(draft.episodeCount.trim());
  }
  if (draft.episodeCourse.trim()) body.episode_course = draft.episodeCourse.trim();
  if (Object.keys(body).length <= 1) return { error: 'Nhập ít nhất một thông tin đợt cũ.' };
  return { body };
}

export function buildSelfHistoryBody(
  recordId: number,
  draft: {
    atopicHistory: string;
    allergyHistory: string;
    drugAllergy: '' | 'true' | 'false';
    foodAllergy: '' | 'true' | 'false';
    anaphylaxisHistory: '' | 'true' | 'false';
    otherDiseaseDetails: string;
  },
) {
  const body: Record<string, unknown> = { record_id: recordId };
  if (draft.atopicHistory.trim()) body.atopic_history = draft.atopicHistory.trim();
  if (draft.allergyHistory.trim()) body.allergy_history = draft.allergyHistory.trim();
  if (draft.drugAllergy) body.drug_allergy = draft.drugAllergy === 'true';
  if (draft.foodAllergy) body.food_allergy = draft.foodAllergy === 'true';
  if (draft.anaphylaxisHistory) body.anaphylaxis_history = draft.anaphylaxisHistory === 'true';
  if (draft.otherDiseaseDetails.trim()) {
    body.other_disease_history = true;
    body.other_disease_history_details = draft.otherDiseaseDetails.trim();
  }
  return Object.keys(body).length > 1 ? body : null;
}

export function buildAcuteDiagnosisBody(
  recordId: number,
  draft: {
    hospitalized: '' | 'true' | 'false';
    diagnosedCommon: '' | 'true' | 'false';
    diagnosedSevere: '' | 'true' | 'false';
    diagnosedAnaphylaxis: '' | 'true' | 'false';
    suspectedTriggerGroup: string;
    suspectedTriggerName: string;
  },
) {
  const body: Record<string, unknown> = { record_id: recordId };
  if (draft.hospitalized) body.hospitalized = draft.hospitalized === 'true';
  if (draft.diagnosedCommon) body.diagnosed_common_acute_urticaria = draft.diagnosedCommon === 'true';
  if (draft.diagnosedSevere) body.diagnosed_severe_acute_urticaria = draft.diagnosedSevere === 'true';
  if (draft.diagnosedAnaphylaxis) body.diagnosed_anaphylaxis = draft.diagnosedAnaphylaxis === 'true';
  if (draft.suspectedTriggerGroup.trim()) body.suspected_trigger_group = draft.suspectedTriggerGroup.trim();
  if (draft.suspectedTriggerName.trim()) body.suspected_trigger_name = draft.suspectedTriggerName.trim();
  return Object.keys(body).length > 1 ? body : null;
}

export function buildChronicDiagnosisBody(
  recordId: number,
  draft: {
    primaryDiagnosis: string;
    csuSubtype: string;
    dermographism: '' | 'true' | 'false';
    cholinergic: '' | 'true' | 'false';
    cold: '' | 'true' | 'false';
    otherInducibleDetails: string;
  },
) {
  const body: Record<string, unknown> = { record_id: recordId };
  if (draft.primaryDiagnosis.trim()) body.primary_diagnosis = draft.primaryDiagnosis.trim();
  if (draft.csuSubtype.trim()) body.csu_subtype = draft.csuSubtype.trim();
  if (draft.dermographism) body.dermographism = draft.dermographism === 'true';
  if (draft.cholinergic) body.cholinergic_urticaria = draft.cholinergic === 'true';
  if (draft.cold) body.cold_urticaria = draft.cold === 'true';
  if (draft.otherInducibleDetails.trim()) {
    body.other_inducible_urticaria = true;
    body.other_inducible_urticaria_details = draft.otherInducibleDetails.trim();
  }
  return Object.keys(body).length > 1 ? body : null;
}
