import { useNetworkState } from 'expo-network';
import { useCallback, useEffect, useState } from 'react';
import { BackHandler, Image, StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { colors, radius, space } from '@/design/tokens';
import {
  type AnswerImageItem,
  decodeAnswerImageList,
  decodeStoredAnswers,
  type StoredFormAnswer,
} from '@/features/intake/intake';
import { ChoiceGroup } from '@/shared/forms/ChoiceGroup';
import { Field } from '@/shared/forms/Field';
import { ActionButton } from '@/shared/ui/ActionButton';
import { IconButton } from '@/shared/ui/IconButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { withMinDelay } from '@/shared/utils/reloadDelay';

import {
  boolChoice,
  buildAcuteDiagnosisBody,
  buildAllergyContextBody,
  buildChronicDiagnosisBody,
  buildInfectionStatusBody,
  buildPreviousEpisodesBody,
  buildSelfHistoryBody,
  decodeMedicalRecordDetail,
  type MedicalRecordDetail,
  strVal,
} from './recordContext';

const YES_NO = [
  { id: 'true', label: 'Có' },
  { id: 'false', label: 'Không' },
];

type Props = {
  client: ReturnType<typeof createClient>;
  recordId: number;
  recordType: 'CAP' | 'MAN';
  onBack: () => void;
  onDiagnosisUpdated?: () => void;
};

export function RecordContextScreen({ client, recordId, recordType, onBack, onDiagnosisUpdated }: Props) {
  const isCap = recordType === 'CAP';
  const [detail, setDetail] = useState<MedicalRecordDetail | null>(null);
  const [answers, setAnswers] = useState<StoredFormAnswer[]>([]);
  const [answerImages, setAnswerImages] = useState<Record<number, AnswerImageItem[]>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [banner, setBanner] = useState('');
  const [savingBlock, setSavingBlock] = useState<string | null>(null);
  const [blockError, setBlockError] = useState('');
  const [tick, setTick] = useState(0);

  // Allergy context (A78)
  const [food, setFood] = useState('');
  const [medication, setMedication] = useState('');
  const [insect, setInsect] = useState('');
  const [otherTrigger, setOtherTrigger] = useState('');

  // Infection status CAP (A81)
  const [cough, setCough] = useState<'' | 'true' | 'false'>('');
  const [soreThroat, setSoreThroat] = useState<'' | 'true' | 'false'>('');
  const [otherInfection, setOtherInfection] = useState('');

  // Previous episodes MAN (A82)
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

  // Acute diagnosis (A76)
  const [hospitalized, setHospitalized] = useState<'' | 'true' | 'false'>('');
  const [diagCommon, setDiagCommon] = useState<'' | 'true' | 'false'>('');
  const [diagSevere, setDiagSevere] = useState<'' | 'true' | 'false'>('');
  const [diagAnaph, setDiagAnaph] = useState<'' | 'true' | 'false'>('');
  const [triggerGroup, setTriggerGroup] = useState('');
  const [triggerName, setTriggerName] = useState('');

  // Chronic diagnosis (A79)
  const [primaryDiag, setPrimaryDiag] = useState('');
  const [csuSubtype, setCsuSubtype] = useState('');
  const [dermographism, setDermographism] = useState<'' | 'true' | 'false'>('');
  const [cholinergic, setCholinergic] = useState<'' | 'true' | 'false'>('');
  const [cold, setCold] = useState<'' | 'true' | 'false'>('');
  const [otherInducible, setOtherInducible] = useState('');

  const network = useNetworkState();
  const offline = network.isConnected === false || network.isInternetReachable === false;

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!savingBlock) onBack();
      return true;
    });
    return () => sub.remove();
  }, [savingBlock, onBack]);

  const hydrate = useCallback((d: MedicalRecordDetail) => {
    setFood(strVal(d.allergyContext, 'suspected_food'));
    setMedication(strVal(d.allergyContext, 'suspected_medication'));
    setInsect(strVal(d.allergyContext, 'suspected_insect'));
    setOtherTrigger(strVal(d.allergyContext, 'other_suspected_trigger'));

    setCough(boolChoice(d.infectionStatus, 'cough'));
    setSoreThroat(boolChoice(d.infectionStatus, 'sore_throat'));
    setOtherInfection(strVal(d.infectionStatus, 'other_infection_details'));

    setHadSimilar(boolChoice(d.previousEpisodes, 'had_similar_previous_episodes'));
    setEpisodeCount(strVal(d.previousEpisodes, 'previous_episode_count'));
    setEpisodeCourse(strVal(d.previousEpisodes, 'episode_course'));

    setAtopicHistory(strVal(d.selfHistory, 'atopic_history'));
    setAllergyHistory(strVal(d.selfHistory, 'allergy_history'));
    setDrugAllergy(boolChoice(d.selfHistory, 'drug_allergy'));
    setFoodAllergy(boolChoice(d.selfHistory, 'food_allergy'));
    setAnaphylaxisHistory(boolChoice(d.selfHistory, 'anaphylaxis_history'));
    setOtherDisease(strVal(d.selfHistory, 'other_disease_history_details'));

    setHospitalized(boolChoice(d.diagnosis, 'hospitalized'));
    setDiagCommon(boolChoice(d.diagnosis, 'diagnosed_common_acute_urticaria'));
    setDiagSevere(boolChoice(d.diagnosis, 'diagnosed_severe_acute_urticaria'));
    setDiagAnaph(boolChoice(d.diagnosis, 'diagnosed_anaphylaxis'));
    setTriggerGroup(strVal(d.diagnosis, 'suspected_trigger_group'));
    setTriggerName(strVal(d.diagnosis, 'suspected_trigger_name'));

    setPrimaryDiag(strVal(d.diagnosis, 'primary_diagnosis'));
    setCsuSubtype(strVal(d.diagnosis, 'csu_subtype'));
    setDermographism(boolChoice(d.diagnosis, 'dermographism'));
    setCholinergic(boolChoice(d.diagnosis, 'cholinergic_urticaria'));
    setCold(boolChoice(d.diagnosis, 'cold_urticaria'));
    setOtherInducible(strVal(d.diagnosis, 'other_inducible_urticaria_details'));
  }, []);

  useEffect(() => {
    let live = true;
    const recQ = client.get('A69', { path: { id: String(recordId) } }, decodeMedicalRecordDetail);
    const ansQ = client.get('FB03', { path: { id: String(recordId) } }, decodeStoredAnswers);

    const task = Promise.allSettled([recQ.promise, ansQ.promise]);
    void (tick > 0 ? withMinDelay(task) : task).then(([recRes, ansRes]) => {
      if (!live) return;
      if (recRes.status === 'fulfilled') {
        setDetail(recRes.value);
        hydrate(recRes.value);
        setError('');
      } else {
        setError('Không tải được chi tiết bệnh án.');
      }
      if (ansRes.status === 'fulfilled') {
        setAnswers(ansRes.value);
        for (const item of ansRes.value) {
          const imgQ = client.get('AI02', { path: { answer_id: String(item.id) } }, decodeAnswerImageList);
          void imgQ.promise
            .then(imgs => {
              if (live && imgs.length > 0) {
                setAnswerImages(cur => ({ ...cur, [item.id]: imgs }));
              }
            })
            .catch(() => { })
            .finally(() => imgQ.release());
        }
      }
      setLoading(false);
    });

    return () => {
      live = false;
      recQ.release();
      ansQ.release();
    };
  }, [client, recordId, tick, hydrate]);

  async function saveSection(
    key: string,
    op: 'A76' | 'A78' | 'A79' | 'A81' | 'A82' | 'A83',
    body: Record<string, unknown> | null,
    successMsg: string,
    isDiagnosis = false,
  ) {
    if (savingBlock || offline) return;
    if (!body) {
      setBlockError('Nhập ít nhất một trường trước khi lưu.');
      return;
    }
    setSavingBlock(key);
    setBlockError('');
    setBanner('');
    try {
      await client.write(op, { body }, () => ({}));
      client.invalidate('A69');
      if (isDiagnosis) {
        client.invalidate('A71');
        onDiagnosisUpdated?.();
      }
      setBanner(successMsg);
      setTick(n => n + 1);
    } catch (err) {
      setBlockError(
        err instanceof RequestError && (err.kind === 'network' || err.kind === 'timeout')
          ? 'Lỗi kết nối. Chưa xác nhận lưu thay đổi.'
          : 'Không thể lưu khối dữ liệu này.',
      );
    } finally {
      setSavingBlock(null);
    }
  }

  return (
    <ScreenFrame
      title={`Chi tiết & Chẩn đoán · #${recordId}`}
      safeInsets={{ top: 0, bottom: 0 }}
      onBack={savingBlock ? undefined : onBack}
      headerRight={
        <IconButton
          icon="refresh"
          label="Tải lại"
          variant="tinted"
          onPress={() => {
            client.invalidate('A69');
            client.invalidate('FB03');
            setLoading(true);
            setTick(n => n + 1);
          }}
        />
      }
    >
      {!!banner && <StatusPanel state="success" message={banner} />}
      {!!blockError && <TextBlock role="alert" tone="danger" text={blockError} />}

      {loading ? (
        <StatusPanel state="loading" skeleton="detail" message="Đang tải chi tiết bệnh án và bản tự khai…" />
      ) : error ? (
        <StatusPanel state="error" message={error} retry={() => { setLoading(true); setTick(n => n + 1); }} />
      ) : (
        <View style={styles.container}>
          {/* Patient Self-Report Answers (FB03 + AI02) */}
          <View style={styles.card}>
            <TextBlock
              role="header"
              variant="action"
              tone="primary"
              text={`Bản tự khai bệnh nhân${detail?.templateId ? ` (${detail.templateId})` : ''}`}
            />
            {answers.length === 0 ? (
              <StatusPanel state="empty" message="Hồ sơ chưa có câu trả lời tự khai theo mẫu phiếu." />
            ) : (
              answers.map(ans => {
                const imgs = answerImages[ans.id] ?? [];
                const display =
                  ans.answerText ??
                  (Array.isArray(ans.answerValue) ? ans.answerValue.join(', ') : ans.questionOptionId ? `Lựa chọn #${ans.questionOptionId}` : '—');
                return (
                  <View key={ans.id} style={styles.ansRow}>
                    <TextBlock variant="caption" tone="primary" text={ans.questionId} />
                    <TextBlock text={display} />
                    {imgs.length > 0 && (
                      <View style={styles.imgRow}>
                        {imgs.map(img => (
                          <Image key={img.id} source={{ uri: img.fileUrl, cache: 'reload' }} style={styles.imgThumb} resizeMode="cover" />
                        ))}
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </View>

          {/* Diagnosis (A76 CAP / A79 MAN) */}
          <View style={styles.card}>
            <TextBlock
              role="header"
              variant="action"
              tone="primary"
              text={isCap ? 'Chẩn đoán xác định (cấp tính)' : 'Chẩn đoán xác định (mạn tính)'}
            />
            {isCap ? (
              <>
                <ChoiceGroup label="Cần nhập viện" mode="single" layout="row" items={YES_NO} value={hospitalized}
                  disabled={!!savingBlock} onChange={v => setHospitalized(v as '' | 'true' | 'false')} />
                <ChoiceGroup label="Mày đay cấp thông thường" mode="single" layout="row" items={YES_NO} value={diagCommon}
                  disabled={!!savingBlock} onChange={v => setDiagCommon(v as '' | 'true' | 'false')} />
                <ChoiceGroup label="Mày đay cấp mức độ nặng" mode="single" layout="row" items={YES_NO} value={diagSevere}
                  disabled={!!savingBlock} onChange={v => setDiagSevere(v as '' | 'true' | 'false')} />
                <ChoiceGroup label="Phản vệ" mode="single" layout="row" items={YES_NO} value={diagAnaph}
                  disabled={!!savingBlock} onChange={v => setDiagAnaph(v as '' | 'true' | 'false')} />
                <Field label="Nhóm dị nguyên nghi ngờ" value={triggerGroup} disabled={!!savingBlock} onChange={setTriggerGroup} />
                <Field label="Tên dị nguyên nghi ngờ" value={triggerName} disabled={!!savingBlock} onChange={setTriggerName} />
                <ActionButton
                  icon="save"
                  label="Lưu chẩn đoán CAP"
                  busy={savingBlock === 'diag'}
                  disabled={offline || !!savingBlock}
                  onPress={() => {
                    void saveSection(
                      'diag',
                      'A76',
                      buildAcuteDiagnosisBody(recordId, {
                        hospitalized,
                        diagnosedCommon: diagCommon,
                        diagnosedSevere: diagSevere,
                        diagnosedAnaphylaxis: diagAnaph,
                        suspectedTriggerGroup: triggerGroup,
                        suspectedTriggerName: triggerName,
                      }),
                      'Đã lưu chẩn đoán xác định CAP.',
                      true,
                    );
                  }}
                />
              </>
            ) : (
              <>
                <Field label="Chẩn đoán chính" value={primaryDiag} disabled={!!savingBlock} onChange={setPrimaryDiag} />
                <Field label="Phân thể CSU" value={csuSubtype} disabled={!!savingBlock} onChange={setCsuSubtype} />
                <ChoiceGroup label="Mày đay da vẽ nổi (Dermographism)" mode="single" layout="row" items={YES_NO} value={dermographism}
                  disabled={!!savingBlock} onChange={v => setDermographism(v as '' | 'true' | 'false')} />
                <ChoiceGroup label="Mày đay cholinergic" mode="single" layout="row" items={YES_NO} value={cholinergic}
                  disabled={!!savingBlock} onChange={v => setCholinergic(v as '' | 'true' | 'false')} />
                <ChoiceGroup label="Mày đay do lạnh" mode="single" layout="row" items={YES_NO} value={cold}
                  disabled={!!savingBlock} onChange={v => setCold(v as '' | 'true' | 'false')} />
                <Field label="Mày đay cảm ứng khác" value={otherInducible} disabled={!!savingBlock} onChange={setOtherInducible} />
                <ActionButton
                  icon="save"
                  label="Lưu chẩn đoán MAN"
                  busy={savingBlock === 'diag'}
                  disabled={offline || !!savingBlock}
                  onPress={() => {
                    void saveSection(
                      'diag',
                      'A79',
                      buildChronicDiagnosisBody(recordId, {
                        primaryDiagnosis: primaryDiag,
                        csuSubtype,
                        dermographism,
                        cholinergic,
                        cold,
                        otherInducibleDetails: otherInducible,
                      }),
                      'Đã lưu chẩn đoán xác định MAN.',
                      true,
                    );
                  }}
                />
              </>
            )}
          </View>

          {/* Allergy Context (A78) */}
          <View style={styles.card}>
            <TextBlock role="header" variant="action" tone="primary" text="Bối cảnh dị nguyên" />
            <Field label="Thức ăn nghi ngờ" value={food} disabled={!!savingBlock} onChange={setFood} />
            <Field label="Thuốc nghi ngờ" value={medication} disabled={!!savingBlock} onChange={setMedication} />
            <Field label="Côn trùng nghi ngờ" value={insect} disabled={!!savingBlock} onChange={setInsect} />
            <Field label="Yếu tố nghi ngờ khác" value={otherTrigger} disabled={!!savingBlock} onChange={setOtherTrigger} />
            <ActionButton
              icon="save"
              label="Lưu bối cảnh dị nguyên"
              busy={savingBlock === 'allergy'}
              disabled={offline || !!savingBlock}
              onPress={() => {
                void saveSection(
                  'allergy',
                  'A78',
                  buildAllergyContextBody(recordId, { food, medication, insect, other: otherTrigger }),
                  'Đã lưu bối cảnh dị nguyên.',
                );
              }}
            />
          </View>

          {/* Infection Status (CAP A81) or Previous Episodes (MAN A82) */}
          {isCap ? (
            <View style={styles.card}>
              <TextBlock role="header" variant="action" tone="primary" text="Tình trạng nhiễm trùng" />
              <ChoiceGroup label="Ho" mode="single" layout="row" items={YES_NO} value={cough}
                disabled={!!savingBlock} onChange={v => setCough(v as '' | 'true' | 'false')} />
              <ChoiceGroup label="Đau họng" mode="single" layout="row" items={YES_NO} value={soreThroat}
                disabled={!!savingBlock} onChange={v => setSoreThroat(v as '' | 'true' | 'false')} />
              <Field label="Nhiễm trùng khác" multiline value={otherInfection} disabled={!!savingBlock} onChange={setOtherInfection} />
              <ActionButton
                icon="save"
                label="Lưu tình trạng nhiễm trùng"
                busy={savingBlock === 'infection'}
                disabled={offline || !!savingBlock}
                onPress={() => {
                  void saveSection(
                    'infection',
                    'A81',
                    buildInfectionStatusBody(recordId, { cough, soreThroat, otherDetails: otherInfection }),
                    'Đã lưu tình trạng nhiễm trùng.',
                  );
                }}
              />
            </View>
          ) : (
            <View style={styles.card}>
              <TextBlock role="header" variant="action" tone="primary" text="Các đợt bệnh cũ" />
              <ChoiceGroup label="Đã từng có đợt tương tự" mode="single" layout="row" items={YES_NO} value={hadSimilar}
                disabled={!!savingBlock} onChange={v => setHadSimilar(v as '' | 'true' | 'false')} />
              <Field label="Số đợt trước đây" keyboardType="number-pad" value={episodeCount} disabled={!!savingBlock} onChange={setEpisodeCount} />
              <Field label="Diễn biến các đợt trước" multiline value={episodeCourse} disabled={!!savingBlock} onChange={setEpisodeCourse} />
              <ActionButton
                icon="save"
                label="Lưu thông tin đợt cũ"
                busy={savingBlock === 'prev'}
                disabled={offline || !!savingBlock}
                onPress={() => {
                  const res = buildPreviousEpisodesBody(recordId, { hadSimilar, episodeCount, episodeCourse });
                  if ('error' in res) {
                    setBlockError(res.error ?? 'Kiểm tra lại thông tin đợt cũ.');
                    return;
                  }
                  void saveSection('prev', 'A82', res.body, 'Đã lưu thông tin đợt bệnh cũ.');
                }}
              />
            </View>
          )}

          {/* Self History (A83) */}
          <View style={styles.card}>
            <TextBlock role="header" variant="action" tone="primary" text="Tiền sử bản thân" />
            <Field label="Tiền sử cơ địa dị ứng" value={atopicHistory} disabled={!!savingBlock} onChange={setAtopicHistory} />
            <Field label="Tiền sử dị ứng chung" value={allergyHistory} disabled={!!savingBlock} onChange={setAllergyHistory} />
            <ChoiceGroup label="Dị ứng thuốc" mode="single" layout="row" items={YES_NO} value={drugAllergy}
              disabled={!!savingBlock} onChange={v => setDrugAllergy(v as '' | 'true' | 'false')} />
            <ChoiceGroup label="Dị ứng thức ăn" mode="single" layout="row" items={YES_NO} value={foodAllergy}
              disabled={!!savingBlock} onChange={v => setFoodAllergy(v as '' | 'true' | 'false')} />
            <ChoiceGroup label="Tiền sử phản vệ" mode="single" layout="row" items={YES_NO} value={anaphylaxisHistory}
              disabled={!!savingBlock} onChange={v => setAnaphylaxisHistory(v as '' | 'true' | 'false')} />
            <Field label="Bệnh nền / tiền sử khác" multiline value={otherDisease} disabled={!!savingBlock} onChange={setOtherDisease} />
            <ActionButton
              icon="save"
              label="Lưu tiền sử bản thân"
              busy={savingBlock === 'self'}
              disabled={offline || !!savingBlock}
              onPress={() => {
                void saveSection(
                  'self',
                  'A83',
                  buildSelfHistoryBody(recordId, {
                    atopicHistory,
                    allergyHistory,
                    drugAllergy,
                    foodAllergy,
                    anaphylaxisHistory,
                    otherDiseaseDetails: otherDisease,
                  }),
                  'Đã lưu tiền sử bản thân.',
                );
              }}
            />
          </View>
        </View>
      )}
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.padding },
  card: {
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: space.padding,
  },
  ansRow: {
    gap: space.gap,
    paddingBottom: space.gap,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  imgRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.gap },
  imgThumb: { width: 72, height: 72, borderRadius: radius.control, backgroundColor: colors.selected },
});
