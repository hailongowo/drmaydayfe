import { FocusedInput } from '../ui/FocusedInput';
import { formatVietnameseDateTime } from '../ui/vietnameseDate';
import { useScreenPanel } from '../ui/screenNavigation';
import { useState, useSyncExternalStore } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { primaryDiagnosisLabels } from '../diagnoses/contracts';
import type { ChronicDiagnosis } from '../diagnoses/contracts';
import { changeFlag, changeType, measures, newRow, otherType, unitLabels, validationMessage } from './contracts';
import { validDaysInput, validNrsInput } from './contracts';
import type { Form, Issue, RowInput, TypeDto } from './contracts';
import type { ProvocationFeature } from './state';

type ActionProps = { label: string; onPress(): void; disabled?: boolean; pending?: boolean; secondary?: boolean };
type Controls = {
  Action: ComponentType<ActionProps>;
  Feedback: ComponentType<{ children: ReactNode; error?: boolean }>;
};

const errors: Record<Issue, string> = {
  unsupported: 'Nghiệm pháp kích thích chưa khả dụng.',
  validation: validationMessage,
  data: 'Dữ liệu nhận được không đúng định dạng. Hãy tải lại.',
  offline: 'Thao tác cần kết nối mạng.',
  'offline-after': 'Mất kết nối sau khi gửi.',
  timeout: 'Dịch vụ phản hồi quá chậm.',
  expired: 'Phiên đăng nhập đã hết hạn.',
  forbidden: 'Bạn không có quyền truy cập dữ liệu này.',
  missing: 'Không tìm thấy dữ liệu.',
  conflict: 'Dữ liệu bị trùng hoặc đang được sử dụng. Hãy tải lại.',
  server: 'Dịch vụ gặp lỗi. Hãy thử lại.',
  storage: 'Không thể đọc hoặc lưu dữ liệu trên thiết bị.',
};

function Field({ label, value, change, locked, numeric = false, invalid = false }: {
  label: string; value: string; change(value: string): void; locked: boolean; numeric?: boolean; invalid?: boolean;
}) {
  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <FocusedInput accessibilityLabel={label} editable={!locked} style={[styles.input, invalid && styles.invalid]}
      keyboardType={numeric ? 'decimal-pad' : 'default'} value={value} onChangeText={change} />
  </View>;
}

function Diagnosis({ data, issue }: { data?: ChronicDiagnosis; issue?: Issue }) {
  if (!data) return <Text style={styles.label}>{issue ? 'Chưa đọc được chẩn đoán.' : 'Chưa có chẩn đoán đã xác nhận.'}</Text>;
  const flags = [
    data.chungDaVeNoi && 'Da vẽ nổi',
    data.mayDayCholinergic && 'Cholinergic',
    data.mayDayDoLanh && 'Do lạnh',
    data.mayDayAdrenergic && 'Adrenergic',
    data.mayDayDoNuoc && 'Do nước',
    data.mayDayDoAnhSang && 'Do ánh sáng',
    data.mayDayCamUngKhac && (data.mayDayCamUngKhacGhiRo || 'Cảm ứng khác'),
  ].filter(Boolean);
  return <View style={styles.field}>
    <Text style={styles.label}>{data.chanDoanChinh ? primaryDiagnosisLabels[data.chanDoanChinh] : 'Chưa ghi chẩn đoán chính'}</Text>
    {flags.length > 0 && <Text style={styles.label}>{flags.join(' · ')}</Text>}
  </View>;
}

function TypeDropdown({ catalog, value, label, locked, select }: {
  catalog: TypeDto[]; value?: number; label: string; locked: boolean; select(value: number): void;
}) {
  const [expanded, setExpanded] = useState(false);
  const disabled = locked || catalog.length === 0;
  const open = expanded && !disabled;
  return <View style={styles.dropdown}>
    <Pressable accessibilityRole="combobox" accessibilityLabel={label} accessibilityState={{ expanded: open, disabled }}
      disabled={disabled} onPress={() => setExpanded(!open)} style={styles.dropdownTrigger}>
      <Text style={styles.dropdownLabel}>{label}</Text>
      <Text style={styles.label} accessible={false}>{open ? '▴' : '▾'}</Text>
    </Pressable>
    {open && catalog.map((type) => {
      const selected = type.ma_nghiem_phap === value;
      return <Pressable key={type.ma_nghiem_phap} accessibilityRole="button" accessibilityState={{ selected }}
        style={[styles.dropdownOption, selected && styles.dropdownSelected]} onPress={() => {
          setExpanded(false);
          if (!selected) select(type.ma_nghiem_phap);
        }}>
        <Text style={styles.dropdownLabel}>{type.ten_nghiem_phap}</Text>
        {selected && <Text style={styles.label} accessible={false}>✓</Text>}
      </Pressable>;
    })}
  </View>;
}

function ResultRow({ row, catalog, locked, showErrors, change, remove, Action }: {
  row: RowInput; catalog: TypeDto[]; locked: boolean; change(value: RowInput): void; remove(): void;
  showErrors: boolean; Action: Controls['Action'];
}) {
  const measure = measures[row.type];
  const type = catalog.find((item) => item.ma_nghiem_phap === row.type);
  const scores = [['itch', 'Ngứa'], ['pain', 'Đau'], ['burning', 'Bỏng rát']] as const;
  return <View style={styles.card}>
    <Text style={styles.label}>Loại nghiệm pháp</Text>
    <TypeDropdown label={type?.ten_nghiem_phap ?? `Loại #${row.type}`} value={row.type} catalog={catalog}
      locked={locked} select={(value) => change(changeType(row, value))} />
    <View style={styles.choices}>
      {(['Duong tinh', 'Am tinh'] as const).map((result) => {
        const label = result === 'Duong tinh' ? 'Dương tính' : 'Âm tính';
        return <Action key={result} label={label} secondary={row.result !== result} disabled={locked}
          onPress={() => change({ ...row, result })} />;
      })}
    </View>
    {measure && <Field label={`${measure.label} (${unitLabels[measure.unit]})`} value={row.measure}
      numeric={measure.kind === 'number'} locked={locked} change={(value) => change({ ...row, measure: value })} />}
    {row.type === otherType && <Field label="Tên test/phương pháp" value={row.other}
      locked={locked} change={(other) => change({ ...row, other })} />}
    {scores.map(([field, label]) => <Field key={field} label={`${label} (NRS 0–10)`}
      value={row[field]} invalid={showErrors && !validNrsInput(row[field])}
      numeric locked={locked} change={(value) => change({ ...row, [field]: value })} />)}
    <Action label="Bỏ dòng" onPress={remove} disabled={locked} secondary />
  </View>;
}

function ClinicalForm({ form, catalog, locked, showErrors, edit, Action }: {
  form: Form; catalog: TypeDto[]; locked: boolean; showErrors: boolean; edit(form: Form): void; Action: Controls['Action'];
}) {
  const flags = [['histamine', 'Kháng histamine'], ['corticoid', 'Corticoid']] as const;
  return <>
    <Text style={styles.subtitle}>Ghi nhận ngừng thuốc trước test</Text>
    {flags.map(([field, label]) => {
      const days = `${field}Days` as const;
      return <View key={field} style={styles.field}>
        <Text style={styles.label}>{label}</Text>
        <View style={styles.choices}>
          <Action label="Có" disabled={locked} secondary={!form[field]} onPress={() => edit(changeFlag(form, field, true))} />
          <Action label="Không" disabled={locked} secondary={form[field]} onPress={() => edit(changeFlag(form, field, false))} />
        </View>
        {form[field] && <Field label={`Thời gian ngừng ${label} (ngày)`}
          value={form[days]} invalid={showErrors && !validDaysInput(form[days])}
          numeric locked={locked} change={(value) => edit({ ...form, [days]: value })} />}
      </View>;
    })}
    <Text style={styles.subtitle}>Kết quả theo loại</Text>
    {form.rows.map((row, index) => <ResultRow key={`${index}:${row.type}`} row={row} catalog={catalog}
      locked={locked} showErrors={showErrors} Action={Action}
      remove={() => edit({ ...form, rows: form.rows.filter((_, position) => position !== index) })}
      change={(next) => edit({ ...form, rows: form.rows.map((value, position) => position === index ? next : value) })}
    />)}
    {catalog.length > 0 && <TypeDropdown label="Thêm dòng nghiệm pháp" catalog={catalog} locked={locked}
      select={(value) => edit({ ...form, rows: [...form.rows, newRow(value)] })} />}
  </>;
}

function Catalog({ feature, items, locked, Action }: {
  feature: ProvocationFeature; items?: TypeDto[]; locked: boolean; Action: Controls['Action'];
}) {
  const [editor, setEditor] = useState<{ id?: string; name: string; method: string; duration: string }>();
  return <>
    {items?.length === 0 && <Text style={styles.label}>Chưa có dữ liệu.</Text>}
    {items?.map((item) => <View key={item.ma_nghiem_phap} style={styles.card}>
      <Text style={styles.subtitle}>{item.ten_nghiem_phap}</Text>
      {item.phuong_phap_thuc_hien !== '' && <Text style={styles.label}>{item.phuong_phap_thuc_hien}</Text>}
      <Text style={styles.label}>{`Thời gian danh mục (phút) · ${item.thoi_gian_chuan ?? 'Chưa xác định'}`}</Text>
      <View style={styles.choices}>
        <Action label="Sửa loại" secondary disabled={locked} onPress={() => {
          const id = String(item.ma_nghiem_phap);
          void feature.readType(id).then((value) => {
            if (value) setEditor({ id, name: value.ten_nghiem_phap, method: value.phuong_phap_thuc_hien,
              duration: String(value.thoi_gian_chuan ?? '') });
          });
        }} />
        <Action label="Xóa loại" secondary disabled={locked} onPress={() => Alert.alert('Xóa loại nghiệm pháp?', item.ten_nghiem_phap, [
          { text: 'Hủy', style: 'cancel' },
          { text: 'Xóa', style: 'destructive', onPress: () => {
            void feature.deleteType(String(item.ma_nghiem_phap)).then((saved) => {
              if (saved && editor?.id === String(item.ma_nghiem_phap)) setEditor(undefined);
            });
          } },
        ])} />
      </View>
    </View>)}
    {items && !editor && <Action label="Thêm loại" disabled={locked}
      onPress={() => setEditor({ name: '', method: '', duration: '' })} />}
    {editor && <View style={styles.card}>
      <Text style={styles.subtitle}>{editor.id ? 'Sửa loại nghiệm pháp' : 'Loại nghiệm pháp mới'}</Text>
      <Field label="Tên nghiệm pháp" locked={locked} value={editor.name} change={(name) => setEditor({ ...editor, name })} />
      <Field label="Mô tả phương pháp trong danh mục" locked={locked} value={editor.method}
        change={(method) => setEditor({ ...editor, method })} />
      <Field label="Thời gian danh mục (phút)" locked={locked} numeric value={editor.duration}
        change={(duration) => setEditor({ ...editor, duration })} />
      <View style={styles.choices}>
        <Action label="Lưu loại" disabled={locked} onPress={() => {
          void feature.saveType(editor.id, editor.name, editor.method, editor.duration).then((saved) => {
            if (saved) setEditor(undefined);
          });
        }} />
        <Action label="Đóng" secondary onPress={() => setEditor(undefined)} />
      </View>
    </View>}
  </>;
}

export function ProvocationTestsScreen({ feature, Action, Feedback }: Controls & {
  feature: ProvocationFeature;
}) {
  const state = useSyncExternalStore(feature.subscribe, feature.getSnapshot);
  useScreenPanel({ busy: Boolean(state.writing) });
  const { target, online, catalog, catalogAt, result, resultAt, verified, uncertain, loading, writing, form } = state;
  const locked = !online || uncertain || loading || writing;
  const fetchedAt = target ? verified && resultAt : catalogAt;
  return <View style={styles.screen}>
    <Text style={styles.title}>{target ? 'Nghiệm pháp kích thích' : 'Danh mục nghiệm pháp'}</Text>
    {target && verified && <Text style={styles.label}>{`Phiên mạn #${target.examId} · Hồ sơ #${target.recordId}`}</Text>}
    {fetchedAt ? <Feedback>{`${online ? 'Tải lần cuối' : 'Đang xem bản đã lưu'} · ${formatVietnameseDateTime(fetchedAt)}`}</Feedback> : null}
    {!online && !fetchedAt && <Feedback>Chưa có dữ liệu trên thiết bị.</Feedback>}
    {loading && <ActivityIndicator accessibilityLabel="Đang tải" />}
    {state.issue && <Feedback error>{errors[state.issue]}</Feedback>}
    {state.catalogIssue && <Feedback error>{state.catalogIssue === 'validation' ? 'Kiểm tra tên hoặc thời gian danh mục.' : errors[state.catalogIssue]}</Feedback>}
    {uncertain && <Feedback error>Chưa xác nhận lần ghi. Kiểm tra lại trước khi gửi tiếp.</Feedback>}
    <View style={styles.choices}>
      <Action label="Tải lại" secondary disabled={!online || loading || writing} onPress={() => void feature.refresh()} />
      {uncertain && <Action label="Đối soát lần ghi" pending={writing} disabled={!online || loading} onPress={() => void feature.reconcile()} />}
    </View>
    {target ? verified && <>
      <Diagnosis data={state.diagnosis} issue={state.diagnosisIssue} />
      {result === null && <Feedback>Chưa có dữ liệu.</Feedback>}
      {form && <>
        {state.draftAt !== undefined && <Feedback>Nháp trên máy</Feedback>}
        <ClinicalForm form={form} catalog={catalog ?? []} locked={locked} showErrors={state.issue === 'validation'}
          edit={(next) => feature.edit(next)} Action={Action} />
        <Action label="Lưu kết quả" pending={writing && !uncertain} disabled={locked || !catalog}
          onPress={() => void feature.saveSession()} />
        {feature.source === 'mock' && result && <Action label="Xóa kết quả" disabled={locked} secondary
          onPress={() => Alert.alert('Xóa kết quả nghiệm pháp?', 'Tất cả dòng kết quả của lần ghi này sẽ bị xóa.', [
            { text: 'Hủy', style: 'cancel' },
            { text: 'Xóa', style: 'destructive', onPress: () => void feature.deleteSession() },
          ])} />}
      </>}
    </> : <Catalog feature={feature} items={catalog} locked={locked} Action={Action} />}
  </View>;
}

const styles = StyleSheet.create({
  screen: { gap: 12 },
  card: { padding: 12, borderColor: '#ccd9d8', borderWidth: 1, borderRadius: 10, gap: 8 },
  title: { fontSize: 22, fontWeight: '700', color: '#133330' },
  subtitle: { fontSize: 17, fontWeight: '700', color: '#133330' },
  label: { fontSize: 15, color: '#244341' },
  field: { gap: 5 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  input: { minHeight: 48, paddingHorizontal: 10, borderColor: '#8fa8a5', borderWidth: 1, borderRadius: 8, color: '#133330' },
  dropdown: { borderWidth: 1, borderColor: '#8fa8a5', borderRadius: 8, overflow: 'hidden', backgroundColor: '#fff' },
  dropdownTrigger: { minHeight: 48, padding: 10, flexDirection: 'row', alignItems: 'center', gap: 8 },
  dropdownOption: { minHeight: 48, padding: 10, flexDirection: 'row', alignItems: 'center', gap: 8,
    borderTopWidth: 1, borderColor: '#ccd9d8' },
  dropdownSelected: { backgroundColor: '#e4efee' },
  dropdownLabel: { flex: 1, fontSize: 15, color: '#133330' },
  invalid: { borderColor: '#9e2824', borderWidth: 2 },
});
