import { useEffect, useState } from 'react';

import { describeError } from '@/core/http/decode';
import { useSession } from '@/core/session/SessionContext';
import {
  decodeMedicalRecord,
  DURATION_UNITS,
  type DurationUnit,
  type MedicalRecordDetail,
  type MedicalRecordItem,
  preservePatientName,
  readDuration,
  writeDuration,
} from '@/features/records/types';
import { Icon } from '@/features/shared/Icon';
import { useToast } from '@/features/shared/ToastContext';

type Props = {
  mode: 'history' | 'diagnosis';
  record: MedicalRecordItem;
  detail: MedicalRecordDetail | null;
  isClosed?: boolean;
  onRecordUpdated: (next: MedicalRecordItem) => void;
  onDetailChanged: () => void;
};

function strVal(obj: Record<string, unknown> | null | undefined, key: string): string {
  const v = obj?.[key];
  return v == null ? '' : String(v);
}

function boolVal(obj: Record<string, unknown> | null | undefined, key: string): '' | 'true' | 'false' {
  const v = obj?.[key];
  if (v === true) return 'true';
  if (v === false) return 'false';
  return '';
}

function mergeExisting(
  existing: Record<string, unknown> | null | undefined,
  patch: Record<string, unknown>,
  stripKeys: readonly string[] = [],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (existing) {
    for (const [k, v] of Object.entries(existing)) {
      if (!stripKeys.includes(k) && v !== undefined && v !== null) {
        out[k] = v;
      }
    }
  }
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) delete out[k];
    else out[k] = v;
  }
  return out;
}

function optNumValue(raw: string): number | undefined {
  if (!raw.trim()) return undefined;
  const n = Number(raw.trim());
  return Number.isFinite(n) ? n : undefined;
}

function optIntValue(raw: string): number | undefined {
  if (!raw.trim() || !/^\d+$/.test(raw.trim())) return undefined;
  return Number(raw.trim());
}

function YesNoChips({
  value,
  disabled,
  onChange,
}: {
  value: '' | 'true' | 'false';
  disabled?: boolean;
  onChange: (v: '' | 'true' | 'false') => void;
}) {
  return (
    <div className="chips">
      {[
        { id: 'true' as const, label: 'Có' },
        { id: 'false' as const, label: 'Không' },
      ].map(opt => (
        <button
          key={opt.id}
          type="button"
          disabled={disabled}
          className={`chip-btn ${value === opt.id ? 'on' : ''}`}
          onClick={() => onChange(value === opt.id ? '' : opt.id)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

const HISTORY_TYPE_OPTIONS = [
  { value: 'Khong', label: 'Không' },
  { value: 'Di ung', label: 'Dị ứng' },
  { value: 'Phan ve', label: 'Phản vệ' },
] as const;

export function StepHistoryDiagnosis({ mode, record, detail, isClosed = false, onRecordUpdated, onDetailChanged }: Props) {
  const { client } = useSession();
  const { pushToast } = useToast();
  const isCap = record.recordType === 'CAP';

  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState('');

  // Allergy context (A78) — 4 groups
  const [food, setFood] = useState('');
  const [foodDur, setFoodDur] = useState('');
  const [foodPrevReact, setFoodPrevReact] = useState<'' | 'true' | 'false'>('');
  const [foodHistType, setFoodHistType] = useState('');
  const [foodHistDet, setFoodHistDet] = useState('');

  const [medication, setMedication] = useState('');
  const [medDur, setMedDur] = useState('');
  const [medPrevReact, setMedPrevReact] = useState<'' | 'true' | 'false'>('');
  const [medHistType, setMedHistType] = useState('');
  const [medHistDet, setMedHistDet] = useState('');

  const [insect, setInsect] = useState('');
  const [insDur, setInsDur] = useState('');
  const [insPrevReact, setInsPrevReact] = useState<'' | 'true' | 'false'>('');
  const [insHistType, setInsHistType] = useState('');
  const [insHistDet, setInsHistDet] = useState('');

  const [otherTrigger, setOtherTrigger] = useState('');
  const [otherDur, setOtherDur] = useState('');
  const [otherPrevReact, setOtherPrevReact] = useState<'' | 'true' | 'false'>('');
  const [otherHistType, setOtherHistType] = useState('');
  const [otherHistDet, setOtherHistDet] = useState('');

  // CAP Infection (A81)
  const [cough, setCough] = useState<'' | 'true' | 'false'>('');
  const [soreThroat, setSoreThroat] = useState<'' | 'true' | 'false'>('');
  const [sneezing, setSneezing] = useState<'' | 'true' | 'false'>('');
  const [runnyNose, setRunnyNose] = useState<'' | 'true' | 'false'>('');
  const [respDur, setRespDur] = useState('');
  const [respInt, setRespInt] = useState('');
  const [painfulUrin, setPainfulUrin] = useState<'' | 'true' | 'false'>('');
  const [burningUrin, setBurningUrin] = useState<'' | 'true' | 'false'>('');
  const [urinDur, setUrinDur] = useState('');
  const [urinInt, setUrinInt] = useState('');
  const [acne, setAcne] = useState<'' | 'true' | 'false'>('');
  const [skinAbscess, setSkinAbscess] = useState<'' | 'true' | 'false'>('');
  const [skinDur, setSkinDur] = useState('');
  const [skinInt, setSkinInt] = useState('');
  const [otherInfection, setOtherInfection] = useState('');
  const [otherInfDur, setOtherInfDur] = useState('');
  const [otherInfInt, setOtherInfInt] = useState('');

  // MAN Previous episodes (A82)
  const [hadSimilar, setHadSimilar] = useState<'' | 'true' | 'false'>('');
  const [ageAtOnset, setAgeAtOnset] = useState('');
  const [episodeCount, setEpisodeCount] = useState('');
  const [episodeCourse, setEpisodeCourse] = useState('');
  const [whealManif, setWhealManif] = useState<'' | 'true' | 'false'>('');
  const [angioManif, setAngioManif] = useState<'' | 'true' | 'false'>('');
  const [otherManifDet, setOtherManifDet] = useState('');
  const [prevHosp, setPrevHosp] = useState('');
  const [hospCount, setHospCount] = useState('');
  const [timeSinceLastEp, setTimeSinceLastEp] = useState('');
  const [prevEpCourse, setPrevEpCourse] = useState('');

  // Self history (A83)
  const [atopicHistory, setAtopicHistory] = useState(''); // CO | KHONG | KHONG_RO
  const [atopicDerm, setAtopicDerm] = useState(false);
  const [asthma, setAsthma] = useState(false);
  const [allergicRhinitis, setAllergicRhinitis] = useState(false);
  const [otherAtopic, setOtherAtopic] = useState(false);
  const [otherAtopicDet, setOtherAtopicDet] = useState('');

  const [thyroidHist, setThyroidHist] = useState<'' | 'true' | 'false'>('');
  const [thyroidDet, setThyroidDet] = useState('');
  const [autoimmuneHist, setAutoimmuneHist] = useState<'' | 'true' | 'false'>('');
  const [autoimmuneDet, setAutoimmuneDet] = useState('');

  const [allergyHistory, setAllergyHistory] = useState(''); // CO | KHONG | KHONG_RO
  const [drugAllergy, setDrugAllergy] = useState(false);
  const [drugAllergyDet, setDrugAllergyDet] = useState('');
  const [foodAllergy, setFoodAllergy] = useState(false);
  const [foodAllergyDet, setFoodAllergyDet] = useState('');
  const [otherAllergen, setOtherAllergen] = useState(false);
  const [otherAllergenDet, setOtherAllergenDet] = useState('');

  const [anaphylaxisHistory, setAnaphylaxisHistory] = useState<'' | 'true' | 'false'>('');
  const [anaphylaxisDet, setAnaphylaxisDet] = useState('');
  const [chronicInfHist, setChronicInfHist] = useState<'' | 'true' | 'false'>('');
  const [chronicInfDet, setChronicInfDet] = useState('');
  const [otherDiseaseHist, setOtherDiseaseHist] = useState<'' | 'true' | 'false'>('');
  const [otherDiseaseDet, setOtherDiseaseDet] = useState('');

  // Family history (A75)
  const [familyStatus, setFamilyStatus] = useState(record.familyHistory ?? '');
  const [familyDetails, setFamilyDetails] = useState(record.familyHistoryDetails ?? '');

  // CAP Diagnosis (A76)
  const [hospitalized, setHospitalized] = useState<'' | 'true' | 'false'>('');
  const [diagShock, setDiagShock] = useState<'' | 'true' | 'false'>('');
  const [diagCommon, setDiagCommon] = useState<'' | 'true' | 'false'>('');
  const [diagSevere, setDiagSevere] = useState<'' | 'true' | 'false'>('');
  const [diagAnaph, setDiagAnaph] = useState<'' | 'true' | 'false'>('');
  const [triggerGroup, setTriggerGroup] = useState('');
  const [triggerThisEp, setTriggerThisEp] = useState<'' | 'true' | 'false'>('');
  const [triggerName, setTriggerName] = useState('');
  const [capHistType, setCapHistType] = useState('');
  const [capPrevReact, setCapPrevReact] = useState<'' | 'true' | 'false'>('');
  const [capExpDur, setCapExpDur] = useState('');
  const [capExpUnit, setCapExpUnit] = useState<DurationUnit>('H');
  const [capAvgDur, setCapAvgDur] = useState('');
  const [capAvgUnit, setCapAvgUnit] = useState<DurationUnit>('H');
  const [capSinceLast, setCapSinceLast] = useState('');
  const [capSinceLastUnit, setCapSinceLastUnit] = useState<DurationUnit>('D');
  const [capTreated, setCapTreated] = useState<'' | 'true' | 'false'>('');
  const [capFirstAge, setCapFirstAge] = useState('');
  const [capPrevCount, setCapPrevCount] = useState('');
  const [capComorbid, setCapComorbid] = useState('');
  const [capSkinBg, setCapSkinBg] = useState('');
  const [capRespBg, setCapRespBg] = useState('');
  const [capCircBg, setCapCircBg] = useState('');
  const [capGiBg, setCapGiBg] = useState('');

  // MAN Diagnosis (A79)
  const [primaryDiag, setPrimaryDiag] = useState('');
  const [csuSubtype, setCsuSubtype] = useState('');
  const [diseaseCourse, setDiseaseCourse] = useState('');
  const [dermographism, setDermographism] = useState<'' | 'true' | 'false'>('');
  const [cholinergic, setCholinergic] = useState<'' | 'true' | 'false'>('');
  const [cold, setCold] = useState<'' | 'true' | 'false'>('');
  const [adrenergic, setAdrenergic] = useState<'' | 'true' | 'false'>('');
  const [aquagenic, setAquagenic] = useState<'' | 'true' | 'false'>('');
  const [solar, setSolar] = useState<'' | 'true' | 'false'>('');
  const [otherInducibleFlag, setOtherInducibleFlag] = useState<'' | 'true' | 'false'>('');
  const [otherInducible, setOtherInducible] = useState('');

  useEffect(() => {
    const al = detail?.allergyContext;
    setFood(strVal(al, 'suspected_food'));
    setFoodDur(strVal(al, 'food_exposure_duration'));
    setFoodPrevReact(boolVal(al, 'previous_food_reaction'));
    setFoodHistType(strVal(al, 'food_history_type'));
    setFoodHistDet(strVal(al, 'food_history_details'));

    setMedication(strVal(al, 'suspected_medication'));
    setMedDur(strVal(al, 'medication_exposure_duration'));
    setMedPrevReact(boolVal(al, 'previous_medication_reaction'));
    setMedHistType(strVal(al, 'medication_history_type'));
    setMedHistDet(strVal(al, 'medication_history_details'));

    setInsect(strVal(al, 'suspected_insect'));
    setInsDur(strVal(al, 'insect_exposure_duration'));
    setInsPrevReact(boolVal(al, 'previous_insect_reaction'));
    setInsHistType(strVal(al, 'insect_history_type'));
    setInsHistDet(strVal(al, 'insect_history_details'));

    setOtherTrigger(strVal(al, 'other_suspected_trigger'));
    setOtherDur(strVal(al, 'other_symptom_duration'));
    setOtherPrevReact(boolVal(al, 'previous_other_trigger_reaction'));
    setOtherHistType(strVal(al, 'other_trigger_history_type'));
    setOtherHistDet(strVal(al, 'other_trigger_history_details'));

    const inf = detail?.infectionStatus;
    setCough(boolVal(inf, 'cough'));
    setSoreThroat(boolVal(inf, 'sore_throat'));
    setSneezing(boolVal(inf, 'sneezing'));
    setRunnyNose(boolVal(inf, 'runny_nose'));
    setRespDur(strVal(inf, 'respiratory_symptom_duration'));
    setRespInt(strVal(inf, 'respiratory_symptom_interval'));
    setPainfulUrin(boolVal(inf, 'painful_urination'));
    setBurningUrin(boolVal(inf, 'burning_urination'));
    setUrinDur(strVal(inf, 'urinary_symptom_duration'));
    setUrinInt(strVal(inf, 'urinary_symptom_interval'));
    setAcne(boolVal(inf, 'acne'));
    setSkinAbscess(boolVal(inf, 'skin_abscess'));
    setSkinDur(strVal(inf, 'skin_symptom_duration'));
    setSkinInt(strVal(inf, 'skin_symptom_interval'));
    setOtherInfection(strVal(inf, 'other_infection_details'));
    setOtherInfDur(strVal(inf, 'other_symptom_duration'));
    setOtherInfInt(strVal(inf, 'other_symptom_interval'));

    const prev = detail?.previousEpisodes;
    setHadSimilar(boolVal(prev, 'had_similar_previous_episodes'));
    setAgeAtOnset(strVal(prev, 'age_at_onset'));
    setEpisodeCount(strVal(prev, 'previous_episode_count'));
    setEpisodeCourse(strVal(prev, 'episode_course'));
    setWhealManif(boolVal(prev, 'wheal_manifestation'));
    setAngioManif(boolVal(prev, 'angioedema_manifestation'));
    setOtherManifDet(strVal(prev, 'other_manifestation_details'));
    setPrevHosp(strVal(prev, 'previous_hospitalization'));
    setHospCount(strVal(prev, 'hospitalization_count'));
    setTimeSinceLastEp(strVal(prev, 'time_since_last_episode'));
    setPrevEpCourse(strVal(prev, 'previous_episode_course'));

    const sh = detail?.selfHistory;
    setAtopicHistory(strVal(sh, 'atopic_history'));
    setAtopicDerm(sh?.atopic_dermatitis === true);
    setAsthma(sh?.asthma === true);
    setAllergicRhinitis(sh?.allergic_rhinitis === true);
    setOtherAtopic(sh?.other_atopic_condition === true);
    setOtherAtopicDet(strVal(sh, 'other_atopic_condition_details'));

    setThyroidHist(boolVal(sh, 'thyroid_disease_history'));
    setThyroidDet(strVal(sh, 'thyroid_disease_details'));
    setAutoimmuneHist(boolVal(sh, 'autoimmune_disease_history'));
    setAutoimmuneDet(strVal(sh, 'autoimmune_disease_details'));

    setAllergyHistory(strVal(sh, 'allergy_history'));
    setDrugAllergy(sh?.drug_allergy === true);
    setDrugAllergyDet(strVal(sh, 'drug_allergy_details'));
    setFoodAllergy(sh?.food_allergy === true);
    setFoodAllergyDet(strVal(sh, 'food_allergy_details'));
    setOtherAllergen(sh?.other_allergen_allergy === true);
    setOtherAllergenDet(strVal(sh, 'other_allergen_allergy_details'));

    setAnaphylaxisHistory(boolVal(sh, 'anaphylaxis_history'));
    setAnaphylaxisDet(strVal(sh, 'anaphylaxis_history_details'));
    setChronicInfHist(boolVal(sh, 'chronic_infection_history'));
    setChronicInfDet(strVal(sh, 'chronic_infection_history_details'));
    setOtherDiseaseHist(boolVal(sh, 'other_disease_history'));
    setOtherDiseaseDet(strVal(sh, 'other_disease_history_details'));

    setFamilyStatus(record.familyHistory ?? '');
    setFamilyDetails(record.familyHistoryDetails ?? '');

    const d = detail?.diagnosis;
    setHospitalized(boolVal(d, 'hospitalized'));
    setDiagShock(boolVal(d, 'diagnosed_anaphylactic_shock'));
    setDiagCommon(boolVal(d, 'diagnosed_common_acute_urticaria'));
    setDiagSevere(boolVal(d, 'diagnosed_severe_acute_urticaria'));
    setDiagAnaph(boolVal(d, 'diagnosed_anaphylaxis'));
    setTriggerGroup(strVal(d, 'suspected_trigger_group'));
    setTriggerThisEp(boolVal(d, 'suspected_trigger_this_episode'));
    setTriggerName(strVal(d, 'suspected_trigger_name'));
    setCapHistType(strVal(d, 'history_type'));
    setCapPrevReact(boolVal(d, 'previous_reaction'));
    const parsedExp = readDuration(strVal(d, 'exposure_to_onset_duration'));
    setCapExpDur(parsedExp ? String(parsedExp.amount) : '');
    setCapExpUnit(parsedExp?.unit ?? 'H');
    const parsedAvg = readDuration(strVal(d, 'average_duration'));
    setCapAvgDur(parsedAvg ? String(parsedAvg.amount) : '');
    setCapAvgUnit(parsedAvg?.unit ?? 'H');
    const parsedLast = readDuration(strVal(d, 'time_since_last_episode'));
    setCapSinceLast(parsedLast ? String(parsedLast.amount) : '');
    setCapSinceLastUnit(parsedLast?.unit ?? 'D');
    setCapTreated(boolVal(d, 'treated_for_current_episode'));
    setCapFirstAge(strVal(d, 'age_at_first_onset'));
    setCapPrevCount(strVal(d, 'previous_acute_urticaria_episode_count'));
    setCapComorbid(strVal(d, 'comorbid_conditions'));
    setCapSkinBg(strVal(d, 'underlying_skin_disease_history'));
    setCapRespBg(strVal(d, 'underlying_respiratory_disease_history'));
    setCapCircBg(strVal(d, 'underlying_circulatory_disease_history'));
    setCapGiBg(strVal(d, 'underlying_gastrointestinal_disease_history'));

    setPrimaryDiag(strVal(d, 'primary_diagnosis'));
    setCsuSubtype(strVal(d, 'csu_subtype'));
    setDiseaseCourse(strVal(d, 'disease_course_manifestation'));
    setDermographism(boolVal(d, 'dermographism'));
    setCholinergic(boolVal(d, 'cholinergic_urticaria'));
    setCold(boolVal(d, 'cold_urticaria'));
    setAdrenergic(boolVal(d, 'adrenergic_urticaria'));
    setAquagenic(boolVal(d, 'aquagenic_urticaria'));
    setSolar(boolVal(d, 'solar_urticaria'));
    setOtherInducibleFlag(boolVal(d, 'other_inducible_urticaria'));
    setOtherInducible(strVal(d, 'other_inducible_urticaria_details'));
  }, [detail, record.familyHistory, record.familyHistoryDetails]);

  async function saveBlock(
    key: string,
    op: 'A76' | 'A78' | 'A79' | 'A81' | 'A82' | 'A83',
    body: Record<string, unknown>,
    successMsg: string,
  ) {
    if (saving || isClosed) return;
    if (Object.keys(body).length <= 1) {
      setError('Nhập ít nhất một thông tin trước khi lưu.');
      return;
    }
    setSaving(key);
    setError('');
    try {
      await client.write(op, { body }, () => ({}));
      pushToast(successMsg, 'ok');
      onDetailChanged();
    } catch (err) {
      setError(describeError(err, 'Không thể lưu dữ liệu này.'));
    } finally {
      setSaving(null);
    }
  }

  async function saveFamilyHistory() {
    if (saving || isClosed) return;
    if (!['Co', 'Khong', 'Khong ro'].includes(familyStatus)) {
      setError('Chọn trạng thái tiền sử gia đình (Có / Không / Không rõ).');
      return;
    }
    if (familyStatus === 'Co' && !familyDetails.trim()) {
      setError('Khi chọn "Có", vui lòng nhập mô tả tiền sử gia đình.');
      return;
    }
    setSaving('family');
    setError('');
    try {
      const body: Record<string, string> = { tien_su_gia_dinh: familyStatus };
      if (familyStatus === 'Co') body.tien_su_gia_dinh_ghi_ro = familyDetails.trim();
      const updated = await client.write('A75', { path: { id: record.recordId }, body }, decodeMedicalRecord);
      onRecordUpdated(preservePatientName(updated, record.fullName));
      pushToast('Đã lưu tiền sử gia đình.', 'ok');
    } catch (err) {
      setError(describeError(err, 'Không thể lưu tiền sử gia đình.'));
    } finally {
      setSaving(null);
    }
  }

  if (mode === 'diagnosis') {
    return (
      <div>
        {error && (
          <div className="alert err">
            <Icon name="alert-circle" size={18} />
            <div>{error}</div>
          </div>
        )}

        {isCap ? (
          <section className="card">
            <header className="card-h">
              <h3>
                <span className="no">6</span>Chẩn đoán xác định (Mày đay CẤP)
              </h3>
              <button
                type="button"
                className="btn sm"
                disabled={saving === 'capDiag' || isClosed}
                onClick={() => {
                  const encodeDur = (raw: string, unit: DurationUnit, label: string): string | undefined | null => {
                    const trimmed = raw.trim();
                    if (!trimmed) return undefined;
                    if (!/^\d+$/.test(trimmed)) {
                      setError(`${label}: vui lòng nhập số nguyên không âm.`);
                      return null;
                    }
                    return writeDuration(Number(trimmed), unit);
                  };
                  const expIso = encodeDur(capExpDur, capExpUnit, 'TG tiếp xúc → khởi phát');
                  if (expIso === null) return;
                  const avgIso = encodeDur(capAvgDur, capAvgUnit, 'TG kéo dài TB');
                  if (avgIso === null) return;
                  const lastIso = encodeDur(capSinceLast, capSinceLastUnit, 'Đợt gần nhất cách đây');
                  if (lastIso === null) return;

                  const patch: Record<string, unknown> = {
                    record_id: record.recordId,
                    hospitalized: hospitalized ? hospitalized === 'true' : undefined,
                    diagnosed_anaphylactic_shock: diagShock ? diagShock === 'true' : undefined,
                    diagnosed_common_acute_urticaria: diagCommon ? diagCommon === 'true' : undefined,
                    diagnosed_severe_acute_urticaria: diagSevere ? diagSevere === 'true' : undefined,
                    diagnosed_anaphylaxis: diagAnaph ? diagAnaph === 'true' : undefined,
                    suspected_trigger_group: triggerGroup.trim() || undefined,
                    suspected_trigger_this_episode: triggerThisEp ? triggerThisEp === 'true' : undefined,
                    suspected_trigger_name: triggerName.trim() || undefined,
                    history_type: capHistType || undefined,
                    previous_reaction: capPrevReact ? capPrevReact === 'true' : undefined,
                    exposure_to_onset_duration: expIso,
                    average_duration: avgIso,
                    time_since_last_episode: lastIso,
                    treated_for_current_episode: capTreated ? capTreated === 'true' : undefined,
                    age_at_first_onset: optIntValue(capFirstAge),
                    previous_acute_urticaria_episode_count: optIntValue(capPrevCount),
                    comorbid_conditions: capComorbid.trim() || undefined,
                    underlying_skin_disease_history: capSkinBg.trim() || undefined,
                    underlying_respiratory_disease_history: capRespBg.trim() || undefined,
                    underlying_circulatory_disease_history: capCircBg.trim() || undefined,
                    underlying_gastrointestinal_disease_history: capGiBg.trim() || undefined,
                  };
                  const body = mergeExisting(detail?.diagnosis, patch, ['record_type']);
                  void saveBlock('capDiag', 'A76', body, 'Đã lưu chẩn đoán xác định thể CẤP.');
                }}
              >
                {saving === 'capDiag' ? 'Đang lưu…' : 'Lưu chẩn đoán'}
              </button>
            </header>
            <div className="grid">
              <div className="fld">
                <div className="lbl"><span>Nhập viện</span></div>
                <YesNoChips value={hospitalized} disabled={isClosed} onChange={setHospitalized} />
              </div>
              <div className="fld">
                <div className="lbl"><span>Sốc phản vệ</span></div>
                <YesNoChips value={diagShock} disabled={isClosed} onChange={setDiagShock} />
              </div>
              <div className="fld">
                <div className="lbl"><span>Phản vệ</span></div>
                <YesNoChips value={diagAnaph} disabled={isClosed} onChange={setDiagAnaph} />
              </div>
              <div className="fld">
                <div className="lbl"><span>Mày đay cấp nặng</span></div>
                <YesNoChips value={diagSevere} disabled={isClosed} onChange={setDiagSevere} />
              </div>
              <div className="fld">
                <div className="lbl"><span>Mày đay cấp thông thường</span></div>
                <YesNoChips value={diagCommon} disabled={isClosed} onChange={setDiagCommon} />
              </div>
              <div className="fld">
                <div className="lbl"><span>Đã điều trị đợt này</span></div>
                <YesNoChips value={capTreated} disabled={isClosed} onChange={setCapTreated} />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="cap-tg"><span>Nhóm căn nguyên nghi ngờ</span></label>
                <input id="cap-tg" type="text" disabled={isClosed} value={triggerGroup} onChange={e => setTriggerGroup(e.target.value)} placeholder="Thuốc, thức ăn, nhiễm trùng…" />
              </div>
              <div className="fld">
                <div className="lbl"><span>Có nghi ngờ đợt này</span></div>
                <YesNoChips value={triggerThisEp} disabled={isClosed} onChange={setTriggerThisEp} />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="cap-tn"><span>Tên căn nguyên nghi ngờ</span></label>
                <input id="cap-tn" type="text" disabled={isClosed} value={triggerName} onChange={e => setTriggerName(e.target.value)} placeholder="Ghi rõ tác nhân…" />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="cap-ht"><span>Loại tiền sử phản ứng</span></label>
                <input id="cap-ht" type="text" disabled={isClosed} value={capHistType} onChange={e => setCapHistType(e.target.value)} placeholder="Dị ứng / Phản vệ / Không…" />
              </div>
              <div className="fld">
                <div className="lbl"><span>Đã từng phản ứng trước đây</span></div>
                <YesNoChips value={capPrevReact} disabled={isClosed} onChange={setCapPrevReact} />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="cap-exp"><span>TG tiếp xúc → khởi phát</span></label>
                <div className="row" style={{ gap: 6 }}>
                  <input id="cap-exp" type="number" min={0} step={1} disabled={isClosed} value={capExpDur} onChange={e => setCapExpDur(e.target.value)} placeholder="VD: 30" style={{ flex: 1 }} />
                  <select aria-label="Đơn vị TG tiếp xúc đến khởi phát" disabled={isClosed} value={capExpUnit} onChange={e => setCapExpUnit(e.target.value as DurationUnit)} style={{ width: 92 }}>
                    {DURATION_UNITS.map(u => <option key={u.value} value={u.value}>{u.label}</option>)}
                  </select>
                </div>
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="cap-avg"><span>TG kéo dài TB</span></label>
                <div className="row" style={{ gap: 6 }}>
                  <input id="cap-avg" type="number" min={0} step={1} disabled={isClosed} value={capAvgDur} onChange={e => setCapAvgDur(e.target.value)} placeholder="VD: 2" style={{ flex: 1 }} />
                  <select aria-label="Đơn vị TG kéo dài trung bình" disabled={isClosed} value={capAvgUnit} onChange={e => setCapAvgUnit(e.target.value as DurationUnit)} style={{ width: 92 }}>
                    {DURATION_UNITS.map(u => <option key={u.value} value={u.value}>{u.label}</option>)}
                  </select>
                </div>
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="cap-last"><span>Đợt gần nhất cách đây</span></label>
                <div className="row" style={{ gap: 6 }}>
                  <input id="cap-last" type="number" min={0} step={1} disabled={isClosed} value={capSinceLast} onChange={e => setCapSinceLast(e.target.value)} placeholder="VD: 3" style={{ flex: 1 }} />
                  <select aria-label="Đơn vị đợt gần nhất cách đây" disabled={isClosed} value={capSinceLastUnit} onChange={e => setCapSinceLastUnit(e.target.value as DurationUnit)} style={{ width: 92 }}>
                    {DURATION_UNITS.map(u => <option key={u.value} value={u.value}>{u.label}</option>)}
                  </select>
                </div>
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="cap-age"><span>Tuổi lần đầu bị bệnh</span></label>
                <input id="cap-age" type="number" min={0} disabled={isClosed} value={capFirstAge} onChange={e => setCapFirstAge(e.target.value)} />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="cap-cnt"><span>Số lần mày đay cấp trước</span></label>
                <input id="cap-cnt" type="number" min={0} disabled={isClosed} value={capPrevCount} onChange={e => setCapPrevCount(e.target.value)} />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="cap-com"><span>Bệnh phụ kèm theo</span></label>
                <input id="cap-com" type="text" disabled={isClosed} value={capComorbid} onChange={e => setCapComorbid(e.target.value)} />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="cap-bg-skin"><span>Bệnh nền da</span></label>
                <input id="cap-bg-skin" type="text" disabled={isClosed} value={capSkinBg} onChange={e => setCapSkinBg(e.target.value)} />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="cap-bg-resp"><span>Bệnh nền hô hấp</span></label>
                <input id="cap-bg-resp" type="text" disabled={isClosed} value={capRespBg} onChange={e => setCapRespBg(e.target.value)} />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="cap-bg-circ"><span>Bệnh nền tuần hoàn</span></label>
                <input id="cap-bg-circ" type="text" disabled={isClosed} value={capCircBg} onChange={e => setCapCircBg(e.target.value)} />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="cap-bg-gi"><span>Bệnh nền tiêu hóa</span></label>
                <input id="cap-bg-gi" type="text" disabled={isClosed} value={capGiBg} onChange={e => setCapGiBg(e.target.value)} />
              </div>
            </div>
          </section>
        ) : (
          <section className="card">
            <header className="card-h">
              <h3>
                <span className="no">6</span>Chẩn đoán xác định (Mày đay MẠN · A79)
              </h3>
              <button
                type="button"
                className="btn sm"
                disabled={saving === 'manDiag' || isClosed}
                onClick={() => {
                  const hasOther = otherInducibleFlag === 'true' || Boolean(otherInducible.trim());
                  if (hasOther && !otherInducible.trim()) {
                    setError('Khi chọn CIndU khác, vui lòng nhập mô tả chi tiết.');
                    return;
                  }
                  const patch: Record<string, unknown> = {
                    record_id: record.recordId,
                    primary_diagnosis: primaryDiag || undefined,
                    csu_subtype: primaryDiag === 'CSU' || primaryDiag === 'CSU + CIndU' ? csuSubtype || undefined : undefined,
                    disease_course_manifestation: diseaseCourse || undefined,
                    dermographism: dermographism ? dermographism === 'true' : undefined,
                    cholinergic_urticaria: cholinergic ? cholinergic === 'true' : undefined,
                    cold_urticaria: cold ? cold === 'true' : undefined,
                    adrenergic_urticaria: adrenergic ? adrenergic === 'true' : undefined,
                    aquagenic_urticaria: aquagenic ? aquagenic === 'true' : undefined,
                    solar_urticaria: solar ? solar === 'true' : undefined,
                    other_inducible_urticaria: hasOther ? true : otherInducibleFlag === 'false' ? false : undefined,
                    other_inducible_urticaria_details: hasOther ? otherInducible.trim() : undefined,
                  };
                  const body = mergeExisting(detail?.diagnosis, patch, ['record_type']);
                  if (!body.other_inducible_urticaria) delete body.other_inducible_urticaria_details;
                  void saveBlock('manDiag', 'A79', body, 'Đã lưu chẩn đoán xác định thể MẠN.');
                }}
              >
                {saving === 'manDiag' ? 'Đang lưu…' : 'Lưu chẩn đoán'}
              </button>
            </header>

            <div className="fld" style={{ marginBottom: 14 }}>
              <div className="lbl"><span>6.1 Chẩn đoán chính (chọn một)</span></div>
              <div className="chips">
                {[
                  { id: 'CSU', label: 'Mày đay tự phát mạn tính (CSU)' },
                  { id: 'CIndU', label: 'Mày đay cảm ứng mạn tính (CIndU)' },
                  { id: 'CSU + CIndU', label: 'CSU phối hợp CIndU (CSU + CIndU)' },
                  { id: 'Phu mach don thuan', label: 'Phù mạch đơn thuần' },
                ].map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={isClosed}
                    className={`chip-btn ${primaryDiag === opt.id ? 'on' : ''}`}
                    onClick={() => setPrimaryDiag(opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="fld" style={{ marginBottom: 14 }}>
              <div className="lbl"><span>Biểu hiện trong quá trình bệnh</span></div>
              <div className="chips">
                {[
                  { id: 'Chi san phu', label: 'Chỉ sẩn phù' },
                  { id: 'Chi phu mach', label: 'Chỉ phù mạch' },
                  { id: 'San phu + phu mach', label: 'Sẩn phù + phù mạch' },
                ].map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={isClosed}
                    className={`chip-btn ${diseaseCourse === opt.id ? 'on' : ''}`}
                    onClick={() => setDiseaseCourse(diseaseCourse === opt.id ? '' : opt.id)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {(primaryDiag === 'CSU' || primaryDiag === 'CSU + CIndU') && (
              <div className="fld" style={{ marginBottom: 14 }}>
                <div className="lbl"><span>6.2 Phân nhóm CSU</span></div>
                <div className="chips">
                  {[
                    { id: 'CSU Type I', label: 'CSU Type I' },
                    { id: 'CSU Type IIb', label: 'CSU Type IIb' },
                    { id: 'Chong lap Type I + Type IIb', label: 'Chồng lấp Type I + Type IIb' },
                    { id: 'Khong xac dinh', label: 'Không xác định' },
                  ].map(sub => (
                    <button
                      key={sub.id}
                      type="button"
                      disabled={isClosed}
                      className={`chip-btn ${csuSubtype === sub.id ? 'on' : ''}`}
                      onClick={() => setCsuSubtype(csuSubtype === sub.id ? '' : sub.id)}
                    >
                      {sub.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(primaryDiag === 'CIndU' || primaryDiag === 'CSU + CIndU') && (
              <div>
                <div className="subh">6.3 Phân nhóm CIndU</div>
                <div className="grid">
                  <div className="fld">
                    <div className="lbl"><span>Chứng da vẽ nổi</span></div>
                    <YesNoChips value={dermographism} disabled={isClosed} onChange={setDermographism} />
                  </div>
                  <div className="fld">
                    <div className="lbl"><span>Mày đay cholinergic</span></div>
                    <YesNoChips value={cholinergic} disabled={isClosed} onChange={setCholinergic} />
                  </div>
                  <div className="fld">
                    <div className="lbl"><span>Mày đay do lạnh</span></div>
                    <YesNoChips value={cold} disabled={isClosed} onChange={setCold} />
                  </div>
                  <div className="fld">
                    <div className="lbl"><span>Mày đay adrenergic</span></div>
                    <YesNoChips value={adrenergic} disabled={isClosed} onChange={setAdrenergic} />
                  </div>
                  <div className="fld">
                    <div className="lbl"><span>Mày đay do nước</span></div>
                    <YesNoChips value={aquagenic} disabled={isClosed} onChange={setAquagenic} />
                  </div>
                  <div className="fld">
                    <div className="lbl"><span>Mày đay do ánh sáng</span></div>
                    <YesNoChips value={solar} disabled={isClosed} onChange={setSolar} />
                  </div>
                  <div className="fld">
                    <div className="lbl"><span>CIndU khác</span></div>
                    <YesNoChips
                      value={otherInducibleFlag}
                      disabled={isClosed}
                      onChange={v => {
                        setOtherInducibleFlag(v);
                        if (v !== 'true') setOtherInducible('');
                      }}
                    />
                  </div>
                  {otherInducibleFlag === 'true' && (
                    <div className="fld">
                      <label className="lbl" htmlFor="cindu-other">
                        <span>CIndU khác (ghi rõ)</span>
                        <b className="req">*</b>
                      </label>
                      <input
                        id="cindu-other"
                        type="text"
                        disabled={isClosed}
                        value={otherInducible}
                        onChange={e => setOtherInducible(e.target.value)}
                        placeholder="VD: Áp lực chậm, rung…"
                      />
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    );
  }

  // mode === 'history' (Step 3)
  return (
    <div>
      {error && (
        <div className="alert err">
          <Icon name="alert-circle" size={18} />
          <div>{error}</div>
        </div>
      )}

      {/* 3.1 Previous episodes (MAN) or Infection status (CAP) */}
      {isCap ? (
        <section className="card">
          <header className="card-h">
            <h3>
              <span className="no">3.1</span>Tình trạng nhiễm trùng kèm theo (CAP · A81)
            </h3>
            <button
              type="button"
              className="btn sm"
              disabled={saving === 'inf' || isClosed}
              onClick={() => {
                const patch: Record<string, unknown> = {
                  record_id: record.recordId,
                  cough: cough ? cough === 'true' : undefined,
                  sore_throat: soreThroat ? soreThroat === 'true' : undefined,
                  sneezing: sneezing ? sneezing === 'true' : undefined,
                  runny_nose: runnyNose ? runnyNose === 'true' : undefined,
                  respiratory_symptom_duration: optNumValue(respDur),
                  respiratory_symptom_interval: optNumValue(respInt),
                  painful_urination: painfulUrin ? painfulUrin === 'true' : undefined,
                  burning_urination: burningUrin ? burningUrin === 'true' : undefined,
                  urinary_symptom_duration: optNumValue(urinDur),
                  urinary_symptom_interval: optNumValue(urinInt),
                  acne: acne ? acne === 'true' : undefined,
                  skin_abscess: skinAbscess ? skinAbscess === 'true' : undefined,
                  skin_symptom_duration: optNumValue(skinDur),
                  skin_symptom_interval: optNumValue(skinInt),
                  other_infection_details: otherInfection.trim() || undefined,
                  other_symptom_duration: optNumValue(otherInfDur),
                  other_symptom_interval: optNumValue(otherInfInt),
                };
                const body = mergeExisting(detail?.infectionStatus, patch, ['infection_status_id', 'id']);
                void saveBlock('inf', 'A81', body, 'Đã lưu tình trạng nhiễm trùng.');
              }}
            >
              {saving === 'inf' ? 'Đang lưu…' : 'Lưu'}
            </button>
          </header>
          <div className="subh" style={{ marginTop: 0 }}>Hô hấp</div>
          <div className="grid">
            <div className="fld"><div className="lbl"><span>Ho</span></div><YesNoChips value={cough} disabled={isClosed} onChange={setCough} /></div>
            <div className="fld"><div className="lbl"><span>Đau họng</span></div><YesNoChips value={soreThroat} disabled={isClosed} onChange={setSoreThroat} /></div>
            <div className="fld"><div className="lbl"><span>Hắt hơi</span></div><YesNoChips value={sneezing} disabled={isClosed} onChange={setSneezing} /></div>
            <div className="fld"><div className="lbl"><span>Chảy mũi</span></div><YesNoChips value={runnyNose} disabled={isClosed} onChange={setRunnyNose} /></div>
            <div className="fld"><label className="lbl" htmlFor="inf-rd"><span>TG triệu chứng HH (ngày)</span></label><input id="inf-rd" type="number" min={0} step="any" disabled={isClosed} value={respDur} onChange={e => setRespDur(e.target.value)} /></div>
            <div className="fld"><label className="lbl" htmlFor="inf-ri"><span>Cách khởi phát (ngày)</span></label><input id="inf-ri" type="number" min={0} step="any" disabled={isClosed} value={respInt} onChange={e => setRespInt(e.target.value)} /></div>
          </div>
          <div className="subh">Tiết niệu &amp; Da &amp; Khác</div>
          <div className="grid">
            <div className="fld"><div className="lbl"><span>Tiểu buốt</span></div><YesNoChips value={painfulUrin} disabled={isClosed} onChange={setPainfulUrin} /></div>
            <div className="fld"><div className="lbl"><span>Tiểu rát</span></div><YesNoChips value={burningUrin} disabled={isClosed} onChange={setBurningUrin} /></div>
            <div className="fld"><label className="lbl" htmlFor="inf-ud"><span>TG tiết niệu (ngày)</span></label><input id="inf-ud" type="number" min={0} step="any" disabled={isClosed} value={urinDur} onChange={e => setUrinDur(e.target.value)} /></div>
            <div className="fld"><label className="lbl" htmlFor="inf-ui"><span>Cách khởi phát TN (ngày)</span></label><input id="inf-ui" type="number" min={0} step="any" disabled={isClosed} value={urinInt} onChange={e => setUrinInt(e.target.value)} /></div>
            <div className="fld"><div className="lbl"><span>Mụn trứng cá</span></div><YesNoChips value={acne} disabled={isClosed} onChange={setAcne} /></div>
            <div className="fld"><div className="lbl"><span>Áp xe / nhọt da</span></div><YesNoChips value={skinAbscess} disabled={isClosed} onChange={setSkinAbscess} /></div>
            <div className="fld"><label className="lbl" htmlFor="inf-sd"><span>TG tổn thương da (ngày)</span></label><input id="inf-sd" type="number" min={0} step="any" disabled={isClosed} value={skinDur} onChange={e => setSkinDur(e.target.value)} /></div>
            <div className="fld"><label className="lbl" htmlFor="inf-si"><span>Cách khởi phát da (ngày)</span></label><input id="inf-si" type="number" min={0} step="any" disabled={isClosed} value={skinInt} onChange={e => setSkinInt(e.target.value)} /></div>
            <div className="fld"><label className="lbl" htmlFor="inf-other"><span>Nhiễm trùng khác</span></label><input id="inf-other" type="text" disabled={isClosed} value={otherInfection} onChange={e => setOtherInfection(e.target.value)} /></div>
            <div className="fld"><label className="lbl" htmlFor="inf-od"><span>TG khác (ngày)</span></label><input id="inf-od" type="number" min={0} step="any" disabled={isClosed} value={otherInfDur} onChange={e => setOtherInfDur(e.target.value)} /></div>
            <div className="fld"><label className="lbl" htmlFor="inf-oi"><span>Cách khởi phát khác (ngày)</span></label><input id="inf-oi" type="number" min={0} step="any" disabled={isClosed} value={otherInfInt} onChange={e => setOtherInfInt(e.target.value)} /></div>
          </div>
        </section>
      ) : (
        <section className="card">
          <header className="card-h">
            <h3>
              <span className="no">3.1</span>Bệnh sử các đợt bệnh trước (MAN · A82)
            </h3>
            <button
              type="button"
              className="btn sm"
              disabled={saving === 'prev' || isClosed}
              onClick={() => {
                const parsedHospCount = optIntValue(hospCount);
                if (prevHosp === 'Có' && parsedHospCount === 0) {
                  setError('Số lần nhập viện phải > 0 khi đã từng nhập viện.');
                  return;
                }
                const patch: Record<string, unknown> = {
                  record_id: record.recordId,
                  had_similar_previous_episodes: hadSimilar ? hadSimilar === 'true' : undefined,
                  age_at_onset: optIntValue(ageAtOnset),
                  previous_episode_count: optIntValue(episodeCount),
                  episode_course: episodeCourse.trim() || undefined,
                  wheal_manifestation: whealManif ? whealManif === 'true' : undefined,
                  angioedema_manifestation: angioManif ? angioManif === 'true' : undefined,
                  other_manifestation_details: otherManifDet.trim() || undefined,
                  previous_hospitalization: prevHosp || undefined,
                  hospitalization_count: prevHosp === 'Có' ? parsedHospCount : prevHosp === 'Không' ? 0 : undefined,
                  time_since_last_episode: optNumValue(timeSinceLastEp),
                  previous_episode_course: prevEpCourse.trim() || undefined,
                };
                const body = mergeExisting(detail?.previousEpisodes, patch, ['previous_episodes_id', 'id']);
                if (body.previous_hospitalization !== 'Có' && body.previous_hospitalization !== 'Không') {
                  delete body.hospitalization_count;
                }
                void saveBlock('prev', 'A82', body, 'Đã lưu bệnh sử các đợt trước.');
              }}
            >
              {saving === 'prev' ? 'Đang lưu…' : 'Lưu'}
            </button>
          </header>
          <div className="grid">
            <div className="fld"><div className="lbl"><span>Từng có đợt tương tự</span></div><YesNoChips value={hadSimilar} disabled={isClosed} onChange={setHadSimilar} /></div>
            <div className="fld"><label className="lbl" htmlFor="ep-age"><span>Tuổi khởi phát</span></label><input id="ep-age" type="number" min={0} disabled={isClosed} value={ageAtOnset} onChange={e => setAgeAtOnset(e.target.value)} /></div>
            <div className="fld"><label className="lbl" htmlFor="ep-cnt"><span>Số đợt trước</span></label><input id="ep-cnt" type="number" min={0} disabled={isClosed} value={episodeCount} onChange={e => setEpisodeCount(e.target.value)} /></div>
            <div className="fld"><div className="lbl"><span>Biểu hiện sẩn phù</span></div><YesNoChips value={whealManif} disabled={isClosed} onChange={setWhealManif} /></div>
            <div className="fld"><div className="lbl"><span>Biểu hiện phù mạch</span></div><YesNoChips value={angioManif} disabled={isClosed} onChange={setAngioManif} /></div>
            <div className="fld"><label className="lbl" htmlFor="ep-othm"><span>Biểu hiện khác</span></label><input id="ep-othm" type="text" disabled={isClosed} value={otherManifDet} onChange={e => setOtherManifDet(e.target.value)} /></div>
            <div className="fld">
              <label className="lbl" htmlFor="ep-hosp"><span>Từng nhập viện vì đợt trước</span></label>
              <select id="ep-hosp" disabled={isClosed} value={prevHosp} onChange={e => { setPrevHosp(e.target.value); if (e.target.value !== 'Có') setHospCount(''); }}>
                <option value="">— Chọn —</option>
                <option value="Có">Có</option>
                <option value="Không">Không</option>
                <option value="Không rõ">Không rõ</option>
              </select>
            </div>
            {prevHosp === 'Có' && (
              <div className="fld"><label className="lbl" htmlFor="ep-hcnt"><span>Số lần nhập viện</span></label><input id="ep-hcnt" type="number" min={1} disabled={isClosed} value={hospCount} onChange={e => setHospCount(e.target.value)} /></div>
            )}
            <div className="fld"><label className="lbl" htmlFor="ep-last"><span>Đợt gần nhất cách đây (tháng)</span></label><input id="ep-last" type="number" min={0} step="any" disabled={isClosed} value={timeSinceLastEp} onChange={e => setTimeSinceLastEp(e.target.value)} /></div>
            <div className="fld full"><label className="lbl" htmlFor="ep-course"><span>Diễn biến bệnh chung</span></label><textarea id="ep-course" rows={2} disabled={isClosed} value={episodeCourse} onChange={e => setEpisodeCourse(e.target.value)} /></div>
            <div className="fld full"><label className="lbl" htmlFor="ep-pcourse"><span>Diễn biến các đợt trước</span></label><textarea id="ep-pcourse" rows={2} disabled={isClosed} value={prevEpCourse} onChange={e => setPrevEpCourse(e.target.value)} /></div>
          </div>
        </section>
      )}

      {/* 3.2 Allergy context (A78) */}
      <section className="card">
        <header className="card-h">
          <h3>
            <span className="no">3.2</span>Bối cảnh dị ứng &amp; yếu tố nghi ngờ
          </h3>
          <button
            type="button"
            className="btn sm"
            disabled={saving === 'allergy' || isClosed}
            onClick={() => {
              if (foodPrevReact === 'true' && !foodHistDet.trim()) { setError('Vui lòng nhập chi tiết tiền sử phản ứng thức ăn.'); return; }
              if (medPrevReact === 'true' && !medHistDet.trim()) { setError('Vui lòng nhập chi tiết tiền sử phản ứng thuốc.'); return; }
              if (insPrevReact === 'true' && !insHistDet.trim()) { setError('Vui lòng nhập chi tiết tiền sử phản ứng côn trùng.'); return; }
              if (otherPrevReact === 'true' && !otherHistDet.trim()) { setError('Vui lòng nhập chi tiết tiền sử phản ứng yếu tố khác.'); return; }

              const patch: Record<string, unknown> = {
                record_id: record.recordId,
                suspected_food: food.trim() || undefined,
                food_exposure_duration: optNumValue(foodDur),
                previous_food_reaction: foodPrevReact ? foodPrevReact === 'true' : undefined,
                food_history_type: foodHistType || undefined,
                food_history_details: foodPrevReact === 'true' ? foodHistDet.trim() : undefined,

                suspected_medication: medication.trim() || undefined,
                medication_exposure_duration: optNumValue(medDur),
                previous_medication_reaction: medPrevReact ? medPrevReact === 'true' : undefined,
                medication_history_type: medHistType || undefined,
                medication_history_details: medPrevReact === 'true' ? medHistDet.trim() : undefined,

                suspected_insect: insect.trim() || undefined,
                insect_exposure_duration: optNumValue(insDur),
                previous_insect_reaction: insPrevReact ? insPrevReact === 'true' : undefined,
                insect_history_type: insHistType || undefined,
                insect_history_details: insPrevReact === 'true' ? insHistDet.trim() : undefined,

                other_suspected_trigger: otherTrigger.trim() || undefined,
                other_symptom_duration: optNumValue(otherDur),
                previous_other_trigger_reaction: otherPrevReact ? otherPrevReact === 'true' : undefined,
                other_trigger_history_type: otherHistType || undefined,
                other_trigger_history_details: otherPrevReact === 'true' ? otherHistDet.trim() : undefined,
              };
              const body = mergeExisting(detail?.allergyContext, patch, ['allergy_context_id', 'id']);
              if (body.previous_food_reaction !== true) delete body.food_history_details;
              if (body.previous_medication_reaction !== true) delete body.medication_history_details;
              if (body.previous_insect_reaction !== true) delete body.insect_history_details;
              if (body.previous_other_trigger_reaction !== true) delete body.other_trigger_history_details;
              void saveBlock('allergy', 'A78', body, 'Đã lưu bối cảnh dị ứng.');
            }}
          >
            {saving === 'allergy' ? 'Đang lưu…' : 'Lưu'}
          </button>
        </header>

        {(
          [
            {
              title: 'Thức ăn',
              name: food, setName: setFood, namePlaceholder: 'VD: Hải sản, đậu phộng…',
              dur: foodDur, setDur: setFoodDur,
              prev: foodPrevReact, setPrev: (v: '' | 'true' | 'false') => { setFoodPrevReact(v); if (v !== 'true') setFoodHistDet(''); },
              ht: foodHistType, setHt: setFoodHistType,
              det: foodHistDet, setDet: setFoodHistDet,
            },
            {
              title: 'Thuốc',
              name: medication, setName: setMedication, namePlaceholder: 'VD: NSAIDs, kháng sinh…',
              dur: medDur, setDur: setMedDur,
              prev: medPrevReact, setPrev: (v: '' | 'true' | 'false') => { setMedPrevReact(v); if (v !== 'true') setMedHistDet(''); },
              ht: medHistType, setHt: setMedHistType,
              det: medHistDet, setDet: setMedHistDet,
            },
            {
              title: 'Côn trùng',
              name: insect, setName: setInsect, namePlaceholder: 'VD: Ong, kiến lửa…',
              dur: insDur, setDur: setInsDur,
              prev: insPrevReact, setPrev: (v: '' | 'true' | 'false') => { setInsPrevReact(v); if (v !== 'true') setInsHistDet(''); },
              ht: insHistType, setHt: setInsHistType,
              det: insHistDet, setDet: setInsHistDet,
            },
            {
              title: 'Yếu tố kích thích khác',
              name: otherTrigger, setName: setOtherTrigger, namePlaceholder: 'Phấn hoa, hóa chất…',
              dur: otherDur, setDur: setOtherDur,
              prev: otherPrevReact, setPrev: (v: '' | 'true' | 'false') => { setOtherPrevReact(v); if (v !== 'true') setOtherHistDet(''); },
              ht: otherHistType, setHt: setOtherHistType,
              det: otherHistDet, setDet: setOtherHistDet,
            },
          ] as const
        ).map(grp => (
          <div key={grp.title} style={{ marginBottom: 12 }}>
            <div className="subh">{grp.title}</div>
            <div className="grid">
              <div className="fld">
                <label className="lbl"><span>Tác nhân nghi ngờ</span></label>
                <input type="text" disabled={isClosed} value={grp.name} onChange={e => grp.setName(e.target.value)} placeholder={grp.namePlaceholder} />
              </div>
              <div className="fld">
                <label className="lbl"><span>TG tiếp xúc (giờ)</span></label>
                <input type="number" min={0} step="any" disabled={isClosed} value={grp.dur} onChange={e => grp.setDur(e.target.value)} />
              </div>
              <div className="fld">
                <div className="lbl"><span>Từng phản ứng trước đây</span></div>
                <YesNoChips value={grp.prev} disabled={isClosed} onChange={grp.setPrev} />
              </div>
              <div className="fld">
                <label className="lbl"><span>Loại tiền sử</span></label>
                <select disabled={isClosed} value={grp.ht} onChange={e => grp.setHt(e.target.value)}>
                  <option value="">— Chọn —</option>
                  {HISTORY_TYPE_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              {grp.prev === 'true' && (
                <div className="fld full">
                  <label className="lbl"><span>Mô tả phản ứng trước đây</span><b className="req">*</b></label>
                  <input type="text" disabled={isClosed} value={grp.det} onChange={e => grp.setDet(e.target.value)} placeholder="Ghi rõ biểu hiện lần trước…" />
                </div>
              )}
            </div>
          </div>
        ))}
      </section>

      {/* 3.3 Self History (A83) */}
      <section className="card">
        <header className="card-h">
          <h3>
            <span className="no">3.3</span>Tiền sử bản thân
          </h3>
          <button
            type="button"
            className="btn sm"
            disabled={saving === 'self' || isClosed}
            onClick={() => {
              if (thyroidHist === 'true' && !thyroidDet.trim()) { setError('Vui lòng ghi rõ bệnh tuyến giáp.'); return; }
              if (autoimmuneHist === 'true' && !autoimmuneDet.trim()) { setError('Vui lòng ghi rõ bệnh tự miễn.'); return; }
              if (anaphylaxisHistory === 'true' && !anaphylaxisDet.trim()) { setError('Vui lòng ghi rõ tiền sử phản vệ.'); return; }
              if (chronicInfHist === 'true' && !chronicInfDet.trim()) { setError('Vui lòng ghi rõ tiền sử viêm nhiễm mạn.'); return; }
              if (otherDiseaseHist === 'true' && !otherDiseaseDet.trim()) { setError('Vui lòng ghi rõ bệnh lý khác.'); return; }

              const patch: Record<string, unknown> = {
                record_id: record.recordId,
                atopic_history: atopicHistory || undefined,
                atopic_dermatitis: atopicHistory === 'CO' ? atopicDerm : undefined,
                asthma: atopicHistory === 'CO' ? asthma : undefined,
                allergic_rhinitis: atopicHistory === 'CO' ? allergicRhinitis : undefined,
                other_atopic_condition: atopicHistory === 'CO' ? otherAtopic : undefined,
                other_atopic_condition_details: atopicHistory === 'CO' && otherAtopic ? otherAtopicDet.trim() || undefined : undefined,

                thyroid_disease_history: thyroidHist ? thyroidHist === 'true' : undefined,
                thyroid_disease_details: thyroidHist === 'true' ? thyroidDet.trim() : undefined,

                autoimmune_disease_history: autoimmuneHist ? autoimmuneHist === 'true' : undefined,
                autoimmune_disease_details: autoimmuneHist === 'true' ? autoimmuneDet.trim() : undefined,

                allergy_history: allergyHistory || undefined,
                drug_allergy: allergyHistory === 'CO' ? drugAllergy : undefined,
                drug_allergy_details: allergyHistory === 'CO' && drugAllergy ? drugAllergyDet.trim() || undefined : undefined,
                food_allergy: allergyHistory === 'CO' ? foodAllergy : undefined,
                food_allergy_details: allergyHistory === 'CO' && foodAllergy ? foodAllergyDet.trim() || undefined : undefined,
                other_allergen_allergy: allergyHistory === 'CO' ? otherAllergen : undefined,
                other_allergen_allergy_details: allergyHistory === 'CO' && otherAllergen ? otherAllergenDet.trim() || undefined : undefined,

                anaphylaxis_history: anaphylaxisHistory ? anaphylaxisHistory === 'true' : undefined,
                anaphylaxis_history_details: anaphylaxisHistory === 'true' ? anaphylaxisDet.trim() : undefined,

                chronic_infection_history: chronicInfHist ? chronicInfHist === 'true' : undefined,
                chronic_infection_history_details: chronicInfHist === 'true' ? chronicInfDet.trim() : undefined,

                other_disease_history: otherDiseaseHist ? otherDiseaseHist === 'true' : undefined,
                other_disease_history_details: otherDiseaseHist === 'true' ? otherDiseaseDet.trim() : undefined,
              };
              const body = mergeExisting(detail?.selfHistory, patch, ['personal_history_id', 'id']);
              if (body.thyroid_disease_history !== true) delete body.thyroid_disease_details;
              if (body.autoimmune_disease_history !== true) delete body.autoimmune_disease_details;
              if (body.anaphylaxis_history !== true) delete body.anaphylaxis_history_details;
              if (body.chronic_infection_history !== true) delete body.chronic_infection_history_details;
              if (body.other_disease_history !== true) delete body.other_disease_history_details;
              void saveBlock('self', 'A83', body, 'Đã lưu tiền sử bản thân.');
            }}
          >
            {saving === 'self' ? 'Đang lưu…' : 'Lưu'}
          </button>
        </header>

        <div className="grid">
          {/* Atopic history (tri-state string: CO / KHONG / KHONG_RO) */}
          <div className="fld full">
            <label className="lbl" htmlFor="sh-atopic"><span>Tiền sử bệnh lý cơ địa (Atopic)</span></label>
            <select
              id="sh-atopic"
              disabled={isClosed}
              value={atopicHistory}
              onChange={e => setAtopicHistory(e.target.value)}
            >
              <option value="">— Chưa đánh giá —</option>
              <option value="CO">Có (CO)</option>
              <option value="KHONG">Không (KHONG)</option>
              <option value="KHONG_RO">Không rõ (KHONG_RO)</option>
            </select>
            {atopicHistory === 'CO' && (
              <div className="row" style={{ gap: 12, marginTop: 8, flexWrap: 'wrap' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <input type="checkbox" disabled={isClosed} checked={atopicDerm} onChange={e => setAtopicDerm(e.target.checked)} />
                  Viêm da cơ địa
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <input type="checkbox" disabled={isClosed} checked={asthma} onChange={e => setAsthma(e.target.checked)} />
                  Hen phế quản
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <input type="checkbox" disabled={isClosed} checked={allergicRhinitis} onChange={e => setAllergicRhinitis(e.target.checked)} />
                  Viêm mũi dị ứng
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <input type="checkbox" disabled={isClosed} checked={otherAtopic} onChange={e => setOtherAtopic(e.target.checked)} />
                  Cơ địa khác
                </label>
                {otherAtopic && (
                  <input type="text" disabled={isClosed} style={{ flex: 1, minWidth: 180 }} value={otherAtopicDet} onChange={e => setOtherAtopicDet(e.target.value)} placeholder="Ghi rõ bệnh cơ địa khác…" />
                )}
              </div>
            )}
          </div>

          {/* Allergy history (tri-state string: CO / KHONG / KHONG_RO) */}
          <div className="fld full">
            <label className="lbl" htmlFor="sh-allergy"><span>Tiền sử dị ứng</span></label>
            <select
              id="sh-allergy"
              disabled={isClosed}
              value={allergyHistory}
              onChange={e => setAllergyHistory(e.target.value)}
            >
              <option value="">— Chưa đánh giá —</option>
              <option value="CO">Có (CO)</option>
              <option value="KHONG">Không (KHONG)</option>
              <option value="KHONG_RO">Không rõ (KHONG_RO)</option>
            </select>
            {allergyHistory === 'CO' && (
              <div className="grid" style={{ marginTop: 8 }}>
                <div className="fld">
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                    <input type="checkbox" disabled={isClosed} checked={drugAllergy} onChange={e => setDrugAllergy(e.target.checked)} />
                    Dị ứng thuốc
                  </label>
                  {drugAllergy && (
                    <input type="text" disabled={isClosed} value={drugAllergyDet} onChange={e => setDrugAllergyDet(e.target.value)} placeholder="Ghi rõ tên thuốc…" />
                  )}
                </div>
                <div className="fld">
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                    <input type="checkbox" disabled={isClosed} checked={foodAllergy} onChange={e => setFoodAllergy(e.target.checked)} />
                    Dị ứng thức ăn
                  </label>
                  {foodAllergy && (
                    <input type="text" disabled={isClosed} value={foodAllergyDet} onChange={e => setFoodAllergyDet(e.target.value)} placeholder="Ghi rõ thức ăn…" />
                  )}
                </div>
                <div className="fld">
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                    <input type="checkbox" disabled={isClosed} checked={otherAllergen} onChange={e => setOtherAllergen(e.target.checked)} />
                    Dị nguyên khác
                  </label>
                  {otherAllergen && (
                    <input type="text" disabled={isClosed} value={otherAllergenDet} onChange={e => setOtherAllergenDet(e.target.value)} placeholder="Ghi rõ dị nguyên khác…" />
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Boolean tri-state (Có / Không / Không rõ) with required details when true */}
          {(
            [
              { id: 'sh-thy', label: 'Tiền sử bệnh tuyến giáp', val: thyroidHist, setVal: (v: '' | 'true' | 'false') => { setThyroidHist(v); if (v !== 'true') setThyroidDet(''); }, det: thyroidDet, setDet: setThyroidDet, ph: 'VD: Viêm tuyến giáp Hashimoto, cường giáp…' },
              { id: 'sh-auto', label: 'Tiền sử bệnh tự miễn', val: autoimmuneHist, setVal: (v: '' | 'true' | 'false') => { setAutoimmuneHist(v); if (v !== 'true') setAutoimmuneDet(''); }, det: autoimmuneDet, setDet: setAutoimmuneDet, ph: 'VD: Lupus ban đỏ, viêm khớp dạng thấp…' },
              { id: 'sh-anaph', label: 'Tiền sử phản vệ', val: anaphylaxisHistory, setVal: (v: '' | 'true' | 'false') => { setAnaphylaxisHistory(v); if (v !== 'true') setAnaphylaxisDet(''); }, det: anaphylaxisDet, setDet: setAnaphylaxisDet, ph: 'Ghi rõ tác nhân và mức độ phản vệ…' },
              { id: 'sh-cinf', label: 'Tiền sử viêm nhiễm mạn tính', val: chronicInfHist, setVal: (v: '' | 'true' | 'false') => { setChronicInfHist(v); if (v !== 'true') setChronicInfDet(''); }, det: chronicInfDet, setDet: setChronicInfDet, ph: 'VD: Viêm dạ dày HP, viêm xoang mạn…' },
              { id: 'sh-othd', label: 'Tiền sử bệnh lý khác', val: otherDiseaseHist, setVal: (v: '' | 'true' | 'false') => { setOtherDiseaseHist(v); if (v !== 'true') setOtherDiseaseDet(''); }, det: otherDiseaseDet, setDet: setOtherDiseaseDet, ph: 'Ghi rõ các bệnh lý kèm theo khác…' },
            ] as const
          ).map(item => (
            <div key={item.id} className="fld">
              <label className="lbl" htmlFor={item.id}><span>{item.label}</span></label>
              <select
                id={item.id}
                disabled={isClosed}
                value={item.val}
                onChange={e => item.setVal(e.target.value as '' | 'true' | 'false')}
              >
                <option value="">Không rõ / Chưa ghi nhận</option>
                <option value="true">Có</option>
                <option value="false">Không</option>
              </select>
              {item.val === 'true' && (
                <input
                  type="text"
                  disabled={isClosed}
                  style={{ marginTop: 6 }}
                  value={item.det}
                  onChange={e => item.setDet(e.target.value)}
                  placeholder={item.ph}
                />
              )}
            </div>
          ))}
        </div>
      </section>

      {/* 3.4 Family History (A75) */}
      <section className="card">
        <header className="card-h">
          <h3>
            <span className="no">3.4</span>Tiền sử gia đình
          </h3>
          <button type="button" className="btn sm" disabled={saving === 'family' || isClosed} onClick={() => void saveFamilyHistory()}>
            {saving === 'family' ? 'Đang lưu…' : 'Lưu'}
          </button>
        </header>
        <div className="fld" style={{ marginBottom: 12 }}>
          <div className="lbl"><span>Gia đình có người mắc bệnh lý liên quan</span></div>
          <div className="chips">
            {[
              { id: 'Co', label: 'Có' },
              { id: 'Khong', label: 'Không' },
              { id: 'Khong ro', label: 'Không rõ' },
            ].map(opt => (
              <button
                key={opt.id}
                type="button"
                disabled={isClosed}
                className={`chip-btn ${familyStatus === opt.id ? 'on' : ''}`}
                onClick={() => setFamilyStatus(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        {familyStatus === 'Co' && (
          <div className="fld">
            <label className="lbl" htmlFor="fam-det"><span>Ghi rõ (thành viên – bệnh lý – diễn biến)</span><b className="req">*</b></label>
            <input id="fam-det" type="text" disabled={isClosed} value={familyDetails} onChange={e => setFamilyDetails(e.target.value)} />
          </div>
        )}
      </section>
    </div>
  );
}
