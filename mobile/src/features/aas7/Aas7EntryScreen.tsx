import { useNetworkState } from 'expo-network';
import { useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { ChoiceGroup } from '@/shared/forms/ChoiceGroup';
import { DateField } from '@/shared/forms/DateField';
import { ScoreSlider } from '@/shared/forms/ScoreSlider';
import { calendarDay } from '@/shared/forms/values';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { TextBlock } from '@/shared/ui/TextBlock';

import {
  type Aas7Draft,
  type Aas7Log,
  ACTIVITY_OPTIONS,
  APPEARANCE_OPTIONS,
  decodeAas7WriteResponse,
  DISCOMFORT_OPTIONS,
  ONSET_OPTIONS,
  parseAasScore,
  SEVERITY_OPTIONS,
  validateAas7Create,
  validateAas7Update,
} from './aas7';

const YES_NO = [
  { id: 'true', label: 'Có' },
  { id: 'false', label: 'Không' },
];

type Props = {
  client: ReturnType<typeof createClient>;
  mode: 'create' | 'edit';
  recordId?: number;
  existing?: Aas7Log;
  initialDate?: string;
  onBack: () => void;
  onSaved: (message: string) => void;
};

export function Aas7EntryScreen({
  client,
  mode,
  recordId,
  existing,
  initialDate,
  onBack,
  onSaved,
}: Props) {
  const today = calendarDay(new Date());
  const [draft, setDraft] = useState<Aas7Draft>(() =>
    mode === 'edit' && existing
      ? {
        date: existing.trackingDate,
        hasSwellingEpisode: String(existing.hasSwellingEpisode) as 'true' | 'false',
        onsetAt: existing.onsetTime ?? '',
        discomfortLevel: existing.discomfortLevel != null ? String(existing.discomfortLevel) : '',
        activityLimitation: existing.activityLimitation != null ? String(existing.activityLimitation) : '',
        appearanceImpact: existing.appearanceImpact != null ? String(existing.appearanceImpact) : '',
        overallSeverity: existing.overallSeverity != null ? String(existing.overallSeverity) : '',
      }
      : {
        date: initialDate ?? today,
        hasSwellingEpisode: '',
        onsetAt: '',
        discomfortLevel: '',
        activityLimitation: '',
        appearanceImpact: '',
        overallSeverity: '',
      },
  );
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const locked = useRef(false);
  const live = useRef(false);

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

  const check = mode === 'edit'
    ? validateAas7Update(draft)
    : validateAas7Create(draft, today, recordId);
  const errors = submitted ? check.errors : {};

  function edit<K extends keyof Aas7Draft>(key: K, val: Aas7Draft[K]) {
    if (saving) return;
    setDraft(cur => ({ ...cur, [key]: val }));
    if (error) setError('');
  }

  const previewScore =
    draft.hasSwellingEpisode === 'false'
      ? 0
      : draft.hasSwellingEpisode === 'true'
        ? (() => {
          const d = parseAasScore(draft.discomfortLevel);
          const a = parseAasScore(draft.activityLimitation);
          const p = parseAasScore(draft.appearanceImpact);
          const s = parseAasScore(draft.overallSeverity);
          return d !== undefined && a !== undefined && p !== undefined && s !== undefined
            ? d + a + p + s
            : undefined;
        })()
        : undefined;

  async function save() {
    if (locked.current || saving || offline) return;
    setSubmitted(true);
    if (!check.valid || !check.body) {
      setError('Vui lòng chọn đủ các mục bắt buộc.');
      return;
    }

    locked.current = true;
    setSaving(true);
    setError('');
    try {
      if (mode === 'create') {
        const created = await client.write('A135', { body: check.body }, decodeAas7WriteResponse);
        if (!live.current) return;
        client.invalidate('A136');
        onSaved(`Đã lưu nhật ký phù mạch ngày ${created.trackingDate} (Điểm: ${created.dailyAasScore}/12).`);
      } else if (existing) {
        const updated = await client.write(
          'A137',
          { path: { aas7_score_id: String(existing.aasId) }, body: check.body },
          decodeAas7WriteResponse,
        );
        if (!live.current) return;
        client.invalidate('A136');
        onSaved(`Đã cập nhật nhật ký phù mạch (Điểm: ${updated.dailyAasScore}/12).`);
      }
    } catch (err) {
      if (!live.current) return;
      if (err instanceof RequestError && (err.code === '1005' || err.status === 409)) {
        setError('Ngày này đã có bản ghi AAS7. Hãy quay lại để chọn sửa bản ghi cũ.');
      } else if (err instanceof RequestError && (err.kind === 'network' || err.kind === 'timeout')) {
        setError('Lỗi kết nối. Hãy kiểm tra lại danh sách trước khi gửi lại.');
      } else if (err instanceof RequestError && err.status === 403) {
        setError('Bạn không có quyền ghi nhật ký phù mạch cho hồ sơ này.');
      } else {
        setError('Không thể lưu nhật ký phù mạch lúc này.');
      }
    } finally {
      locked.current = false;
      if (live.current) setSaving(false);
    }
  }

  return (
    <ScreenFrame
      title={mode === 'create' ? 'Ghi nhật ký phù mạch (AAS7)' : `Sửa AAS7 · ${existing?.trackingDate ?? ''}`}
      overlay="calm"
      safeInsets={{ top: 0, bottom: 0 }}
      onBack={saving ? undefined : onBack}
      footer={
        <ActionButton
          icon="save"
          label={mode === 'create' ? 'Lưu nhật ký AAS7' : 'Cập nhật AAS7'}
          busyLabel="Đang lưu…"
          busy={saving}
          disabled={offline}
          disabledReason={offline ? 'Kết nối mạng để lưu.' : undefined}
          onPress={() => { void save(); }}
        />
      }
    >
      {mode === 'create' && (
        <DateField
          label="Ngày ghi nhận (cho phép điền bù ngày trước)"
          required
          mode="date"
          maximumDate={new Date()}
          value={draft.date || null}
          error={errors.date}
          disabled={saving}
          onChange={v => edit('date', v)}
        />
      )}

      <ChoiceGroup
        label="Trong 24 giờ qua, bạn có đợt sưng phù nào không?"
        required
        mode="single"
        layout="row"
        items={YES_NO}
        value={draft.hasSwellingEpisode}
        error={errors.hasSwellingEpisode}
        disabled={saving}
        onChange={v => edit('hasSwellingEpisode', v as Aas7Draft['hasSwellingEpisode'])}
      />

      {draft.hasSwellingEpisode === 'true' && (
        <>
          <ChoiceGroup
            label="Thời điểm khởi phát trong ngày"
            mode="single"
            layout="row"
            items={[...ONSET_OPTIONS]}
            value={draft.onsetAt}
            error={errors.onsetAt}
            disabled={saving}
            onChange={v => edit('onsetAt', v)}
          />

          <ScoreSlider
            label="Khó chịu về thể chất (đau, bỏng rát, ngứa)"
            required
            options={DISCOMFORT_OPTIONS.map(o => ({ id: o.id, label: o.label }))}
            value={draft.discomfortLevel}
            disabled={saving}
            onChange={v => edit('discomfortLevel', v)}
          />
          {!!errors.discomfortLevel && <TextBlock role="alert" tone="danger" text={errors.discomfortLevel} />}

          <ScoreSlider
            label="Ảnh hưởng hoạt động hằng ngày"
            required
            options={ACTIVITY_OPTIONS.map(o => ({ id: o.id, label: o.label }))}
            value={draft.activityLimitation}
            disabled={saving}
            onChange={v => edit('activityLimitation', v)}
          />
          {!!errors.activityLimitation && <TextBlock role="alert" tone="danger" text={errors.activityLimitation} />}

          <ScoreSlider
            label="Ảnh hưởng đến ngoại hình"
            required
            options={APPEARANCE_OPTIONS.map(o => ({ id: o.id, label: o.label }))}
            value={draft.appearanceImpact}
            disabled={saving}
            onChange={v => edit('appearanceImpact', v)}
          />
          {!!errors.appearanceImpact && <TextBlock role="alert" tone="danger" text={errors.appearanceImpact} />}

          <ScoreSlider
            label="Mức độ nghiêm trọng chung của đợt sưng"
            required
            options={SEVERITY_OPTIONS.map(o => ({ id: o.id, label: o.label }))}
            value={draft.overallSeverity}
            disabled={saving}
            onChange={v => edit('overallSeverity', v)}
          />
          {!!errors.overallSeverity && <TextBlock role="alert" tone="danger" text={errors.overallSeverity} />}
        </>
      )}

      {previewScore !== undefined && (
        <View style={styles.summary}>
          <View style={styles.summaryRow}>
            <Icon name="activity" color={colors.primary} size={22} />
            <View style={{ flex: 1, gap: space.gap }}>
              <TextBlock variant="caption" tone="primary" text="Điểm AAS ngày dự kiến" />
              <TextBlock
                variant="action"
                text={draft.hasSwellingEpisode === 'false' ? 'Không có đợt sưng phù' : 'Tổng 4 tiêu chí đánh giá'}
              />
            </View>
            <View style={styles.badge}>
              <TextBlock variant="action" tone="onStrong" text={`${previewScore}/12`} />
            </View>
          </View>
        </View>
      )}

      {!!error && <TextBlock role="alert" tone="danger" text={error} />}
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  summary: {
    padding: space.padding,
    borderRadius: radius.card,
    backgroundColor: colors.selected,
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.padding,
  },
  badge: {
    paddingHorizontal: space.padding,
    paddingVertical: space.gap,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
});
