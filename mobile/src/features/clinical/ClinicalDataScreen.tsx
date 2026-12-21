import { useNetworkState } from 'expo-network';
import { useEffect, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { colors, radius, space } from '@/design/tokens';
import { ChoiceGroup } from '@/shared/forms/ChoiceGroup';
import { Field } from '@/shared/forms/Field';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { SourceValue } from '@/shared/ui/SourceValue';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';

import {
  type ActivityAssessmentData,
  type ActivityAssessmentDraft,
  buildExamFindingsBody,
  decodeActivityAssessment,
  decodeLabResult,
  decodeProms,
  type ExamFindingsDraft,
  type LabResultData,
  type LabResultsDraft,
  type PromsData,
  validateActivityAssessmentDraft,
  validateLabResultsDraft,
  validatePromsDraft,
} from './clinical';

const YES_NO = [
  { id: 'true', label: 'Có' },
  { id: 'false', label: 'Không' },
];

type Props = {
  client: ReturnType<typeof createClient>;
  role: 'PATIENT' | 'DOCTOR';
  recordId: number;
  recordType: 'CAP' | 'MAN';
  examId: number;
  onBack: () => void;
};

function emptyLabDraft(lab?: LabResultData | null): LabResultsDraft {
  return {
    wbc: lab?.wbc != null ? String(lab.wbc) : '',
    crp: lab?.crp != null ? String(lab.crp) : '',
    totalIge: lab?.totalIge != null ? String(lab.totalIge) : '',
    lymphocytes: lab?.lymphocytes != null ? String(lab.lymphocytes) : '',
    neutrophils: lab?.neutrophils != null ? String(lab.neutrophils) : '',
    platelets: lab?.platelets != null ? String(lab.platelets) : '',
    acuteTryptase: lab?.acuteTryptase != null ? String(lab.acuteTryptase) : '',
    baselineTryptase: lab?.baselineTryptase != null ? String(lab.baselineTryptase) : '',
    asst: lab?.autologousSerumSkinTestResult ?? '',
    antiTpo: lab?.antiTpo != null ? String(lab.antiTpo) : '',
    tsh: lab?.tsh != null ? String(lab.tsh) : '',
    ft4: lab?.ft4 != null ? String(lab.ft4) : '',
    ft3: lab?.ft3 != null ? String(lab.ft3) : '',
    otherTests: lab?.otherTests ?? '',
    otherLabNotes: lab?.otherLabNotes ?? '',
  };
}

function emptyActivityDraft(act?: ActivityAssessmentData | null): ActivityAssessmentDraft {
  return {
    hasSevenDaysData: act?.hasSevenDaysData == null ? '' : act.hasSevenDaysData ? 'true' : 'false',
    uas7WithoutMed: act?.uas7WithoutMed != null ? String(act.uas7WithoutMed) : '',
    uas7RegularMed: act?.uas7RegularMed != null ? String(act.uas7RegularMed) : '',
    uas7IrregularMed: act?.uas7IrregularMed != null ? String(act.uas7IrregularMed) : '',
    notes: act?.notes ?? '',
  };
}

export function ClinicalDataScreen({ client, role, recordId, recordType, examId, onBack }: Props) {
  const isDoctor = role === 'DOCTOR';
  const isMan = recordType === 'MAN';
  const [lab, setLab] = useState<LabResultData | null>(null);
  const [proms, setProms] = useState<PromsData | null>(null);
  const [activity, setActivity] = useState<ActivityAssessmentData | null>(null);
  const [loading, setLoading] = useState(true);

  const [labDraft, setLabDraft] = useState<LabResultsDraft>(() => emptyLabDraft());
  const [actDraft, setActDraft] = useState<ActivityAssessmentDraft>(() => emptyActivityDraft());
  const [uct, setUct] = useState('');
  const [aect, setAect] = useState('');
  const [dlqi, setDlqi] = useState('');
  const [cuQ2ol, setCuQ2ol] = useState('');

  const [savingLab, setSavingLab] = useState(false);
  const [savingAct, setSavingAct] = useState(false);
  const [savingProms, setSavingProms] = useState(false);
  const [savingFindings, setSavingFindings] = useState(false);
  const [findingsDraft, setFindingsDraft] = useState<ExamFindingsDraft>({
    hasWheals: '',
    skinSymptoms: '',
    respiratorySymptoms: '',
    cardiovascularSymptoms: '',
    gastrointestinalSymptoms: '',
    currentlyHasWheals: '',
    currentlyHasAngioedema: '',
    spontaneousPredominant: '',
    followUpDiagnosis: '',
    whealLocations: '',
  });
  const [findingsError, setFindingsError] = useState('');
  const [labError, setLabError] = useState('');
  const [actError, setActError] = useState('');
  const [promsError, setPromsError] = useState('');
  const [banner, setBanner] = useState('');

  const busy = savingLab || savingAct || savingProms || savingFindings;
  const network = useNetworkState();
  const offline = network.isConnected === false || network.isInternetReachable === false;

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!busy) onBack();
      return true;
    });
    return () => sub.remove();
  }, [busy, onBack]);

  useEffect(() => {
    let live = true;
    const labQ = client.get('A92', { query: { exam_id: String(examId) } }, decodeLabResult(examId));
    const promsQ = isMan ? client.get('CL03', { query: { exam_id: String(examId) } }, decodeProms(examId)) : null;
    const actQ = isMan
      ? client.get('CL01', { query: { exam_id: String(examId) } }, decodeActivityAssessment(examId))
      : null;

    void Promise.allSettled([
      labQ.promise,
      promsQ ? promsQ.promise : Promise.resolve(null),
      actQ ? actQ.promise : Promise.resolve(null),
    ]).then(([labRes, promsRes, actRes]) => {
      if (!live) return;
      if (labRes.status === 'fulfilled') {
        setLab(labRes.value);
        setLabDraft(emptyLabDraft(labRes.value));
      }
      if (promsRes.status === 'fulfilled' && promsRes.value) {
        const p = promsRes.value;
        setProms(p);
        setUct(p.uctScore != null ? String(p.uctScore) : '');
        setAect(p.aectScore != null ? String(p.aectScore) : '');
        setDlqi(p.dlqiScore != null ? String(p.dlqiScore) : '');
        setCuQ2ol(p.cuQ2olScore != null ? String(p.cuQ2olScore) : '');
      }
      if (actRes.status === 'fulfilled' && actRes.value) {
        setActivity(actRes.value);
        setActDraft(emptyActivityDraft(actRes.value));
      }
      setLoading(false);
    });

    return () => {
      live = false;
      labQ.release();
      promsQ?.release();
      actQ?.release();
    };
  }, [client, examId, isMan]);

  async function saveLab() {
    if (!isDoctor || savingLab || offline) return;
    const check = validateLabResultsDraft(recordId, examId, recordType, labDraft);
    if (!check.valid || !check.body) {
      setLabError(check.errors.join(' '));
      return;
    }
    setSavingLab(true);
    setLabError('');
    setBanner('');
    try {
      const saved = await client.write('A93', { body: check.body }, decodeLabResult(examId));
      client.invalidate('A92');
      setLab(saved);
      setLabDraft(emptyLabDraft(saved));
      setBanner('Đã lưu kết quả cận lâm sàng.');
    } catch (err) {
      setLabError(
        err instanceof RequestError && (err.kind === 'network' || err.kind === 'timeout')
          ? 'Lỗi kết nối. Chưa xác nhận lưu cận lâm sàng.'
          : 'Không lưu được kết quả cận lâm sàng.',
      );
    } finally {
      setSavingLab(false);
    }
  }

  async function saveActivity() {
    if (!isDoctor || !isMan || savingAct || offline) return;
    const check = validateActivityAssessmentDraft(examId, actDraft);
    if (!check.valid || !check.body) {
      setActError(check.errors.join(' '));
      return;
    }
    setSavingAct(true);
    setActError('');
    setBanner('');
    try {
      const saved = await client.write('CL02', { body: check.body }, decodeActivityAssessment(examId));
      client.invalidate('CL01');
      setActivity(saved);
      setActDraft(emptyActivityDraft(saved));
      setBanner('Đã lưu bảng mức độ hoạt động bệnh.');
    } catch (err) {
      setActError(
        err instanceof RequestError && (err.kind === 'network' || err.kind === 'timeout')
          ? 'Lỗi kết nối. Chưa xác nhận lưu hoạt động bệnh.'
          : 'Không lưu được bảng hoạt động bệnh.',
      );
    } finally {
      setSavingAct(false);
    }
  }

  async function saveFindings() {
    if (!isDoctor || savingFindings || offline) return;
    const body = buildExamFindingsBody(examId, recordType, findingsDraft);
    if (!body) {
      setFindingsError('Nhập ít nhất một thông tin khám lâm sàng.');
      return;
    }
    setSavingFindings(true);
    setFindingsError('');
    setBanner('');
    try {
      await client.write(isMan ? 'A80' : 'A77', { body }, () => ({}));
      client.invalidate('A65');
      setBanner(`Đã lưu khám lâm sàng thể ${recordType}.`);
    } catch (err) {
      setFindingsError(
        err instanceof RequestError && (err.kind === 'network' || err.kind === 'timeout')
          ? 'Lỗi kết nối. Chưa xác nhận lưu khám lâm sàng.'
          : 'Không lưu được khám lâm sàng.',
      );
    } finally {
      setSavingFindings(false);
    }
  }

  async function saveProms() {
    if (!isDoctor || !isMan || savingProms || offline) return;
    const check = validatePromsDraft(examId, { uct, aect, dlqi, cuQ2ol });
    if (!check.valid || !check.body) {
      setPromsError(check.errors.join(' '));
      return;
    }
    setSavingProms(true);
    setPromsError('');
    setBanner('');
    try {
      const saved = await client.write('CL04', { body: check.body }, decodeProms(examId));
      client.invalidate('CL03');
      setProms(saved);
      setBanner('Đã lưu điểm thang đo PROMs.');
    } catch (err) {
      setPromsError(
        err instanceof RequestError && (err.kind === 'network' || err.kind === 'timeout')
          ? 'Lỗi kết nối. Chưa xác nhận lưu PROMs.'
          : 'Không lưu được điểm thang đo PROMs.',
      );
    } finally {
      setSavingProms(false);
    }
  }

  return (
    <ScreenFrame
      title={`Cận lâm sàng & Thang đo · #${examId}`}
      safeInsets={{ top: 0, bottom: 0 }}
      onBack={busy ? undefined : onBack}
    >
      {!!banner && <StatusPanel state="success" message={banner} />}
      {loading ? (
        <StatusPanel state="loading" skeleton="detail" message="Đang tải dữ liệu cận lâm sàng & thang đo…" />
      ) : (
        <View style={styles.container}>
          {isDoctor && (
            <View style={styles.card}>
              <TextBlock
                role="header"
                variant="action"
                tone="primary"
                text={isMan ? 'Khám lâm sàng (mạn tính)' : 'Khám lâm sàng (cấp tính)'}
              />
              <View style={styles.form}>
                {isMan ? (
                  <>
                    <ChoiceGroup label="Hiện tại có sẩn phù" mode="single" layout="row" items={YES_NO}
                      value={findingsDraft.currentlyHasWheals} disabled={savingFindings}
                      onChange={v => setFindingsDraft(c => ({ ...c, currentlyHasWheals: v as ExamFindingsDraft['currentlyHasWheals'] }))} />
                    <ChoiceGroup label="Hiện tại có phù mạch" mode="single" layout="row" items={YES_NO}
                      value={findingsDraft.currentlyHasAngioedema} disabled={savingFindings}
                      onChange={v => setFindingsDraft(c => ({ ...c, currentlyHasAngioedema: v as ExamFindingsDraft['currentlyHasAngioedema'] }))} />
                    <ChoiceGroup label="Mày đay tự phát chiếm ưu thế" mode="single" layout="row" items={YES_NO}
                      value={findingsDraft.spontaneousPredominant} disabled={savingFindings}
                      onChange={v => setFindingsDraft(c => ({ ...c, spontaneousPredominant: v as ExamFindingsDraft['spontaneousPredominant'] }))} />
                    <Field label="Vị trí sẩn phù" value={findingsDraft.whealLocations} disabled={savingFindings}
                      onChange={v => setFindingsDraft(c => ({ ...c, whealLocations: v }))} />
                    <Field label="Chẩn đoán tái khám" multiline value={findingsDraft.followUpDiagnosis} disabled={savingFindings}
                      onChange={v => setFindingsDraft(c => ({ ...c, followUpDiagnosis: v }))} />
                  </>
                ) : (
                  <>
                    <ChoiceGroup label="Có sẩn phù" mode="single" layout="row" items={YES_NO}
                      value={findingsDraft.hasWheals} disabled={savingFindings}
                      onChange={v => setFindingsDraft(c => ({ ...c, hasWheals: v as ExamFindingsDraft['hasWheals'] }))} />
                    <Field label="Triệu chứng da / niêm mạc" value={findingsDraft.skinSymptoms} disabled={savingFindings}
                      onChange={v => setFindingsDraft(c => ({ ...c, skinSymptoms: v }))} />
                    <Field label="Triệu chứng hô hấp" value={findingsDraft.respiratorySymptoms} disabled={savingFindings}
                      onChange={v => setFindingsDraft(c => ({ ...c, respiratorySymptoms: v }))} />
                    <Field label="Triệu chứng tuần hoàn" value={findingsDraft.cardiovascularSymptoms} disabled={savingFindings}
                      onChange={v => setFindingsDraft(c => ({ ...c, cardiovascularSymptoms: v }))} />
                    <Field label="Triệu chứng tiêu hóa" value={findingsDraft.gastrointestinalSymptoms} disabled={savingFindings}
                      onChange={v => setFindingsDraft(c => ({ ...c, gastrointestinalSymptoms: v }))} />
                  </>
                )}
                {!!findingsError && <TextBlock role="alert" tone="danger" text={findingsError} />}
                <ActionButton
                  icon="save"
                  label={`Lưu khám lâm sàng (${recordType})`}
                  busy={savingFindings}
                  disabled={offline}
                  onPress={() => { void saveFindings(); }}
                />
              </View>
            </View>
          )}
          <View style={styles.card}>
            <TextBlock role="header" variant="action" tone="primary" text="Kết quả cận lâm sàng" />
            {isDoctor ? (
              <View style={styles.form}>
                <View style={styles.twoCol}>
                  <View style={{ flex: 1 }}>
                    <Field label="WBC" keyboardType="decimal-pad" value={labDraft.wbc} disabled={savingLab}
                      onChange={v => setLabDraft(c => ({ ...c, wbc: v }))} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Field label="CRP" keyboardType="decimal-pad" value={labDraft.crp} disabled={savingLab}
                      onChange={v => setLabDraft(c => ({ ...c, crp: v }))} />
                  </View>
                </View>
                <Field label="Total IgE" keyboardType="decimal-pad" value={labDraft.totalIge} disabled={savingLab}
                  onChange={v => setLabDraft(c => ({ ...c, totalIge: v }))} />
                {recordType === 'CAP' ? (
                  <>
                    <View style={styles.twoCol}>
                      <View style={{ flex: 1 }}>
                        <Field label="Lymphocytes" keyboardType="decimal-pad" value={labDraft.lymphocytes} disabled={savingLab}
                          onChange={v => setLabDraft(c => ({ ...c, lymphocytes: v }))} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Field label="Neutrophils" keyboardType="decimal-pad" value={labDraft.neutrophils} disabled={savingLab}
                          onChange={v => setLabDraft(c => ({ ...c, neutrophils: v }))} />
                      </View>
                    </View>
                    <View style={styles.twoCol}>
                      <View style={{ flex: 1 }}>
                        <Field label="Platelets" keyboardType="decimal-pad" value={labDraft.platelets} disabled={savingLab}
                          onChange={v => setLabDraft(c => ({ ...c, platelets: v }))} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Field label="Tryptase cấp" keyboardType="decimal-pad" value={labDraft.acuteTryptase} disabled={savingLab}
                          onChange={v => setLabDraft(c => ({ ...c, acuteTryptase: v }))} />
                      </View>
                    </View>
                    <Field label="Tryptase nền" keyboardType="decimal-pad" value={labDraft.baselineTryptase} disabled={savingLab}
                      onChange={v => setLabDraft(c => ({ ...c, baselineTryptase: v }))} />
                  </>
                ) : (
                  <>
                    <Field label="ASST (huyết thanh tự thân)" value={labDraft.asst} disabled={savingLab}
                      onChange={v => setLabDraft(c => ({ ...c, asst: v }))} />
                    <View style={styles.twoCol}>
                      <View style={{ flex: 1 }}>
                        <Field label="Anti-TPO" keyboardType="decimal-pad" value={labDraft.antiTpo} disabled={savingLab}
                          onChange={v => setLabDraft(c => ({ ...c, antiTpo: v }))} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Field label="TSH" keyboardType="decimal-pad" value={labDraft.tsh} disabled={savingLab}
                          onChange={v => setLabDraft(c => ({ ...c, tsh: v }))} />
                      </View>
                    </View>
                    <View style={styles.twoCol}>
                      <View style={{ flex: 1 }}>
                        <Field label="FT4" keyboardType="decimal-pad" value={labDraft.ft4} disabled={savingLab}
                          onChange={v => setLabDraft(c => ({ ...c, ft4: v }))} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Field label="FT3" keyboardType="decimal-pad" value={labDraft.ft3} disabled={savingLab}
                          onChange={v => setLabDraft(c => ({ ...c, ft3: v }))} />
                      </View>
                    </View>
                  </>
                )}
                <Field label="Xét nghiệm khác" value={labDraft.otherTests} disabled={savingLab}
                  onChange={v => setLabDraft(c => ({ ...c, otherTests: v }))} />
                <Field label="Ghi chú CLS" multiline value={labDraft.otherLabNotes} disabled={savingLab}
                  onChange={v => setLabDraft(c => ({ ...c, otherLabNotes: v }))} />
                {!!labError && <TextBlock role="alert" tone="danger" text={labError} />}
                <ActionButton
                  icon="save"
                  label="Lưu kết quả CLS"
                  busy={savingLab}
                  disabled={offline}
                  onPress={() => { void saveLab(); }}
                />
              </View>
            ) : lab ? (
              <View style={styles.grid}>
                <SourceValue compact label="WBC" value={lab.wbc} />
                <SourceValue compact label="CRP" value={lab.crp} />
                <SourceValue compact label="Total IgE" value={lab.totalIge} />
                <SourceValue compact label="NLR" value={lab.nlr} />
                <SourceValue compact label="PLR" value={lab.plr} />
                <SourceValue compact label="ASST" value={lab.autologousSerumSkinTestResult ?? undefined} />
                <SourceValue compact label="Anti-TPO" value={lab.antiTpo} />
                <SourceValue compact label="TSH" value={lab.tsh} />
                {!!lab.otherTests && <SourceValue label="Xét nghiệm khác" value={lab.otherTests} />}
                {!!lab.otherLabNotes && <SourceValue label="Ghi chú CLS" value={lab.otherLabNotes} />}
              </View>
            ) : (
              <StatusPanel state="empty" message="Chưa có kết quả cận lâm sàng cho phiên khám này." />
            )}
          </View>

          {isMan && (
            <>
              <View style={styles.card}>
                <TextBlock
                  role="header"
                  variant="action"
                  tone="primary"
                  text={isDoctor ? 'Mức độ hoạt động bệnh (UAS7 tuần)' : 'Mức độ hoạt động bệnh trong tuần'}
                />
                {isDoctor ? (
                  <View style={styles.form}>
                    <ChoiceGroup
                      label="Có đủ dữ liệu 7 ngày"
                      mode="single"
                      layout="row"
                      items={YES_NO}
                      value={actDraft.hasSevenDaysData}
                      disabled={savingAct}
                      onChange={v => setActDraft(c => ({ ...c, hasSevenDaysData: v as ActivityAssessmentDraft['hasSevenDaysData'] }))}
                    />
                    <View style={styles.twoCol}>
                      <View style={{ flex: 1 }}>
                        <Field label="UAS7 không thuốc (0–42)" keyboardType="number-pad" value={actDraft.uas7WithoutMed}
                          disabled={savingAct} onChange={v => setActDraft(c => ({ ...c, uas7WithoutMed: v }))} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Field label="UAS7 dùng đều (0–42)" keyboardType="number-pad" value={actDraft.uas7RegularMed}
                          disabled={savingAct} onChange={v => setActDraft(c => ({ ...c, uas7RegularMed: v }))} />
                      </View>
                    </View>
                    <Field label="UAS7 không đều (0–42)" keyboardType="number-pad" value={actDraft.uas7IrregularMed}
                      disabled={savingAct} onChange={v => setActDraft(c => ({ ...c, uas7IrregularMed: v }))} />
                    <Field label="Ghi chú hoạt động bệnh" multiline value={actDraft.notes}
                      disabled={savingAct} onChange={v => setActDraft(c => ({ ...c, notes: v }))} />
                    {!!actError && <TextBlock role="alert" tone="danger" text={actError} />}
                    <ActionButton
                      icon="save"
                      label="Lưu hoạt động bệnh"
                      busy={savingAct}
                      disabled={offline}
                      onPress={() => { void saveActivity(); }}
                    />
                  </View>
                ) : activity ? (
                  <View style={styles.grid}>
                    <SourceValue compact label="Đủ 7 ngày" value={activity.hasSevenDaysData ?? undefined} />
                    <SourceValue compact label="Điểm 7 ngày (không thuốc)" value={activity.uas7WithoutMed} />
                    <SourceValue compact label="Điểm 7 ngày (dùng thuốc đều)" value={activity.uas7RegularMed} />
                    <SourceValue compact label="Điểm 7 ngày (dùng không đều)" value={activity.uas7IrregularMed} />
                    {!!activity.notes && <SourceValue label="Ghi chú" value={activity.notes} />}
                  </View>
                ) : (
                  <StatusPanel state="empty" message="Chưa có bản tổng hợp mức độ hoạt động bệnh." />
                )}
              </View>

              <View style={styles.card}>
                <TextBlock
                  role="header"
                  variant="action"
                  tone="primary"
                  text={isDoctor ? 'Điểm thang đo PROMs' : 'Đánh giá mức độ kiểm soát & chất lượng sống'}
                />
                {isDoctor ? (
                  <View style={styles.form}>
                    <View style={styles.twoCol}>
                      <View style={{ flex: 1 }}>
                        <Field label="UCT (0–16)" keyboardType="number-pad" value={uct} disabled={savingProms} onChange={setUct} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Field label="AECT (0–16)" keyboardType="number-pad" value={aect} disabled={savingProms} onChange={setAect} />
                      </View>
                    </View>
                    <View style={styles.twoCol}>
                      <View style={{ flex: 1 }}>
                        <Field label="DLQI (0–30)" keyboardType="number-pad" value={dlqi} disabled={savingProms} onChange={setDlqi} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Field label="CU-Q2oL (0–100)" keyboardType="decimal-pad" value={cuQ2ol} disabled={savingProms} onChange={setCuQ2ol} />
                      </View>
                    </View>
                    {!!promsError && <TextBlock role="alert" tone="danger" text={promsError} />}
                    <ActionButton
                      icon="save"
                      label="Lưu điểm PROMs"
                      busy={savingProms}
                      disabled={offline}
                      onPress={() => { void saveProms(); }}
                    />
                  </View>
                ) : proms ? (
                  <View style={styles.grid}>
                    <SourceValue compact label="Kiểm soát mày đay" value={proms.uctScore} />
                    <SourceValue compact label="Kiểm soát sưng phù" value={proms.aectScore} />
                    <SourceValue compact label="Ảnh hưởng cuộc sống (da liễu)" value={proms.dlqiScore} />
                    <SourceValue compact label="Chất lượng cuộc sống" value={proms.cuQ2olScore} />
                  </View>
                ) : (
                  <StatusPanel state="empty" message="Chưa có đánh giá chất lượng sống cho lần khám này." />
                )}
              </View>
            </>
          )}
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
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.gap,
  },
  form: { gap: space.padding },
  twoCol: { flexDirection: 'row', gap: space.gap },
});
