import { type ChangeEvent, useEffect, useMemo, useState } from 'react';

import { describeError, isRecord, RequestError } from '@/core/http/decode';
import { useSession } from '@/core/session/SessionContext';
import {
  type AnswerImageItem,
  decodeAnswerImages,
  decodeAttachment,
  decodeMedicalRecord,
  decodeRedAlertHistory,
  type DoctorPatientDetail,
  type MedicalRecordDetail,
  type MedicalRecordItem,
  occupationLabel,
  preservePatientName,
  type RedAlertHistoryItem,
  type StoredFormAnswer,
} from '@/features/records/types';
import { ConfirmDialog } from '@/features/shared/ConfirmDialog';
import { ExpandableCard } from '@/features/shared/ExpandableCard';
import { Icon } from '@/features/shared/Icon';
import { SkeletonPlaceholder } from '@/features/shared/Skeleton';
import { useToast } from '@/features/shared/ToastContext';
import { ageFromYearOrDate, formatDateTimeVn, formatDateVn, positiveInt, todayIso } from '@/shared/dates';

type Props = {
  record: MedicalRecordItem;
  detail: MedicalRecordDetail | null;
  patient: DoctorPatientDetail | null;
  classificationText: string | null;
  isClosed?: boolean;
  onRecordUpdated: (next: MedicalRecordItem) => void;
  onRecordDeleted?: (recordId: number) => void;
  onRefreshAdmin: () => void;
  onZoomImage: (url: string, caption: string) => void;
};

type RichFormAnswer = StoredFormAnswer & {
  questionOptionId: number | null;
  answerText: string | null;
};

type DynamicOption = { id: number; text: string; value: string; hasTextInput: boolean };
type DynamicQuestion = {
  id: string;
  text: string;
  type: string;
  required: boolean;
  parentId: string | null;
  showIfValue: string | null;
  options: DynamicOption[];
};
type DynamicSection = { id: number; title: string; filledBy: string | null; questions: DynamicQuestion[] };
type DynamicDraft = Record<string, { text?: string; optionId?: number; multi?: string[] }>;

const INSURANCE_OUTCOMES = [
  { value: 'Khoi benh', label: 'Khỏi bệnh' },
  { value: 'Do', label: 'Đỡ' },
  { value: 'Khong do', label: 'Không đỡ' },
  { value: 'Nang hon', label: 'Nặng hơn' },
  { value: 'Chet', label: 'Tử vong (Chet)' },
  { value: 'Bien chung', label: 'Biến chứng' },
] as const;

function decodeRichStoredAnswers(data: unknown): RichFormAnswer[] {
  if (!Array.isArray(data)) throw new RequestError('malformed');
  return data.map(row => {
    if (!isRecord(row)) throw new RequestError('malformed');
    const qId = row.question_id != null ? String(row.question_id) : '';
    const answerText = typeof row.answer_text === 'string' ? row.answer_text : null;
    const optId = positiveInt(row.question_option_id) ?? null;
    return {
      id: positiveInt(row.id ?? row.answer_id) ?? 0,
      questionId: qId,
      questionCode: typeof row.question_code === 'string' ? row.question_code : qId || null,
      questionText: typeof row.question_text === 'string' ? row.question_text : typeof row.label === 'string' ? row.label : null,
      answerValue: row.answer_value ?? row.value ?? answerText ?? null,
      extraText: typeof row.extra_text === 'string' ? row.extra_text : typeof row.other_text === 'string' ? row.other_text : answerText,
      questionOptionId: optId,
      answerText,
    };
  });
}

function decodeTemplateSections(data: unknown): DynamicSection[] {
  if (!isRecord(data) || !Array.isArray(data.sections)) return [];
  return data.sections
    .filter(isRecord)
    .map(s => ({
      id: Number(s.section_id ?? 0),
      title: String(s.title ?? ''),
      filledBy: typeof s.filled_by === 'string' ? s.filled_by : null,
      order: Number(s.order ?? 0),
      questions: (Array.isArray(s.questions) ? s.questions : [])
        .filter(isRecord)
        .filter(q => String(q.type_question ?? 'text').toLowerCase() !== 'group_questions')
        .map(q => {
          const showIf = isRecord(q.show_if_answer) ? q.show_if_answer.value : undefined;
          return {
            id: String(q.question_id ?? ''),
            text: String(q.question_text ?? ''),
            type: String(q.type_question ?? 'text').toLowerCase(),
            required: Boolean(q.is_required),
            order: Number(q.order ?? 0),
            parentId: typeof q.parent_question_id === 'string' ? q.parent_question_id : null,
            showIfValue: typeof showIf === 'string' || typeof showIf === 'number' ? String(showIf) : null,
            options: (Array.isArray(q.options) ? q.options : [])
              .filter(isRecord)
              .map(o => ({
                id: Number(o.id ?? 0),
                text: String(o.option_text ?? ''),
                value: String(o.option_value ?? ''),
                order: Number(o.order ?? 0),
                hasTextInput: Boolean(o.has_text_input),
              }))
              .sort((a, b) => a.order - b.order),
          };
        })
        .sort((a, b) => a.order - b.order),
    }))
    .sort((a, b) => a.order - b.order);
}

function computeVisibleIds(sections: DynamicSection[], draft: DynamicDraft): Set<string> {
  const byId = new Map<string, DynamicQuestion>();
  sections.forEach(s => s.questions.forEach(q => byId.set(q.id, q)));
  const cache = new Map<string, boolean>();
  function shows(q: DynamicQuestion): boolean {
    const cached = cache.get(q.id);
    if (cached !== undefined) return cached;
    cache.set(q.id, true);
    const parent = q.parentId ? byId.get(q.parentId) : undefined;
    if (!parent) return true;
    const parentVal = draft[parent.id];
    let matched = q.showIfValue === null;
    if (!matched && parentVal && q.showIfValue !== null) {
      if (parent.options.length > 0 && (parent.type.includes('multi') || parent.type.includes('checkbox'))) {
        matched = (parentVal.multi ?? []).includes(q.showIfValue);
      } else if (parent.options.length > 0) {
        matched = parent.options.some(o => o.id === parentVal.optionId && o.value === q.showIfValue);
      } else {
        matched = (parentVal.text ?? '').trim() === q.showIfValue;
      }
    }
    const res = shows(parent) && matched;
    cache.set(q.id, res);
    return res;
  }
  const out = new Set<string>();
  byId.forEach(q => {
    if (shows(q)) out.add(q.id);
  });
  return out;
}

function buildDraftFromAnswers(answers: RichFormAnswer[], sections: DynamicSection[]): DynamicDraft {
  const qMap = new Map<string, DynamicQuestion>();
  sections.forEach(s => s.questions.forEach(q => qMap.set(q.id, q)));
  const draft: DynamicDraft = {};
  for (const a of answers) {
    if (!a.questionId) continue;
    const q = qMap.get(a.questionId);
    const entry: DynamicDraft[string] = {};
    if (q?.type === 'radio') {
      if (a.questionOptionId != null) {
        entry.optionId = a.questionOptionId;
      } else if (typeof a.answerValue === 'string') {
        const matched = q.options.find(o => o.value === a.answerValue);
        if (matched) entry.optionId = matched.id;
      }
      if (a.answerText) entry.text = a.answerText;
    } else if (q?.type === 'checkbox') {
      if (Array.isArray(a.answerValue)) entry.multi = a.answerValue.map(String);
      if (a.answerText) entry.text = a.answerText;
    } else if (q?.type === 'number') {
      if (a.answerValue != null && a.answerValue !== '') entry.text = String(a.answerValue);
    } else {
      if (a.answerText != null) entry.text = a.answerText;
      else if (typeof a.answerValue === 'string') entry.text = a.answerValue;
      else if (typeof a.answerValue === 'number') entry.text = String(a.answerValue);
      else if (Array.isArray(a.answerValue)) entry.multi = a.answerValue.map(String);
      if (a.questionOptionId != null) entry.optionId = a.questionOptionId;
    }
    draft[a.questionId] = entry;
  }
  return draft;
}

function formatAnswerValue(val: unknown): string {
  if (val == null || val === '') return '—';
  if (typeof val === 'boolean') return val ? 'Có' : 'Không';
  if (Array.isArray(val)) return val.map(v => String(v)).join(', ');
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
}

function toDatetimeLocal(iso: string | null): string {
  if (!iso) return '';
  const m = iso.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})/);
  return m ? m[1]! : '';
}

export function TabAdmin({
  record,
  detail,
  patient,
  classificationText,
  isClosed,
  onRecordUpdated,
  onRecordDeleted,
  onRefreshAdmin,
  onZoomImage,
}: Props) {
  const { client } = useSession();
  const { pushToast } = useToast();
  const closed = isClosed ?? (record.status === 'completed' || record.status === 'cancelled');

  // Status & delete record (A75 / A62)
  const [recordStatus, setRecordStatus] = useState(record.status ?? 'pending');
  const [savingStatus, setSavingStatus] = useState(false);
  const [confirmCloseStatus, setConfirmCloseStatus] = useState<'completed' | 'cancelled' | null>(null);
  const [confirmDeleteRecord, setConfirmDeleteRecord] = useState(false);
  const [deletingRecord, setDeletingRecord] = useState(false);

  // Editable General Info (A75)
  const [referral, setReferral] = useState(record.referralDiagnosis ?? '');
  const [initialClinic, setInitialClinic] = useState(record.initialClinicDiagnosis ?? '');
  const [onsetWeeks, setOnsetWeeks] = useState(record.onsetDurationWeeks != null ? String(record.onsetDurationWeeks) : '');
  const [firstExamAt, setFirstExamAt] = useState(toDatetimeLocal(record.firstExaminationAt));
  const [outStartDate, setOutStartDate] = useState(record.outpatientTreatmentStartDate?.slice(0, 10) ?? '');
  const [outEndDate, setOutEndDate] = useState(record.outpatientTreatmentEndDate?.slice(0, 10) ?? '');
  const [insuranceOutcome, setInsuranceOutcome] = useState(record.insuranceTreatmentOutcome ?? '');
  const [treatedBefore, setTreatedBefore] = useState(Boolean(record.treatedBeforeFirstVisit));
  const [familyHistory, setFamilyHistory] = useState(record.familyHistory ?? '');
  const [familyDetails, setFamilyDetails] = useState(record.familyHistoryDetails ?? '');
  const [savingGeneral, setSavingGeneral] = useState(false);
  const [generalError, setGeneralError] = useState('');

  // Dynamic form (FB01 + FB03 + FB04 + AI01/AI02/AI03) & Red Alert history (A55)
  const [answers, setAnswers] = useState<RichFormAnswer[]>([]);
  const [answerImages, setAnswerImages] = useState<Record<number, AnswerImageItem[]>>({});
  const [templateSections, setTemplateSections] = useState<DynamicSection[]>([]);
  const [formDraft, setFormDraft] = useState<DynamicDraft>({});
  const [savingForm, setSavingForm] = useState(false);
  const [formError, setFormError] = useState('');
  const [uploadingQId, setUploadingQId] = useState<string | null>(null);
  const [deletingImgId, setDeletingImgId] = useState<number | null>(null);
  const [redAlerts, setRedAlerts] = useState<RedAlertHistoryItem[]>([]);
  const [loadingExtra, setLoadingExtra] = useState(true);

  useEffect(() => {
    setRecordStatus(record.status ?? 'pending');
    setReferral(record.referralDiagnosis ?? '');
    setInitialClinic(record.initialClinicDiagnosis ?? '');
    setOnsetWeeks(record.onsetDurationWeeks != null ? String(record.onsetDurationWeeks) : '');
    setFirstExamAt(toDatetimeLocal(record.firstExaminationAt));
    setOutStartDate(record.outpatientTreatmentStartDate?.slice(0, 10) ?? '');
    setOutEndDate(record.outpatientTreatmentEndDate?.slice(0, 10) ?? '');
    setInsuranceOutcome(record.insuranceTreatmentOutcome ?? '');
    setTreatedBefore(Boolean(record.treatedBeforeFirstVisit));
    setFamilyHistory(record.familyHistory ?? '');
    setFamilyDetails(record.familyHistoryDetails ?? '');
    setGeneralError('');
  }, [
    record.recordId,
    record.status,
    record.referralDiagnosis,
    record.initialClinicDiagnosis,
    record.onsetDurationWeeks,
    record.firstExaminationAt,
    record.outpatientTreatmentStartDate,
    record.outpatientTreatmentEndDate,
    record.insuranceTreatmentOutcome,
    record.treatedBeforeFirstVisit,
    record.familyHistory,
    record.familyHistoryDetails,
  ]);

  const templateId = detail?.templateId ?? null;

  useEffect(() => {
    let active = true;
    setLoadingExtra(true);
    setAnswers([]);
    setAnswerImages({});
    setTemplateSections([]);
    setFormDraft({});
    setFormError('');
    setRedAlerts([]);

    void Promise.allSettled([
      client.get('FB03', { path: { id: record.recordId } }, decodeRichStoredAnswers),
      client.get('A55', { query: { patient_id: record.patientId } }, decodeRedAlertHistory),
      templateId ? client.get('FB01', { path: { template_id: templateId } }, decodeTemplateSections) : Promise.resolve([]),
    ]).then(([ansRes, alertRes, tplRes]) => {
      if (!active) return;
      const loadedSections = tplRes.status === 'fulfilled' ? tplRes.value : [];
      setTemplateSections(loadedSections);

      if (ansRes.status === 'fulfilled') {
        setAnswers(ansRes.value);
        setFormDraft(buildDraftFromAnswers(ansRes.value, loadedSections));
        for (const a of ansRes.value) {
          if (!a.id) continue;
          void client
            .get('AI02', { path: { answer_id: a.id } }, decodeAnswerImages)
            .then(imgs => {
              if (active && imgs.length > 0) {
                setAnswerImages(prev => ({ ...prev, [a.id]: imgs }));
              }
            })
            .catch(() => {});
        }
      }
      if (alertRes.status === 'fulfilled') {
        setRedAlerts(alertRes.value);
      }
      setLoadingExtra(false);
    });

    return () => {
      active = false;
    };
  }, [client, record.recordId, record.patientId, templateId]);

  const visibleIds = useMemo(() => computeVisibleIds(templateSections, formDraft), [templateSections, formDraft]);
  const answerByQuestionId = useMemo(() => {
    const map = new Map<string, RichFormAnswer>();
    for (const a of answers) {
      if (a.questionId) map.set(a.questionId, a);
    }
    return map;
  }, [answers]);

  async function commitRecordStatus(nextStatus: string) {
    if (savingStatus || nextStatus === record.status) return;
    setSavingStatus(true);
    try {
      const updated = await client.write(
        'A75',
        { path: { id: record.recordId }, body: { status: nextStatus } },
        decodeMedicalRecord,
      );
      setConfirmCloseStatus(null);
      onRecordUpdated(preservePatientName(updated, record.fullName));
      pushToast(`Đã cập nhật trạng thái hồ sơ #${record.recordId} thành ${nextStatus}.`, 'ok');
    } catch (err) {
      setConfirmCloseStatus(null);
      pushToast(describeError(err, 'Không thể cập nhật trạng thái hồ sơ.'), 'err');
    } finally {
      setSavingStatus(false);
    }
  }

  function requestSaveStatus() {
    if (closed || savingStatus || recordStatus === record.status) return;
    if (recordStatus === 'completed' || recordStatus === 'cancelled') {
      setConfirmCloseStatus(recordStatus);
      return;
    }
    void commitRecordStatus(recordStatus);
  }

  async function deleteRecordConfirmed() {
    if (deletingRecord || closed) return;
    setDeletingRecord(true);
    try {
      await client.write('A62', { path: { id: record.recordId } }, () => undefined);
      setConfirmDeleteRecord(false);
      pushToast(`Đã xóa hồ sơ #${record.recordId}.`, 'ok');
      onRecordDeleted?.(record.recordId);
    } catch (err) {
      setConfirmDeleteRecord(false);
      pushToast(describeError(err, 'Không thể xóa hồ sơ bệnh án.'), 'err');
    } finally {
      setDeletingRecord(false);
    }
  }

  async function saveGeneralInfo() {
    if (savingGeneral || closed) return;
    setGeneralError('');

    if (onsetWeeks.trim() !== '') {
      const w = Number(onsetWeeks);
      if (!Number.isFinite(w) || w < 0) {
        setGeneralError('Thời gian khởi phát (tuần) phải là số không âm.');
        return;
      }
    }
    if (outStartDate && outEndDate && outEndDate < outStartDate) {
      setGeneralError('Ngày kết thúc điều trị ngoại trú không được trước ngày bắt đầu.');
      return;
    }
    if (familyHistory === 'Co' && !familyDetails.trim()) {
      setGeneralError('Khi chọn tiền sử gia đình "Có", vui lòng nhập mô tả chi tiết.');
      return;
    }

    const body: Record<string, unknown> = {};
    if (referral.trim() !== (record.referralDiagnosis ?? '').trim() && referral.trim()) {
      body.referral_diagnosis = referral.trim();
    }
    if (initialClinic.trim() !== (record.initialClinicDiagnosis ?? '').trim() && initialClinic.trim()) {
      body.initial_clinic_diagnosis = initialClinic.trim();
    }
    if (onsetWeeks.trim() !== '') {
      const w = Number(onsetWeeks);
      if (w !== record.onsetDurationWeeks) body.onset_duration_weeks = w;
    }
    if (firstExamAt && firstExamAt !== toDatetimeLocal(record.firstExaminationAt)) {
      body.first_examination_at = new Date(firstExamAt).toISOString();
    }
    if (outStartDate && outStartDate !== (record.outpatientTreatmentStartDate?.slice(0, 10) ?? '')) {
      body.outpatient_treatment_start_date = outStartDate;
    }
    if (outEndDate && outEndDate !== (record.outpatientTreatmentEndDate?.slice(0, 10) ?? '')) {
      body.outpatient_treatment_end_date = outEndDate;
    }
    if (insuranceOutcome && insuranceOutcome !== (record.insuranceTreatmentOutcome ?? '')) {
      body.insurance_treatment_outcome = insuranceOutcome;
    }
    if (treatedBefore !== Boolean(record.treatedBeforeFirstVisit)) {
      body.treated_before_first_visit = treatedBefore;
    }
    if (
      familyHistory &&
      (familyHistory !== (record.familyHistory ?? '') ||
        (familyHistory === 'Co' && familyDetails.trim() !== (record.familyHistoryDetails ?? '').trim()))
    ) {
      body.family_history = familyHistory;
      if (familyHistory === 'Co') {
        body.family_history_details = familyDetails.trim();
      }
    }

    if (Object.keys(body).length === 0) {
      setGeneralError('Chưa có thay đổi mới để lưu.');
      return;
    }

    setSavingGeneral(true);
    try {
      const updated = await client.write('A75', { path: { id: record.recordId }, body }, decodeMedicalRecord);
      onRecordUpdated(preservePatientName(updated, record.fullName));
      pushToast('Đã lưu thông tin chung & chẩn đoán hồ sơ.', 'ok');
    } catch (err) {
      setGeneralError(describeError(err, 'Không thể lưu thông tin chung của hồ sơ.'));
    } finally {
      setSavingGeneral(false);
    }
  }

  async function ensureAnswerIdForQuestion(q: DynamicQuestion): Promise<number> {
    const existing = answerByQuestionId.get(q.id);
    if (existing && existing.id > 0) return existing.id;

    const item: Record<string, unknown> =
      q.type === 'image_upload'
        ? { question_id: q.id }
        : { question_id: q.id, answer_text: formDraft[q.id]?.text?.trim() || null };
    await client.write('FB04', { path: { id: record.recordId }, body: { answers: [item] } }, () => ({}));
    const refreshed = await client.get('FB03', { path: { id: record.recordId } }, decodeRichStoredAnswers);
    setAnswers(refreshed);
    const created = refreshed.find(a => a.questionId === q.id);
    if (!created || !created.id) {
      throw new Error('Không khởi tạo được câu trả lời cho ảnh.');
    }
    return created.id;
  }

  async function handleAnswerImageUpload(q: DynamicQuestion, e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || closed || uploadingQId) return;
    if (file.size > 5 * 1024 * 1024) {
      setFormError('Ảnh vượt quá 5 MB. Hãy chọn ảnh nhỏ hơn.');
      return;
    }
    setUploadingQId(q.id);
    setFormError('');
    try {
      const answerId = await ensureAnswerIdForQuestion(q);
      const fd = new FormData();
      fd.append('file', file);
      fd.append('record_id', String(record.recordId));
      fd.append('purpose_category', 'answer_image');
      const att = await client.write('A99', { body: fd }, decodeAttachment);
      await client.write(
        'AI01',
        { body: { answer_id: answerId, attachment_id: att.attachmentId } },
        () => ({}),
      );
      const imgs = await client.get('AI02', { path: { answer_id: answerId } }, decodeAnswerImages);
      setAnswerImages(prev => ({ ...prev, [answerId]: imgs }));
      pushToast('Đã tải ảnh lên câu hỏi biểu mẫu.', 'ok');
    } catch (err) {
      setFormError(describeError(err, 'Không tải được ảnh cho câu hỏi này.'));
    } finally {
      setUploadingQId(null);
    }
  }

  async function handleAnswerImageDelete(answerId: number, imageId: number) {
    if (closed || deletingImgId) return;
    setDeletingImgId(imageId);
    setFormError('');
    try {
      await client.write('AI03', { path: { id: imageId } }, () => undefined);
      setAnswerImages(prev => ({
        ...prev,
        [answerId]: (prev[answerId] ?? []).filter(im => im.id !== imageId),
      }));
      pushToast('Đã xóa ảnh câu trả lời.');
    } catch (err) {
      setFormError(describeError(err, 'Không thể xóa ảnh câu trả lời.'));
    } finally {
      setDeletingImgId(null);
    }
  }

  async function saveDynamicForm() {
    if (savingForm || closed || templateSections.length === 0) return;
    setFormError('');

    // Enforce required validation on visible questions
    const missingRequired: string[] = [];
    for (const s of templateSections) {
      for (const q of s.questions) {
        if (q.type === 'label' || q.type === 'group_questions' || !visibleIds.has(q.id) || !q.required) continue;
        const v = formDraft[q.id] ?? {};
        const ans = answerByQuestionId.get(q.id);
        const imgs = ans?.id ? (answerImages[ans.id] ?? []) : [];
        let ok = false;
        if (q.type === 'image_upload') ok = imgs.length > 0;
        else if (q.type === 'mix_text_image') ok = Boolean(v.text?.trim()) || imgs.length > 0;
        else if (q.type === 'checkbox' || q.type.includes('multi')) ok = (v.multi?.length ?? 0) > 0;
        else if (q.type === 'radio' || q.options.length > 0) ok = v.optionId !== undefined;
        else ok = Boolean(v.text?.trim());
        if (!ok) missingRequired.push(q.text || q.id);
      }
    }
    if (missingRequired.length > 0) {
      setFormError(
        `Vui lòng điền các câu hỏi bắt buộc: ${missingRequired.slice(0, 4).join(', ')}${missingRequired.length > 4 ? ` (+${missingRequired.length - 4} mục)` : ''}.`,
      );
      return;
    }

    const items: Record<string, unknown>[] = [];
    for (const s of templateSections) {
      for (const q of s.questions) {
        if (q.type === 'label' || q.type === 'group_questions') continue;
        const visible = visibleIds.has(q.id);
        const v = formDraft[q.id] ?? {};

        if (!visible) {
          // Task 7.19: Send empty values for hidden conditional questions so BE clears stale answers
          if (q.type === 'image_upload') continue;
          if (q.type === 'number') {
            items.push({ question_id: q.id, answer_value: null });
          } else if (q.type === 'checkbox' || q.type.includes('multi')) {
            items.push({ question_id: q.id, answer_value: [] });
          } else if (q.type === 'radio' || q.options.length > 0) {
            items.push({ question_id: q.id, question_option_id: null });
          } else {
            items.push({ question_id: q.id, answer_text: null });
          }
          continue;
        }

        if (q.type === 'image_upload') {
          items.push({ question_id: q.id });
        } else if (q.type === 'mix_text_image') {
          items.push({ question_id: q.id, answer_text: v.text?.trim() || null });
        } else if (q.type === 'number') {
          if (v.text?.trim()) {
            const num = Number(v.text.trim());
            if (!Number.isFinite(num)) {
              setFormError(`Câu hỏi "${q.text}" phải nhập một số hợp lệ.`);
              return;
            }
            items.push({ question_id: q.id, answer_value: num });
          } else {
            items.push({ question_id: q.id, answer_value: null });
          }
        } else if (q.type === 'checkbox' || q.type.includes('multi')) {
          const selected = v.multi ?? [];
          if (selected.length > 0) {
            const allowsExtra = q.options.some(o => selected.includes(o.value) && o.hasTextInput);
            items.push({
              question_id: q.id,
              answer_value: selected,
              ...(allowsExtra && v.text?.trim() ? { answer_text: v.text.trim() } : {}),
            });
          } else {
            items.push({ question_id: q.id, answer_value: [] });
          }
        } else if (q.type === 'radio' || q.options.length > 0) {
          if (v.optionId !== undefined) {
            const chosen = q.options.find(o => o.id === v.optionId);
            items.push({
              question_id: q.id,
              question_option_id: v.optionId,
              ...(chosen?.hasTextInput && v.text?.trim() ? { answer_text: v.text.trim() } : {}),
            });
          } else {
            items.push({ question_id: q.id, question_option_id: null });
          }
        } else {
          items.push({ question_id: q.id, answer_text: v.text?.trim() || null });
        }
      }
    }

    if (items.length === 0) return;

    setSavingForm(true);
    try {
      await client.write('FB04', { path: { id: record.recordId }, body: { answers: items } }, () => ({}));
      const refreshed = await client.get('FB03', { path: { id: record.recordId } }, decodeRichStoredAnswers);
      setAnswers(refreshed);
      pushToast('Đã lưu câu trả lời biểu mẫu động.', 'ok');
    } catch (err) {
      setFormError(describeError(err, 'Không thể lưu biểu mẫu động.'));
    } finally {
      setSavingForm(false);
    }
  }

  const bhytExpired =
    patient?.healthInsuranceExpiryDate && patient.healthInsuranceExpiryDate.slice(0, 10) < todayIso();

  return (
    <div className="pane">
      {closed && (
        <div className="alert warn" style={{ marginBottom: 12 }}>
          <span>🔒</span>
          <div>
            Hồ sơ bệnh án đã đóng (<b>{record.status === 'completed' ? 'Hoàn tất' : 'Đã hủy'}</b>). Các thao tác chỉnh sửa
            và xóa trên hồ sơ đã bị khóa.
          </div>
        </div>
      )}

      {/* Card 1: Hồ sơ */}
      <section className="card">
        <header className="card-h">
          <h3>Hồ sơ</h3>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <select
              aria-label="Trạng thái hồ sơ"
              value={recordStatus}
              disabled={closed}
              onChange={e => setRecordStatus(e.target.value)}
            >
              <option value="draft">Nháp (draft)</option>
              <option value="pending">Chờ xử lý (pending)</option>
              <option value="in_progress">Đang xử lý (in_progress)</option>
              <option value="completed">Hoàn tất (completed)</option>
              <option value="cancelled">Đã hủy (cancelled)</option>
            </select>
            <button
              type="button"
              className="btn sec sm"
              disabled={closed || savingStatus || recordStatus === record.status}
              onClick={requestSaveStatus}
            >
              {savingStatus ? 'Đang lưu…' : 'Cập nhật trạng thái'}
            </button>
            <button
              type="button"
              className="btn ghost sm"
              style={{ color: closed ? 'var(--disabled)' : 'var(--err)' }}
              disabled={closed}
              onClick={() => setConfirmDeleteRecord(true)}
            >
              Xóa hồ sơ
            </button>
          </div>
        </header>
        <div className="grid">
          <div className="fld">
            <div className="lbl">
              <span>Mã bệnh nhân</span>
              <span className="src his">HIS</span>
            </div>
            <input type="text" readOnly value={`#${record.patientId}${patient?.hisCode ? ` · HIS: ${patient.hisCode}` : ''}`} />
          </div>
          <div className="fld">
            <div className="lbl">
              <span>Mã hồ sơ</span>
              <span className="src auto">Tự động</span>
            </div>
            <input type="text" readOnly value={`#${record.recordId} · ${record.recordType}${templateId ? ` · Mẫu ${templateId}` : ''}`} />
          </div>
          <div className="fld">
            <div className="lbl">
              <span>Phân loại</span>
              <span className="src auto">Tự động</span>
            </div>
            <div className={`pill cls ${classificationText ? '' : 'none'}`}>
              {classificationText ? `🩺 ${classificationText}` : 'Chưa có chẩn đoán xác định'}
            </div>
            <div className="hint">Tự cập nhật theo Chẩn đoán xác định (mục 6)</div>
          </div>
        </div>
      </section>

      {/* Card 2: Thông tin hành chính */}
      <section className="card">
        <header className="card-h">
          <h3>Thông tin hành chính</h3>
          <button type="button" className="btn sec sm" onClick={onRefreshAdmin}>
            <Icon name="refresh" size={15} />
            Đồng bộ lại từ hệ thống
          </button>
        </header>

        <div className="subh">Thông tin cá nhân</div>
        <div className="grid">
          <div className="fld">
            <div className="lbl">
              <span>Họ và tên</span>
              <span className="src his">HIS</span>
            </div>
            <input type="text" readOnly value={patient?.fullName ?? record.fullName} />
          </div>
          <div className="fld">
            <div className="lbl">
              <span>Mã HIS</span>
              <span className="src his">HIS</span>
            </div>
            <input type="text" readOnly value={patient?.hisCode ?? 'Chưa cập nhật'} />
          </div>
          <div className="fld">
            <div className="lbl">
              <span>Năm sinh</span>
              <span className="src his">HIS</span>
            </div>
            <input
              type="text"
              readOnly
              value={
                patient?.yearOfBirth
                  ? `${patient.yearOfBirth} (${ageFromYearOrDate(patient.yearOfBirth)})`
                  : 'Chưa cập nhật'
              }
            />
          </div>
          <div className="fld">
            <div className="lbl">
              <span>Giới tính</span>
              <span className="src his">HIS</span>
            </div>
            <input type="text" readOnly value={patient?.gender ?? 'Chưa cập nhật'} />
          </div>
          <div className="fld">
            <div className="lbl">
              <span>Số điện thoại</span>
              <span className="src his">HIS</span>
            </div>
            <input type="text" readOnly value={patient?.phone ?? 'Chưa cập nhật'} />
          </div>
          <div className="fld">
            <div className="lbl">
              <span>Nghề nghiệp</span>
              <span className="src his">HIS</span>
            </div>
            <input type="text" readOnly value={occupationLabel(patient?.occupation ?? null) ?? 'Chưa cập nhật'} />
          </div>
          <div className="fld">
            <div className="lbl">
              <span>Dân tộc</span>
              <span className="src his">HIS</span>
            </div>
            <input type="text" readOnly value={patient?.ethnicity ?? 'Chưa cập nhật'} />
          </div>
          <div className="fld">
            <div className="lbl">
              <span>Nơi làm việc</span>
              <span className="src his">HIS</span>
            </div>
            <input type="text" readOnly value={patient?.workplace ?? 'Chưa cập nhật'} />
          </div>
        </div>

        <div className="subh">Địa chỉ</div>
        <div className="grid">
          <div className="fld">
            <div className="lbl"><span>Số nhà, thôn, phố</span><span className="src his">HIS</span></div>
            <input type="text" readOnly value={patient?.streetAddress ?? 'Chưa cập nhật'} />
          </div>
          <div className="fld">
            <div className="lbl"><span>Xã / phường</span><span className="src his">HIS</span></div>
            <input type="text" readOnly value={patient?.wardCommune ?? 'Chưa cập nhật'} />
          </div>
          <div className="fld">
            <div className="lbl"><span>Tỉnh / thành phố</span><span className="src his">HIS</span></div>
            <input type="text" readOnly value={patient?.provinceCity ?? 'Chưa cập nhật'} />
          </div>
        </div>

        <div className="subh">Bảo hiểm y tế &amp; Người nhà</div>
        <div className="grid">
          <div className="fld">
            <div className="lbl"><span>Số thẻ BHYT</span><span className="src his">HIS</span></div>
            <input type="text" readOnly value={patient?.healthInsuranceNumber ?? 'Chưa cập nhật'} />
          </div>
          <div className="fld">
            <div className="lbl"><span>BHYT giá trị đến</span><span className="src his">HIS</span></div>
            <input type="text" readOnly value={formatDateVn(patient?.healthInsuranceExpiryDate)} />
            {patient?.healthInsuranceExpiryDate && (
              <div className="hint">
                <span className={`sev ${bhytExpired ? 'r' : 'g'}`}>
                  {bhytExpired ? 'Thẻ BHYT đã hết hạn' : 'Còn hiệu lực'}
                </span>
              </div>
            )}
          </div>
          <div className="fld">
            <div className="lbl"><span>Người nhà – họ tên</span><span className="src his">HIS</span></div>
            <input type="text" readOnly value={patient?.emergencyContactName ?? 'Chưa cập nhật'} />
          </div>
          <div className="fld">
            <div className="lbl"><span>Người nhà – SĐT</span><span className="src his">HIS</span></div>
            <input type="text" readOnly value={patient?.emergencyContactPhone ?? 'Chưa cập nhật'} />
          </div>
        </div>
      </section>

      {/* Card 3: Thông tin chung hồ sơ & Chẩn đoán tuyến trước (A75) */}
      <section className="card">
        <header className="card-h">
          <h3>Thông tin chung hồ sơ &amp; Chẩn đoán tuyến trước (A75)</h3>
          <button type="button" className="btn sm" disabled={closed || savingGeneral} onClick={() => void saveGeneralInfo()}>
            {savingGeneral ? 'Đang lưu…' : 'Lưu thông tin chung'}
          </button>
        </header>
        {generalError && (
          <div className="alert err">
            <span>⚠</span>
            <div>{generalError}</div>
          </div>
        )}
        <div className="grid-2" style={{ marginBottom: 12 }}>
          <div className="fld">
            <label className="lbl" htmlFor="ref-diag">
              <span>Chẩn đoán tuyến trước</span>
              <span className="src bs">BS sửa</span>
            </label>
            <textarea
              id="ref-diag"
              rows={2}
              disabled={closed}
              value={referral}
              onChange={e => setReferral(e.target.value)}
              placeholder="Nhập chẩn đoán của cơ sở chuyển tuyến…"
            />
          </div>
          <div className="fld">
            <label className="lbl" htmlFor="init-diag">
              <span>Chẩn đoán ban đầu tại phòng khám</span>
              <span className="src bs">BS sửa</span>
            </label>
            <textarea
              id="init-diag"
              rows={2}
              disabled={closed}
              value={initialClinic}
              onChange={e => setInitialClinic(e.target.value)}
              placeholder="Nhập chẩn đoán ban đầu tại phòng khám…"
            />
          </div>
        </div>

        <div className="grid">
          <div className="fld">
            <label className="lbl" htmlFor="gen-weeks">
              <span>Thời gian khởi phát (tuần)</span>
            </label>
            <div className="ig">
              <input
                id="gen-weeks"
                type="number"
                min={0}
                step="0.5"
                disabled={closed}
                value={onsetWeeks}
                onChange={e => setOnsetWeeks(e.target.value)}
              />
              <span className="sfx">tuần</span>
            </div>
          </div>
          <div className="fld">
            <label className="lbl" htmlFor="gen-first-exam">
              <span>Thời điểm khám lần đầu</span>
            </label>
            <input
              id="gen-first-exam"
              type="datetime-local"
              disabled={closed}
              value={firstExamAt}
              onChange={e => setFirstExamAt(e.target.value)}
            />
          </div>
          <div className="fld">
            <label className="lbl" htmlFor="gen-out-start">
              <span>Bắt đầu điều trị ngoại trú</span>
            </label>
            <input
              id="gen-out-start"
              type="date"
              disabled={closed}
              value={outStartDate}
              onChange={e => setOutStartDate(e.target.value)}
            />
          </div>
          <div className="fld">
            <label className="lbl" htmlFor="gen-out-end">
              <span>Kết thúc điều trị ngoại trú</span>
            </label>
            <input
              id="gen-out-end"
              type="date"
              disabled={closed}
              value={outEndDate}
              onChange={e => setOutEndDate(e.target.value)}
            />
          </div>
          <div className="fld">
            <label className="lbl" htmlFor="gen-ins-out">
              <span>Kết quả điều trị bảo hiểm</span>
            </label>
            <select
              id="gen-ins-out"
              disabled={closed}
              value={insuranceOutcome}
              onChange={e => setInsuranceOutcome(e.target.value)}
            >
              <option value="">— Chọn kết quả —</option>
              {INSURANCE_OUTCOMES.map(o => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <div className="fld">
            <div className="lbl"><span>Điều trị trước khi đến khám</span></div>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
              <input
                type="checkbox"
                disabled={closed}
                checked={treatedBefore}
                onChange={e => setTreatedBefore(e.target.checked)}
              />
              Đã từng điều trị trước lần khám đầu
            </label>
          </div>
          <div className="fld">
            <label className="lbl" htmlFor="gen-fam">
              <span>Tiền sử gia đình</span>
            </label>
            <select
              id="gen-fam"
              disabled={closed}
              value={familyHistory}
              onChange={e => {
                setFamilyHistory(e.target.value);
                if (e.target.value !== 'Co') setFamilyDetails('');
              }}
            >
              <option value="">— Chưa chọn —</option>
              <option value="Co">Có</option>
              <option value="Khong">Không</option>
              <option value="Khong ro">Không rõ</option>
            </select>
          </div>
          {familyHistory === 'Co' && (
            <div className="fld">
              <label className="lbl" htmlFor="gen-fam-det">
                <span>Chi tiết tiền sử gia đình</span>
                <b className="req">*</b>
              </label>
              <input
                id="gen-fam-det"
                type="text"
                disabled={closed}
                value={familyDetails}
                onChange={e => setFamilyDetails(e.target.value)}
                placeholder="Ghi rõ thành viên và bệnh lý…"
              />
            </div>
          )}
        </div>
      </section>

      {/* Card 4: Biểu mẫu động / Bản tự khai bệnh nhân (FB01 + FB03 + FB04 + AI01/AI02/AI03) */}
      <ExpandableCard
        defaultExpanded={true}
        header={
          <h3>
            Biểu mẫu động &amp; Bản tự khai trước khám <span className="src bn">BN / BS</span>
          </h3>
        }
        badge={
          !loadingExtra && answers.length > 0 ? (
            <span className="st ok">{answers.length} mục</span>
          ) : undefined
        }
      >
        {formError && (
          <div className="alert err" style={{ marginBottom: 12 }}>
            <span>⚠</span>
            <div>{formError}</div>
          </div>
        )}

        {loadingExtra ? (
          <SkeletonPlaceholder variant="card" />
        ) : templateSections.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {templateSections
              .filter(sec => sec.questions.some(q => visibleIds.has(q.id)))
              .map(sec => (
                <div key={sec.id} className="card" style={{ marginBottom: 0 }}>
                  <div className="subh">
                    {sec.title}
                    {sec.filledBy && (
                      <span className={`src ${sec.filledBy === 'doctor' ? 'bs' : 'bn'}`} style={{ marginLeft: 8 }}>
                        {sec.filledBy === 'doctor' ? 'BS nhập' : 'BN nhập'}
                      </span>
                    )}
                  </div>
                  <div className="grid-2">
                    {sec.questions
                      .filter(q => visibleIds.has(q.id))
                      .map(q => {
                        const val = formDraft[q.id] ?? {};
                        const storedAns = answerByQuestionId.get(q.id);
                        const imgs = storedAns?.id ? (answerImages[storedAns.id] ?? []) : [];

                        if (q.type === 'group_questions') return null;

                        if (q.type === 'label') {
                          return (
                            <div key={q.id} className="fld" style={{ gridColumn: '1 / -1' }}>
                              <b>{q.text}</b>
                            </div>
                          );
                        }

                        if (q.type === 'image_upload' || q.type === 'mix_text_image') {
                          return (
                            <div key={q.id} className="fld" style={{ gridColumn: '1 / -1' }}>
                              <div className="lbl">
                                <span>
                                  {q.text}
                                  {q.required && <b className="req"> *</b>}
                                </span>
                              </div>
                              {q.type === 'mix_text_image' && (
                                <input
                                  type="text"
                                  disabled={closed}
                                  value={val.text ?? ''}
                                  style={{ marginBottom: 8 }}
                                  placeholder="Nhập nội dung mô tả…"
                                  onChange={e =>
                                    setFormDraft(cur => ({ ...cur, [q.id]: { ...cur[q.id], text: e.target.value } }))
                                  }
                                />
                              )}
                              <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                                {imgs.map(im => {
                                  const resolved = client.resolveMediaUrl(im.imageUrl);
                                  return (
                                    <div
                                      key={im.id}
                                      style={{
                                        position: 'relative',
                                        display: 'inline-flex',
                                        flexDirection: 'column',
                                        alignItems: 'center',
                                        gap: 4,
                                      }}
                                    >
                                      {resolved && (
                                        <img
                                          src={resolved}
                                          alt={im.fileName ?? q.text}
                                          style={{
                                            width: 64,
                                            height: 64,
                                            objectFit: 'cover',
                                            borderRadius: 8,
                                            cursor: 'zoom-in',
                                            border: '1px solid var(--line)',
                                          }}
                                          onClick={() => onZoomImage(resolved, q.text)}
                                        />
                                      )}
                                      {!closed && storedAns?.id ? (
                                        <button
                                          type="button"
                                          className="btn ghost sm"
                                          style={{ padding: '2px 6px', fontSize: 11, color: 'var(--err)' }}
                                          disabled={deletingImgId === im.id}
                                          onClick={() => void handleAnswerImageDelete(storedAns.id, im.id)}
                                        >
                                          {deletingImgId === im.id ? '…' : 'Xóa'}
                                        </button>
                                      ) : null}
                                    </div>
                                  );
                                })}
                                {!closed && (
                                  <label className="btn sec sm" style={{ cursor: 'pointer' }}>
                                    <Icon name="plus" size={14} />
                                    {uploadingQId === q.id ? 'Đang tải…' : 'Thêm ảnh'}
                                    <input
                                      type="file"
                                      accept="image/*"
                                      hidden
                                      disabled={uploadingQId !== null}
                                      onChange={e => void handleAnswerImageUpload(q, e)}
                                    />
                                  </label>
                                )}
                              </div>
                            </div>
                          );
                        }

                        if (q.options.length > 0 && (q.type.includes('multi') || q.type.includes('checkbox'))) {
                          const selected = val.multi ?? [];
                          const needsExtra = q.options.some(o => selected.includes(o.value) && o.hasTextInput);
                          return (
                            <div key={q.id} className="fld">
                              <div className="lbl">
                                <span>
                                  {q.text}
                                  {q.required && <b className="req"> *</b>}
                                </span>
                              </div>
                              <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
                                {q.options.map(o => {
                                  const checked = selected.includes(o.value);
                                  return (
                                    <label key={o.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                      <input
                                        type="checkbox"
                                        disabled={closed}
                                        checked={checked}
                                        onChange={e => {
                                          const next = e.target.checked
                                            ? o.value === 'khong_co'
                                              ? ['khong_co']
                                              : [...selected.filter(x => x !== 'khong_co'), o.value]
                                            : selected.filter(x => x !== o.value);
                                          setFormDraft(cur => ({ ...cur, [q.id]: { ...cur[q.id], multi: next } }));
                                        }}
                                      />
                                      {o.text}
                                    </label>
                                  );
                                })}
                              </div>
                              {needsExtra && (
                                <input
                                  type="text"
                                  disabled={closed}
                                  style={{ marginTop: 6 }}
                                  value={val.text ?? ''}
                                  placeholder="Ghi rõ thêm…"
                                  onChange={e =>
                                    setFormDraft(cur => ({ ...cur, [q.id]: { ...cur[q.id], text: e.target.value } }))
                                  }
                                />
                              )}
                            </div>
                          );
                        }

                        if (q.options.length > 0) {
                          const chosenOpt = q.options.find(o => o.id === val.optionId);
                          return (
                            <div key={q.id} className="fld">
                              <div className="lbl">
                                <span>
                                  {q.text}
                                  {q.required && <b className="req"> *</b>}
                                </span>
                              </div>
                              <select
                                disabled={closed}
                                value={val.optionId ?? ''}
                                onChange={e => {
                                  const nextOptId = e.target.value ? Number(e.target.value) : undefined;
                                  const nextOpt = q.options.find(o => o.id === nextOptId);
                                  setFormDraft(cur => ({
                                    ...cur,
                                    [q.id]: {
                                      ...cur[q.id],
                                      optionId: nextOptId,
                                      text: nextOpt?.hasTextInput ? cur[q.id]?.text ?? '' : '',
                                    },
                                  }));
                                }}
                              >
                                <option value="">— Chọn —</option>
                                {q.options.map(o => (
                                  <option key={o.id} value={o.id}>
                                    {o.text}
                                  </option>
                                ))}
                              </select>
                              {chosenOpt?.hasTextInput && (
                                <input
                                  type="text"
                                  disabled={closed}
                                  style={{ marginTop: 6 }}
                                  value={val.text ?? ''}
                                  placeholder="Ghi rõ thêm…"
                                  onChange={e =>
                                    setFormDraft(cur => ({ ...cur, [q.id]: { ...cur[q.id], text: e.target.value } }))
                                  }
                                />
                              )}
                            </div>
                          );
                        }

                        return (
                          <div key={q.id} className="fld">
                            <div className="lbl">
                              <span>
                                {q.text}
                                {q.required && <b className="req"> *</b>}
                              </span>
                            </div>
                            <input
                              type={q.type === 'number' ? 'number' : q.type === 'date' ? 'date' : 'text'}
                              step={q.type === 'number' ? 'any' : undefined}
                              disabled={closed}
                              value={val.text ?? ''}
                              onChange={e =>
                                setFormDraft(cur => ({ ...cur, [q.id]: { ...cur[q.id], text: e.target.value } }))
                              }
                            />
                          </div>
                        );
                      })}
                  </div>
                </div>
              ))}
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn sm" disabled={closed || savingForm} onClick={() => void saveDynamicForm()}>
                {savingForm ? 'Đang lưu biểu mẫu…' : 'Lưu biểu mẫu động'}
              </button>
            </div>
          </div>
        ) : answers.length === 0 ? (
          <div className="empty">Bệnh nhân chưa gửi bản tự khai cho bệnh án này.</div>
        ) : (
          <div className="tblwrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th style={{ width: '40%' }}>Câu hỏi / mục</th>
                  <th>Câu trả lời</th>
                  <th style={{ width: 160 }}>Ảnh đính kèm</th>
                </tr>
              </thead>
              <tbody>
                {answers.map(ans => {
                  const imgs = answerImages[ans.id] ?? [];
                  return (
                    <tr key={ans.id || ans.questionId}>
                      <td>
                        <b>{ans.questionText ?? ans.questionCode ?? `Câu hỏi ${ans.questionId}`}</b>
                      </td>
                      <td>
                        {formatAnswerValue(ans.answerValue)}
                        {ans.answerText && ans.answerText !== String(ans.answerValue ?? '') && (
                          <div className="muted sm">Ghi rõ: {ans.answerText}</div>
                        )}
                      </td>
                      <td>
                        {imgs.length === 0 ? (
                          <span className="muted sm">—</span>
                        ) : (
                          <div className="row" style={{ gap: 6 }}>
                            {imgs.map(im => {
                              const resolved = client.resolveMediaUrl(im.imageUrl);
                              if (!resolved) return null;
                              return (
                                <img
                                  key={im.id}
                                  src={resolved}
                                  alt={im.fileName ?? 'Ảnh tự khai'}
                                  style={{
                                    width: 48,
                                    height: 48,
                                    objectFit: 'cover',
                                    borderRadius: 6,
                                    cursor: 'zoom-in',
                                    border: '1px solid var(--line)',
                                  }}
                                  onClick={() => onZoomImage(resolved, ans.questionText ?? 'Ảnh tự khai')}
                                />
                              );
                            })}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </ExpandableCard>

      {/* Card 5: Lịch sử Báo động đỏ (A55) */}
      <ExpandableCard
        defaultExpanded={true}
        header={<h3>Lịch sử sàng lọc Báo động đỏ (A55)</h3>}
        badge={
          !loadingExtra && redAlerts.length > 0 ? (
            <span className="st cap">{redAlerts.length} lượt</span>
          ) : undefined
        }
      >
        {loadingExtra ? (
          <SkeletonPlaceholder variant="inline" />
        ) : redAlerts.length === 0 ? (
          <div className="empty">Chưa ghi nhận lượt sàng lọc báo động đỏ nào.</div>
        ) : (
          <div className="tblwrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Thời gian</th>
                  <th>Nguy cơ phản vệ</th>
                  <th>Dấu hiệu báo động đỏ</th>
                  <th>Định tuyến</th>
                  <th>Gọi cấp cứu</th>
                </tr>
              </thead>
              <tbody>
                {redAlerts.map(item => {
                  const flags = [
                    item.hasBreathingDifficulty && 'Khó thở / khò khè',
                    item.hasDizzinessOrChestTightness && 'Chóng mặt / tức ngực',
                    item.hasLipTongueOrThroatSwelling && 'Sưng môi / lưỡi / họng',
                    item.hasAbdominalPainOrPersistentVomiting && 'Đau bụng / nôn liên tục',
                  ].filter((x): x is string => Boolean(x));
                  return (
                    <tr key={item.sessionId}>
                      <td>{formatDateTimeVn(item.createdAt)}</td>
                      <td>
                        <span className={`sev ${item.hasAnaphylaxisRisk ? 'r' : 'g'}`}>
                          {item.hasAnaphylaxisRisk ? 'Có nguy cơ phản vệ' : 'Không nguy cơ'}
                        </span>
                      </td>
                      <td>
                        {flags.length === 0 ? (
                          <span className="muted sm">Không có dấu hiệu</span>
                        ) : (
                          <div className="row" style={{ gap: 4, flexWrap: 'wrap' }}>
                            {flags.map(f => (
                              <span key={f} className="sev r">
                                {f}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td>{item.routingResult ?? '—'}</td>
                      <td>
                        {item.emergencyCallConfirmed === true
                          ? 'Đã xác nhận gọi cấp cứu'
                          : item.emergencyCallConfirmed === false
                            ? 'Chưa gọi'
                            : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </ExpandableCard>

      <ConfirmDialog
        visible={confirmCloseStatus !== null}
        summary={confirmCloseStatus === 'completed' ? 'Đóng & Hoàn tất hồ sơ bệnh án?' : 'Hủy hồ sơ bệnh án?'}
        detail={`Chuyển trạng thái hồ sơ #${record.recordId} (${record.fullName}) sang "${confirmCloseStatus === 'completed' ? 'Hoàn tất (completed)' : 'Đã hủy (cancelled)'}" là thao tác không thể hoàn tác. Sau khi đóng, toàn bộ hồ sơ sẽ chuyển sang chế độ chỉ đọc.`}
        confirmLabel={confirmCloseStatus === 'completed' ? 'Xác nhận hoàn tất' : 'Xác nhận hủy hồ sơ'}
        danger
        busy={savingStatus}
        onCancel={() => setConfirmCloseStatus(null)}
        onConfirm={() => {
          if (confirmCloseStatus) void commitRecordStatus(confirmCloseStatus);
        }}
      />

      <ConfirmDialog
        visible={confirmDeleteRecord}
        summary="Xóa hồ sơ bệnh án"
        detail={`Bạn có chắc chắn muốn xóa hồ sơ #${record.recordId} (${record.fullName})? Thao tác này không thể hoàn tác.`}
        confirmLabel="Xóa hồ sơ"
        danger
        busy={deletingRecord}
        onCancel={() => setConfirmDeleteRecord(false)}
        onConfirm={() => void deleteRecordConfirmed()}
      />
    </div>
  );
}
