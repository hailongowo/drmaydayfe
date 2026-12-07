import { FocusedInput } from '../ui/FocusedInput';
import { formatVietnameseDateTime } from '../ui/vietnameseDate';
import { colors } from '../ui/theme';
import { useScreenPanel } from '../ui/screenNavigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { ComponentType, ReactNode } from 'react';
import {
  ActivityIndicator, Pressable, StyleSheet, Text, View,
} from 'react-native';
import {
  acuteInputFromRecord, chronicInputFromRecord, csuSubtypeLabels, csuSubtypeValues,
  diseaseCourseLabels, diseaseCourseValues, emptyAcuteInput, emptyChronicInput,
  formatDiagnosisSummary, hasCinduDiagnosis, hasCsuDiagnosis, primaryDiagnosisLabels,
  primaryDiagnosisValues, sanitizeChronicInput, toWireDiagnosis, validationMessage,
} from './contracts';
import type {
  AcuteDiagnosis, AcuteDiagnosisInput, ChronicDiagnosis, ChronicDiagnosisInput,
  DiagnosesIssue,
} from './contracts';
import type { DiagnosesFeature } from './state';

type ActionProps = {
  label: string;
  onPress: () => void;
  pending?: boolean;
  disabled?: boolean;
  secondary?: boolean;
};

const issueMessages: Record<DiagnosesIssue, string> = {
  validation: validationMessage,
  data: 'Không thể đọc dữ liệu chẩn đoán từ máy chủ.',
  offline: 'Cần kết nối mạng để tải hoặc lưu chẩn đoán.',
  unsent: 'Mất kết nối trước khi gửi yêu cầu. Dữ liệu vẫn được giữ trên form.',
  'offline-after': 'Mất phản hồi sau khi gửi. Kết nối lại để đối soát từ máy chủ trước khi thử lại.',
  expired: 'Phiên đăng nhập đã hết hạn.',
  forbidden: 'Bạn không có quyền thực hiện thao tác chẩn đoán này.',
  missing: 'Không tìm thấy hồ sơ bệnh án hoặc tài nguyên tương ứng.',
  'type-mismatch': 'Hồ sơ không khớp loại chẩn đoán (4008). Đã giữ nguyên kết luận hiện hành và tải lại loại hồ sơ.',
  unsupported: 'Hỗ trợ quyết định (CDSS) chưa được máy chủ hỗ trợ trên môi trường thật.',
  server: 'Không thể kết nối máy chủ. Vui lòng thử lại.',
  uncertain: 'Không xác nhận được kết quả lưu.',
  storage: 'Không thể lưu bộ nhớ đệm trên thiết bị.',
  timeout: 'Yêu cầu quá thời gian chờ. Vui lòng thử lại.',
};

function ToggleRow({
  label, value, onToggle, disabled,
}: {
  label: string;
  value: boolean;
  onToggle: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={onToggle}
      style={[styles.toggle, value && styles.toggleActive, disabled && styles.dim]}
    >
      <Text style={[styles.toggleText, value && styles.toggleTextActive]}>
        {`${value ? '☑' : '☐'} ${label}`}
      </Text>
    </Pressable>
  );
}

function ChoiceRow<T extends string>({
  title, options, labels, value, onSelect, disabled, error,
}: {
  title: string;
  options: readonly T[];
  labels: Record<T, string>;
  value: string;
  onSelect: (next: T) => void;
  disabled?: boolean;
  error?: string;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{title}</Text>
      <View style={styles.chips}>
        {options.map((opt) => {
          const selected = value === opt;
          return (
            <Pressable
              key={opt}
              accessibilityRole="radio"
              accessibilityState={{ selected, disabled }}
              disabled={disabled}
              onPress={() => onSelect(opt)}
              style={[styles.chip, selected && styles.chipActive, disabled && styles.dim]}
            >
              <Text style={[styles.chipText, selected && styles.chipTextActive]}>{labels[opt]}</Text>
            </Pressable>
          );
        })}
      </View>
      {error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

function Field({
  label, value, onChange, placeholder, keyboardType, disabled, error,
}: {
  label: string;
  value: string;
  onChange: (text: string) => void;
  placeholder?: string;
  keyboardType?: 'default' | 'number-pad';
  disabled?: boolean;
  error?: string;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <FocusedInput
        accessibilityLabel={label}
        editable={!disabled}
        keyboardType={keyboardType ?? 'default'}
        placeholder={placeholder}
        placeholderTextColor="#6B857E"
        value={value}
        onChangeText={onChange}
        style={[styles.input, error && styles.invalid, disabled && styles.dim]}
      />
      {error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

export function DiagnosesScreen({
  feature, openRecords, openEncounters, Action, Feedback,
}: {
  feature: DiagnosesFeature;
  openRecords?: () => void;
  openEncounters?: () => void;
  Action: ComponentType<ActionProps>;
  Feedback: ComponentType<{ children: ReactNode; error?: boolean }>;
}) {
  const state = useSyncExternalStore(feature.subscribe, feature.getSnapshot);
  useScreenPanel({ busy: Boolean(state.submitting) });
  const [recordInput, setRecordInput] = useState(state.recordId);
  const [examInput, setExamInput] = useState(state.examId ?? '82');
  const [acuteForm, setAcuteForm] = useState<AcuteDiagnosisInput>(() => emptyAcuteInput(state.recordId));
  const [chronicForm, setChronicForm] = useState<ChronicDiagnosisInput>(() => emptyChronicInput(state.recordId));

  useEffect(() => {
    setRecordInput(state.recordId);
  }, [state.recordId]);

  useEffect(() => {
    if (state.examId) setExamInput(state.examId);
  }, [state.examId]);

  useEffect(() => {
    if (state.draft && state.draft.recordId === state.recordId) {
      if (state.draft.loaiBenhAn === 'CAP') setAcuteForm(state.draft.input);
      else setChronicForm(state.draft.input);
      return;
    }
    const confirmed = state.confirmed?.data;
    if (confirmed && confirmed.recordId === state.recordId) {
      if (confirmed.loaiBenhAn === 'CAP') setAcuteForm(acuteInputFromRecord(confirmed as AcuteDiagnosis));
      else setChronicForm(chronicInputFromRecord(confirmed as ChronicDiagnosis));
      return;
    }
    if (state.loaiBenhAn === 'CAP') setAcuteForm(emptyAcuteInput(state.recordId));
    if (state.loaiBenhAn === 'MAN') setChronicForm(emptyChronicInput(state.recordId));
  }, [state.recordId, state.loaiBenhAn, state.confirmed, state.draft]);

  const busy = state.submitting;
  const writeDisabled = busy || !state.online || Boolean(state.unconfirmedWrite);
  const confirmedSummary = state.confirmed?.data
    ? formatDiagnosisSummary(toWireDiagnosis(state.confirmed.data), state.confirmed.loaiBenhAn)
    : [];
  const showCsu = hasCsuDiagnosis(chronicForm.chanDoanChinh);
  const showCindu = hasCinduDiagnosis(chronicForm.chanDoanChinh);

  return (
    <>
      <Text accessibilityRole="header" style={styles.title}>
        {state.source === 'mock' ? 'Chẩn đoán' : 'Chẩn đoán chuyên môn'}
      </Text>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>1. Chọn hồ sơ bệnh án</Text>
        {state.recordLabel && <Text style={styles.meta}>{state.recordLabel}</Text>}
        <Field
          label="Mã hồ sơ"
          value={recordInput}
          onChange={setRecordInput}
          keyboardType="number-pad"
          placeholder="Ví dụ: 61"
          disabled={busy}
          error={state.fieldErrors?.recordId}
        />
        <View style={styles.row}>
          <Action label="Tải hồ sơ" secondary disabled={busy}
            onPress={() => void feature.selectRecord(recordInput)} />
          <Action label="Làm mới" secondary disabled={busy || !state.online}
            onPress={() => void feature.refresh(true)} />
        </View>
        {state.source === 'mock' && (
          <View style={styles.chips}>
            <Pressable style={styles.chip} onPress={() => void feature.selectRecord('61')}>
              <Text style={styles.chipText}>HS #61 (Mạn)</Text>
            </Pressable>
            <Pressable style={styles.chip} onPress={() => void feature.selectRecord('62')}>
              <Text style={styles.chipText}>HS #62 (Cấp)</Text>
            </Pressable>
            <Pressable style={styles.chip} onPress={() => void feature.selectRecord('63')}>
              <Text style={styles.chipText}>HS #63 (Trống)</Text>
            </Pressable>
          </View>
        )}

        {!state.online && (
          <Feedback>
            {state.confirmed
              ? 'Đang ngoại tuyến — hiển thị kết luận đã lưu trên thiết bị.'
              : 'Đang ngoại tuyến — chưa có dữ liệu chẩn đoán trên thiết bị.'}
          </Feedback>
        )}
        {state.reading && <ActivityIndicator accessibilityLabel="Đang tải chẩn đoán" color={colors.accent} />}
        {state.readIssue && <Feedback error>{issueMessages[state.readIssue]}</Feedback>}
        {state.readIssue && state.online && (
          <Action label="Thử lại" secondary onPress={() => void feature.refresh(true)} />
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>2. Kết luận đã xác nhận (A0)</Text>
        {state.confirmed && (
          <Text style={styles.meta}>
            {`${state.cached ? 'Đang xem bản đã lưu · ' : ''}Tải lúc ${formatVietnameseDateTime(state.confirmed.fetchedAt)}`}
          </Text>
        )}
        {state.draft && (
          <View style={styles.draftBadge}>
            <Text style={styles.draftBadgeText}>
              {`Nháp trên máy (chưa gửi) · lưu lúc ${formatVietnameseDateTime(state.draft.savedAt)}`}
            </Text>
          </View>
        )}
        {state.emptyConfirmed && !state.reading && (
          <Feedback>Chưa có dữ liệu chẩn đoán cho hồ sơ này.</Feedback>
        )}
        {confirmedSummary.length > 0 && (
          <View style={styles.summaryBox}>
            {confirmedSummary.map((line) => (
              <Text key={line} style={styles.summaryLine}>{`• ${line}`}</Text>
            ))}
          </View>
        )}
      </View>

      {state.source === 'mock' && <View style={styles.card}>
        <Text style={styles.sectionTitle}>3. Gợi ý hỗ trợ quyết định (CDSS)</Text>
        <Field
          label="Mã phiên khám"
          value={examInput}
          onChange={setExamInput}
          keyboardType="number-pad"
          placeholder="Ví dụ: 82"
          disabled={state.cdssReading}
        />
        <Action
          label="Tải thông tin phiên"
          secondary
          pending={state.cdssReading}
          disabled={!state.online || state.cdssReading}
          onPress={() => void feature.loadDecisionSupport(examInput)}
        />
        {state.cdssIssue && <Feedback error>{issueMessages[state.cdssIssue]}</Feedback>}
        {state.decisionSupport && (
          <View style={styles.summaryBox}>
            <Text style={styles.meta}>Phân nhóm đã ghi nhận</Text>
            <Text style={styles.summaryLine}>{`Phiên #${state.decisionSupport.examId} · Trạng thái: ${state.decisionSupport.status}`}</Text>
            <Text style={styles.summaryLine}>{`Phân nhóm CSU: ${state.decisionSupport.phanNhomCsu}`}</Text>
          </View>
        )}
      </View>}

      {state.loaiBenhAn === 'MAN' && (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>4. Chẩn đoán mạn tính (§6 · MAN)</Text>
          <ChoiceRow
            title="6.1. Chẩn đoán chính (chọn một)"
            options={primaryDiagnosisValues}
            labels={primaryDiagnosisLabels}
            value={chronicForm.chanDoanChinh}
            disabled={busy}
            error={state.fieldErrors?.chanDoanChinh}
            onSelect={(chanDoanChinh) =>
              setChronicForm((prev) => sanitizeChronicInput({ ...prev, chanDoanChinh }))
            }
          />

          {showCsu && (
            <ChoiceRow
              title="6.2. Phân nhóm CSU"
              options={csuSubtypeValues}
              labels={csuSubtypeLabels}
              value={chronicForm.phanNhomCsu}
              disabled={busy}
              error={state.fieldErrors?.phanNhomCsu}
              onSelect={(phanNhomCsu) => setChronicForm((prev) => ({ ...prev, phanNhomCsu }))}
            />
          )}

          {showCindu && (
            <View style={styles.field}>
              <Text style={styles.label}>6.3. Phân nhóm CIndU — nhóm chính</Text>
              <ToggleRow label="Chứng da vẽ nổi" value={chronicForm.chungDaVeNoi} disabled={busy}
                onToggle={() => setChronicForm((p) => ({ ...p, chungDaVeNoi: !p.chungDaVeNoi }))} />
              <ToggleRow label="Mày đay cholinergic" value={chronicForm.mayDayCholinergic} disabled={busy}
                onToggle={() => setChronicForm((p) => ({ ...p, mayDayCholinergic: !p.mayDayCholinergic }))} />
              <ToggleRow label="Mày đay do lạnh" value={chronicForm.mayDayDoLanh} disabled={busy}
                onToggle={() => setChronicForm((p) => ({ ...p, mayDayDoLanh: !p.mayDayDoLanh }))} />
              <ToggleRow label="Mày đay do nóng" value={chronicForm.mayDayDoNong} disabled={busy}
                onToggle={() => setChronicForm((p) => ({ ...p, mayDayDoNong: !p.mayDayDoNong }))} />

              <Text style={styles.label}>— Nhóm khác</Text>
              <ToggleRow label="Mày đay adrenergic" value={chronicForm.mayDayAdrenergic} disabled={busy}
                onToggle={() => setChronicForm((p) => ({ ...p, mayDayAdrenergic: !p.mayDayAdrenergic }))} />
              <ToggleRow label="Mày đay do ánh sáng" value={chronicForm.mayDayDoAnhSang} disabled={busy}
                onToggle={() => setChronicForm((p) => ({ ...p, mayDayDoAnhSang: !p.mayDayDoAnhSang }))} />
              <ToggleRow label="Mày đay do nước" value={chronicForm.mayDayDoNuoc} disabled={busy}
                onToggle={() => setChronicForm((p) => ({ ...p, mayDayDoNuoc: !p.mayDayDoNuoc }))} />
              <ToggleRow label="Mày đay cảm ứng khác (ghi rõ, gồm mày đay do nóng)"
                value={chronicForm.mayDayCamUngKhac} disabled={busy}
                onToggle={() => setChronicForm((p) => ({
                  ...p,
                  mayDayCamUngKhac: !p.mayDayCamUngKhac,
                  mayDayCamUngKhacGhiRo: !p.mayDayCamUngKhac ? p.mayDayCamUngKhacGhiRo : '',
                }))} />

              {chronicForm.mayDayCamUngKhac && (
                <Field
                  label="Mô tả mày đay cảm ứng khác (bắt buộc)"
                  value={chronicForm.mayDayCamUngKhacGhiRo}
                  placeholder="Ví dụ: Mày đay do nóng"
                  disabled={busy}
                  error={state.fieldErrors?.mayDayCamUngKhacGhiRo}
                  onChange={(mayDayCamUngKhacGhiRo) =>
                    setChronicForm((p) => ({ ...p, mayDayCamUngKhacGhiRo }))
                  }
                />
              )}
            </View>
          )}

          <ChoiceRow
            title="Biểu hiện quá trình bệnh"
            options={diseaseCourseValues}
            labels={diseaseCourseLabels}
            value={chronicForm.bieuHienQuaTrinhBenh}
            disabled={busy}
            error={state.fieldErrors?.bieuHienQuaTrinhBenh}
            onSelect={(bieuHienQuaTrinhBenh) =>
              setChronicForm((prev) => ({ ...prev, bieuHienQuaTrinhBenh }))
            }
          />

          {state.writeIssue && <Feedback error>{issueMessages[state.writeIssue]}</Feedback>}
          {state.notice && <Feedback>{state.notice}</Feedback>}

          <View style={styles.row}>
            <Action
              label="Lưu nháp"
              secondary
              disabled={busy}
              onPress={() => void feature.saveDraft({
                loaiBenhAn: 'MAN',
                recordId: state.recordId,
                input: { ...chronicForm, recordId: state.recordId },
              })}
            />
            {state.draft && (
              <Action label="Hủy nháp" secondary disabled={busy} onPress={() => void feature.discardDraft()} />
            )}
          </View>
          <Action
            label="Lưu chẩn đoán mạn"
            pending={busy}
            disabled={writeDisabled}
            onPress={() => void feature.submitChronic({ ...chronicForm, recordId: state.recordId })}
          />
        </View>
      )}

      {state.loaiBenhAn === 'CAP' && (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>4. Chẩn đoán cấp tính (§6 · CAP)</Text>
          <ToggleRow label="Nhập viện" value={acuteForm.nhapVien} disabled={busy}
            onToggle={() => setAcuteForm((p) => ({ ...p, nhapVien: !p.nhapVien }))} />
          <ToggleRow label="Chẩn đoán sốc phản vệ" value={acuteForm.cdSocPhanVe} disabled={busy}
            onToggle={() => setAcuteForm((p) => ({ ...p, cdSocPhanVe: !p.cdSocPhanVe }))} />
          <ToggleRow label="Chẩn đoán phản vệ" value={acuteForm.cdPhanVe} disabled={busy}
            onToggle={() => setAcuteForm((p) => ({ ...p, cdPhanVe: !p.cdPhanVe }))} />
          <ToggleRow label="Mày đay cấp nặng" value={acuteForm.cdMayDayCapNang} disabled={busy}
            onToggle={() => setAcuteForm((p) => ({ ...p, cdMayDayCapNang: !p.cdMayDayCapNang }))} />
          <ToggleRow label="Mày đay cấp thông thường" value={acuteForm.cdMayDayCapThongThuong} disabled={busy}
            onToggle={() => setAcuteForm((p) => ({ ...p, cdMayDayCapThongThuong: !p.cdMayDayCapThongThuong }))} />

          <Field
            label="Bệnh phụ"
            value={acuteForm.benhPhu}
            placeholder="Nhập bệnh đồng mắc / bệnh phụ"
            disabled={busy}
            onChange={(benhPhu) => setAcuteForm((p) => ({ ...p, benhPhu }))}
          />
          <Field
            label="Tuổi lần đầu bị bệnh"
            value={acuteForm.tuoiLanDauBiBenh}
            keyboardType="number-pad"
            placeholder="Số nguyên >= 0"
            disabled={busy}
            error={state.fieldErrors?.tuoiLanDauBiBenh}
            onChange={(tuoiLanDauBiBenh) => setAcuteForm((p) => ({ ...p, tuoiLanDauBiBenh }))}
          />
          <Field
            label="Số lần mày đay cấp trước"
            value={acuteForm.soLanMayDayCapTruoc}
            keyboardType="number-pad"
            placeholder="Số nguyên >= 0"
            disabled={busy}
            error={state.fieldErrors?.soLanMayDayCapTruoc}
            onChange={(soLanMayDayCapTruoc) => setAcuteForm((p) => ({ ...p, soLanMayDayCapTruoc }))}
          />
          <Field
            label="Thời gian tiếp xúc đến khởi phát (ISO-8601)"
            value={acuteForm.thoiGianTiepXucDenKhoiPhat}
            placeholder="Ví dụ: PT30M"
            disabled={busy}
            error={state.fieldErrors?.thoiGianTiepXucDenKhoiPhat}
            onChange={(thoiGianTiepXucDenKhoiPhat) =>
              setAcuteForm((p) => ({ ...p, thoiGianTiepXucDenKhoiPhat }))
            }
          />
          <Field
            label="Thời gian kéo dài trung bình (ISO-8601)"
            value={acuteForm.thoiGianKeoDaiTb}
            placeholder="Ví dụ: PT2H"
            disabled={busy}
            error={state.fieldErrors?.thoiGianKeoDaiTb}
            onChange={(thoiGianKeoDaiTb) => setAcuteForm((p) => ({ ...p, thoiGianKeoDaiTb }))}
          />
          <Field
            label="Đợt gần nhất cách (ISO-8601)"
            value={acuteForm.dotGanNhatCach}
            placeholder="Ví dụ: P30D"
            disabled={busy}
            error={state.fieldErrors?.dotGanNhatCach}
            onChange={(dotGanNhatCach) => setAcuteForm((p) => ({ ...p, dotGanNhatCach }))}
          />

          {state.writeIssue && <Feedback error>{issueMessages[state.writeIssue]}</Feedback>}
          {state.notice && <Feedback>{state.notice}</Feedback>}

          <View style={styles.row}>
            <Action
              label="Lưu nháp"
              secondary
              disabled={busy}
              onPress={() => void feature.saveDraft({
                loaiBenhAn: 'CAP',
                recordId: state.recordId,
                input: { ...acuteForm, recordId: state.recordId },
              })}
            />
            {state.draft && (
              <Action label="Hủy nháp" secondary disabled={busy} onPress={() => void feature.discardDraft()} />
            )}
          </View>
          <Action
            label="Lưu chẩn đoán cấp"
            pending={busy}
            disabled={writeDisabled}
            onPress={() => void feature.submitAcute({ ...acuteForm, recordId: state.recordId })}
          />
        </View>
      )}

      <View style={styles.row}>
        {openRecords && <Action label="Quay lại hồ sơ (A0)" secondary onPress={openRecords} />}
        {openEncounters && <Action label="Phiên khám" secondary onPress={openEncounters} />}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.ink, fontSize: 30, fontWeight: '800' },
  sectionTitle: { color: colors.ink, fontSize: 18, fontWeight: '700' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 18,
    gap: 12,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  field: { gap: 6 },
  label: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  meta: { color: colors.muted, fontSize: 13 },
  input: {
    color: colors.ink,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 10,
    minHeight: 48,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  invalid: { borderColor: colors.error },
  error: { color: colors.error, fontSize: 14 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.item,
  },
  chipActive: { backgroundColor: colors.accent, borderColor: colors.accent },
  chipText: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  chipTextActive: { color: colors.surface },
  toggle: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: '#F8FBF9',
  },
  toggleActive: { borderColor: colors.accent, backgroundColor: '#E4F3EC' },
  toggleText: { color: colors.ink, fontSize: 15 },
  toggleTextActive: { color: colors.accent, fontWeight: '700' },
  summaryBox: {
    backgroundColor: '#F2F8F5',
    borderRadius: 12,
    padding: 12,
    gap: 4,
    borderWidth: 1,
    borderColor: '#CBE0D6',
  },
  summaryLine: { color: colors.ink, fontSize: 14 },
  draftBadge: {
    backgroundColor: '#FFF4E0',
    borderRadius: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#E6C27A',
  },
  draftBadgeText: { color: '#7A4F01', fontSize: 13, fontWeight: '600' },
  dim: { opacity: 0.6 },
});
