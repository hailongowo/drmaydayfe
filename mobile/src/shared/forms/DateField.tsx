import DateTimePicker from '@react-native-community/datetimepicker';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Keyboard, Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { colors, radius, shadows, sizes, space } from '@/design/tokens';
import { haptics } from '@/shared/motion/haptics';
import { SPRINGS } from '@/shared/motion/springs';
import { useReduceMotion } from '@/shared/motion/useReduceMotion';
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

type IosDatePickerModalProps = {
  label: string;
  mode: 'date' | 'datetime';
  draft: Date;
  minimumDate?: Date;
  maximumDate?: Date;
  onDraftChange: (date: Date) => void;
  onCancel: () => void;
  onConfirm: () => void;
};

function IosDatePickerModal({
  label,
  mode,
  draft,
  minimumDate,
  maximumDate,
  onDraftChange,
  onCancel,
  onConfirm,
}: IosDatePickerModalProps) {
  const reduced = useReduceMotion();
  const [enter] = useState(() => new Animated.Value(0));
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    enter.setValue(0);
    if (reduced) {
      Animated.timing(enter, {
        toValue: 1,
        duration: 150,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start();
    } else {
      Animated.spring(enter, {
        toValue: 1,
        ...SPRINGS.ui,
        useNativeDriver: true,
      }).start();
    }
  }, [enter, reduced]);

  const sheetTranslateY = enter.interpolate({
    inputRange: [0, 1],
    outputRange: [reduced ? 0 : 280, 0],
  });
  const sheetOpacity = enter.interpolate({
    inputRange: [0, 1],
    outputRange: [reduced ? 0.01 : 1, 1],
  });

  return (
    <Modal
      testID="date-picker-modal"
      visible
      transparent
      animationType="none"
      onRequestClose={onCancel}
    >
      <SafeAreaProvider>
        <View style={styles.scrimHost} accessibilityViewIsModal onAccessibilityEscape={onCancel}>
          <Animated.View pointerEvents="none" style={[styles.scrimBackdrop, { opacity: enter }]} />
          <Pressable
            testID="date-picker-scrim"
            accessibilityRole="button"
            accessibilityLabel="Đóng bộ chọn ngày"
            style={StyleSheet.absoluteFill}
            onPress={onCancel}
          />
          <Animated.View
            style={[
              styles.iosSheetWrap,
              { opacity: sheetOpacity, transform: [{ translateY: sheetTranslateY }] },
            ]}
          >
            <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.iosSheet}>
              <View style={styles.iosToolbar}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Hủy"
                  onPress={onCancel}
                  style={({ pressed }) => [styles.toolbarButton, pressed && styles.toolbarButtonPressed]}
                >
                  <TextBlock variant="action" tone="inkMuted" text="Hủy" />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Xong"
                  onPress={onConfirm}
                  style={({ pressed }) => [styles.toolbarButton, pressed && styles.toolbarButtonPressed]}
                >
                  <TextBlock variant="action" tone="primary" text="Xong" />
                </Pressable>
              </View>
              <View style={styles.iosPickerWrap}>
                <DateTimePicker
                  mode={mode}
                  value={draft}
                  display="spinner"
                  locale="vi-VN"
                  themeVariant="light"
                  textColor={colors.ink}
                  accessibilityLabel={label}
                  minimumDate={minimumDate}
                  maximumDate={maximumDate}
                  onValueChange={(_, date) => onDraftChange(date)}
                />
              </View>
            </SafeAreaView>
          </Animated.View>
        </View>
      </SafeAreaProvider>
    </Modal>
  );
}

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
    Keyboard.dismiss();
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
    haptics.selection();
    onChange(serializePicker(date, mode, current ? current.offset : undefined));
  }
  return <View style={styles.group}>
    <FieldLabel text={label} required={required} />
    <ActionButton variant="secondary" icon="calendar" trailingIcon="chevron-down" label={display} disabled={disabled} onPress={open} />
    {problem && <TextBlock role="alert" tone="danger" text={problem} />}
    {draft && !disabled && (Platform.OS === 'ios' ?
      <IosDatePickerModal
        label={label}
        mode={mode}
        draft={draft}
        minimumDate={minimumDate}
        maximumDate={maximumDate}
        onDraftChange={setDraft}
        onCancel={close}
        onConfirm={() => apply(draft)}
      /> :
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

const styles = StyleSheet.create({
  group: { gap: space.gap },
  scrimHost: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  scrimBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.scrim,
  },
  iosSheetWrap: {
    width: '100%',
    maxWidth: sizes.column,
    alignSelf: 'center',
  },
  iosSheet: {
    ...shadows.overlay,
    width: '100%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    overflow: 'hidden',
  },
  iosToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: sizes.target,
    paddingHorizontal: space.gap,
    paddingTop: space.gap / 2,
    backgroundColor: colors.surface,
  },
  toolbarButton: {
    minHeight: sizes.target,
    minWidth: sizes.target,
    paddingHorizontal: space.padding,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: radius.control,
  },
  toolbarButtonPressed: {
    backgroundColor: colors.selected,
  },
  iosPickerWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
});
