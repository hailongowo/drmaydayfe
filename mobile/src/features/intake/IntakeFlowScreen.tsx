import * as ImagePicker from 'expo-image-picker';
import { useNetworkState } from 'expo-network';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, Image, StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { decodeAttachment, validateImageAsset } from '@/features/gallery/gallery';
import { createMultipartFile } from '@/platform/media/multipart';
import { openNearestHospital } from '@/platform/location/location';
import { ChoiceGroup } from '@/shared/forms/ChoiceGroup';
import { Field } from '@/shared/forms/Field';
import { ActionButton } from '@/shared/ui/ActionButton';
import { IconButton } from '@/shared/ui/IconButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';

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
  type Step2Answers,
  type Step3Answers,
  storedAnswersToMap,
  type TemplateTree,
  UNDERLYING_RISK_CONDITIONS,
  WHEAL_DURATION_OPTIONS,
  YES_NO_UNKNOWN_OPTIONS,
} from './intake';

type Stage = 'step2' | 'step3' | 'acute_advice' | 'acute_form' | 'chronic_guidance' | 'done';

type Props = {
  client: ReturnType<typeof createClient>;
  existingRecordId?: number;
  templateId?: string;
  onBack: () => void;
  onCompleted?: (recordId: number, recordType: 'CAP' | 'MAN') => void;
};

function defaultAnswerImageName(questionId: string) {
  return `answer_${questionId}_${Date.now()}.jpg`;
}

export function IntakeFlowScreen({ client, existingRecordId, templateId = 'CAP_TU_KHAI', onBack, onCompleted }: Props) {
  const [stage, setStage] = useState<Stage>(existingRecordId ? 'acute_advice' : 'step2');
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
  const [imageBusyQ, setImageBusyQ] = useState<string | null>(null);
  const [recordId, setRecordId] = useState<number | null>(existingRecordId ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [mapNotice, setMapNotice] = useState('');

  const live = useRef(true);
  const network = useNetworkState();
  const offline = network.isConnected === false || network.isInternetReachable === false;

  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!saving) onBack();
      return true;
    });
    return () => sub.remove();
  }, [saving, onBack]);

  const branch = classifyBranch(step2);
  const risk = evaluateStep3Risk(step2, step3);

  async function findNearestHospital() {
    setMapNotice('');
    const res = await openNearestHospital();
    if (!res.opened) {
      setMapNotice('Không mở được ứng dụng bản đồ trên thiết bị.');
    }
  }

  async function loadAcuteTemplate(targetRecordId?: number | null) {
    setTemplateLoading(true);
    setTemplateError('');
    let chosenTemplateId = templateId;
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

    const q = client.get('FB01', { path: { template_id: chosenTemplateId } }, decodeTemplateTree);
    const ansQ = targetRecordId
      ? client.get('FB03', { path: { id: String(targetRecordId) } }, decodeStoredAnswers)
      : null;
    try {
      const [data, stored] = await Promise.all([
        q.promise,
        ansQ ? ansQ.promise : Promise.resolve(null),
      ]);
      if (!live.current) return;
      const patientSections = data.sections.filter(s => !s.filledBy || s.filledBy.toLowerCase() === 'patient');
      setTemplate({ ...data, sections: patientSections.length > 0 ? patientSections : data.sections });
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
      if (!live.current) return;
      setTemplateError('Không tải được phiếu khai báo triệu chứng. Vui lòng thử lại.');
    } finally {
      q.release();
      ansQ?.release();
      if (live.current) setTemplateLoading(false);
    }
  }

  async function attachImageToQuestion(questionId: string) {
    if (!recordId || imageBusyQ || offline) return;
    const answerId = answerIds[questionId];
    if (!answerId) {
      setError('Hãy lưu câu trả lời trước khi đính kèm ảnh.');
      return;
    }
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError('Cần cấp quyền thư viện ảnh để đính kèm ảnh.');
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
    if (picked.canceled || !picked.assets[0]) return;
    const asset = picked.assets[0];
    const check = validateImageAsset({ mimeType: asset.mimeType, fileSize: asset.fileSize });
    if (!check.valid) {
      setError(check.error);
      return;
    }
    setImageBusyQ(questionId);
    setError('');
    try {
      const formData = new FormData();
      formData.append('record_id', String(recordId));
      formData.append('file', createMultipartFile({
        uri: asset.uri,
        name: asset.fileName || defaultAnswerImageName(questionId),
        type: asset.mimeType || 'image/jpeg',
      }));
      const att = await client.write('A99', { body: formData }, decodeAttachment(recordId));
      const linked = await client.write(
        'AI01',
        { body: { answer_id: answerId, attachment_id: att.attachmentId } },
        decodeAnswerImageCreated,
      );
      if (!live.current) return;
      client.invalidate('AI02');
      setAnswerImages(cur => ({ ...cur, [questionId]: [...(cur[questionId] ?? []), linked] }));
    } catch {
      if (live.current) setError('Không thể tải lên ảnh đính kèm cho câu trả lời.');
    } finally {
      if (live.current) setImageBusyQ(null);
    }
  }

  async function removeAnswerImage(questionId: string, imageId: number) {
    if (imageBusyQ || offline) return;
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
    if (!template || saving || offline) return;
    const sec = template.sections[sectionIdx];
    const items = buildAnswerItems(sec.questions, answers);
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
      if (!live.current) return;
      if (sectionIdx + 1 < template.sections.length) {
        setSectionIdx(sectionIdx + 1);
      } else {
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
    if (saving || offline) return;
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

  if (stage === 'step2') {
    const canNext = Boolean(step2.manifestation && step2.overSixWeeks);
    return (
      <ScreenFrame
        title="Phân loại triệu chứng"
        safeInsets={{ top: 0, bottom: 0 }}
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
        safeInsets={{ top: 0, bottom: 0 }}
        onBack={() => setStage('step2')}
        footer={
          <ActionButton
            label="Tiếp tục khai báo bệnh án"
            trailingIcon="chevron-right"
            onPress={() => setStage(branch === 'MAN' ? 'chronic_guidance' : 'acute_advice')}
          />
        }
      >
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
          label="Bệnh nền / tiền sử liên quan (chọn tất cả nếu có)"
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
        safeInsets={{ top: 0, bottom: 0 }}
        onBack={() => setStage('step3')}
        footer={
          <ActionButton
            icon="clipboard"
            label="Bắt đầu khai báo chi tiết"
            busy={templateLoading}
            disabled={offline}
            onPress={() => { void loadAcuteTemplate(recordId); }}
          />
        }
      >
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
        {!!templateError && <StatusPanel state="error" message={templateError} retry={() => { void loadAcuteTemplate(recordId); }} />}
      </ScreenFrame>
    );
  }

  if (stage === 'acute_form' && template) {
    const sec = template.sections[sectionIdx];
    const progress = `${sectionIdx + 1}/${template.sections.length}`;
    return (
      <ScreenFrame
        title={`Tự khai cấp (${progress})`}
        safeInsets={{ top: 0, bottom: 0 }}
        onBack={saving ? undefined : () => (sectionIdx > 0 ? setSectionIdx(sectionIdx - 1) : setStage('acute_advice'))}
        footer={
          <ActionButton
            icon="save"
            label={sectionIdx + 1 < template.sections.length ? 'Lưu & phần tiếp theo' : 'Lưu & hoàn tất khai báo'}
            busyLabel="Đang lưu…"
            busy={saving}
            disabled={offline}
            onPress={() => { void saveCurrentSectionAndAdvance(); }}
          />
        }
      >
        <View style={styles.card}>
          <TextBlock variant="caption" tone="primary" text={`Tiến độ ${progress} · Tự lưu từng phần`} />
          <TextBlock role="header" variant="action" text={sec.title} />
        </View>
        {sec.questions.map(q => {
          const val = answers[q.questionId] ?? {};
          const type = q.typeQuestion.toLowerCase();
          const imgs = answerImages[q.questionId] ?? [];
          const supportsImg = q.options.some(o => o.triggerImageUpload) || imgs.length > 0;
          const imgBlock = supportsImg && recordId && answerIds[q.questionId] ? (
            <View style={styles.imgSection}>
              <ActionButton
                variant="secondary"
                icon="camera"
                label="Đính kèm ảnh minh họa"
                busy={imageBusyQ === q.questionId}
                disabled={offline || saving}
                onPress={() => { void attachImageToQuestion(q.questionId); }}
              />
              {imgs.length > 0 && (
                <View style={styles.imgRow}>
                  {imgs.map(img => (
                    <View key={img.id} style={styles.imgWrap}>
                      <Image source={{ uri: img.fileUrl, cache: 'reload' }} style={styles.imgThumb} resizeMode="cover" />
                      <IconButton
                        icon="trash"
                        label="Xóa ảnh đính kèm"
                        variant="danger"
                        size={16}
                        onPress={() => { void removeAnswerImage(q.questionId, img.id); }}
                      />
                    </View>
                  ))}
                </View>
              )}
            </View>
          ) : null;

          if (q.options.length > 0 && (type.includes('multi') || type.includes('checkbox'))) {
            return (
              <View key={q.questionId} style={{ gap: space.gap }}>
                <ChoiceGroup
                  label={q.questionText}
                  required={q.isRequired}
                  mode="multiple"
                  items={q.options.map(o => ({ id: o.optionValue, label: o.optionText }))}
                  value={val.multiValues ?? []}
                  disabled={saving}
                  onChange={vals => setAnswers(cur => ({ ...cur, [q.questionId]: { ...cur[q.questionId], multiValues: vals } }))}
                />
                {imgBlock}
              </View>
            );
          }
          if (q.options.length > 0) {
            return (
              <View key={q.questionId} style={{ gap: space.gap }}>
                <ChoiceGroup
                  label={q.questionText}
                  required={q.isRequired}
                  mode="single"
                  items={q.options.map(o => ({ id: String(o.id), label: o.optionText }))}
                  value={val.optionId !== undefined ? String(val.optionId) : ''}
                  disabled={saving}
                  onChange={v => setAnswers(cur => ({ ...cur, [q.questionId]: { ...cur[q.questionId], optionId: Number(v) } }))}
                />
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
                disabled={saving}
                keyboardType={numericKeyboard}
                multiline={type.includes('long') || type.includes('textarea')}
                onChange={v => setAnswers(cur => ({ ...cur, [q.questionId]: { ...cur[q.questionId], text: v } }))}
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
        safeInsets={{ top: 0, bottom: 0 }}
        onBack={() => setStage('step3')}
        footer={
          <ActionButton
            icon="plus"
            label="Tạo hồ sơ theo dõi mạn tính"
            busyLabel="Đang tạo hồ sơ…"
            busy={saving}
            disabled={offline}
            onPress={() => { void createChronicRecord(); }}
          />
        }
      >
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

  return (
    <ScreenFrame
      title="Hoàn tất khai báo"
      safeInsets={{ top: 0, bottom: 0 }}
      footer={<ActionButton label="Quay lại" onPress={onBack} />}
    >
      <StatusPanel
        state="success"
        message={
          recordId
            ? `Đã lưu hồ sơ bệnh án #${recordId} trên hệ thống.`
            : 'Đã hoàn tất khai báo.'
        }
      />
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
  imgRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.gap },
  imgWrap: { alignItems: 'center', gap: space.gap },
  imgThumb: { width: 80, height: 80, borderRadius: radius.control, backgroundColor: colors.selected },
});
