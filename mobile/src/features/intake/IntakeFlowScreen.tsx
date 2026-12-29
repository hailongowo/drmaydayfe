import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, Image, StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { useOfflineGuard } from '@/core/network/offline';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, shadows, space } from '@/design/tokens';
import { decodeAttachment, validateImageAsset } from '@/features/gallery/gallery';
import {
  decodePatientRecordPage,
  isRecordClosed,
  type PatientMedicalRecord,
  recordStatusLabel,
} from '@/features/visits/records';
import { createMultipartFile } from '@/platform/media/multipart';
import { openNearestHospital } from '@/platform/location/location';
import { ChoiceGroup } from '@/shared/forms/ChoiceGroup';
import { DateField } from '@/shared/forms/DateField';
import { Field } from '@/shared/forms/Field';
import { FieldLabel } from '@/shared/forms/FieldLabel';
import { haptics } from '@/shared/motion/haptics';
import { SPRINGS } from '@/shared/motion/springs';
import { useReduceMotion } from '@/shared/motion/useReduceMotion';
import { ActionButton } from '@/shared/ui/ActionButton';
import { IconButton } from '@/shared/ui/IconButton';
import { ProgressBar } from '@/shared/ui/ProgressBar';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { waitMinDelay, withMinDelay } from '@/shared/utils/reloadDelay';

import {
  ANAPHYLAXIS_HISTORY_OPTIONS,
  type AnswerImageItem,
  type AnswerValueMap,
  buildAnswerItems,
  chronicSubgroupGuidance,
  classifyBranch,
  decodeAnswerImageCreated,
  decodeAnswerImageList,
  decodeFormRecordCreated,
  decodeStoredAnswers,
  decodeTemplateListPage,
  decodeTemplateTree,
  DURATION_6_WEEKS_OPTIONS,
  evaluateStep3Risk,
  MANIFESTATION_OPTIONS,
  patientVisibleSections,
  type Step2Answers,
  type Step3Answers,
  storedAnswersToMap,
  type TemplateQuestion,
  type TemplateTree,
  toggleExclusiveMultiValues,
  UNDERLYING_RISK_CONDITIONS,
  validateSectionAnswers,
  visibleQuestionIds,
  WHEAL_DURATION_OPTIONS,
  YES_NO_UNKNOWN_OPTIONS,
} from './intake';

type Stage = 'step2' | 'step3' | 'acute_advice' | 'acute_form' | 'chronic_guidance' | 'done';

type Props = {
  client: ReturnType<typeof createClient>;
  existingRecordId?: number;
  templateId?: string;
  readOnly?: boolean;
  onBack: () => void;
  onCompleted?: (recordId: number, recordType: 'CAP' | 'MAN') => void;
  onOpenRecord?: (recordId: number) => void;
  onOpenDiary?: () => void;
  onOpenGallery?: (recordId: number) => void;
};

function defaultAnswerImageName(questionId: string) {
  return `answer_${questionId}_${Date.now()}.jpg`;
}

export function IntakeFlowScreen({
  client,
  existingRecordId,
  templateId = 'CAP_TU_KHAI',
  readOnly = false,
  onBack,
  onCompleted,
  onOpenRecord,
  onOpenDiary,
  onOpenGallery,
}: Props) {
  const [stage, setStage] = useState<Stage>(existingRecordId ? 'acute_form' : 'step2');
  const [checkingOpen, setCheckingOpen] = useState(
    () => !existingRecordId && !client.hasCached('A71', { query: { page: 1 } }),
  );
  const [checkOpenTick, setCheckOpenTick] = useState(0);
  const [openRecord, setOpenRecord] = useState<PatientMedicalRecord | null>(null);
  const [createdType, setCreatedType] = useState<'CAP' | 'MAN' | null>(null);
  const [step2, setStep2] = useState<Step2Answers>({
    manifestation: '',
    overSixWeeks: '',
    whealDuration: '',
  });
  const [step3, setStep3] = useState<Step3Answers>({
    suspectedFood: '',
    suspectedDrug: '',
    suspectedInsect: '',
    suspectedOther: '',
    previousSimilarReaction: '',
    anaphylaxisHistory: '',
    anaphylaxisDetails: '',
    underlyingConditions: [],
  });
  const [template, setTemplate] = useState<TemplateTree | null>(null);
  const [templateLoading, setTemplateLoading] = useState(false);
  const [templateError, setTemplateError] = useState('');
  const [sectionIdx, setSectionIdx] = useState(0);
  const [answers, setAnswers] = useState<AnswerValueMap>({});
  const [answerIds, setAnswerIds] = useState<Record<string, number>>({});
  const [answerImages, setAnswerImages] = useState<Record<string, AnswerImageItem[]>>({});
  const [questionErrors, setQuestionErrors] = useState<Record<string, string>>({});
  const [imageBusyQ, setImageBusyQ] = useState<string | null>(null);
  const [recordId, setRecordId] = useState<number | null>(existingRecordId ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [mapNotice, setMapNotice] = useState('');
  const reduced = useReduceMotion();
  const [doneScale] = useState(() => new Animated.Value(reduced ? 1 : 0.6));

  const live = useRef(true);
  const { guardOffline } = useOfflineGuard();

  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  useEffect(() => {
    if (stage !== 'done') {
      doneScale.setValue(reduced ? 1 : 0.6);
      return;
    }
    haptics.notification('success');
    if (reduced) {
      doneScale.setValue(1);
      return;
    }
    Animated.spring(doneScale, {
      toValue: 1,
      ...SPRINGS.dialog,
      useNativeDriver: true,
    }).start();
  }, [doneScale, reduced, stage]);

  useEffect(() => {
    if (existingRecordId) return;
    let active = true;
    const q = client.get('A71', { query: { page: 1 } }, decodePatientRecordPage);
    void (q.cached ? q.promise : withMinDelay(q.promise))
      .then(list => {
        if (!active) return;
        const current = list.find(r => !isRecordClosed(r.status)) ?? null;
        setOpenRecord(current);
      })
      .catch(() => {
        if (!active) return;
        setOpenRecord(null);
      })
      .finally(() => {
        if (active) setCheckingOpen(false);
      });
    return () => {
      active = false;
      q.release();
    };
  }, [client, existingRecordId, checkOpenTick]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (saving) return true;
      if (stage === 'step3') {
        setStage('step2');
      } else if (stage === 'acute_advice' || stage === 'chronic_guidance') {
        setStage('step3');
      } else if (stage === 'acute_form') {
        if (sectionIdx > 0) setSectionIdx(sectionIdx - 1);
        else if (existingRecordId || !template) onBack();
        else setStage('acute_advice');
      } else {
        onBack();
      }
      return true;
    });
    return () => sub.remove();
  }, [saving, stage, sectionIdx, existingRecordId, template, onBack]);

  const branch = classifyBranch(step2);
  const risk = evaluateStep3Risk(step2, step3);

  async function findNearestHospital() {
    if (guardOffline('Cần có kết nối mạng để tìm cơ sở y tế gần nhất.')) return;
    setMapNotice('');
    const res = await openNearestHospital();
    if (!res.opened) {
      setMapNotice('Không mở được ứng dụng bản đồ trên thiết bị.');
    }
  }

  async function loadAcuteTemplate(targetRecordId?: number | null) {
    const startedAt = Date.now();
    const defaultTemplateCached = client.hasCached('FB01', { path: { template_id: templateId } });
    const answersCached =
      !targetRecordId || client.hasCached('FB03', { path: { id: String(targetRecordId) } });
    if (!(defaultTemplateCached && answersCached)) {
      setTemplate(null);
      setTemplateLoading(true);
    }
    setTemplateError('');
    setStage('acute_form');
    let chosenTemplateId = templateId;
    if (!defaultTemplateCached) {
      const listQ = client.get('FB05', { query: { is_active: true, page: 1, limit: 20 } }, decodeTemplateListPage);
      try {
        const list = await listQ.promise;
        const matched = list.find(t => t.codeTemplate === templateId && t.isActive);
        if (matched) chosenTemplateId = matched.codeTemplate;
      } catch {
        // Fall back to default templateId if FB05 fails.
      } finally {
        listQ.release();
      }
    }

    const q = client.get('FB01', { path: { template_id: chosenTemplateId } }, decodeTemplateTree);
    const ansQ = targetRecordId
      ? client.get('FB03', { path: { id: String(targetRecordId) } }, decodeStoredAnswers)
      : null;
    const skipDelay = q.cached && (!ansQ || ansQ.cached);
    try {
      const [data, stored] = await Promise.all([
        q.promise,
        ansQ ? ansQ.promise : Promise.resolve(null),
      ]);
      if (!skipDelay) await waitMinDelay(startedAt);
      if (!live.current) return;
      const patientSections = patientVisibleSections(data);
      setTemplate({ ...data, sections: patientSections });
      if (stored && stored.length > 0) {
        setAnswers(storedAnswersToMap(stored));
        const idMap: Record<string, number> = {};
        for (const item of stored) idMap[item.questionId] = item.id;
        setAnswerIds(idMap);
        for (const item of stored) {
          const imgQ = client.get('AI02', { path: { answer_id: String(item.id) } }, decodeAnswerImageList);
          void imgQ.promise
            .then(imgs => {
              if (live.current && imgs.length > 0) {
                setAnswerImages(cur => ({ ...cur, [item.questionId]: imgs }));
              }
            })
            .catch(() => { })
            .finally(() => imgQ.release());
        }
      }
      setSectionIdx(0);
      setStage('acute_form');
    } catch {
      if (!skipDelay) await waitMinDelay(startedAt);
      if (!live.current) return;
      setTemplateError('Không tải được phiếu khai báo triệu chứng. Vui lòng thử lại.');
    } finally {
      q.release();
      ansQ?.release();
      if (live.current) setTemplateLoading(false);
    }
  }

  async function ensureAnswerIdForImage(question: TemplateQuestion): Promise<{ recId: number; ansId: number } | null> {
    if (!template) return null;
    let activeRecId = recordId;
    if (!activeRecId) {
      const created = await client.write(
        'FB02',
        { body: { template_id: template.codeTemplate, loai_benh_an: 'CAP' } },
        decodeFormRecordCreated,
      );
      activeRecId = created.medicalRecordId;
      if (!live.current) return null;
      setRecordId(activeRecId);
    }

    let ansId = answerIds[question.questionId];
    if (!ansId) {
      const qType = question.typeQuestion.toLowerCase();
      const visIds = visibleQuestionIds(template.sections, answers);
      const built = buildAnswerItems([question], answers, visIds, answerIds);
      const upsertItems =
        built.length > 0
          ? built
          : (qType === 'image_upload' || qType === 'mix_text_image'
            ? [{ question_id: question.questionId }]
            : []);
      if (upsertItems.length === 0) {
        setError('Hãy chọn hoặc nhập câu trả lời cho mục này trước khi đính kèm ảnh.');
        return null;
      }
      await client.write(
        'FB04',
        { path: { id: String(activeRecId) }, body: { answers: upsertItems } },
        () => ({}),
      );
      client.invalidate('FB03');
      const refetchedQ = client.get('FB03', { path: { id: String(activeRecId) } }, decodeStoredAnswers);
      try {
        const stored = await refetchedQ.promise;
        if (!live.current) return null;
        const idMap: Record<string, number> = {};
        for (const item of stored) idMap[item.questionId] = item.id;
        setAnswerIds(cur => ({ ...cur, ...idMap }));
        ansId = idMap[question.questionId];
      } finally {
        refetchedQ.release();
      }
    }
    if (!ansId) return null;
    return { recId: activeRecId, ansId };
  }

  async function attachImageToQuestion(question: TemplateQuestion, source: 'camera' | 'library') {
    if (imageBusyQ || saving || readOnly) return;
    if (guardOffline('Cần có kết nối mạng để đính kèm ảnh.')) return;
    const perm =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError(
        source === 'camera'
          ? 'Cần cấp quyền máy ảnh để chụp ảnh đính kèm.'
          : 'Cần cấp quyền thư viện ảnh để đính kèm ảnh.',
      );
      return;
    }
    const picked =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
    if (picked.canceled || !picked.assets[0]) return;
    const asset = picked.assets[0];
    const check = validateImageAsset({ mimeType: asset.mimeType, fileSize: asset.fileSize });
    if (!check.valid) {
      setError(check.error);
      return;
    }
    setImageBusyQ(question.questionId);
    setError('');
    try {
      const ensured = await ensureAnswerIdForImage(question);
      if (!ensured || !live.current) return;
      const formData = new FormData();
      formData.append('record_id', String(ensured.recId));
      formData.append('purpose_category', 'answer_image');
      formData.append('file', createMultipartFile({
        uri: asset.uri,
        name: asset.fileName || defaultAnswerImageName(question.questionId),
        type: asset.mimeType || 'image/jpeg',
      }));
      const att = await client.write('A99', { body: formData }, decodeAttachment(ensured.recId));
      let linked: AnswerImageItem;
      try {
        linked = await client.write(
          'AI01',
          { body: { answer_id: ensured.ansId, attachment_id: att.attachmentId } },
          decodeAnswerImageCreated,
        );
      } catch (linkErr) {
        await client.write('A100', { path: { attachment_id: String(att.attachmentId) } }, () => undefined).catch(() => { });
        throw linkErr;
      }
      if (!live.current) return;
      client.invalidate('AI02');
      setAnswerImages(cur => ({ ...cur, [question.questionId]: [...(cur[question.questionId] ?? []), linked] }));
      setQuestionErrors(cur => ({ ...cur, [question.questionId]: '' }));
    } catch {
      if (live.current) setError('Không thể tải lên ảnh đính kèm cho câu trả lời.');
    } finally {
      if (live.current) setImageBusyQ(null);
    }
  }

  async function removeAnswerImage(questionId: string, imageId: number) {
    if (imageBusyQ) return;
    if (guardOffline('Cần có kết nối mạng để xóa ảnh đính kèm.')) return;
    setImageBusyQ(questionId);
    try {
      await client.write('AI03', { path: { id: String(imageId) } }, () => undefined);
      if (!live.current) return;
      client.invalidate('AI02');
      setAnswerImages(cur => ({
        ...cur,
        [questionId]: (cur[questionId] ?? []).filter(img => img.id !== imageId),
      }));
    } catch {
      if (live.current) setError('Không thể xóa ảnh đính kèm.');
    } finally {
      if (live.current) setImageBusyQ(null);
    }
  }

  useEffect(() => {
    if (!existingRecordId) return;
    const timer = setTimeout(() => {
      if (live.current) void loadAcuteTemplate(existingRecordId);
    }, 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existingRecordId]);

  async function saveCurrentSectionAndAdvance() {
    if (!template || saving) return;
    if (!readOnly && guardOffline('Cần có kết nối mạng để lưu phiếu khai báo.')) return;
    const visIds = visibleQuestionIds(template.sections, answers);
    const activeSections = template.sections.filter(s => s.questions.some(q => visIds.has(q.questionId)));
    const safeIdx = Math.min(sectionIdx, Math.max(0, activeSections.length - 1));
    const sec = activeSections[safeIdx];
    if (!sec) return;
    if (readOnly) {
      if (safeIdx + 1 < activeSections.length) setSectionIdx(safeIdx + 1);
      else onBack();
      return;
    }

    const imageCounts: Record<string, number> = {};
    for (const [qid, list] of Object.entries(answerImages)) {
      imageCounts[qid] = list.length;
    }
    const validationErrors = validateSectionAnswers(sec.questions, answers, visIds, imageCounts);
    if (Object.keys(validationErrors).length > 0) {
      setQuestionErrors(validationErrors);
      setError('Vui lòng hoàn thành các câu hỏi bắt buộc trước khi tiếp tục.');
      return;
    }
    setQuestionErrors({});

    const items = buildAnswerItems(sec.questions, answers, visIds, answerIds);
    setSaving(true);
    setError('');
    try {
      let activeRecordId = recordId;
      if (!activeRecordId) {
        const created = await client.write(
          'FB02',
          {
            body: {
              template_id: template.codeTemplate,
              loai_benh_an: 'CAP',
              ...(items.length > 0 ? { answers: items } : {}),
            },
          },
          decodeFormRecordCreated,
        );
        activeRecordId = created.medicalRecordId;
        if (!live.current) return;
        setRecordId(activeRecordId);
      } else if (items.length > 0) {
        await client.write(
          'FB04',
          { path: { id: String(activeRecordId) }, body: { answers: items } },
          () => ({}),
        );
      }
      if (items.length > 0 && activeRecordId) {
        client.invalidate('FB03');
        if (safeIdx + 1 < activeSections.length) {
          const refetchedQ = client.get('FB03', { path: { id: String(activeRecordId) } }, decodeStoredAnswers);
          void refetchedQ.promise
            .then(stored => {
              if (!live.current) return;
              const idMap: Record<string, number> = {};
              for (const item of stored) idMap[item.questionId] = item.id;
              setAnswerIds(idMap);
            })
            .catch(() => { })
            .finally(() => refetchedQ.release());
        }
      }
      // Clear local stale values for hidden conditional questions in this section
      const hiddenInSec = sec.questions.filter(q => !visIds.has(q.questionId));
      if (hiddenInSec.length > 0) {
        setAnswers(cur => {
          const next = { ...cur };
          for (const hq of hiddenInSec) delete next[hq.questionId];
          return next;
        });
      }
      if (!live.current) return;
      if (safeIdx + 1 < activeSections.length) {
        setSectionIdx(safeIdx + 1);
      } else {
        setCreatedType('CAP');
        setStage('done');
        onCompleted?.(activeRecordId, 'CAP');
      }
    } catch (err) {
      if (!live.current) return;
      if (err instanceof RequestError && (err.status === 409 || err.code === '1005')) {
        setError('Bạn đã có hồ sơ bệnh án cấp đang hoạt động trên hệ thống.');
      } else {
        setError('Không lưu được câu trả lời. Vui lòng thử lại.');
      }
    } finally {
      if (live.current) setSaving(false);
    }
  }

  async function createChronicRecord() {
    if (saving) return;
    if (guardOffline('Cần có kết nối mạng để tạo hồ sơ mạn tính.')) return;
    setSaving(true);
    setError('');
    try {
      const created = await client.write(
        'FB02',
        { body: { loai_benh_an: 'MAN' } },
        decodeFormRecordCreated,
      );
      if (!live.current) return;
      setRecordId(created.medicalRecordId);
      setCreatedType('MAN');
      setStage('done');
      onCompleted?.(created.medicalRecordId, 'MAN');
    } catch (err) {
      if (!live.current) return;
      if (err instanceof RequestError && (err.status === 409 || err.code === '1005')) {
        setError('Bạn đã có hồ sơ theo dõi mạn tính — hãy mở tab Nhật ký để ghi triệu chứng hằng ngày.');
      } else {
        setError('Không tạo được hồ sơ mạn tính. Vui lòng thử lại.');
      }
    } finally {
      if (live.current) setSaving(false);
    }
  }

  if (!existingRecordId && checkingOpen) {
    return (
      <ScreenFrame title="Khai báo bệnh & Tạo hồ sơ" hideTabBar onBack={onBack}>
        <StatusPanel state="loading" skeleton="detail" message="Đang kiểm tra hồ sơ hiện có…" />
      </ScreenFrame>
    );
  }

  if (!existingRecordId && openRecord) {
    return (
      <ScreenFrame
        title="Hồ sơ đang theo dõi"
        hideTabBar
        onBack={onBack}
        refreshing={checkingOpen}
        onRefresh={() => {
          if (guardOffline('Cần có kết nối mạng để tải lại trạng thái hồ sơ.')) return;
          client.invalidate('A71');
          setCheckingOpen(true);
          setCheckOpenTick(n => n + 1);
        }}
        footer={
          onOpenRecord ? (
            <ActionButton
              icon="clipboard"
              trailingIcon="chevron-right"
              label={`Mở hồ sơ #${openRecord.recordId}`}
              onPress={() => onOpenRecord(openRecord.recordId)}
            />
          ) : (
            <ActionButton label="Quay lại" onPress={onBack} />
          )
        }
      >
        <View style={styles.card}>
          <View style={styles.rowHeader}>
            <Icon name="info" color={colors.primary} size={20} />
            <TextBlock variant="action" tone="primary" text="Bạn đang có một hồ sơ bệnh án mở" />
          </View>
          <TextBlock
            text={`Hồ sơ #${openRecord.recordId} (${openRecord.recordType === 'MAN' ? 'Mày đay mạn tính' : 'Mày đay cấp tính'} · ${recordStatusLabel(openRecord.status)}) hiện vẫn đang theo dõi. Mỗi bệnh nhân chỉ có một hồ sơ mở tại một thời điểm.`}
          />
          {!onOpenRecord && (
            <TextBlock variant="caption" text="Hãy mở hồ sơ này trong mục Bệnh án để tiếp tục khai báo hoặc xem kết quả khám." />
          )}
        </View>
      </ScreenFrame>
    );
  }

  if (stage === 'step2') {
    const canNext = Boolean(step2.manifestation && step2.overSixWeeks);
    return (
      <ScreenFrame
        title="Phân loại triệu chứng"
        hideTabBar
        onBack={onBack}
        footer={
          <ActionButton
            label="Tiếp tục"
            trailingIcon="chevron-right"
            disabled={!canNext}
            disabledReason={!canNext ? 'Chọn loại tổn thương và thời gian diễn biến.' : undefined}
            onPress={() => setStage('step3')}
          />
        }
      >
        <ProgressBar
          testID="intake-progress"
          progress={0.22}
          label="Bước 1 · Phân loại triệu chứng"
          stepText="1/4"
        />
        <ChoiceGroup
          label="Bạn bị nổi sẩn đỏ ngứa (mày đay), sưng nề không ngứa (phù mạch), hay cả hai?"
          required
          mode="single"
          items={[...MANIFESTATION_OPTIONS]}
          value={step2.manifestation}
          onChange={v => setStep2(cur => ({ ...cur, manifestation: v as Step2Answers['manifestation'] }))}
        />
        <ChoiceGroup
          label="Tình trạng nổi mày đay / phù mạch của bạn đã kéo dài trên 6 tuần chưa?"
          required
          mode="single"
          items={[...DURATION_6_WEEKS_OPTIONS]}
          value={step2.overSixWeeks}
          onChange={v => setStep2(cur => ({ ...cur, overSixWeeks: v as Step2Answers['overSixWeeks'] }))}
        />
        <ChoiceGroup
          label="Mỗi nốt sẩn phù đơn lẻ thường biến mất trong bao lâu?"
          mode="single"
          items={[...WHEAL_DURATION_OPTIONS]}
          value={step2.whealDuration}
          onChange={v => setStep2(cur => ({ ...cur, whealDuration: v as Step2Answers['whealDuration'] }))}
        />
      </ScreenFrame>
    );
  }

  if (stage === 'step3') {
    return (
      <ScreenFrame
        title="Dấu hiệu nguy cơ & yếu tố nghi ngờ"
        hideTabBar
        onBack={() => setStage('step2')}
        headerRight={
          <ActionButton
            size="compact"
            label="Tiếp"
            accessibilityLabel="Tiếp tục khai báo bệnh án"
            trailingIcon="chevron-right"
            onPress={() => setStage(branch === 'MAN' ? 'chronic_guidance' : 'acute_advice')}
          />
        }
      >
        <ProgressBar
          testID="intake-progress"
          progress={0.48}
          label="Bước 2 · Yếu tố nghi ngờ & nguy cơ"
          stepText="2/4"
        />
        {risk.highRisk && (
          <View style={styles.dangerBox}>
            <View style={styles.rowHeader}>
              <Icon name="alert-circle" color={colors.danger} size={20} />
              <TextBlock variant="action" tone="danger" text="Có yếu tố nguy cơ cao — nên đến cơ sở y tế" />
            </View>
            {risk.reasons.map((r, i) => (
              <TextBlock key={String(i)} variant="caption" tone="danger" text={`• ${r}`} />
            ))}
            <ActionButton
              variant="danger"
              icon="map-pin"
              label="Xem cơ sở y tế gần nhất"
              onPress={() => { void findNearestHospital(); }}
            />
            {!!mapNotice && <TextBlock variant="caption" tone="danger" text={mapNotice} />}
          </View>
        )}

        <Field
          label="1. Nghi ngờ thức ăn (tên & thời gian từ lúc ăn đến khởi phát)"
          value={step3.suspectedFood}
          onChange={v => setStep3(cur => ({ ...cur, suspectedFood: v }))}
        />
        <Field
          label="2. Nghi ngờ thuốc (tên thuốc & thời gian khởi phát)"
          value={step3.suspectedDrug}
          onChange={v => setStep3(cur => ({ ...cur, suspectedDrug: v }))}
        />
        <Field
          label="3. Bị côn trùng đốt / chích (loại & thời gian khởi phát)"
          value={step3.suspectedInsect}
          onChange={v => setStep3(cur => ({ ...cur, suspectedInsect: v }))}
        />
        <Field
          label="4. Yếu tố nghi ngờ khác (mỹ phẩm, hoá chất, phấn hoa…)"
          value={step3.suspectedOther}
          onChange={v => setStep3(cur => ({ ...cur, suspectedOther: v }))}
        />
        <ChoiceGroup
          label="Bạn đã từng phản ứng tương tự với các yếu tố trên trước đây chưa?"
          mode="single"
          layout="row"
          items={[...YES_NO_UNKNOWN_OPTIONS]}
          value={step3.previousSimilarReaction}
          onChange={v => setStep3(cur => ({ ...cur, previousSimilarReaction: v }))}
        />
        <ChoiceGroup
          label="Tiền sử phản vệ hoặc dị ứng trước đây"
          mode="single"
          items={[...ANAPHYLAXIS_HISTORY_OPTIONS]}
          value={step3.anaphylaxisHistory}
          onChange={v => setStep3(cur => ({ ...cur, anaphylaxisHistory: v as Step3Answers['anaphylaxisHistory'] }))}
        />
        {step3.anaphylaxisHistory !== '' && step3.anaphylaxisHistory !== 'none' && (
          <Field
            label="Ghi rõ tác nhân gây phản vệ / dị ứng"
            value={step3.anaphylaxisDetails}
            onChange={v => setStep3(cur => ({ ...cur, anaphylaxisDetails: v }))}
          />
        )}
        <ChoiceGroup
          label="Bệnh nền / tiền sử liên quan"
          mode="multiple"
          items={[...UNDERLYING_RISK_CONDITIONS]}
          value={step3.underlyingConditions}
          onChange={vals => setStep3(cur => ({ ...cur, underlyingConditions: vals }))}
        />
      </ScreenFrame>
    );
  }

  if (stage === 'acute_advice') {
    return (
      <ScreenFrame
        title="Mày đay cấp (dưới 6 tuần)"
        hideTabBar
        onBack={() => setStage('step3')}
        footer={
          <ActionButton
            icon="clipboard"
            label="Bắt đầu khai báo chi tiết"
            busy={templateLoading}
            onPress={() => {
              if (guardOffline('Cần có kết nối mạng để tải phiếu khai báo chi tiết.')) return;
              void loadAcuteTemplate(recordId);
            }}
          />
        }
      >
        <ProgressBar
          testID="intake-progress"
          progress={0.68}
          label="Bước 3 · Khuyến nghị sơ bộ mày đay cấp"
          stepText="3/4"
        />
        <View style={risk.highRisk ? styles.dangerBox : styles.card}>
          <TextBlock
            variant="action"
            tone={risk.highRisk ? 'danger' : 'primary'}
            text={
              risk.highRisk
                ? 'Khuyến nghị đến cơ sở y tế để được bác sĩ đánh giá sớm'
                : 'Phù hợp mày đay cấp thông thường — tiếp tục theo dõi'
            }
          />
          <TextBlock
            text={
              risk.highRisk
                ? 'Bạn có yếu tố nguy cơ cần lưu ý. Hãy đến cơ sở y tế gần nhất; nếu xuất hiện khó thở, sưng môi/lưỡi, chóng mặt hoặc đau bụng quặn cần gọi cấp cứu 115 ngay.'
                : 'Bạn có thể khai báo chi tiết diễn biến để bác sĩ nắm rõ tình trạng. Nếu triệu chứng lan rộng nhanh, kéo dài hoặc có dấu hiệu nguy hiểm, hãy đến cơ sở y tế ngay.'
            }
          />
          <ActionButton
            variant="secondary"
            icon="map-pin"
            label="Xem cơ sở y tế gần nhất"
            onPress={() => { void findNearestHospital(); }}
          />
        </View>
        {!!templateError && (
          <StatusPanel
            state="error"
            message={templateError}
            retry={() => {
              if (guardOffline('Cần có kết nối mạng để tải phiếu khai báo chi tiết.')) return;
              void loadAcuteTemplate(recordId);
            }}
          />
        )}
      </ScreenFrame>
    );
  }

  if (stage === 'acute_form' && !template) {
    return (
      <ScreenFrame
        title="Khai báo của bạn"
        hideTabBar
        onBack={() => (existingRecordId ? onBack() : setStage('acute_advice'))}
      >
        {templateError ? (
          <StatusPanel
            state="error"
            message={templateError}
            retry={() => {
              if (guardOffline('Cần có kết nối mạng để tải phiếu khai báo chi tiết.')) return;
              void loadAcuteTemplate(recordId);
            }}
          />
        ) : (
          <StatusPanel state="loading" skeleton="detail" message="Đang tải phiếu khai báo…" />
        )}
      </ScreenFrame>
    );
  }

  if (stage === 'acute_form' && template) {
    const visIds = visibleQuestionIds(template.sections, answers);
    const activeSections = template.sections.filter(s => s.questions.some(q => visIds.has(q.questionId)));
    if (activeSections.length === 0) {
      return (
        <ScreenFrame
          title="Tự khai triệu chứng"
          hideTabBar
          onBack={() => (existingRecordId ? onBack() : setStage('acute_advice'))}
        >
          <StatusPanel
            state="empty"
            message="Mẫu phiếu hiện tại chưa có phần câu hỏi dành cho bệnh nhân."
          />
        </ScreenFrame>
      );
    }
    const safeIdx = Math.min(sectionIdx, Math.max(0, activeSections.length - 1));
    const sec = activeSections[safeIdx];
    const progress = `${safeIdx + 1}/${Math.max(1, activeSections.length)}`;
    const visibleQs = sec ? sec.questions.filter(q => visIds.has(q.questionId)) : [];
    const formDisabled = saving || readOnly;
    return (
      <ScreenFrame
        title={readOnly ? `Xem khai báo (${progress})` : `Tự khai (${progress})`}
        hideTabBar
        onBack={
          saving
            ? undefined
            : () => (safeIdx > 0 ? setSectionIdx(safeIdx - 1) : existingRecordId ? onBack() : setStage('acute_advice'))
        }
        refreshing={readOnly ? templateLoading : false}
        onRefresh={
          readOnly
            ? () => {
              if (guardOffline('Cần có kết nối mạng để tải lại phiếu khai báo.')) return;
              client.invalidate('FB01');
              client.invalidate('FB03');
              void loadAcuteTemplate(recordId);
            }
            : undefined
        }
        headerRight={
          <ActionButton
            size="compact"
            icon={readOnly ? undefined : 'save'}
            trailingIcon={readOnly ? 'chevron-right' : undefined}
            label={
              readOnly
                ? safeIdx + 1 < activeSections.length
                  ? 'Tiếp'
                  : 'Đóng'
                : safeIdx + 1 < activeSections.length
                  ? 'Lưu & tiếp'
                  : 'Lưu'
            }
            accessibilityLabel={
              readOnly
                ? safeIdx + 1 < activeSections.length
                  ? 'Phần tiếp theo'
                  : 'Đóng'
                : safeIdx + 1 < activeSections.length
                  ? 'Lưu & phần tiếp theo'
                  : 'Lưu & hoàn tất khai báo'
            }
            busyLabel="Đang lưu…"
            busy={saving}
            onPress={() => { void saveCurrentSectionAndAdvance(); }}
          />
        }
      >
        <View style={styles.card}>
          <ProgressBar
            testID="intake-progress"
            progress={
              existingRecordId
                ? 0.2 + ((safeIdx + 1) / Math.max(1, activeSections.length)) * 0.75
                : 0.7 + ((safeIdx + 1) / Math.max(1, activeSections.length)) * 0.25
            }
            label={readOnly ? 'Hồ sơ đã đóng · Chỉ xem' : 'Phiếu tự khai · Tự lưu từng phần'}
            stepText={progress}
          />
          {sec && <TextBlock role="header" variant="action" text={sec.title} />}
        </View>
        {visibleQs.map(q => {
          const val = answers[q.questionId] ?? {};
          const type = q.typeQuestion.toLowerCase();
          if (type === 'group_questions') return null;
          if (type === 'label') {
            return (
              <View key={q.questionId} style={styles.card}>
                <TextBlock variant="action" tone="primary" text={q.questionText} />
                {!!q.helpText && <TextBlock variant="caption" text={q.helpText} />}
              </View>
            );
          }
          const imgs = answerImages[q.questionId] ?? [];
          const qErr = questionErrors[q.questionId] || undefined;
          const supportsImg =
            type === 'image_upload' || type === 'mix_text_image' || q.options.some(o => o.triggerImageUpload) || imgs.length > 0;
          const imgBlock = supportsImg ? (
            <View style={styles.imgSection}>
              {!readOnly && (
                <View style={styles.imgBtnRow}>
                  <View style={{ flex: 1 }}>
                    <ActionButton
                      variant="secondary"
                      icon="camera"
                      label="Chụp ảnh"
                      busy={imageBusyQ === q.questionId}
                      disabled={saving}
                      onPress={() => { void attachImageToQuestion(q, 'camera'); }}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <ActionButton
                      variant="secondary"
                      icon="image"
                      label="Thư viện"
                      busy={imageBusyQ === q.questionId}
                      disabled={saving}
                      onPress={() => { void attachImageToQuestion(q, 'library'); }}
                    />
                  </View>
                </View>
              )}
              {imgs.length > 0 && (
                <View style={styles.imgRow}>
                  {imgs.map(img => (
                    <View key={img.id} style={styles.imgWrap}>
                      <Image source={{ uri: img.fileUrl }} style={styles.imgThumb} resizeMode="cover" />
                      {!readOnly && (
                        <IconButton
                          icon="trash"
                          label="Xóa ảnh đính kèm"
                          variant="danger"
                          size={16}
                          onPress={() => { void removeAnswerImage(q.questionId, img.id); }}
                        />
                      )}
                    </View>
                  ))}
                </View>
              )}
              {type === 'image_upload' && !!qErr && <TextBlock role="alert" tone="danger" text={qErr} />}
            </View>
          ) : null;

          if (type === 'image_upload') {
            return (
              <View key={q.questionId} style={styles.card}>
                <FieldLabel variant="action" text={q.questionText} required={q.isRequired} />
                {!!q.helpText && <TextBlock variant="caption" text={q.helpText} />}
                {imgBlock}
              </View>
            );
          }

          if (type === 'date') {
            return (
              <View key={q.questionId} style={{ gap: space.gap }}>
                <DateField
                  label={q.questionText}
                  required={q.isRequired}
                  mode="date"
                  value={val.text || null}
                  error={qErr}
                  disabled={formDisabled}
                  onChange={v => {
                    setAnswers(cur => ({ ...cur, [q.questionId]: { ...cur[q.questionId], text: v } }));
                    if (qErr) setQuestionErrors(cur => ({ ...cur, [q.questionId]: '' }));
                  }}
                />
                {imgBlock}
              </View>
            );
          }

          if (q.options.length > 0 && (type.includes('multi') || type.includes('checkbox'))) {
            const chosenVals = val.multiValues ?? [];
            const needsExtra = q.options.some(o => o.hasTextInput && chosenVals.includes(o.optionValue));
            return (
              <View key={q.questionId} style={{ gap: space.gap }}>
                <ChoiceGroup
                  label={q.questionText}
                  required={q.isRequired}
                  mode="multiple"
                  items={q.options.map(o => ({ id: o.optionValue, label: o.optionText }))}
                  value={chosenVals}
                  error={qErr}
                  disabled={formDisabled}
                  onChange={vals => {
                    const normalized = toggleExclusiveMultiValues(chosenVals, vals);
                    const keepsExtra = q.options.some(o => o.hasTextInput && normalized.includes(o.optionValue));
                    setAnswers(cur => ({
                      ...cur,
                      [q.questionId]: {
                        ...cur[q.questionId],
                        multiValues: normalized,
                        ...(keepsExtra ? {} : { text: undefined }),
                      },
                    }));
                    if (qErr) setQuestionErrors(cur => ({ ...cur, [q.questionId]: '' }));
                  }}
                />
                {needsExtra && (
                  <Field
                    label="Chi tiết bổ sung"
                    value={val.text ?? ''}
                    disabled={formDisabled}
                    onChange={v => setAnswers(cur => ({ ...cur, [q.questionId]: { ...cur[q.questionId], text: v } }))}
                  />
                )}
                {imgBlock}
              </View>
            );
          }
          if (q.options.length > 0) {
            const chosenOpt = q.options.find(o => o.id === val.optionId);
            return (
              <View key={q.questionId} style={{ gap: space.gap }}>
                <ChoiceGroup
                  label={q.questionText}
                  required={q.isRequired}
                  mode="single"
                  items={q.options.map(o => ({ id: String(o.id), label: o.optionText }))}
                  value={val.optionId !== undefined ? String(val.optionId) : ''}
                  error={qErr}
                  disabled={formDisabled}
                  onChange={v => {
                    const nextId = Number(v);
                    const nextOpt = q.options.find(o => o.id === nextId);
                    setAnswers(cur => ({
                      ...cur,
                      [q.questionId]: {
                        ...cur[q.questionId],
                        optionId: nextId,
                        ...(nextOpt?.hasTextInput ? {} : { text: undefined }),
                      },
                    }));
                    if (qErr) setQuestionErrors(cur => ({ ...cur, [q.questionId]: '' }));
                  }}
                />
                {chosenOpt?.hasTextInput && (
                  <Field
                    label="Chi tiết bổ sung"
                    value={val.text ?? ''}
                    disabled={formDisabled}
                    onChange={v => setAnswers(cur => ({ ...cur, [q.questionId]: { ...cur[q.questionId], text: v } }))}
                  />
                )}
                {imgBlock}
              </View>
            );
          }
          const numericKeyboard = type.includes('int')
            ? 'number-pad'
            : type.includes('number') || type.includes('numeric') || type.includes('decimal') || type.includes('float')
              ? 'decimal-pad'
              : 'default';
          return (
            <View key={q.questionId} style={{ gap: space.gap }}>
              <Field
                label={q.questionText}
                required={q.isRequired}
                value={val.text ?? ''}
                error={qErr}
                disabled={formDisabled}
                keyboardType={numericKeyboard}
                multiline={type.includes('long') || type.includes('textarea')}
                onChange={v => {
                  setAnswers(cur => ({ ...cur, [q.questionId]: { ...cur[q.questionId], text: v } }));
                  if (qErr) setQuestionErrors(cur => ({ ...cur, [q.questionId]: '' }));
                }}
              />
              {imgBlock}
            </View>
          );
        })}
        {!!error && <TextBlock role="alert" tone="danger" text={error} />}
      </ScreenFrame>
    );
  }

  if (stage === 'chronic_guidance') {
    const info = chronicSubgroupGuidance(step2.manifestation);
    return (
      <ScreenFrame
        title="Mày đay mạn tính (từ 6 tuần)"
        hideTabBar
        onBack={() => setStage('step3')}
        footer={
          <ActionButton
            icon="plus"
            label="Tạo hồ sơ theo dõi mạn tính"
            busyLabel="Đang tạo hồ sơ…"
            busy={saving}
            onPress={() => { void createChronicRecord(); }}
          />
        }
      >
        <ProgressBar
          testID="intake-progress"
          progress={0.82}
          label="Bước cuối · Xác nhận tạo hồ sơ mạn tính"
          stepText="3/3"
        />
        <View style={styles.card}>
          <TextBlock role="header" variant="action" tone="primary" text={info.title} />
          <TextBlock text={info.advice} />
          <TextBlock variant="caption" text={info.scales} />
          <TextBlock
            variant="caption"
            text="Lưu ý: Phiếu khai báo chi tiết mạn tính đang được cập nhật. Bạn có thể tạo hồ sơ theo dõi ngay để ghi nhật ký triệu chứng hằng ngày và tự đánh giá trước tái khám."
          />
        </View>
        {!!error && <TextBlock role="alert" tone="danger" text={error} />}
      </ScreenFrame>
    );
  }

  const isChronicDone = createdType === 'MAN';
  const donePrimaryFooter = isChronicDone && onOpenDiary ? (
    <ActionButton
      icon="journal"
      trailingIcon="chevron-right"
      label="Ghi nhật ký hôm nay"
      onPress={onOpenDiary}
    />
  ) : recordId && onOpenRecord ? (
    <ActionButton
      icon="clipboard"
      trailingIcon="chevron-right"
      label={`Mở hồ sơ #${recordId}`}
      onPress={() => onOpenRecord(recordId)}
    />
  ) : (
    <ActionButton label="Quay lại" onPress={onBack} />
  );

  return (
    <ScreenFrame
      title="Hoàn tất khai báo"
      overlay="ambient"
      hideTabBar
      footer={donePrimaryFooter}
    >
      <ProgressBar testID="intake-progress" progress={1} label="Hoàn tất hồ sơ" />
      <View style={styles.winCard} testID="intake-success-card">
        <Animated.View style={[styles.winBadge, { transform: [{ scale: doneScale }] }]}>
          <Icon name="check" color={colors.onStrong} size={32} />
        </Animated.View>
        <TextBlock
          role="header"
          variant="question"
          tone="primary"
          text={isChronicDone ? 'Hồ sơ theo dõi đã sẵn sàng!' : 'Hoàn tất khai báo triệu chứng!'}
          style={styles.centerText}
        />
        <TextBlock
          text={
            recordId
              ? isChronicDone
                ? `Hồ sơ mày đay mạn tính #${recordId} đã được tạo thành công. Bạn có thể bắt đầu ghi nhật ký triệu chứng hằng ngày ngay bây giờ.`
                : `Thông tin tự khai cho hồ sơ #${recordId} đã được lưu đầy đủ để bác sĩ nắm rõ diễn biến khi thăm khám.`
              : 'Thông tin khai báo của bạn đã được lưu thành công trên hệ thống.'
          }
          style={styles.centerText}
        />
        {recordId && (
          <View style={styles.recordBadge}>
            <Icon name="clipboard" color={colors.primary} size={18} />
            <TextBlock
              variant="action"
              tone="primary"
              text={`Hồ sơ #${recordId} · ${isChronicDone ? 'Mày đay mạn tính' : 'Mày đay cấp tính'}`}
            />
          </View>
        )}
      </View>

      {isChronicDone && (
        <View style={styles.card}>
          <TextBlock role="header" variant="action" tone="primary" text="Tiện ích đi kèm cho hồ sơ của bạn" />
          <TextBlock
            variant="caption"
            tone="inkMuted"
            text="Ngoài việc ghi điểm triệu chứng mỗi ngày, bạn có thể xem chi tiết hồ sơ hoặc lưu ảnh tổn thương da."
          />
          {recordId && onOpenRecord && (
            <ActionButton
              variant="secondary"
              icon="clipboard"
              trailingIcon="chevron-right"
              label={`Mở hồ sơ #${recordId}`}
              onPress={() => onOpenRecord(recordId)}
            />
          )}
          {recordId && onOpenGallery && (
            <ActionButton
              variant="secondary"
              icon="image"
              trailingIcon="chevron-right"
              label="Theo dõi tổn thương da"
              onPress={() => onOpenGallery(recordId)}
            />
          )}
        </View>
      )}
      {((isChronicDone && onOpenDiary) || (recordId && onOpenRecord)) && (
        <ActionButton variant="text" label="Về màn hình trước" onPress={onBack} />
      )}
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: space.padding,
  },
  winCard: {
    padding: space.group,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    alignItems: 'center',
    gap: space.padding,
    ...shadows.card,
  },
  winBadge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.online,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.pill,
  },
  recordBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
    paddingHorizontal: space.padding,
    paddingVertical: 10,
    borderRadius: radius.control,
    backgroundColor: colors.selected,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  centerText: {
    textAlign: 'center',
  },
  dangerBox: {
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.danger,
    backgroundColor: colors.offlineSurface,
    gap: space.gap,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
  },
  imgSection: { gap: space.gap },
  imgBtnRow: { flexDirection: 'row', gap: space.gap },
  imgRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.gap },
  imgWrap: { alignItems: 'center', gap: space.gap },
  imgThumb: { width: 80, height: 80, borderRadius: radius.control, backgroundColor: colors.selected },
});
