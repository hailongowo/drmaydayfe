import { colors } from '../ui/theme';
import { confirmDiscard, useScreenPanel } from '../ui/screenNavigation';
import { useState, useSyncExternalStore } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';
import { genders, optionalFields, yearValue } from './contracts';
import type { DirectoryIssue, Form, Gender, OptionalField, Patient } from './contracts';
import type { DirectoryFeature } from './state';

type ActionProps = { label: string; onPress: () => void; disabled?: boolean; pending?: boolean; secondary?: boolean };
const genderLabels = { male: 'Nam', female: 'Nữ', other: 'Khác' };
const errors: Record<DirectoryIssue, string> = {
  validation: 'Kiểm tra họ tên, số điện thoại, mật khẩu và định dạng các trường tùy chọn.',
  data: 'Không đọc được dữ liệu từ dịch vụ.',
  offline: 'Cần kết nối mạng để tiếp tục.',
  unsent: 'Chưa ghi bệnh nhân. Bạn có thể gửi lại.',
  'offline-after': 'Đã mất kết nối khi ghi dữ liệu.',
  expired: 'Phiên đã hết hạn.', forbidden: 'Bạn không có quyền thực hiện thao tác này.',
  missing: 'Không tìm thấy tài nguyên.', server: 'Dịch vụ tạm thời gián đoạn.',
  duplicate: 'Số điện thoại đã có trong danh sách. Kiểm tra từng người trước khi chọn.',
  uncertain: 'Chưa xác nhận kết quả tạo. Hãy tra cứu trước khi gửi lại.',
  mapping: 'Chưa xác minh được mã người để bàn giao hồ sơ.', storage: 'Không thể cập nhật dữ liệu trên thiết bị.',
};
const emptyForm: Form = { full_name: '', phone: '', password: '', year: '' };

function Field({ label, value, onChange, mode = 'text', secret = false, disabled = false }: {
  label: string; value: string; onChange: (value: string) => void; mode?: 'text' | 'tel' | 'numeric';
  secret?: boolean; disabled?: boolean;
}) {
  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <TextInput accessibilityLabel={label} style={styles.input} value={value} onChangeText={onChange}
      inputMode={mode} secureTextEntry={secret} editable={!disabled} autoCorrect={false}
      autoComplete="off" textContentType="none" />
  </View>;
}

function GenderPicker({ value, onChange, Action, disabled, showAll }: {
  value?: Gender; onChange: (value?: Gender) => void; Action: ComponentType<ActionProps>; disabled?: boolean; showAll?: boolean;
}) {
  return <View style={styles.field}>
    <Text style={styles.label}>Giới tính</Text>
    <View style={styles.row}>
      {showAll && <Action label="Tất cả" onPress={() => onChange(undefined)} secondary={value !== undefined} disabled={disabled} />}
      {genders.map((gender) => <Action key={gender} label={genderLabels[gender]} onPress={() => onChange(gender)}
        secondary={value !== gender} disabled={disabled} />)}
    </View>
  </View>;
}

export function DirectoryScreen({ feature, openRecords, Action, Feedback }: {
  feature: DirectoryFeature;
  openRecords?: (personId: number, patientName: string) => void;
  Action: ComponentType<ActionProps>;
  Feedback: ComponentType<{ children: ReactNode; error?: boolean }>;
}) {
  const state = useSyncExternalStore(feature.subscribe, feature.getSnapshot);
  const [filters, setFilters] = useState(() => ({ keyword: state.query.keyword ?? '', gender: state.query.gender,
    min: state.query.min_year?.toString() ?? '',
    max: state.query.max_year === state.query.min_year ? '' : state.query.max_year?.toString() ?? '' }));
  const [forming, setForming] = useState(false);
  const [showOptional, setShowOptional] = useState(false);
  const [form, setForm] = useState<Form>(emptyForm);
  const discardForm = () => { setForm(emptyForm); setForming(false); };
  const formDirty = Object.values(form).some(Boolean);
  useScreenPanel({
    id: forming ? 'create' : state.selected ? 'patient' : 'list',
    detail: Boolean(forming || state.selected), busy: state.busy,
    dirty: forming && formDirty,
    back: forming ? discardForm : state.selected ? () => feature.closeSelection() : undefined,
  });
  const updateForm = (change: Partial<Form>) => setForm((value) => ({ ...value, ...change }));

  function filter(change: Partial<typeof filters>) {
    const next = { ...filters, ...change };
    setFilters(next);
    const year = (value: string) => { try { return yearValue(value); } catch { return NaN; } };
    void feature.search({ keyword: next.keyword, gender: next.gender, min_year: year(next.min), max_year: year(next.max),
      page: 1, limit: state.query.limit });
  }

  const row = (patient: Patient) => <View key={patient.userId} style={styles.field}>
    <Action label={`${patient.name} · ${patient.phone} · #${patient.userId}`} secondary
      onPress={() => feature.select(patient.userId)} />
    <Text style={styles.label}>{[patient.gender && genderLabels[patient.gender], patient.year].filter(Boolean).join(' · ')}</Text>
  </View>;
  const { page, query, reading, online, busy, unconfirmed, canCreate } = state;
  const blocked = !online || busy || unconfirmed;
  const denied = state.issue === 'forbidden';
  const pages = page ? Math.max(1, Math.ceil(page.total / query.limit)) : 1;

  return <>
    <Text accessibilityRole="header" style={styles.title}>Tìm bệnh nhân</Text>
    {!forming && !state.selected && <>
    {!denied && <View style={styles.card}>
      <Field label="Tên hoặc số điện thoại" value={filters.keyword} onChange={(keyword) => filter({ keyword })} />
      <GenderPicker value={filters.gender} onChange={(gender) => filter({ gender })} Action={Action} showAll />
      <View style={styles.row}>
        <Field label="Từ năm sinh" mode="numeric" value={filters.min} onChange={(min) => filter({ min })} />
        <Field label="Đến năm sinh" mode="numeric" value={filters.max} onChange={(max) => filter({ max })} />
      </View>
    </View>}
    {!online && <Feedback>{page ? 'Đang xem bản đã lưu.' : 'Bạn đang ngoại tuyến.'}</Feedback>}
    {online && state.cached && page && <Feedback>Đang xem bản đã lưu.</Feedback>}
    {page && <Feedback>{`Tải lúc ${new Date(page.fetchedAt).toLocaleString('vi-VN')}`}</Feedback>}
    {reading && <ActivityIndicator accessibilityLabel="Đang tải danh sách" />}
    {state.issue && <Feedback error>{state.issue === 'validation' ? 'Kiểm tra khoảng năm sinh và trang.' : errors[state.issue]}</Feedback>}
    {online && !denied && state.issue && state.issue !== 'validation' &&
      <Action label="Tải lại danh sách" secondary onPress={() => void feature.refresh(true)} />}
    {!reading && !online && !page && !state.issue && <Feedback>Chưa có dữ liệu trên thiết bị.</Feedback>}
    {page?.total === 0 && <Feedback>Chưa tìm thấy bệnh nhân phù hợp.</Feedback>}
    {page && page.total > 0 && <View style={styles.card}>
      {page.rows.map(row)}
      {page.rows.length === 0 && <Feedback>Trang này không có kết quả.</Feedback>}
      <Text style={styles.label}>{`Trang ${query.page}/${pages} · ${page.total} kết quả`}</Text>
      <View style={styles.row}>
        <Action label="Trang trước" secondary disabled={query.page <= 1}
          onPress={() => void feature.search({ ...query, page: query.page - 1 })} />
        <Action label="Trang sau" secondary disabled={query.page >= pages}
          onPress={() => void feature.search({ ...query, page: query.page + 1 })} />
      </View>
    </View>}
    {!page && !online && query.page > 1 && <Action label="Trang trước" secondary
      onPress={() => void feature.search({ ...query, page: query.page - 1 })} />}
    </>}

    {state.writeIssue && <Feedback error>{errors[state.writeIssue]}</Feedback>}
    {state.matches?.length ? <View style={styles.card}>{state.matches.map(row)}</View> : null}
    {state.selected && <View style={styles.card}>
      <Text style={styles.label}>{`${state.created ? 'Đã tạo' : 'Đã chọn'} ${state.selected.name} · #${state.selected.userId}`}</Text>
      {state.handoff && <Feedback>{`Đã xác minh để bàn giao hồ sơ · Mã người ${state.handoff.personId}`}</Feedback>}
      {state.handoff && openRecords && (
        <Action label="Mở hồ sơ bệnh nhân" onPress={() => openRecords(state.handoff!.personId, state.selected!.name)} />
      )}
    </View>}
    {unconfirmed && canCreate && <Action label="Tra cứu kết quả tạo" pending={busy} disabled={!online || busy}
      onPress={() => void feature.reconcile().then(() => {
        if (feature.getSnapshot().created) { setForm(emptyForm); setForming(false); }
      })} />}
    {canCreate && !state.selected && !forming && !unconfirmed && <Action label="Tạo bệnh nhân" disabled={!online || busy}
      onPress={() => setForming(true)} />}
    {canCreate && forming && <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.subtitle}>Tạo bệnh nhân</Text>
      <Field label="Họ và tên (bắt buộc)" value={form.full_name} disabled={blocked}
        onChange={(full_name) => updateForm({ full_name })} />
      <Field label="Điện thoại (bắt buộc)" mode="tel" value={form.phone} disabled={blocked}
        onChange={(phone) => updateForm({ phone })} />
      <Field label="Mật khẩu (bắt buộc)" secret value={form.password} disabled={blocked}
        onChange={(password) => updateForm({ password })} />
      <Field label="Năm sinh" mode="numeric" value={form.year} disabled={blocked}
        onChange={(year) => updateForm({ year })} />
      <GenderPicker value={form.gender} onChange={(gender) => updateForm({ gender })} Action={Action} disabled={blocked} />
      <Action label={showOptional ? 'Ẩn thông tin hành chính' : 'Thêm thông tin hành chính'} secondary
        onPress={() => setShowOptional(!showOptional)} />
      {showOptional && (Object.keys(optionalFields) as OptionalField[]).map((key) => <Field key={key}
        label={optionalFields[key]} value={form[key] ?? ''} disabled={blocked} onChange={(value) => updateForm({ [key]: value })} />)}
      <Action label="Lưu bệnh nhân" pending={busy} disabled={blocked}
        onPress={() => void feature.create(form).then((saved) => {
          if (saved) { setForm(emptyForm); setForming(false); }
          else if (feature.getSnapshot().unconfirmed) updateForm({ password: '' });
        })} />
      <Action label="Đóng biểu mẫu" disabled={busy} secondary onPress={() => { if (formDirty) confirmDiscard(discardForm); else discardForm(); }} />
    </View>}
  </>;
}

const styles = StyleSheet.create({
  title: { fontSize: 25, fontWeight: '700', color: colors.ink },
  subtitle: { fontSize: 18, fontWeight: '700', color: colors.ink },
  card: { padding: 12, gap: 10, borderRadius: 12, backgroundColor: colors.surface },
  field: { gap: 4 }, row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  label: { color: colors.muted, fontSize: 14 },
  input: { borderColor: colors.border, borderWidth: 1, borderRadius: 8, padding: 9, minHeight: 48, color: colors.ink },
});
