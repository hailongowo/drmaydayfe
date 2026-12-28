import DateTimePicker from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Modal, Platform, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, space } from '@/design/tokens';
import { ActionButton } from '@/shared/ui/ActionButton';
import { TextBlock } from '@/shared/ui/TextBlock';
import { FieldLabel } from './FieldLabel';
import { pickerDate, serializePicker, timeOfDay } from './values';

export type DateFieldProps = {
  label: string;
  required?: boolean;
  value: string | null;
  mode: 'date' | 'datetime';
  onChange: (value: string) => void;
  error?: string;
  disabled?: boolean;
  minimumDate?: Date;
  maximumDate?: Date;
};

export function DateField({ label, required, value, mode, onChange, error, disabled, minimumDate, maximumDate }: DateFieldProps) {
  const [draft, setDraft] = useState<Date>();
  const [outsideRange, setOutsideRange] = useState(false);
  const [time, setTime] = useState(false);
  const current = value ? pickerDate(value, mode) : undefined;
  const dateLabel = current && value ? value.slice(0, 10).split('-').reverse().join('/') : '';
  const zoneLabel = current?.offset === 'Z' ? 'UTC' : current?.offset;
  const display = current && value
    ? (current.offset ? `${timeOfDay(current.date)} ${dateLabel} (${zoneLabel})` : dateLabel)
    : 'Chọn ngày';
  const problem = error ?? (outsideRange ? 'Chọn thời điểm trong khoảng cho phép.' : value && !current ? 'Ngày không hợp lệ. Vui lòng chọn lại.' : undefined);

  function open() {
    const initial = current ? current.date : new Date();
    if (!current) initial.setSeconds(0, 0);
    setOutsideRange(false);
    setTime(false);
    setDraft(minimumDate && initial < minimumDate ? minimumDate : maximumDate && initial > maximumDate ? maximumDate : initial);
  }
  function close() { setDraft(undefined); }
  function apply(date: Date) {
    close();
    if (mode === 'datetime' && ((minimumDate && date < minimumDate) || (maximumDate && date > maximumDate))) {
      setOutsideRange(true);
      return;
    }
    onChange(serializePicker(date, mode, current ? current.offset : undefined));
  }
  return <View style={{ gap: space.gap }}>
    <FieldLabel text={label} required={required} />
    <ActionButton variant="secondary" icon="calendar" trailingIcon="chevron-down" label={display} disabled={disabled} onPress={open} />
    {problem && <TextBlock role="alert" tone="danger" text={problem} />}
    {draft && !disabled && (Platform.OS === 'ios' ?
      <Modal visible onRequestClose={close} presentationStyle="pageSheet">
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }}>
          <ScrollView bounces alwaysBounceVertical overScrollMode="always" contentContainerStyle={{ padding: space.padding, gap: space.padding }}>
            <TextBlock role="header" variant="question" text={label} />
            <DateTimePicker mode={mode} value={draft} display="spinner" locale="vi-VN" themeVariant="light"
              minimumDate={minimumDate} maximumDate={maximumDate}
              onValueChange={(_, date) => setDraft(date)} />
            <ActionButton label="Xong" onPress={() => apply(draft)} />
            <ActionButton variant="secondary" label="Hủy" onPress={close} />
          </ScrollView>
        </SafeAreaView>
      </Modal> :
      <DateTimePicker mode={time ? 'time' : 'date'} value={draft} is24Hour onDismiss={close}
        minimumDate={time ? undefined : minimumDate} maximumDate={time ? undefined : maximumDate}
        onValueChange={(_, date) => {
          if (mode === 'datetime' && !time) {
            setDraft(date);
            setTime(true);
          } else apply(date);
        }} />)}
  </View>;
}
