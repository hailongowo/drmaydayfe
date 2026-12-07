import { FocusedInput } from '../ui/FocusedInput';
import { formatVietnameseDateTime } from '../ui/vietnameseDate';
import { colors } from '../ui/theme';
import { useScreenPanel } from '../ui/screenNavigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { canAddVitalSigns, validationMessage } from './contracts';
import type { AddVitalSignInput, VitalSignEntry, VitalSignsIssue } from './contracts';
import type { VitalSignsFeature } from './state';

type ActionProps = { label: string; onPress: () => void; disabled?: boolean; pending?: boolean; secondary?: boolean };

const issueMessages: Record<VitalSignsIssue, string> = {
  validation: validationMessage,
  data: 'Không đọc được dữ liệu sinh hiệu từ dịch vụ.',
  offline: 'Cần kết nối mạng để ghi nhận lần đo mới.',
  unsent: 'Chưa gửi dữ liệu lên hệ thống. Bạn có thể thử lại.',
  'offline-after': 'Mất kết nối sau khi gửi. Hãy đối soát danh sách trước khi thêm lần mới.',
  expired: 'Phiên đăng nhập đã hết hạn.',
  forbidden: 'Bạn không có quyền truy cập hoặc ghi sinh hiệu cho phiên khám này.',
  missing: 'Không tìm thấy phiên khám tương ứng.',
  server: 'Dịch vụ tạm thời gián đoạn. Giữ dữ liệu đã nhập và thử lại.',
  uncertain: 'Chưa xác nhận kết quả lần gửi trước. Hãy đối soát danh sách trước khi thêm lần mới.',
  storage: 'Không thể cập nhật bộ nhớ đệm trên thiết bị.',
  timeout: 'Yêu cầu quá thời gian chờ. Hãy đối soát danh sách trước khi thêm lần mới.',
};

const emptyForm = (): Omit<AddVitalSignInput, 'examId'> => ({
  thoiDiemDo: '',
  machLanPhut: '',
  huyetApTamThu: '',
  huyetApTamTruong: '',
  nhipThoLanPhut: '',
  spo2PhanTram: '',
  coBatThuongCoQuan: undefined,
  batThuongCoQuanGhiRo: '',
});

function formatMeasure(value: number | undefined, unit: string): string {
  return value === undefined ? 'Chưa đo' : `${value} ${unit}`;
}

function formatBloodPressure(sys: number | undefined, dia: number | undefined): string {
  if (sys === undefined && dia === undefined) return 'Chưa đo';
  return `${sys ?? '—'}/${dia ?? '—'} mmHg`;
}

function formatTime(iso: string): string {
  const ts = Date.parse(iso);
  return Number.isFinite(ts) ? formatVietnameseDateTime(ts) : iso;
}

function Field({
  label, value, onChange, error, mode = 'text', disabled = false, multiline = false, placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  mode?: 'text' | 'numeric' | 'decimal';
  disabled?: boolean;
  multiline?: boolean;
  placeholder?: string;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <FocusedInput
        accessibilityLabel={label}
        style={[styles.input, multiline && styles.multiline, error && styles.invalid]}
        value={value}
        onChangeText={onChange}
        inputMode={mode}
        editable={!disabled}
        multiline={multiline}
        placeholder={placeholder}
        autoCorrect={false}
        autoComplete="off"
      />
      {error && <Text style={styles.fieldError}>{error}</Text>}
    </View>
  );
}

function VitalSignRow({ entry }: { entry: VitalSignEntry }) {
  return (
    <View style={styles.item}>
      <Text style={styles.itemTitle}>{`Đo lúc ${formatTime(entry.thoiDiemDo)} (#${entry.vitalSignId})`}</Text>
      <Text style={styles.label}>{`Mạch: ${formatMeasure(entry.machLanPhut, 'lần/phút')}`}</Text>
      <Text style={styles.label}>{`Huyết áp: ${formatBloodPressure(entry.huyetApTamThu, entry.huyetApTamTruong)}`}</Text>
      <Text style={styles.label}>{`Nhịp thở: ${formatMeasure(entry.nhipThoLanPhut, 'lần/phút')}`}</Text>
      <Text style={styles.label}>{`SpO₂: ${formatMeasure(entry.spo2PhanTram, '%')}`}</Text>
      <Text style={styles.label}>
        {entry.coBatThuongCoQuan === undefined
          ? 'Bất thường cơ quan khác: Chưa ghi nhận'
          : entry.coBatThuongCoQuan
            ? `Bất thường cơ quan khác: Có${entry.batThuongCoQuanGhiRo ? ` (${entry.batThuongCoQuanGhiRo})` : ''}`
            : 'Bất thường cơ quan khác: Không'}
      </Text>
    </View>
  );
}

export function VitalSignsScreen({
  feature, openEncounters, Action, Feedback,
}: {
  feature: VitalSignsFeature;
  openEncounters?: () => void;
  Action: ComponentType<ActionProps>;
  Feedback: ComponentType<{ children: ReactNode; error?: boolean }>;
}) {
  const state = useSyncExternalStore(feature.subscribe, feature.getSnapshot);
  useScreenPanel({ busy: Boolean(state.submitting) });
  const canWrite = canAddVitalSigns(state.role);

  const [examInput, setExamInput] = useState(state.examId);
  const [form, setForm] = useState<Omit<AddVitalSignInput, 'examId'>>(emptyForm);
  const examCode = examInput.trim();
  const sameExam = examCode === state.examId;
  const examError = state.fieldErrors?.examId;
  const readIssue = state.readIssue && (state.readIssue !== 'validation' || !examError) ? state.readIssue : undefined;
  const writeBlocked = !state.online || state.submitting || !sameExam || state.reading;

  useEffect(() => {
    setExamInput(state.examId);
  }, [state.examId]);

  const submit = async () => {
    const created = await feature.addVitalSign({
      examId: state.examId,
      ...form,
    });
    if (created) setForm(emptyForm());
  };

  return (
    <>
      <Text accessibilityRole="header" style={styles.title}>
        Dấu hiệu sinh tồn
      </Text>

      <View style={styles.row}>
        {openEncounters && <Action label="Chọn từ danh sách phiên khám" secondary onPress={openEncounters} />}
      </View>

      <View style={styles.card}>
        {state.examLabel && <Text style={styles.itemTitle}>{state.examLabel}</Text>}
        {state.fever && (
          <View style={styles.contextBox}>
            <Text style={styles.contextTitle}>Sốt và nhiệt độ trong phiên khám</Text>
            <Text style={styles.label}>
              {state.fever.sot
                ? `Sốt: Có · Nhiệt độ: ${state.fever.sotNhietDoC !== undefined ? `${state.fever.sotNhietDoC} °C` : 'Chưa đo'}`
                : 'Sốt: Không'}
            </Text>
          </View>
        )}
        <Field
          label="Mã phiên khám"
          mode="numeric"
          value={examInput}
          error={examCode ? examError : undefined}
          onChange={setExamInput}
          disabled={state.submitting}
        />
        {!state.examId && !examCode && <Feedback>Chọn phiên khám hoặc nhập mã để xem sinh hiệu.</Feedback>}
        {readIssue && <Feedback error>{issueMessages[readIssue]}</Feedback>}
        <Action
          label={sameExam && readIssue && state.online ? 'Thử lại' : 'Tải sinh hiệu'}
          onPress={() => void feature.loadExam(examCode, true)}
          disabled={!examCode || state.reading || state.submitting}
        />
      </View>

      {state.notice && <Feedback>{state.notice}</Feedback>}
      {!state.online && <Feedback>{state.list ? 'Đang xem bản đã lưu.' : 'Bạn đang ngoại tuyến.'}</Feedback>}
      {state.online && state.cached && state.list && <Feedback>Đang xem bản đã lưu.</Feedback>}
      {state.list && <Feedback>{`Tải lúc ${formatVietnameseDateTime(state.list.fetchedAt)}`}</Feedback>}
      {state.reading && <ActivityIndicator accessibilityLabel="Đang tải dấu hiệu sinh tồn" />}
      {!state.reading && !state.online && !state.list && !state.readIssue && (
        <Feedback>Chưa có dữ liệu trên thiết bị.</Feedback>
      )}
      {state.list && state.list.items.length === 0 && (
        <Feedback>Phiên khám này chưa ghi nhận lần đo sinh hiệu.</Feedback>
      )}

      {state.list && state.list.items.length > 0 && (
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.subtitle}>
            {`Lịch sử theo thời điểm (${state.list.items.length} lần đo)`}
          </Text>
          {state.list.items.map((entry) => (
            <VitalSignRow key={entry.vitalSignId} entry={entry} />
          ))}
        </View>
      )}

      {canWrite && Boolean(state.examId) && (
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.subtitle}>Thêm lần đo sinh hiệu</Text>
          {!sameExam && <Feedback>Tải sinh hiệu của phiên vừa nhập trước khi ghi lần đo.</Feedback>}
          {state.writeIssue && <Feedback error>{issueMessages[state.writeIssue]}</Feedback>}
          {state.fieldErrors?.form && <Feedback error>{state.fieldErrors.form}</Feedback>}

          {state.unconfirmedAdd ? (
            <Action
              label="Đối soát danh sách trước khi gửi lại"
              pending={state.submitting}
              disabled={writeBlocked}
              onPress={() => void feature.reconcileAdd()}
            />
          ) : (
            <>
              <Field
                label="Mạch (lần/phút)"
                mode="numeric"
                value={form.machLanPhut ?? ''}
                error={state.fieldErrors?.machLanPhut}
                disabled={writeBlocked}
                placeholder="VD: 76 (bỏ trống nếu chưa đo)"
                onChange={(machLanPhut) => {
                  feature.clearFormFeedback();
                  setForm((prev) => ({ ...prev, machLanPhut }));
                }}
              />
              <Field
                label="Huyết áp tâm thu (mmHg)"
                mode="numeric"
                value={form.huyetApTamThu ?? ''}
                error={state.fieldErrors?.huyetApTamThu}
                disabled={writeBlocked}
                placeholder="VD: 120"
                onChange={(huyetApTamThu) => {
                  feature.clearFormFeedback();
                  setForm((prev) => ({ ...prev, huyetApTamThu }));
                }}
              />
              <Field
                label="Huyết áp tâm trương (mmHg)"
                mode="numeric"
                value={form.huyetApTamTruong ?? ''}
                error={state.fieldErrors?.huyetApTamTruong}
                disabled={writeBlocked}
                placeholder="VD: 78 (< tâm thu)"
                onChange={(huyetApTamTruong) => {
                  feature.clearFormFeedback();
                  setForm((prev) => ({ ...prev, huyetApTamTruong }));
                }}
              />
              <Field
                label="Nhịp thở (lần/phút)"
                mode="numeric"
                value={form.nhipThoLanPhut ?? ''}
                error={state.fieldErrors?.nhipThoLanPhut}
                disabled={writeBlocked}
                placeholder="VD: 18"
                onChange={(nhipThoLanPhut) => {
                  feature.clearFormFeedback();
                  setForm((prev) => ({ ...prev, nhipThoLanPhut }));
                }}
              />
              <Field
                label="SpO₂ (%)"
                mode="decimal"
                value={form.spo2PhanTram ?? ''}
                error={state.fieldErrors?.spo2PhanTram}
                disabled={writeBlocked}
                placeholder="0–100 (VD: 98.5)"
                onChange={(spo2PhanTram) => {
                  feature.clearFormFeedback();
                  setForm((prev) => ({ ...prev, spo2PhanTram }));
                }}
              />
              <Field
                label="Thời điểm đo (giờ Việt Nam, bỏ trống dùng giờ hệ thống)"
                value={form.thoiDiemDo ?? ''}
                error={state.fieldErrors?.thoiDiemDo}
                disabled={writeBlocked}
                placeholder="VD: 27/11/2026 15:30"
                onChange={(thoiDiemDo) => {
                  feature.clearFormFeedback();
                  setForm((prev) => ({ ...prev, thoiDiemDo }));
                }}
              />
              {state.source === 'mock' && <>
              <Text style={styles.label}>Bất thường cơ quan, bộ phận khác</Text>
              <View style={styles.row}>
                <Action
                  label="Không"
                  secondary={form.coBatThuongCoQuan !== false}
                  disabled={writeBlocked}
                  onPress={() => {
                    feature.clearFormFeedback();
                    setForm((prev) => ({ ...prev, coBatThuongCoQuan: false, batThuongCoQuanGhiRo: '' }));
                  }}
                />
                <Action
                  label="Có (ghi rõ)"
                  secondary={form.coBatThuongCoQuan !== true}
                  disabled={writeBlocked}
                  onPress={() => {
                    feature.clearFormFeedback();
                    setForm((prev) => ({ ...prev, coBatThuongCoQuan: true }));
                  }}
                />
              </View>
              {form.coBatThuongCoQuan === true && (
                <Field
                  label="Ghi rõ bất thường cơ quan khác"
                  multiline
                  value={form.batThuongCoQuanGhiRo ?? ''}
                  error={state.fieldErrors?.batThuongCoQuanGhiRo}
                  disabled={writeBlocked}
                  placeholder="Nhập mô tả chi tiết..."
                  onChange={(batThuongCoQuanGhiRo) => {
                    feature.clearFormFeedback();
                    setForm((prev) => ({ ...prev, batThuongCoQuanGhiRo }));
                  }}
                />
              )}
              </>}
              <Action
                label="Lưu lần đo"
                pending={state.submitting}
                disabled={writeBlocked}
                onPress={() => void submit()}
              />
            </>
          )}
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 25, fontWeight: '700', color: colors.ink },
  subtitle: { fontSize: 18, fontWeight: '700', color: colors.ink },
  card: { padding: 14, gap: 10, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.divider },
  item: { padding: 10, gap: 4, borderRadius: 10, backgroundColor: colors.item, borderWidth: 1, borderColor: colors.divider },
  itemTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  contextBox: { padding: 10, gap: 4, borderRadius: 8, backgroundColor: '#EEF6F2', borderWidth: 1, borderColor: '#C4DDD2' },
  contextTitle: { fontSize: 13, fontWeight: '700', color: colors.accent },
  field: { gap: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  label: { color: colors.muted, fontSize: 14 },
  input: { borderColor: colors.border, borderWidth: 1, borderRadius: 8, padding: 9, minHeight: 48, color: colors.ink },
  multiline: { minHeight: 72, textAlignVertical: 'top' },
  invalid: { borderColor: colors.error },
  fieldError: { color: colors.error, fontSize: 13 },
});
