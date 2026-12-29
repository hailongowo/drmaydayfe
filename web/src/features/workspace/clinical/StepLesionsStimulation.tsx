import { useEffect, useState } from 'react';

import { describeError } from '@/core/http/decode';
import { useSession } from '@/core/session/SessionContext';
import {
  decodeLesionDetail,
  decodeLesionDetailList,
  decodeStimulationSession,
  decodeTestTypes,
  decodeWhealCharacteristics,
  type ExamDetail,
  type LesionDetailItem,
  type StimulationSession,
  type TestTypeItem,
  type WhealCharacteristic,
} from '@/features/records/types';
import { ConfirmDialog } from '@/features/shared/ConfirmDialog';
import { DateTimeInputVn } from '@/features/shared/DateInputVn';
import { Icon } from '@/features/shared/Icon';
import { useToast } from '@/features/shared/ToastContext';
import { formatClinicalLabelVn, formatNumberVn, toDatetimeLocal } from '@/shared/dates';

type Props = {
  mode: 'lesions' | 'stimulation';
  recordId: number;
  recordType: 'CAP' | 'MAN';
  examId: number | null;
  examDetail: ExamDetail | null;
  isClosed?: boolean;
  isResponsibleDoctor: boolean;
  onFindingsSaved?: () => void;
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

function mergeFindings(
  existing: Record<string, unknown> | null | undefined,
  patch: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (existing) {
    for (const [k, v] of Object.entries(existing)) {
      if (k !== 'exam_id' && k !== 'record_type' && v !== undefined && v !== null) {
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

function optNum(raw: string): number | undefined {
  if (!raw.trim()) return undefined;
  const n = Number(raw.trim());
  return Number.isFinite(n) ? n : undefined;
}

export function StepLesionsStimulation({
  mode,
  recordId,
  recordType,
  examId,
  examDetail,
  isClosed = false,
  isResponsibleDoctor,
  onFindingsSaved,
}: Props) {
  const { client } = useSession();
  const { pushToast } = useToast();
  const isMan = recordType === 'MAN';
  const canEditStim = isResponsibleDoctor && !isClosed;

  // Exam findings (A77 CAP / A80 MAN)
  const [hasWheals, setHasWheals] = useState<'' | 'true' | 'false'>('');
  const [hasWhealPhotos, setHasWhealPhotos] = useState<'' | 'true' | 'false'>('');
  const [hasAngio, setHasAngio] = useState<'' | 'true' | 'false'>('');
  const [angioDuringEp, setAngioDuringEp] = useState<'' | 'true' | 'false'>('');
  const [angioLastWeek, setAngioLastWeek] = useState<'' | 'true' | 'false'>('');
  const [spontaneousPredom, setSpontaneousPredom] = useState<'' | 'true' | 'false'>('');
  const [spontWeeks, setSpontWeeks] = useState('');
  const [induciblePredom, setInduciblePredom] = useState<'' | 'true' | 'false'>('');
  const [inducWeeks, setInducWeeks] = useState('');
  const [followUpDiag, setFollowUpDiag] = useState('');
  const [whealLocations, setWhealLocations] = useState('');
  const [whealExacerbating, setWhealExacerbating] = useState('');
  const [whealContext, setWhealContext] = useState('');
  const [eyelidSwelling, setEyelidSwelling] = useState(false);
  const [lipSwelling, setLipSwelling] = useState(false);
  const [tongueSwelling, setTongueSwelling] = useState(false);
  const [laryngealSwelling, setLaryngealSwelling] = useState(false);
  const [genitalSwelling, setGenitalSwelling] = useState(false);
  const [handSwelling, setHandSwelling] = useState(false);
  const [footSwelling, setFootSwelling] = useState(false);
  const [otherFacialSwelling, setOtherFacialSwelling] = useState(false);
  const [otherSwellingSite, setOtherSwellingSite] = useState(false);
  const [otherSwellingDetails, setOtherSwellingDetails] = useState('');
  const [angioDurNoMed, setAngioDurNoMed] = useState('');
  const [angioDurWithMed, setAngioDurWithMed] = useState('');
  const [angioEpCount, setAngioEpCount] = useState('');
  const [angioSide, setAngioSide] = useState('');
  const [aas7Score, setAas7Score] = useState('');
  const [otherOrgAbn, setOtherOrgAbn] = useState<'' | 'true' | 'false'>('');
  const [otherOrgDet, setOtherOrgDet] = useState('');

  // CAP findings
  const [skinSymp, setSkinSymp] = useState('');
  const [respSymp, setRespSymp] = useState('');
  const [respVsUsual, setRespVsUsual] = useState('');
  const [cardioSymp, setCardioSymp] = useState('');
  const [cardioVsUsual, setCardioVsUsual] = useState('');
  const [giSymp, setGiSymp] = useState('');
  const [giVsUsual, setGiVsUsual] = useState('');
  const [vomitCount, setVomitCount] = useState('');
  const [savingFindings, setSavingFindings] = useState(false);

  // Lesions (A133, A67, A58, A74, A63)
  const [catalog, setCatalog] = useState<WhealCharacteristic[]>([]);
  const [lesions, setLesions] = useState<LesionDetailItem[]>([]);
  const [editingLesionId, setEditingLesionId] = useState<number | null>(null);
  const [lLoc, setLLoc] = useState('');
  const [lSpecialLoc, setLSpecialLoc] = useState('');
  const [lType, setLType] = useState('');
  const [lOtherType, setLOtherType] = useState('');
  const [lMaxSize, setLMaxSize] = useState('');
  const [lMinSize, setLMinSize] = useState('');
  const [lUnifSize, setLUnifSize] = useState('');
  const [lSizeType, setLSizeType] = useState('');
  const [lAvgDur, setLAvgDur] = useState('');
  const [lProg, setLProg] = useState('');
  const [lCount, setLCount] = useState('');
  const [lAngio, setLAngio] = useState<'' | 'true' | 'false'>('');
  const [lCharId, setLCharId] = useState('');
  const [lSize, setLSize] = useState('');
  const [lDur, setLDur] = useState('');
  const [lQty, setLQty] = useState('');
  const [lMedStatus, setLMedStatus] = useState('');
  const [lMeasuredAt, setLMeasuredAt] = useState('');
  const [savingLesion, setSavingLesion] = useState(false);
  const [pendingDeleteLesionId, setPendingDeleteLesionId] = useState<number | null>(null);
  const [deletingLesion, setDeletingLesion] = useState(false);

  // Stimulation (A119, A124, A125, A121, A122, A123)
  const [testTypes, setTestTypes] = useState<TestTypeItem[]>([]);
  const [session, setSession] = useState<StimulationSession | null>(null);
  const [antiDisc, setAntiDisc] = useState<'' | 'true' | 'false'>('');
  const [antiDays, setAntiDays] = useState('');
  const [cortDisc, setCortDisc] = useState<'' | 'true' | 'false'>('');
  const [cortDays, setCortDays] = useState('');
  const [savingSession, setSavingSession] = useState(false);

  // Result form (A121 create / A123 edit)
  const [editingResultId, setEditingResultId] = useState<number | null>(null);
  const [resTestTypeId, setResTestTypeId] = useState('');
  const [resOutcome, setResOutcome] = useState('');
  const [resNumThresh, setResNumThresh] = useState('');
  const [resTextThresh, setResTextThresh] = useState('');
  const [resUnit, setResUnit] = useState('');
  const [resItch, setResItch] = useState('');
  const [resPain, setResPain] = useState('');
  const [resBurn, setResBurn] = useState('');
  const [resOtherTrigger, setResOtherTrigger] = useState('');
  const [savingResult, setSavingResult] = useState(false);
  const [pendingDeleteResultId, setPendingDeleteResultId] = useState<number | null>(null);
  const [deletingResult, setDeletingResult] = useState(false);

  const [error, setError] = useState('');

  // Hydrate exam findings from examDetail.clinicalFindings whenever examDetail changes
  useEffect(() => {
    const f = examDetail?.clinicalFindings;
    if (isMan) {
      setHasWheals(boolVal(f, 'currently_has_wheals'));
      setHasAngio(boolVal(f, 'currently_has_angioedema'));
      setAngioDuringEp(boolVal(f, 'angioedema_during_episode'));
      setAngioLastWeek(boolVal(f, 'angioedema_within_last_week'));
      setSpontaneousPredom(boolVal(f, 'spontaneous_urticaria_predominant'));
      setSpontWeeks(strVal(f, 'spontaneous_urticaria_duration_weeks'));
      setInduciblePredom(boolVal(f, 'inducible_urticaria_predominant'));
      setInducWeeks(strVal(f, 'inducible_urticaria_duration_weeks'));
      setFollowUpDiag(strVal(f, 'follow_up_diagnosis'));
      setWhealLocations(strVal(f, 'wheal_locations'));
      setWhealExacerbating(strVal(f, 'wheal_exacerbating_factors'));
      setWhealContext(strVal(f, 'wheal_occurrence_context'));
      setEyelidSwelling(f?.eyelid_swelling === true);
      setLipSwelling(f?.lip_swelling === true);
      setTongueSwelling(f?.tongue_swelling === true);
      setLaryngealSwelling(f?.laryngeal_swelling === true);
      setGenitalSwelling(f?.genital_swelling === true);
      setHandSwelling(f?.hand_swelling === true);
      setFootSwelling(f?.foot_swelling === true);
      setOtherFacialSwelling(f?.other_facial_swelling === true);
      setOtherSwellingSite(f?.swelling_at_other_sites === true);
      setOtherSwellingDetails(strVal(f, 'other_swelling_site_details'));
      setAngioDurNoMed(strVal(f, 'angioedema_duration_without_medication'));
      setAngioDurWithMed(strVal(f, 'angioedema_duration_with_medication'));
      setAngioEpCount(strVal(f, 'angioedema_episode_count'));
      setAngioSide(strVal(f, 'angioedema_side'));
      setAas7Score(strVal(f, 'aas7_score'));
      setOtherOrgAbn(boolVal(f, 'other_organ_abnormalities'));
      setOtherOrgDet(strVal(f, 'other_organ_abnormality_details'));
    } else {
      setHasWheals(boolVal(f, 'has_wheals'));
      setHasWhealPhotos(boolVal(f, 'has_wheal_photos'));
      setSkinSymp(strVal(f, 'skin_symptoms'));
      setRespSymp(strVal(f, 'respiratory_symptoms'));
      setRespVsUsual(strVal(f, 'respiratory_symptoms_vs_usual'));
      setCardioSymp(strVal(f, 'cardiovascular_symptoms'));
      setCardioVsUsual(strVal(f, 'cardiovascular_symptoms_vs_usual'));
      setGiSymp(strVal(f, 'gastrointestinal_symptoms'));
      setGiVsUsual(strVal(f, 'gastrointestinal_symptoms_vs_usual'));
      setVomitCount(strVal(f, 'vomiting_count'));
    }
  }, [examDetail, isMan]);

  useEffect(() => {
    if (!examId) return;
    let active = true;
    setError('');

    if (mode === 'lesions') {
      void Promise.allSettled([
        client.get('A67', { query: { exam_id: examId } }, decodeLesionDetailList),
        isMan ? client.get('A133', undefined, decodeWhealCharacteristics) : Promise.resolve([]),
      ]).then(([lesRes, catRes]) => {
        if (!active) return;
        if (lesRes.status === 'fulfilled') setLesions(lesRes.value);
        if (catRes.status === 'fulfilled') setCatalog(catRes.value);
      });
    } else if (isMan) {
      void Promise.allSettled([
        client.get('A119', undefined, decodeTestTypes),
        client.get('A124', { path: { record_id: recordId, exam_id: examId } }, decodeStimulationSession),
      ]).then(([ttRes, sessRes]) => {
        if (!active) return;
        if (ttRes.status === 'fulfilled') setTestTypes(ttRes.value);
        if (sessRes.status === 'fulfilled') {
          const s = sessRes.value;
          setSession(s);
          setAntiDisc(s.antihistamineDiscontinued == null ? '' : s.antihistamineDiscontinued ? 'true' : 'false');
          setAntiDays(s.antihistamineDiscontinuationDays != null ? String(s.antihistamineDiscontinuationDays) : '');
          setCortDisc(s.corticosteroidDiscontinued == null ? '' : s.corticosteroidDiscontinued ? 'true' : 'false');
          setCortDays(s.corticosteroidDiscontinuationDays != null ? String(s.corticosteroidDiscontinuationDays) : '');
        } else {
          setSession(null);
          setAntiDisc('');
          setAntiDays('');
          setCortDisc('');
          setCortDays('');
        }
      });
    }
    return () => {
      active = false;
    };
  }, [client, examId, isMan, mode, recordId]);

  if (!examId) {
    return (
      <div className="empty">
        Chưa chọn lần khám. Vui lòng tạo hoặc chọn một lần khám ở mục <b>1. Phần lưu trữ</b> trước.
      </div>
    );
  }

  async function saveFindings() {
    if (!examId || savingFindings || isClosed) return;
    const patch: Record<string, unknown> = { exam_id: String(examId) };
    if (isMan) {
      patch.currently_has_wheals = hasWheals ? hasWheals === 'true' : undefined;
      patch.currently_has_angioedema = hasAngio ? hasAngio === 'true' : undefined;
      patch.angioedema_during_episode = angioDuringEp ? angioDuringEp === 'true' : undefined;
      patch.angioedema_within_last_week = angioLastWeek ? angioLastWeek === 'true' : undefined;
      patch.spontaneous_urticaria_predominant = spontaneousPredom ? spontaneousPredom === 'true' : undefined;
      patch.spontaneous_urticaria_duration_weeks = optNum(spontWeeks);
      patch.inducible_urticaria_predominant = induciblePredom ? induciblePredom === 'true' : undefined;
      patch.inducible_urticaria_duration_weeks = optNum(inducWeeks);
      patch.follow_up_diagnosis = followUpDiag.trim() || undefined;
      patch.wheal_locations = whealLocations.trim() || undefined;
      patch.wheal_exacerbating_factors = whealExacerbating.trim() || undefined;
      patch.wheal_occurrence_context = whealContext.trim() || undefined;
      patch.eyelid_swelling = eyelidSwelling;
      patch.lip_swelling = lipSwelling;
      patch.tongue_swelling = tongueSwelling;
      patch.laryngeal_swelling = laryngealSwelling;
      patch.genital_swelling = genitalSwelling;
      patch.hand_swelling = handSwelling;
      patch.foot_swelling = footSwelling;
      patch.other_facial_swelling = otherFacialSwelling;
      patch.swelling_at_other_sites = otherSwellingSite;
      patch.other_swelling_site_details = otherSwellingSite ? otherSwellingDetails.trim() || undefined : undefined;
      patch.angioedema_duration_without_medication = angioDurNoMed.trim() || undefined;
      patch.angioedema_duration_with_medication = angioDurWithMed.trim() || undefined;
      patch.angioedema_episode_count = optNum(angioEpCount);
      patch.angioedema_side = angioSide.trim() || undefined;
      patch.aas7_score = optNum(aas7Score);
      patch.other_organ_abnormalities = otherOrgAbn ? otherOrgAbn === 'true' : undefined;
      patch.other_organ_abnormality_details = otherOrgAbn === 'true' ? otherOrgDet.trim() || undefined : undefined;
    } else {
      patch.has_wheals = hasWheals ? hasWheals === 'true' : undefined;
      patch.has_wheal_photos = hasWhealPhotos ? hasWhealPhotos === 'true' : undefined;
      patch.skin_symptoms = skinSymp.trim() || undefined;
      patch.respiratory_symptoms = respSymp.trim() || undefined;
      patch.respiratory_symptoms_vs_usual = respVsUsual.trim() || undefined;
      patch.cardiovascular_symptoms = cardioSymp.trim() || undefined;
      patch.cardiovascular_symptoms_vs_usual = cardioVsUsual.trim() || undefined;
      patch.gastrointestinal_symptoms = giSymp.trim() || undefined;
      patch.gastrointestinal_symptoms_vs_usual = giVsUsual.trim() || undefined;
      patch.vomiting_count = optNum(vomitCount);
    }

    const body = mergeFindings(examDetail?.clinicalFindings, patch);
    if (Object.keys(body).length <= 1) {
      setError('Nhập ít nhất một thông tin khám lâm sàng.');
      return;
    }
    setSavingFindings(true);
    setError('');
    try {
      await client.write(isMan ? 'A80' : 'A77', { body }, () => ({}));
      pushToast(`Đã lưu khám lâm sàng thể ${isMan ? 'mạn' : 'cấp'}.`, 'ok');
      onFindingsSaved?.();
    } catch (err) {
      setError(describeError(err, 'Không lưu được khám lâm sàng.'));
    } finally {
      setSavingFindings(false);
    }
  }

  function resetLesionForm() {
    setEditingLesionId(null);
    setLLoc('');
    setLSpecialLoc('');
    setLType('');
    setLOtherType('');
    setLMaxSize('');
    setLMinSize('');
    setLUnifSize('');
    setLSizeType('');
    setLAvgDur('');
    setLProg('');
    setLCount('');
    setLAngio('');
    setLCharId('');
    setLSize('');
    setLDur('');
    setLQty('');
    setLMedStatus('');
    setLMeasuredAt('');
  }

  async function saveLesion() {
    if (!examId || savingLesion || isClosed) return;
    const item: Record<string, unknown> = {};
    if (isMan) {
      if (lCharId) item.wheal_characteristic_id = Number(lCharId);
      if (lLoc.trim()) item.vi_tri_ghi_nhan = lLoc.trim();
      if (lType.trim()) item.loai_ton_thuong = lType.trim();
      if (lSize.trim()) item.size = Number(lSize);
      if (lDur.trim()) item.duration = Number(lDur);
      if (lQty.trim()) item.quantity = Number(lQty);
      if (lMedStatus.trim()) item.medication_status = lMedStatus.trim();
      if (lMeasuredAt) item.measured_at = new Date(lMeasuredAt).toISOString();
    } else {
      if (lLoc.trim()) item.location = lLoc.trim();
      if (lSpecialLoc.trim()) item.special_location_details = lSpecialLoc.trim();
      if (lType.trim()) item.lesion_type = lType.trim();
      if (lOtherType.trim()) item.other_lesion_type = lOtherType.trim();
      if (lMaxSize.trim()) item.maximum_size_mm = Number(lMaxSize);
      if (lMinSize.trim()) item.minimum_size_mm = Number(lMinSize);
      if (lUnifSize.trim()) item.uniform_size_mm = Number(lUnifSize);
      if (lSizeType.trim()) item.size_type = lSizeType.trim();
      if (lAvgDur.trim()) item.average_duration = Number(lAvgDur);
      if (lProg.trim()) item.progression = lProg.trim();
      if (lCount.trim()) item.wheal_count = Number(lCount);
      if (lAngio) item.associated_angioedema = lAngio === 'true';
    }
    if (Object.keys(item).length === 0) {
      setError('Nhập ít nhất một trường đặc điểm tổn thương.');
      return;
    }

    setSavingLesion(true);
    setError('');
    try {
      if (editingLesionId) {
        const updated = await client.write(
          'A74',
          { path: { record_type: recordType, lesion_detail_id: editingLesionId }, body: item },
          decodeLesionDetail,
        );
        setLesions(prev => prev.map(x => (x.lesionDetailId === editingLesionId ? updated : x)));
        pushToast('Đã cập nhật dòng tổn thương.', 'ok');
      } else {
        const created = await client.write(
          'A58',
          { body: { exam_id: String(examId), record_type: recordType, items: [item] } },
          decodeLesionDetailList,
        );
        setLesions(prev => [...prev, ...created]);
        pushToast('Đã thêm chi tiết tổn thương.', 'ok');
      }
      resetLesionForm();
    } catch (err) {
      setError(describeError(err, 'Không lưu được chi tiết tổn thương.'));
    } finally {
      setSavingLesion(false);
    }
  }

  async function confirmDeleteLesion() {
    if (!pendingDeleteLesionId || deletingLesion || isClosed) return;
    setDeletingLesion(true);
    try {
      await client.write(
        'A63',
        { path: { record_type: recordType, lesion_detail_id: pendingDeleteLesionId } },
        () => undefined,
      );
      setLesions(prev => prev.filter(x => x.lesionDetailId !== pendingDeleteLesionId));
      setPendingDeleteLesionId(null);
      pushToast('Đã xóa chi tiết tổn thương.');
    } catch (err) {
      setPendingDeleteLesionId(null);
      setError(describeError(err, 'Không xóa được chi tiết tổn thương.'));
    } finally {
      setDeletingLesion(false);
    }
  }

  async function saveStimSession() {
    if (!examId || savingSession || !canEditStim) return;
    if (!antiDisc || !cortDisc) {
      setError('Chọn đủ trạng thái ngừng kháng histamine và corticosteroid trước test.');
      return;
    }
    const body: Record<string, unknown> = {
      antihistamine_discontinued: antiDisc === 'true',
      corticosteroid_discontinued: cortDisc === 'true',
    };
    if (antiDisc === 'true') {
      if (!/^\d+$/.test(antiDays.trim())) {
        setError('Nhập số ngày ngừng kháng histamine (số nguyên không âm).');
        return;
      }
      body.antihistamine_discontinuation_days = Number(antiDays.trim());
    }
    if (cortDisc === 'true') {
      if (!/^\d+$/.test(cortDays.trim())) {
        setError('Nhập số ngày ngừng corticosteroid (số nguyên không âm).');
        return;
      }
      body.corticosteroid_discontinuation_days = Number(cortDays.trim());
    }

    setSavingSession(true);
    setError('');
    try {
      const saved = await client.write(
        'A125',
        { path: { record_id: recordId, exam_id: examId }, body },
        decodeStimulationSession,
      );
      setSession(saved);
      pushToast('Đã lưu thông tin chuẩn bị phiên test kích thích.', 'ok');
    } catch (err) {
      setError(describeError(err, 'Không lưu được phiên test kích thích.'));
    } finally {
      setSavingSession(false);
    }
  }

  function resetStimResultForm() {
    setEditingResultId(null);
    setResTestTypeId('');
    setResOutcome('');
    setResNumThresh('');
    setResTextThresh('');
    setResUnit('');
    setResItch('');
    setResPain('');
    setResBurn('');
    setResOtherTrigger('');
  }

  async function saveStimResult() {
    if (!examId || savingResult || !canEditStim) return;
    if (!editingResultId && !resTestTypeId) {
      setError('Chọn loại test kích thích.');
      return;
    }
    if (!resOutcome) {
      setError('Chọn kết quả test kích thích (Dương tính hoặc Âm tính).');
      return;
    }
    if (resNumThresh.trim() && resTextThresh.trim()) {
      setError('Chỉ nhập ngưỡng số HOẶC ngưỡng văn bản, không nhập đồng thời cả hai.');
      return;
    }
    if ((resNumThresh.trim() || resTextThresh.trim()) && !resUnit.trim()) {
      setError('Bắt buộc nhập Đơn vị khi đã nhập ngưỡng số hoặc ngưỡng chữ.');
      return;
    }

    const item: Record<string, unknown> = {
      other_trigger_name: resOtherTrigger.trim(),
    };
    if (resTestTypeId) item.test_type_id = Number(resTestTypeId);
    if (resOutcome) item.result = resOutcome;
    if (editingResultId) {
      // A123 distinguishes omitted vs null via *Present flags; send explicit null to clear the swapped threshold.
      item.numeric_threshold = resNumThresh.trim() ? Number(resNumThresh) : null;
      item.text_threshold = resTextThresh.trim() ? resTextThresh.trim() : null;
      item.unit = resUnit.trim() ? resUnit.trim() : null;
    } else {
      if (resNumThresh.trim()) item.numeric_threshold = Number(resNumThresh);
      if (resTextThresh.trim()) item.text_threshold = resTextThresh.trim();
      if (resUnit.trim()) item.unit = resUnit.trim();
    }
    if (resItch.trim()) item.itch_nrs_score = Number(resItch);
    if (resPain.trim()) item.pain_nrs_score = Number(resPain);
    if (resBurn.trim()) item.burning_nrs_score = Number(resBurn);

    setSavingResult(true);
    setError('');
    try {
      if (editingResultId) {
        await client.write(
          'A123',
          { path: { stimulation_test_result_id: editingResultId }, body: item },
          () => ({}),
        );
      } else {
        await client.write(
          'A121',
          { path: { record_id: recordId, exam_id: examId }, body: { items: [item] } },
          () => [],
        );
      }
      const refreshed = await client.get(
        'A124',
        { path: { record_id: recordId, exam_id: examId } },
        decodeStimulationSession,
      );
      setSession(refreshed);
      resetStimResultForm();
      pushToast(editingResultId ? 'Đã cập nhật kết quả test kích thích.' : 'Đã thêm kết quả test kích thích.', 'ok');
    } catch (err) {
      setError(describeError(err, 'Không thể lưu kết quả test kích thích.'));
    } finally {
      setSavingResult(false);
    }
  }

  async function confirmDeleteStimResult() {
    if (!pendingDeleteResultId || deletingResult || !canEditStim) return;
    setDeletingResult(true);
    try {
      await client.write('A122', { path: { stimulation_test_result_id: pendingDeleteResultId } }, () => undefined);
      setSession(prev =>
        prev ? { ...prev, results: prev.results.filter(r => r.resultId !== pendingDeleteResultId) } : null,
      );
      setPendingDeleteResultId(null);
      pushToast('Đã xóa kết quả test.');
    } catch (err) {
      setPendingDeleteResultId(null);
      setError(describeError(err, 'Không xóa được kết quả test.'));
    } finally {
      setDeletingResult(false);
    }
  }

  if (mode === 'stimulation') {
    if (!isMan) {
      return <div className="empty">Test kích thích CIndU chỉ áp dụng cho bệnh án MẠN.</div>;
    }
    return (
      <div>
        {error && (
          <div className="alert err">
            <Icon name="alert-circle" size={18} />
            <div>{error}</div>
          </div>
        )}
        {!isResponsibleDoctor && (
          <div className="alert warn">
            <Icon name="lock" size={18} />
            <div>Chỉ bác sĩ phụ trách lần khám này mới có quyền chỉnh sửa phiên test kích thích. Hiện ở chế độ chỉ đọc.</div>
          </div>
        )}

        <section className="card">
          <header className="card-h">
            <h3>
              <span className="no">2.4</span>Chuẩn bị trước test kích thích
            </h3>
            {canEditStim && (
              <button type="button" className="btn sm" disabled={savingSession} onClick={() => void saveStimSession()}>
                {savingSession ? 'Đang lưu…' : 'Lưu chuẩn bị test'}
              </button>
            )}
          </header>
          <div className="grid-2">
            <div className="fld">
              <div className="lbl"><span>Ngừng thuốc kháng histamine trước test</span></div>
              <div className="chips" style={{ marginBottom: 8 }}>
                {(['true', 'false'] as const).map(v => (
                  <button
                    key={v}
                    type="button"
                    disabled={!canEditStim}
                    className={`chip-btn ${antiDisc === v ? 'on' : ''}`}
                    onClick={() => {
                      setAntiDisc(v);
                      if (v === 'false') setAntiDays('');
                    }}
                  >
                    {v === 'true' ? 'Có' : 'Không'}
                  </button>
                ))}
              </div>
              {antiDisc === 'true' && (
                <div className="ig">
                  <input
                    type="number"
                    min={0}
                    disabled={!canEditStim}
                    value={antiDays}
                    onChange={e => setAntiDays(e.target.value)}
                    placeholder="Số ngày ngừng…"
                  />
                  <span className="sfx">ngày</span>
                </div>
              )}
            </div>

            <div className="fld">
              <div className="lbl"><span>Ngừng corticoid trước test</span></div>
              <div className="chips" style={{ marginBottom: 8 }}>
                {(['true', 'false'] as const).map(v => (
                  <button
                    key={v}
                    type="button"
                    disabled={!canEditStim}
                    className={`chip-btn ${cortDisc === v ? 'on' : ''}`}
                    onClick={() => {
                      setCortDisc(v);
                      if (v === 'false') setCortDays('');
                    }}
                  >
                    {v === 'true' ? 'Có' : 'Không'}
                  </button>
                ))}
              </div>
              {cortDisc === 'true' && (
                <div className="ig">
                  <input
                    type="number"
                    min={0}
                    disabled={!canEditStim}
                    value={cortDays}
                    onChange={e => setCortDays(e.target.value)}
                    placeholder="Số ngày ngừng…"
                  />
                  <span className="sfx">ngày</span>
                </div>
              )}
            </div>
          </div>
        </section>

        <section className="card">
          <header className="card-h">
            <h3>Kết quả test kích thích đặc hiệu</h3>
            <span className="muted sm">NRS: thang điểm 0–10</span>
          </header>

          {session && session.results.length > 0 ? (
            <div className="tblwrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Loại test</th>
                    <th>Kết quả</th>
                    <th>Ngưỡng</th>
                    <th>NRS (Ngứa / Đau / Bỏng rát)</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {session.results.map(r => {
                    const normRes = (r.result ?? '').trim().toLowerCase();
                    const isPos = normRes === 'duong tinh' || normRes === 'duong_tinh';
                    const isNeg = normRes === 'am tinh' || normRes === 'am_tinh';
                    const resLabel = isPos
                      ? '(+) Dương tính'
                      : isNeg
                        ? '(−) Âm tính'
                        : r.result
                          ? formatClinicalLabelVn(r.result)
                          : '—';
                    const unitLabel = r.unit ? formatClinicalLabelVn(r.unit) : '';
                    return (
                      <tr key={r.resultId}>
                        <td>
                          <b>{r.testTypeName}</b>
                          {r.otherTriggerName && <div className="muted sm">{r.otherTriggerName}</div>}
                        </td>
                        <td>
                          <span className={`sev ${isPos ? 'r' : 'g'}`}>{resLabel}</span>
                        </td>
                        <td>
                          {r.numericThreshold != null
                            ? `${formatNumberVn(r.numericThreshold)}${unitLabel ? ` ${unitLabel}` : ''}`
                            : r.textThreshold
                              ? `${r.textThreshold}${unitLabel ? ` ${unitLabel}` : ''}`
                              : '—'}
                        </td>
                        <td>
                          {r.itchNrsScore ?? '—'} / {r.painNrsScore ?? '—'} / {r.burningNrsScore ?? '—'}
                        </td>
                        <td>
                          {canEditStim && (
                            <div className="row" style={{ gap: 4 }}>
                              <button
                                type="button"
                                className="btn ghost sm"
                                onClick={() => {
                                  setEditingResultId(r.resultId);
                                  setResTestTypeId(String(r.testTypeId));
                                  setResOutcome(r.result ?? '');
                                  setResOtherTrigger(r.otherTriggerName ?? '');
                                  setResNumThresh(r.numericThreshold != null ? String(r.numericThreshold) : '');
                                  setResTextThresh(r.textThreshold ?? '');
                                  setResUnit(r.unit ?? '');
                                  setResItch(r.itchNrsScore != null ? String(r.itchNrsScore) : '');
                                  setResPain(r.painNrsScore != null ? String(r.painNrsScore) : '');
                                  setResBurn(r.burningNrsScore != null ? String(r.burningNrsScore) : '');
                                }}
                              >
                                Sửa
                              </button>
                              <button
                                type="button"
                                className="btn ghost sm"
                                onClick={() => setPendingDeleteResultId(r.resultId)}
                              >
                                Xóa
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty" style={{ marginBottom: 14 }}>
              Chưa có kết quả test kích thích nào trong lần khám này.
            </div>
          )}

          {canEditStim && (
            <div>
              <div className="subh">
                {editingResultId ? `Chỉnh sửa kết quả test #${editingResultId}` : 'Thêm kết quả test mới'}
              </div>
              <div className="grid">
                <div className="fld">
                  <label className="lbl" htmlFor="st-type"><span>Loại test</span><b className="req">*</b></label>
                  <select id="st-type" value={resTestTypeId} onChange={e => setResTestTypeId(e.target.value)}>
                    <option value="">— Chọn loại test —</option>
                    {testTypes.map(t => (
                      <option key={t.testTypeId} value={t.testTypeId}>
                        {t.testTypeName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="st-res"><span>Kết quả</span><b className="req">*</b></label>
                  <select id="st-res" value={resOutcome} onChange={e => setResOutcome(e.target.value)}>
                    <option value="">— Chọn —</option>
                    <option value="Duong tinh">(+) Dương tính</option>
                    <option value="Am tinh">(−) Âm tính</option>
                  </select>
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="st-nth"><span>Ngưỡng số</span></label>
                  <input id="st-nth" type="number" step="any" value={resNumThresh} onChange={e => setResNumThresh(e.target.value)} placeholder="VD: 18" />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="st-tth"><span>Hoặc ngưỡng chữ</span></label>
                  <input id="st-tth" type="text" value={resTextThresh} onChange={e => setResTextThresh(e.target.value)} placeholder="VD: UVA" />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="st-unit">
                    <span>Đơn vị</span>
                    {(resNumThresh.trim() || resTextThresh.trim()) && <b className="req"> *</b>}
                  </label>
                  <input id="st-unit" type="text" value={resUnit} onChange={e => setResUnit(e.target.value)} placeholder="°C, phút, kg, nm, điểm…" />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="st-oth"><span>Căn nguyên khác (chỉ cho loại &quot;Khác&quot;)</span></label>
                  <input id="st-oth" type="text" value={resOtherTrigger} onChange={e => setResOtherTrigger(e.target.value)} />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="st-itch"><span>NRS Ngứa (0–10)</span></label>
                  <input id="st-itch" type="number" min={0} max={10} value={resItch} onChange={e => setResItch(e.target.value)} />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="st-pain"><span>NRS Đau (0–10)</span></label>
                  <input id="st-pain" type="number" min={0} max={10} value={resPain} onChange={e => setResPain(e.target.value)} />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="st-burn"><span>NRS Bỏng rát (0–10)</span></label>
                  <input id="st-burn" type="number" min={0} max={10} value={resBurn} onChange={e => setResBurn(e.target.value)} />
                </div>
              </div>
              <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
                {editingResultId && (
                  <button type="button" className="btn sec sm" onClick={resetStimResultForm}>
                    Hủy sửa
                  </button>
                )}
                <button type="button" className="btn sm" disabled={savingResult} onClick={() => void saveStimResult()}>
                  {savingResult ? 'Đang lưu…' : editingResultId ? 'Cập nhật kết quả test' : '+ Thêm kết quả test'}
                </button>
              </div>
            </div>
          )}
        </section>

        <ConfirmDialog
          visible={pendingDeleteResultId !== null}
          summary="Xóa kết quả test kích thích?"
          detail={`Bạn có chắc muốn xóa kết quả test #${pendingDeleteResultId ?? ''}?`}
          confirmLabel="Xóa kết quả"
          danger
          busy={deletingResult}
          onCancel={() => setPendingDeleteResultId(null)}
          onConfirm={() => void confirmDeleteStimResult()}
        />
      </div>
    );
  }

  // mode === 'lesions' (Step 2.2)
  return (
    <div>
      {error && (
        <div className="alert err">
          <Icon name="alert-circle" size={18} />
          <div>{error}</div>
        </div>
      )}

      {/* Exam findings */}
      <section className="card">
        <header className="card-h">
          <h3>
            <span className="no">2.2a</span>Khám lâm sàng đợt hiện tại
          </h3>
          <button type="button" className="btn sm" disabled={savingFindings || isClosed} onClick={() => void saveFindings()}>
            {savingFindings ? 'Đang lưu…' : 'Lưu khám lâm sàng'}
          </button>
        </header>

        {isMan ? (
          <div>
            <div className="grid">
              <div className="fld">
                <div className="lbl"><span>Hiện tại có sẩn phù</span></div>
                <div className="chips">
                  {(['true', 'false'] as const).map(v => (
                    <button key={v} type="button" disabled={isClosed} className={`chip-btn ${hasWheals === v ? 'on' : ''}`} onClick={() => setHasWheals(hasWheals === v ? '' : v)}>
                      {v === 'true' ? 'Có' : 'Không'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="fld">
                <div className="lbl"><span>Hiện tại có phù mạch</span></div>
                <div className="chips">
                  {(['true', 'false'] as const).map(v => (
                    <button key={v} type="button" disabled={isClosed} className={`chip-btn ${hasAngio === v ? 'on' : ''}`} onClick={() => setHasAngio(hasAngio === v ? '' : v)}>
                      {v === 'true' ? 'Có' : 'Không'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="fld">
                <div className="lbl"><span>Trong đợt có phù mạch</span></div>
                <div className="chips">
                  {(['true', 'false'] as const).map(v => (
                    <button key={v} type="button" disabled={isClosed} className={`chip-btn ${angioDuringEp === v ? 'on' : ''}`} onClick={() => setAngioDuringEp(angioDuringEp === v ? '' : v)}>
                      {v === 'true' ? 'Có' : 'Không'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="fld">
                <div className="lbl"><span>Phù mạch trong 7 ngày qua</span></div>
                <div className="chips">
                  {(['true', 'false'] as const).map(v => (
                    <button key={v} type="button" disabled={isClosed} className={`chip-btn ${angioLastWeek === v ? 'on' : ''}`} onClick={() => setAngioLastWeek(angioLastWeek === v ? '' : v)}>
                      {v === 'true' ? 'Có' : 'Không'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="fld">
                <div className="lbl"><span>Tự phát chiếm ưu thế</span></div>
                <div className="chips">
                  {(['true', 'false'] as const).map(v => (
                    <button key={v} type="button" disabled={isClosed} className={`chip-btn ${spontaneousPredom === v ? 'on' : ''}`} onClick={() => setSpontaneousPredom(spontaneousPredom === v ? '' : v)}>
                      {v === 'true' ? 'Có' : 'Không'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="man-spw"><span>TG tự phát (tuần)</span></label>
                <input id="man-spw" type="number" min={0} step="any" disabled={isClosed} value={spontWeeks} onChange={e => setSpontWeeks(e.target.value)} />
              </div>
              <div className="fld">
                <div className="lbl"><span>Cảm ứng chiếm ưu thế</span></div>
                <div className="chips">
                  {(['true', 'false'] as const).map(v => (
                    <button key={v} type="button" disabled={isClosed} className={`chip-btn ${induciblePredom === v ? 'on' : ''}`} onClick={() => setInduciblePredom(induciblePredom === v ? '' : v)}>
                      {v === 'true' ? 'Có' : 'Không'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="man-inw"><span>TG cảm ứng (tuần)</span></label>
                <input id="man-inw" type="number" min={0} step="any" disabled={isClosed} value={inducWeeks} onChange={e => setInducWeeks(e.target.value)} />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="man-wl"><span>Vị trí sẩn phù</span></label>
                <input id="man-wl" type="text" disabled={isClosed} value={whealLocations} onChange={e => setWhealLocations(e.target.value)} placeholder="Thân mình, tay chân…" />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="man-wex"><span>Yếu tố làm nặng sẩn phù</span></label>
                <input id="man-wex" type="text" disabled={isClosed} value={whealExacerbating} onChange={e => setWhealExacerbating(e.target.value)} />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="man-wctx"><span>Hoàn cảnh xuất hiện sẩn phù</span></label>
                <input id="man-wctx" type="text" disabled={isClosed} value={whealContext} onChange={e => setWhealContext(e.target.value)} />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="man-aas7"><span>Điểm AAS7 BS ghi nhận</span></label>
                <input id="man-aas7" type="number" min={0} max={84} disabled={isClosed} value={aas7Score} onChange={e => setAas7Score(e.target.value)} />
              </div>
            </div>

            <div className="subh">Vị trí &amp; đặc điểm phù mạch</div>
            <div className="row" style={{ gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
              {(
                [
                  { label: 'Mí mắt', v: eyelidSwelling, s: setEyelidSwelling },
                  { label: 'Môi', v: lipSwelling, s: setLipSwelling },
                  { label: 'Lưỡi', v: tongueSwelling, s: setTongueSwelling },
                  { label: 'Thanh quản', v: laryngealSwelling, s: setLaryngealSwelling },
                  { label: 'Vùng mặt khác', v: otherFacialSwelling, s: setOtherFacialSwelling },
                  { label: 'Bàn tay', v: handSwelling, s: setHandSwelling },
                  { label: 'Bàn chân', v: footSwelling, s: setFootSwelling },
                  { label: 'Sinh dục', v: genitalSwelling, s: setGenitalSwelling },
                  { label: 'Vị trí khác', v: otherSwellingSite, s: setOtherSwellingSite },
                ] as const
              ).map(cb => (
                <label key={cb.label} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <input type="checkbox" disabled={isClosed} checked={cb.v} onChange={e => cb.s(e.target.checked)} />
                  {cb.label}
                </label>
              ))}
            </div>

            <div className="grid">
              {otherSwellingSite && (
                <div className="fld">
                  <label className="lbl" htmlFor="man-osw"><span>Vị trí phù khác (ghi rõ)</span></label>
                  <input id="man-osw" type="text" disabled={isClosed} value={otherSwellingDetails} onChange={e => setOtherSwellingDetails(e.target.value)} />
                </div>
              )}
              <div className="fld">
                <label className="lbl" htmlFor="man-adnm"><span>TG phù mạch (không dùng thuốc)</span></label>
                <input id="man-adnm" type="text" disabled={isClosed} value={angioDurNoMed} onChange={e => setAngioDurNoMed(e.target.value)} />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="man-adwm"><span>TG phù mạch (có dùng thuốc)</span></label>
                <input id="man-adwm" type="text" disabled={isClosed} value={angioDurWithMed} onChange={e => setAngioDurWithMed(e.target.value)} />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="man-aec"><span>Số đợt phù mạch</span></label>
                <input id="man-aec" type="number" min={0} disabled={isClosed} value={angioEpCount} onChange={e => setAngioEpCount(e.target.value)} />
              </div>
              <div className="fld">
                <label className="lbl" htmlFor="man-aside"><span>Phù mạch một/hai bên</span></label>
                <input id="man-aside" type="text" disabled={isClosed} value={angioSide} onChange={e => setAngioSide(e.target.value)} />
              </div>
              <div className="fld">
                <div className="lbl"><span>Bất thường cơ quan khác</span></div>
                <div className="chips">
                  {(['true', 'false'] as const).map(v => (
                    <button key={v} type="button" disabled={isClosed} className={`chip-btn ${otherOrgAbn === v ? 'on' : ''}`} onClick={() => setOtherOrgAbn(otherOrgAbn === v ? '' : v)}>
                      {v === 'true' ? 'Có' : 'Không'}
                    </button>
                  ))}
                </div>
              </div>
              {otherOrgAbn === 'true' && (
                <div className="fld">
                  <label className="lbl" htmlFor="man-ood"><span>Chi tiết bất thường cơ quan khác</span></label>
                  <input id="man-ood" type="text" disabled={isClosed} value={otherOrgDet} onChange={e => setOtherOrgDet(e.target.value)} />
                </div>
              )}
              <div className="fld full">
                <label className="lbl" htmlFor="man-fud"><span>Chẩn đoán theo dõi tái khám</span></label>
                <input id="man-fud" type="text" disabled={isClosed} value={followUpDiag} onChange={e => setFollowUpDiag(e.target.value)} />
              </div>
            </div>
          </div>
        ) : (
          <div className="grid">
            <div className="fld">
              <div className="lbl"><span>Có sẩn phù</span></div>
              <div className="chips">
                {(['true', 'false'] as const).map(v => (
                  <button key={v} type="button" disabled={isClosed} className={`chip-btn ${hasWheals === v ? 'on' : ''}`} onClick={() => setHasWheals(hasWheals === v ? '' : v)}>
                    {v === 'true' ? 'Có' : 'Không'}
                  </button>
                ))}
              </div>
            </div>
            <div className="fld">
              <div className="lbl"><span>Có ảnh sẩn phù</span></div>
              <div className="chips">
                {(['true', 'false'] as const).map(v => (
                  <button key={v} type="button" disabled={isClosed} className={`chip-btn ${hasWhealPhotos === v ? 'on' : ''}`} onClick={() => setHasWhealPhotos(hasWhealPhotos === v ? '' : v)}>
                    {v === 'true' ? 'Có' : 'Không'}
                  </button>
                ))}
              </div>
            </div>
            <div className="fld">
              <label className="lbl" htmlFor="cap-skin"><span>Triệu chứng da niêm</span></label>
              <input id="cap-skin" type="text" disabled={isClosed} value={skinSymp} onChange={e => setSkinSymp(e.target.value)} />
            </div>
            <div className="fld">
              <label className="lbl" htmlFor="cap-resp"><span>Triệu chứng hô hấp</span></label>
              <input id="cap-resp" type="text" disabled={isClosed} value={respSymp} onChange={e => setRespSymp(e.target.value)} />
            </div>
            <div className="fld">
              <label className="lbl" htmlFor="cap-rvu"><span>Hô hấp so với thường ngày</span></label>
              <input id="cap-rvu" type="text" disabled={isClosed} value={respVsUsual} onChange={e => setRespVsUsual(e.target.value)} />
            </div>
            <div className="fld">
              <label className="lbl" htmlFor="cap-cardio"><span>Triệu chứng tim mạch</span></label>
              <input id="cap-cardio" type="text" disabled={isClosed} value={cardioSymp} onChange={e => setCardioSymp(e.target.value)} />
            </div>
            <div className="fld">
              <label className="lbl" htmlFor="cap-cvu"><span>Tim mạch so với thường ngày</span></label>
              <input id="cap-cvu" type="text" disabled={isClosed} value={cardioVsUsual} onChange={e => setCardioVsUsual(e.target.value)} />
            </div>
            <div className="fld">
              <label className="lbl" htmlFor="cap-gi"><span>Triệu chứng tiêu hóa</span></label>
              <input id="cap-gi" type="text" disabled={isClosed} value={giSymp} onChange={e => setGiSymp(e.target.value)} />
            </div>
            <div className="fld">
              <label className="lbl" htmlFor="cap-gvu"><span>Tiêu hóa so với thường ngày</span></label>
              <input id="cap-gvu" type="text" disabled={isClosed} value={giVsUsual} onChange={e => setGiVsUsual(e.target.value)} />
            </div>
            <div className="fld">
              <label className="lbl" htmlFor="cap-vom"><span>Số lần nôn</span></label>
              <input id="cap-vom" type="number" min={0} disabled={isClosed} value={vomitCount} onChange={e => setVomitCount(e.target.value)} />
            </div>
          </div>
        )}
      </section>

      {/* Lesion details repeating table */}
      <section className="card">
        <header className="card-h">
          <h3>
            <span className="no">2.2b</span>Bảng chi tiết tổn thương
          </h3>
        </header>

        {lesions.length > 0 ? (
          <div className="tblwrap">
            <table className="tbl">
              <thead>
                {isMan ? (
                  <tr>
                    <th>Đặc điểm sẩn phù</th>
                    <th>Vị trí / Loại</th>
                    <th>Kích thước (mm)</th>
                    <th>Thời gian (giờ)</th>
                    <th>Số lượng</th>
                    <th>Dùng thuốc</th>
                    <th></th>
                  </tr>
                ) : (
                  <tr>
                    <th>Vị trí</th>
                    <th>Loại tổn thương</th>
                    <th>Kích thước (mm)</th>
                    <th>Thời gian TB (giờ)</th>
                    <th>Diễn tiến</th>
                    <th>Số sẩn / Phù mạch</th>
                    <th></th>
                  </tr>
                )}
              </thead>
              <tbody>
                {lesions.map(row => (
                  <tr key={row.lesionDetailId}>
                    {isMan ? (
                      <>
                        <td><b>{row.whealCharacteristicName ?? (row.whealCharacteristicId ? `#${row.whealCharacteristicId}` : '—')}</b></td>
                        <td>
                          {row.location ?? '—'}
                          {row.lesionType ? <div className="muted sm">{row.lesionType}</div> : null}
                        </td>
                        <td>{row.size ?? '—'}</td>
                        <td>{row.duration ?? '—'}</td>
                        <td>{row.quantity ?? '—'}</td>
                        <td>{row.medicationStatus ?? '—'}</td>
                      </>
                    ) : (
                      <>
                        <td>
                          <b>{row.location ?? '—'}</b>
                          {row.specialLocationDetails && <div className="muted sm">{row.specialLocationDetails}</div>}
                        </td>
                        <td>
                          {row.lesionType ?? '—'}
                          {row.otherLesionType && <div className="muted sm">{row.otherLesionType}</div>}
                        </td>
                        <td>
                          {[
                            row.minimumSizeMm != null ? `Min ${row.minimumSizeMm}` : null,
                            row.maximumSizeMm != null ? `Max ${row.maximumSizeMm}` : null,
                            row.uniformSizeMm != null ? `Đều ${row.uniformSizeMm}` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ') || '—'}
                        </td>
                        <td>{row.averageDuration ?? '—'}</td>
                        <td>{row.progression ?? '—'}</td>
                        <td>
                          {row.whealCount ?? '—'} /{' '}
                          {row.associatedAngioedema === true ? 'Có PM' : row.associatedAngioedema === false ? 'Không PM' : '—'}
                        </td>
                      </>
                    )}
                    <td>
                      {!isClosed && (
                        <div className="row" style={{ gap: 4 }}>
                          <button
                            type="button"
                            className="btn ghost sm"
                            onClick={() => {
                              setEditingLesionId(row.lesionDetailId);
                              setLLoc(row.location ?? '');
                              setLSpecialLoc(row.specialLocationDetails ?? '');
                              setLType(row.lesionType ?? '');
                              setLOtherType(row.otherLesionType ?? '');
                              setLMaxSize(row.maximumSizeMm != null ? String(row.maximumSizeMm) : '');
                              setLMinSize(row.minimumSizeMm != null ? String(row.minimumSizeMm) : '');
                              setLUnifSize(row.uniformSizeMm != null ? String(row.uniformSizeMm) : '');
                              setLSizeType(row.sizeType ?? '');
                              setLAvgDur(row.averageDuration != null ? String(row.averageDuration) : '');
                              setLProg(row.progression ?? '');
                              setLCount(row.whealCount != null ? String(row.whealCount) : '');
                              setLAngio(row.associatedAngioedema == null ? '' : row.associatedAngioedema ? 'true' : 'false');
                              setLCharId(row.whealCharacteristicId != null ? String(row.whealCharacteristicId) : '');
                              setLSize(row.size != null ? String(row.size) : '');
                              setLDur(row.duration != null ? String(row.duration) : '');
                              setLQty(row.quantity != null ? String(row.quantity) : '');
                              setLMedStatus(row.medicationStatus ?? '');
                              setLMeasuredAt(toDatetimeLocal(row.measuredAt));
                            }}
                          >
                            Sửa
                          </button>
                          <button
                            type="button"
                            className="btn ghost sm icon-only"
                            aria-label="Xóa tổn thương"
                            onClick={() => setPendingDeleteLesionId(row.lesionDetailId)}
                          >
                            <Icon name="close" size={15} />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty" style={{ marginBottom: 14 }}>
            Chưa có chi tiết tổn thương nào cho lần khám này.
          </div>
        )}

        {!isClosed && (
          <>
            <div className="subh">{editingLesionId ? `Chỉnh sửa dòng #${editingLesionId}` : 'Thêm chi tiết tổn thương'}</div>
            {isMan ? (
              <div className="grid">
                <div className="fld">
                  <label className="lbl" htmlFor="les-char"><span>Đặc điểm sẩn phù</span></label>
                  <select id="les-char" value={lCharId} onChange={e => setLCharId(e.target.value)}>
                    <option value="">— Chọn dạng tổn thương —</option>
                    {catalog.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="les-mloc"><span>Vị trí ghi nhận</span></label>
                  <input id="les-mloc" type="text" value={lLoc} onChange={e => setLLoc(e.target.value)} placeholder="VD: Cánh tay, lưng…" />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="les-mtype"><span>Loại tổn thương</span></label>
                  <input id="les-mtype" type="text" value={lType} onChange={e => setLType(e.target.value)} placeholder="VD: Sẩn phù, phù mạch…" />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="les-sz"><span>Kích thước (mm)</span></label>
                  <input id="les-sz" type="number" min={0} step="any" value={lSize} onChange={e => setLSize(e.target.value)} />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="les-dur"><span>Thời gian tồn tại (giờ)</span></label>
                  <input id="les-dur" type="number" min={0} step="any" value={lDur} onChange={e => setLDur(e.target.value)} />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="les-qty"><span>Số lượng</span></label>
                  <input id="les-qty" type="number" min={0} value={lQty} onChange={e => setLQty(e.target.value)} />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="les-med"><span>Trạng thái dùng thuốc</span></label>
                  <select id="les-med" value={lMedStatus} onChange={e => setLMedStatus(e.target.value)}>
                    <option value="">— Chọn —</option>
                    <option value="KHONG_DUNG_THUOC">Khi không dùng thuốc</option>
                    <option value="CO_DUNG_THUOC">Khi đang dùng thuốc</option>
                  </select>
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="les-mat"><span>Thời điểm đo</span></label>
                  <DateTimeInputVn id="les-mat" value={lMeasuredAt} onChange={setLMeasuredAt} />
                </div>
              </div>
            ) : (
              <div className="grid">
                <div className="fld">
                  <label className="lbl" htmlFor="les-loc"><span>Vị trí</span></label>
                  <input id="les-loc" type="text" value={lLoc} onChange={e => setLLoc(e.target.value)} />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="les-sloc"><span>Chi tiết vị trí đặc biệt</span></label>
                  <input id="les-sloc" type="text" value={lSpecialLoc} onChange={e => setLSpecialLoc(e.target.value)} />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="les-tp"><span>Loại tổn thương</span></label>
                  <input id="les-tp" type="text" value={lType} onChange={e => setLType(e.target.value)} />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="les-otp"><span>Loại tổn thương khác</span></label>
                  <input id="les-otp" type="text" value={lOtherType} onChange={e => setLOtherType(e.target.value)} />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="les-szt"><span>Phân loại kích thước</span></label>
                  <input id="les-szt" type="text" value={lSizeType} onChange={e => setLSizeType(e.target.value)} placeholder="Đồng đều / Không đều…" />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="les-mins"><span>Kích thước nhỏ nhất (mm)</span></label>
                  <input id="les-mins" type="number" min={0} step="any" value={lMinSize} onChange={e => setLMinSize(e.target.value)} />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="les-ms"><span>Kích thước lớn nhất (mm)</span></label>
                  <input id="les-ms" type="number" min={0} step="any" value={lMaxSize} onChange={e => setLMaxSize(e.target.value)} />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="les-us"><span>Kích thước đồng đều (mm)</span></label>
                  <input id="les-us" type="number" min={0} step="any" value={lUnifSize} onChange={e => setLUnifSize(e.target.value)} />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="les-ad"><span>Thời gian TB (giờ)</span></label>
                  <input id="les-ad" type="number" min={0} step="any" value={lAvgDur} onChange={e => setLAvgDur(e.target.value)} />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="les-prog"><span>Diễn tiến tổn thương</span></label>
                  <input id="les-prog" type="text" value={lProg} onChange={e => setLProg(e.target.value)} />
                </div>
                <div className="fld">
                  <label className="lbl" htmlFor="les-wc"><span>Số lượng sẩn</span></label>
                  <input id="les-wc" type="number" min={0} value={lCount} onChange={e => setLCount(e.target.value)} />
                </div>
                <div className="fld">
                  <div className="lbl"><span>Phù mạch kèm theo</span></div>
                  <div className="chips">
                    {(['true', 'false'] as const).map(v => (
                      <button key={v} type="button" className={`chip-btn ${lAngio === v ? 'on' : ''}`} onClick={() => setLAngio(lAngio === v ? '' : v)}>
                        {v === 'true' ? 'Có' : 'Không'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 12 }}>
              {editingLesionId && (
                <button type="button" className="btn sec sm" onClick={resetLesionForm}>
                  Hủy sửa
                </button>
              )}
              <button type="button" className="btn sm" disabled={savingLesion} onClick={() => void saveLesion()}>
                {savingLesion ? 'Đang lưu…' : editingLesionId ? 'Cập nhật dòng' : '+ Thêm dòng'}
              </button>
            </div>
          </>
        )}
      </section>

      <ConfirmDialog
        visible={pendingDeleteLesionId !== null}
        summary="Xóa chi tiết tổn thương?"
        detail={`Bạn có chắc muốn xóa dòng chi tiết tổn thương #${pendingDeleteLesionId ?? ''}?`}
        confirmLabel="Xóa dòng"
        danger
        busy={deletingLesion}
        onCancel={() => setPendingDeleteLesionId(null)}
        onConfirm={() => void confirmDeleteLesion()}
      />
    </div>
  );
}
