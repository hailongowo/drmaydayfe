import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors } from '../ui/theme';
import { formatVietnameseDate } from '../ui/vietnameseDate';
import { todayIsoDate, validIsoDate } from './contracts';

const weekdays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

export function EncounterDateField({ label, value, onChange, disabled, clearable }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  clearable?: boolean;
}) {
  const [month, setMonth] = useState<Date>();
  const close = () => setMonth(undefined);
  const open = () => {
    const date = validIsoDate(value) ? value : todayIsoDate();
    setMonth(new Date(`${date.slice(0, 7)}-01T00:00:00Z`));
  };
  const year = month?.getUTCFullYear() ?? 0;
  const monthIndex = month?.getUTCMonth() ?? 0;
  const firstDay = month ? (month.getUTCDay() + 6) % 7 : 0;
  const days = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const stepMonth = (step: number) => {
    if (!month) return;
    const next = new Date(month.getTime());
    next.setUTCMonth(monthIndex + step);
    if (next.getUTCFullYear() >= 100 && next.getUTCFullYear() <= 9999) setMonth(next);
  };

  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={label}
      accessibilityValue={{ text: formatVietnameseDate(value) || 'Chưa chọn' }}
      disabled={disabled} onPress={open} style={[styles.trigger, disabled && styles.disabled]}>
      <Text style={styles.text}>{formatVietnameseDate(value) || 'Chọn ngày'}</Text>
    </Pressable>
    {month && <Modal transparent animationType="fade" onRequestClose={close}>
      <ScrollView style={styles.overlay} contentContainerStyle={styles.overlayContent}>
        <View style={styles.calendar} accessibilityViewIsModal>
          <Text accessibilityRole="header" style={styles.heading}>{label}</Text>
          <Text style={styles.heading}>{`Tháng ${monthIndex + 1}/${year}`}</Text>
          <View style={styles.navigation}>
            <Pressable accessibilityRole="button" accessibilityLabel="Năm trước" onPress={() => stepMonth(-12)} style={styles.control}><Text style={styles.text}>«</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Tháng trước" onPress={() => stepMonth(-1)} style={styles.control}><Text style={styles.text}>‹</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Tháng sau" onPress={() => stepMonth(1)} style={styles.control}><Text style={styles.text}>›</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Năm sau" onPress={() => stepMonth(12)} style={styles.control}><Text style={styles.text}>»</Text></Pressable>
          </View>
          <View style={styles.grid}>
            {weekdays.map((day) => <View key={day} style={styles.cell}><Text style={styles.label}>{day}</Text></View>)}
            {Array.from({ length: firstDay }, (_, index) => <View key={`blank-${index}`} style={styles.cell} />)}
            {Array.from({ length: days }, (_, index) => {
              const day = index + 1;
              const date = `${month.toISOString().slice(0, 7)}-${String(day).padStart(2, '0')}`;
              return <Pressable key={date} accessibilityRole="button" accessibilityLabel={`Ngày ${day}`}
                accessibilityState={{ selected: date === value }} style={[styles.cell, date === value && styles.selected]}
                onPress={() => { onChange(date); close(); }}>
                <Text style={styles.text}>{day}</Text>
              </Pressable>;
            })}
          </View>
          <View style={styles.navigation}>
            {clearable && value ? <Pressable accessibilityRole="button" style={styles.control}
              onPress={() => { onChange(''); close(); }}><Text style={styles.text}>Bỏ chọn</Text></Pressable> : null}
            <Pressable accessibilityRole="button" style={styles.control} onPress={close}><Text style={styles.text}>Đóng</Text></Pressable>
          </View>
        </View>
      </ScrollView>
    </Modal>}
  </View>;
}

const styles = StyleSheet.create({
  field: { gap: 4 },
  label: { color: colors.muted, fontSize: 14 },
  text: { color: colors.ink, fontSize: 16 },
  trigger: { minHeight: 48, justifyContent: 'center', borderColor: colors.border, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10 },
  disabled: { opacity: 0.55 },
  overlay: { flex: 1, backgroundColor: '#14263880' },
  overlayContent: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 16 },
  calendar: { width: '100%', maxWidth: 420, borderRadius: 14, padding: 12, gap: 6, backgroundColor: colors.surface },
  heading: { fontSize: 17, fontWeight: '700', color: colors.ink, textAlign: 'center' },
  navigation: { flexDirection: 'row', justifyContent: 'space-evenly' },
  control: { minWidth: 44, minHeight: 44, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '14.28%', minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 8 },
  selected: { backgroundColor: colors.accentTint },
});
