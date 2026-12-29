import { ChoiceGroup } from '@/shared/forms/ChoiceGroup';
import { DateField } from '@/shared/forms/DateField';
import { Field } from '@/shared/forms/Field';
import { SelectField } from '@/shared/forms/SelectField';
import { toOffsetIso } from '@/shared/utils/dates';

import {
  EPISODE_CONTEXT_OPTIONS,
  EPISODE_TIME_UNIT_OPTIONS,
  type EpisodeDraft,
  type LesionEpisode,
  OTHER_OCCURRENCE_CONTEXT,
} from './gallery';

export function createEmptyEpisodeDraft(): EpisodeDraft {
  return {
    name: '',
    onsetAt: toOffsetIso(),
    occurrenceContext: '',
    otherOccurrenceContext: '',
    medicationUsedNearOnset: '',
    medicationDurationBeforeOnset: '',
    timeUnit: 'day',
    details: '',
  };
}

export function episodeDraftFromEpisode(ep: LesionEpisode): EpisodeDraft {
  return {
    name: ep.name,
    onsetAt: ep.onsetAt ?? '',
    occurrenceContext: ep.occurrenceContext ?? '',
    otherOccurrenceContext: ep.otherOccurrenceContext ?? '',
    medicationUsedNearOnset: ep.medicationUsedNearOnset ?? '',
    medicationDurationBeforeOnset: ep.medicationDurationBeforeOnset ?? '',
    timeUnit: ep.timeUnit ?? 'day',
    details: ep.details ?? '',
  };
}

export function isEpisodeDraftDirty(draft: EpisodeDraft, base?: LesionEpisode): boolean {
  if (!base) {
    return (
      draft.name.trim().length > 0 ||
      draft.occurrenceContext.length > 0 ||
      draft.otherOccurrenceContext.trim().length > 0 ||
      draft.medicationUsedNearOnset.trim().length > 0 ||
      draft.medicationDurationBeforeOnset.trim().length > 0 ||
      draft.details.trim().length > 0
    );
  }
  return (
    draft.name !== base.name ||
    draft.onsetAt !== (base.onsetAt ?? '') ||
    draft.occurrenceContext !== (base.occurrenceContext ?? '') ||
    draft.otherOccurrenceContext !== (base.otherOccurrenceContext ?? '') ||
    draft.medicationUsedNearOnset !== (base.medicationUsedNearOnset ?? '') ||
    draft.medicationDurationBeforeOnset !== (base.medicationDurationBeforeOnset ?? '') ||
    draft.timeUnit !== (base.timeUnit ?? 'day') ||
    draft.details !== (base.details ?? '')
  );
}

type Props = {
  draft: EpisodeDraft;
  disabled: boolean;
  onChange: (updater: (cur: EpisodeDraft) => EpisodeDraft) => void;
  onClearError: () => void;
};

export function EpisodeFormFields({ draft, disabled, onChange, onClearError }: Props) {
  return (
    <>
      <Field
        label="Tên đợt tổn thương"
        required
        value={draft.name}
        disabled={disabled}
        onChange={v => {
          onChange(cur => ({ ...cur, name: v }));
          onClearError();
        }}
      />
      <DateField
        label="Thời điểm khởi phát"
        mode="datetime"
        value={draft.onsetAt || null}
        disabled={disabled}
        onChange={v => onChange(cur => ({ ...cur, onsetAt: v }))}
      />
      <SelectField
        label="Hoàn cảnh xuất hiện"
        value={draft.occurrenceContext}
        items={EPISODE_CONTEXT_OPTIONS}
        disabled={disabled}
        onChange={v => {
          onChange(cur => ({
            ...cur,
            occurrenceContext: v,
            otherOccurrenceContext: v === OTHER_OCCURRENCE_CONTEXT ? cur.otherOccurrenceContext : '',
          }));
          onClearError();
        }}
      />
      {draft.occurrenceContext === OTHER_OCCURRENCE_CONTEXT && (
        <Field
          label="Mô tả hoàn cảnh khác"
          required
          value={draft.otherOccurrenceContext}
          disabled={disabled}
          onChange={v => {
            onChange(cur => ({ ...cur, otherOccurrenceContext: v }));
            onClearError();
          }}
        />
      )}
      <Field
        label="Thuốc đã dùng gần lúc khởi phát"
        value={draft.medicationUsedNearOnset}
        disabled={disabled}
        onChange={v => onChange(cur => ({ ...cur, medicationUsedNearOnset: v }))}
      />
      <Field
        label="Thời gian dùng thuốc trước khi nổi"
        keyboardType="number-pad"
        value={draft.medicationDurationBeforeOnset}
        disabled={disabled}
        onChange={v => onChange(cur => ({ ...cur, medicationDurationBeforeOnset: v }))}
      />
      <ChoiceGroup
        label="Đơn vị thời gian dùng thuốc"
        mode="single"
        layout="row"
        items={[...EPISODE_TIME_UNIT_OPTIONS]}
        value={draft.timeUnit}
        disabled={disabled}
        onChange={v => onChange(cur => ({ ...cur, timeUnit: v as 'hour' | 'day' }))}
      />
      <Field
        label="Ghi chú chi tiết đợt tổn thương"
        multiline
        value={draft.details}
        disabled={disabled}
        onChange={v => onChange(cur => ({ ...cur, details: v }))}
      />
    </>
  );
}
