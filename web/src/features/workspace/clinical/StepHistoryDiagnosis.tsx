import { useEffect, useState } from 'react';

import { describeError } from '@/core/http/decode';
import { useSession } from '@/core/session/SessionContext';
import { decodeMedicalRecord, type MedicalRecordDetail, type MedicalRecordItem } from '@/features/records/types';
import { useToast } from '@/features/shared/ToastContext';

type Props = {
  mode: 'history' | 'diagnosis';
  record: MedicalRecordItem;
  detail: MedicalRecordDetail | null;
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

function YesNoChips({
  value,
  onChange,
}: {
  value: '' | 'true' | 'false';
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
          className={`chip-btn ${value === opt.id ? 'on' : ''}`}
          onClick={() => onChange(value === opt.id ? '' : opt.id)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function StepHistoryDiagnosis({ mode, record, detail, onRecordUpdated, onDetailChanged }: Props) {
  const { client } = useSession();
  const { pushToast } = useToast();
  const isCap = record.recordType === 'CAP';

  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState('');

  // Allergy context (A78)
  const [food, setFood] = useState('');
  const [medication, setMedication] = useState('');
  const [insect, setInsect] = useState('');
  const [otherTrigger, setOtherTrigger] = useState('');

  // CAP Infection (A81)
  const [cough, setCough] = useState<'' | 'true' | 'false'>('');
  const [soreThroat, setSoreThroat] = useState<'' | 'true' | 'false'>('');
  const [otherInfection, setOtherInfection] = useState('');

  // MAN Previous episodes (A82)
  const [hadSimilar, setHadSimilar] = useState<'' | 'true' | 'false'>('');
  const [episodeCount, setEpisodeCount] = useState('');
  const [episodeCourse, setEpisodeCourse] = useState('');

  // Self history (A83)
  const [atopicHistory, setAtopicHistory] = useState('');
  const [allergyHistory, setAllergyHistory] = useState('');
  const [drugAllergy, setDrugAllergy] = useState<'' | 'true' | 'false'>('');
  const [foodAllergy, setFoodAllergy] = useState<'' | 'true' | 'false'>('');
  const [anaphylaxisHistory, setAnaphylaxisHistory] = useState<'' | 'true' | 'false'>('');
  const [otherDisease, setOtherDisease] = useState('');

  // Family history (A75)
  const [familyStatus, setFamilyStatus] = useState(record.familyHistory ?? '');
  const [familyDetails, setFamilyDetails] = useState(record.familyHistoryDetails ?? '');

  // CAP Diagnosis (A76)
  const [hospitalized, setHospitalized] = useState<'' | 'true' | 'false'>('');
  const [diagCommon, setDiagCommon] = useState<'' | 'true' | 'false'>('');
  const [diagSevere, setDiagSevere] = useState<'' | 'true' | 'false'>('');
  const [diagAnaph, setDiagAnaph] = useState<'' | 'true' | 'false'>('');
  const [triggerGroup, setTriggerGroup] = useState('');
  const [triggerName, setTriggerName] = useState('');

  // MAN Diagnosis (A79)
  const [primaryDiag, setPrimaryDiag] = useState('');
  const [csuSubtype, setCsuSubtype] = useState('');
  const [dermographism, setDermographism] = useState<'' | 'true' | 'false'>('');
  const [cholinergic, setCholinergic] = useState<'' | 'true' | 'false'>('');
  const [cold, setCold] = useState<'' | 'true' | 'false'>('');
  const [otherInducible, setOtherInducible] = useState('');

  useEffect(() => {
    setFood(strVal(detail?.allergyContext, 'suspected_food'));
    setMedication(strVal(detail?.allergyContext, 'suspected_medication'));
    setInsect(strVal(detail?.allergyContext, 'suspected_insect'));
    setOtherTrigger(strVal(detail?.allergyContext, 'other_suspected_trigger'));

    setCough(boolVal(detail?.infectionStatus, 'cough'));
    setSoreThroat(boolVal(detail?.infectionStatus, 'sore_throat'));
    setOtherInfection(strVal(detail?.infectionStatus, 'other_infection_details'));

    setHadSimilar(boolVal(detail?.previousEpisodes, 'had_similar_previous_episodes'));
    setEpisodeCount(strVal(detail?.previousEpisodes, 'previous_episode_count'));
    setEpisodeCourse(strVal(detail?.previousEpisodes, 'episode_course'));

    setAtopicHistory(strVal(detail?.selfHistory, 'atopic_history'));
    setAllergyHistory(strVal(detail?.selfHistory, 'allergy_history'));
    setDrugAllergy(boolVal(detail?.selfHistory, 'drug_allergy'));
    setFoodAllergy(boolVal(detail?.selfHistory, 'food_allergy'));
    setAnaphylaxisHistory(boolVal(detail?.selfHistory, 'anaphylaxis_history'));
    setOtherDisease(strVal(detail?.selfHistory, 'other_disease_history_details'));

    setFamilyStatus(record.familyHistory ?? '');
    setFamilyDetails(record.familyHistoryDetails ?? '');

    setHospitalized(boolVal(detail?.diagnosis, 'hospitalized'));
    setDiagCommon(boolVal(detail?.diagnosis, 'diagnosed_common_acute_urticaria'));
    setDiagSevere(boolVal(detail?.diagnosis, 'diagnosed_severe_acute_urticaria'));
    setDiagAnaph(boolVal(detail?.diagnosis, 'diagnosed_anaphylaxis'));
    setTriggerGroup(strVal(detail?.diagnosis, 'suspected_trigger_group'));
    setTriggerName(strVal(detail?.diagnosis, 'suspected_trigger_name'));

    setPrimaryDiag(strVal(detail?.diagnosis, 'primary_diagnosis'));
    setCsuSubtype(strVal(detail?.diagnosis, 'csu_subtype'));
    setDermographism(boolVal(detail?.diagnosis, 'dermographism'));
    setCholinergic(boolVal(detail?.diagnosis, 'cholinergic_urticaria'));
    setCold(boolVal(detail?.diagnosis, 'cold_urticaria'));
    setOtherInducible(strVal(detail?.diagnosis, 'other_inducible_urticaria_details'));
  }, [detail, record.familyHistory, record.familyHistoryDetails]);

  async function saveBlock(
    key: string,
    op: 'A76' | 'A78' | 'A79' | 'A81' | 'A82' | 'A83',
    body: Record<string, unknown>,
    successMsg: string,
  ) {
    if (saving) return;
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
    if (saving) return;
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
      onRecordUpdated(updated);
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
            <span>⚠</span>
            <div>{error}</div>
          </div>
        )}

        {isCap ? (
          <section className="card">
            <header className="card-h">
              <h3>
                <span className="no">6</span>Chẩn đoán xác định (Mày đay CẤP · A76)
              </h3>
              <button
                type="button"
                className="btn sm"
                disabled={saving === 'capDiag'}
                onClick={() => {
                  const body: Record<string, unknown> = { record_id: record.recordId };
                  if (hospitalized) body.hospitalized = hospitalized === 'true';
                  if (diagCommon) body.diagnosed_common_acute_urticaria = diagCommon === 'true';
                  if (diagSevere) body.diagnosed_severe_acute_urticaria = diagSevere === 'true';
                  if (diagAnaph) body.diagnosed_anaphylaxis = diagAnaph === 'true';
                  if (triggerGroup.trim()) body.suspected_trigger_group = triggerGroup.trim();
                  if (triggerName.trim()) body.suspected_trigger_name = triggerName.trim();
                  void saveBlock('capDiag', 'A76', body, 'Đã lưu chẩn đoán xác định thể CẤP.');
                }}
              >
                {saving === 'capDiag' ? 'Đang lưu…' : 'Lưu chẩn đoán'}
              </button>
            </header>
            <div className="grid">
              <div className="fld">
                <div className="lbl"><span>Nhập viện</span></div>
                <YesNoChips value={hospitalized} onChange={setHospitalized} />
              </div>
              <div className="fld">
                <div className="lbl"><span>Mày đay cấp thông thường</span></div>
                <YesNoChips value={diagCommon} onChange={setDiagCommon} />
              </div>
              <div className="fld">
                <div className="lbl"><span>Mày đay cấp nặng</span></div>
                <YesNoChips value={diagSevere} onChange={setDiagSevere} />
              </div>
              <div className="fld">
                <div className="lbl"><span>Phản vệ</span></div>
                <YesNoChips value={diagAnaph} onChange={setDiagAnaph} />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="cap-tg"><span>Nhóm căn nguyên nghi ngờ</span></label>
                <input id="cap-tg" type="text" value={triggerGroup} onChange={e => setTriggerGroup(e.target.value)} placeholder="VD: Thuốc, thức ăn, nhiễm trùng…" />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="cap-tn"><span>Tên căn nguyên nghi ngờ</span></label>
                <input id="cap-tn" type="text" value={triggerName} onChange={e => setTriggerName(e.target.value)} placeholder="Ghi rõ tác nhân…" />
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
                disabled={saving === 'manDiag'}
                onClick={() => {
                  const body: Record<string, unknown> = { record_id: record.recordId };
                  if (primaryDiag.trim()) body.primary_diagnosis = primaryDiag.trim();
                  if (csuSubtype.trim()) body.csu_subtype = csuSubtype.trim();
                  if (dermographism) body.dermographism = dermographism === 'true';
                  if (cholinergic) body.cholinergic_urticaria = cholinergic === 'true';
                  if (cold) body.cold_urticaria = cold === 'true';
                  if (otherInducible.trim()) {
                    body.other_inducible_urticaria = true;
                    body.other_inducible_urticaria_details = otherInducible.trim();
                  }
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
                  { id: 'Phù mạch đơn thuần', label: 'Phù mạch đơn thuần' },
                ].map(opt => (
                  <button
                    key={opt.id}
                    type="button"
                    className={`chip-btn ${primaryDiag === opt.id ? 'on' : ''}`}
                    onClick={() => setPrimaryDiag(opt.id)}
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
                  {['CSU Type I', 'CSU Type IIb', 'Chồng lấp CSU Type I + Type IIb', 'Không xác định'].map(sub => (
                    <button
                      key={sub}
                      type="button"
                      className={`chip-btn ${csuSubtype === sub ? 'on' : ''}`}
                      onClick={() => setCsuSubtype(csuSubtype === sub ? '' : sub)}
                    >
                      {sub}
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
                    <YesNoChips value={dermographism} onChange={setDermographism} />
                  </div>
                  <div className="fld">
                    <div className="lbl"><span>Mày đay cholinergic</span></div>
                    <YesNoChips value={cholinergic} onChange={setCholinergic} />
                  </div>
                  <div className="fld">
                    <div className="lbl"><span>Mày đay do lạnh</span></div>
                    <YesNoChips value={cold} onChange={setCold} />
                  </div>
                  <div className="fld">
                    <label className="lbl" htmlFor="cindu-other"><span>CIndU khác (ghi rõ)</span></label>
                    <input
                      id="cindu-other"
                      type="text"
                      value={otherInducible}
                      onChange={e => setOtherInducible(e.target.value)}
                      placeholder="VD: Áp lực chậm, ánh sáng, nước…"
                    />
                  </div>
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
          <span>⚠</span>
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
              disabled={saving === 'inf'}
              onClick={() => {
                const body: Record<string, unknown> = { record_id: record.recordId };
                if (cough) body.cough = cough === 'true';
                if (soreThroat) body.sore_throat = soreThroat === 'true';
                if (otherInfection.trim()) body.other_infection_details = otherInfection.trim();
                void saveBlock('inf', 'A81', body, 'Đã lưu tình trạng nhiễm trùng.');
              }}
            >
              {saving === 'inf' ? 'Đang lưu…' : 'Lưu'}
            </button>
          </header>
          <div className="grid">
            <div className="fld">
              <div className="lbl"><span>Ho</span></div>
              <YesNoChips value={cough} onChange={setCough} />
            </div>
            <div className="fld">
              <div className="lbl"><span>Đau họng</span></div>
              <YesNoChips value={soreThroat} onChange={setSoreThroat} />
            </div>
            <div className="fld">
              <label className="lbl" htmlFor="inf-other"><span>Nhiễm trùng khác</span></label>
              <input id="inf-other" type="text" value={otherInfection} onChange={e => setOtherInfection(e.target.value)} />
            </div>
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
              disabled={saving === 'prev'}
              onClick={() => {
                const body: Record<string, unknown> = { record_id: record.recordId };
                if (hadSimilar) body.had_similar_previous_episodes = hadSimilar === 'true';
                if (episodeCount.trim() && /^\d+$/.test(episodeCount.trim())) {
                  body.previous_episode_count = Number(episodeCount.trim());
                }
                if (episodeCourse.trim()) body.episode_course = episodeCourse.trim();
                void saveBlock('prev', 'A82', body, 'Đã lưu bệnh sử các đợt trước.');
              }}
            >
              {saving === 'prev' ? 'Đang lưu…' : 'Lưu'}
            </button>
          </header>
          <div className="grid">
            <div className="fld">
              <div className="lbl"><span>Từng có đợt mày đay/phù mạch tương tự</span></div>
              <YesNoChips value={hadSimilar} onChange={setHadSimilar} />
            </div>
            <div className="fld">
              <label className="lbl" htmlFor="ep-cnt"><span>Số đợt trước</span></label>
              <input id="ep-cnt" type="number" min={0} value={episodeCount} onChange={e => setEpisodeCount(e.target.value)} />
            </div>
            <div className="fld full">
              <label className="lbl" htmlFor="ep-course"><span>Diễn biến các đợt trước</span></label>
              <textarea id="ep-course" rows={2} value={episodeCourse} onChange={e => setEpisodeCourse(e.target.value)} />
            </div>
          </div>
        </section>
      )}

      {/* 3.2 Allergy context (A78) */}
      <section className="card">
        <header className="card-h">
          <h3>
            <span className="no">3.2</span>Bối cảnh dị ứng &amp; yếu tố nghi ngờ (A78)
          </h3>
          <button
            type="button"
            className="btn sm"
            disabled={saving === 'allergy'}
            onClick={() => {
              const body: Record<string, unknown> = { record_id: record.recordId };
              if (food.trim()) body.suspected_food = food.trim();
              if (medication.trim()) body.suspected_medication = medication.trim();
              if (insect.trim()) body.suspected_insect = insect.trim();
              if (otherTrigger.trim()) body.other_suspected_trigger = otherTrigger.trim();
              void saveBlock('allergy', 'A78', body, 'Đã lưu bối cảnh dị ứng.');
            }}
          >
            {saving === 'allergy' ? 'Đang lưu…' : 'Lưu'}
          </button>
        </header>
        <div className="grid">
          <div className="fld">
            <label className="lbl" htmlFor="al-food"><span>Thức ăn nghi ngờ</span></label>
            <input id="al-food" type="text" value={food} onChange={e => setFood(e.target.value)} placeholder="VD: Hải sản, đậu phộng…" />
          </div>
          <div className="fld">
            <label className="lbl" htmlFor="al-med"><span>Thuốc nghi ngờ</span></label>
            <input id="al-med" type="text" value={medication} onChange={e => setMedication(e.target.value)} placeholder="VD: NSAIDs, kháng sinh…" />
          </div>
          <div className="fld">
            <label className="lbl" htmlFor="al-ins"><span>Côn trùng nghi ngờ</span></label>
            <input id="al-ins" type="text" value={insect} onChange={e => setInsect(e.target.value)} />
          </div>
          <div className="fld">
            <label className="lbl" htmlFor="al-oth"><span>Yếu tố kích thích khác</span></label>
            <input id="al-oth" type="text" value={otherTrigger} onChange={e => setOtherTrigger(e.target.value)} />
          </div>
        </div>
      </section>

      {/* 3.3 Self History (A83) */}
      <section className="card">
        <header className="card-h">
          <h3>
            <span className="no">3.3</span>Tiền sử bản thân (A83)
          </h3>
          <button
            type="button"
            className="btn sm"
            disabled={saving === 'self'}
            onClick={() => {
              const body: Record<string, unknown> = { record_id: record.recordId };
              if (atopicHistory.trim()) body.atopic_history = atopicHistory.trim();
              if (allergyHistory.trim()) body.allergy_history = allergyHistory.trim();
              if (drugAllergy) body.drug_allergy = drugAllergy === 'true';
              if (foodAllergy) body.food_allergy = foodAllergy === 'true';
              if (anaphylaxisHistory) body.anaphylaxis_history = anaphylaxisHistory === 'true';
              if (otherDisease.trim()) {
                body.other_disease_history = true;
                body.other_disease_history_details = otherDisease.trim();
              }
              void saveBlock('self', 'A83', body, 'Đã lưu tiền sử bản thân.');
            }}
          >
            {saving === 'self' ? 'Đang lưu…' : 'Lưu'}
          </button>
        </header>
        <div className="grid">
          <div className="fld">
            <label className="lbl" htmlFor="sh-atopic"><span>Bệnh lý cơ địa</span></label>
            <input id="sh-atopic" type="text" value={atopicHistory} onChange={e => setAtopicHistory(e.target.value)} placeholder="VD: Viêm mũi dị ứng, hen, viêm da cơ địa" />
          </div>
          <div className="fld">
            <label className="lbl" htmlFor="sh-allergy"><span>Mô tả dị ứng</span></label>
            <input id="sh-allergy" type="text" value={allergyHistory} onChange={e => setAllergyHistory(e.target.value)} placeholder="Tác nhân & biểu hiện…" />
          </div>
          <div className="fld">
            <div className="lbl"><span>Dị ứng thuốc</span></div>
            <YesNoChips value={drugAllergy} onChange={setDrugAllergy} />
          </div>
          <div className="fld">
            <div className="lbl"><span>Dị ứng thức ăn</span></div>
            <YesNoChips value={foodAllergy} onChange={setFoodAllergy} />
          </div>
          <div className="fld">
            <div className="lbl"><span>Tiền sử phản vệ</span></div>
            <YesNoChips value={anaphylaxisHistory} onChange={setAnaphylaxisHistory} />
          </div>
          <div className="fld">
            <label className="lbl" htmlFor="sh-other"><span>Bệnh lý khác</span></label>
            <input id="sh-other" type="text" value={otherDisease} onChange={e => setOtherDisease(e.target.value)} placeholder="Tuyến giáp, tự miễn…" />
          </div>
        </div>
      </section>

      {/* 3.4 Family History (A75) */}
      <section className="card">
        <header className="card-h">
          <h3>
            <span className="no">3.4</span>Tiền sử gia đình (A75)
          </h3>
          <button type="button" className="btn sm" disabled={saving === 'family'} onClick={() => void saveFamilyHistory()}>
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
            <input id="fam-det" type="text" value={familyDetails} onChange={e => setFamilyDetails(e.target.value)} />
          </div>
        )}
      </section>
    </div>
  );
}
