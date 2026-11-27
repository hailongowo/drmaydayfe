import { colors } from '../ui/theme';
import { useScreenPanel } from '../ui/screenNavigation';
import { useState, useSyncExternalStore } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  canCreateLabRequests, canWriteLabResults, formatLabValue, labFields, triStateLabels,
  triStateLabValues, validationErrorMessage,
} from './contracts';
import type { LabIssue, LabRequestItemInput, TriStateLabValue } from './contracts';
import type { LabsFeature } from './state';

type ActionProps = { label: string; onPress: () => void; disabled?: boolean; pending?: boolean; secondary?: boolean };

const issueMessages: Record<LabIssue, string> = {
  validation: validationErrorMessage,
  'subtype-mismatch': 'Trường kết quả không khớp loại phiên CAP/MAN (8103).',
  'asst-invalid': 'Đường kính ASST chỉ được nhập khi test huyết thanh dương tính (8105).',
  'not-found-result': 'Chưa có dữ liệu.',
  missing: 'Không tìm thấy hồ sơ hoặc phiên khám.',
  forbidden: 'Bạn không có quyền thực hiện thao tác này.',
  expired: 'Phiên đăng nhập đã hết hạn.',
  offline: 'Cần kết nối mạng để thực hiện thao tác này.',
  unsent: 'Chưa gửi dữ liệu lên hệ thống. Bạn có thể thử lại.',
  'offline-after': 'Mất kết nối sau khi gửi. Hãy đối soát trước khi gửi lại.',
  uncertain: 'Chưa xác nhận kết quả trên máy chủ.',
  timeout: 'Yêu cầu quá thời gian chờ. Hãy đối soát trước khi gửi lại.',
  server: 'Dịch vụ tạm thời gián đoạn.',
  data: 'Không đọc được dữ liệu cận lâm sàng từ dịch vụ.',
  unsupported: 'Chỉ định nhiều hạng mục chỉ khả dụng ở chế độ QA mock.',
  storage: 'Không thể cập nhật bộ nhớ đệm trên thiết bị.',
  scope: 'Phiên làm việc đã thay đổi.',
};

function Field({
  label, value, onChange, error, mode = 'text', disabled = false, multiline = false,
}: {
  label: string; value: string; onChange: (value: string) => void; error?: string;
  mode?: 'text' | 'numeric'; disabled?: boolean; multiline?: boolean;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        style={[styles.input, multiline && styles.multiline, error && styles.invalid]}
        value={value}
        onChangeText={onChange}
        inputMode={mode}
        editable={!disabled}
        multiline={multiline}
        autoCorrect={false}
        autoComplete="off"
      />
      {error && <Text style={styles.fieldError}>{error}</Text>}
    </View>
  );
}

function TriStatePicker({
  label, value, onSelect, disabled, error, Action,
}: {
  label: string;
  value: TriStateLabValue | '';
  onSelect: (next: TriStateLabValue | '') => void;
  disabled: boolean;
  error?: string;
  Action: ComponentType<ActionProps>;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>
        {triStateLabValues.map((option) => (
          <Action
            key={option}
            label={triStateLabels[option]}
            secondary={value !== option}
            disabled={disabled}
            onPress={() => onSelect(value === option ? '' : option)}
          />
        ))}
      </View>
      {error && <Text style={styles.fieldError}>{error}</Text>}
    </View>
  );
}

export function LabsScreen({
  feature, Action, Feedback,
}: {
  feature: LabsFeature;
  Action: ComponentType<ActionProps>;
  Feedback: ComponentType<{ children: ReactNode; error?: boolean }>;
}) {
  const state = useSyncExternalStore(feature.subscribe, feature.getSnapshot);
  const [orderNote, setOrderNote] = useState('');
  const [orderItems, setOrderItems] = useState<LabRequestItemInput[]>([{ testName: '', description: '' }]);

  const subtype = state.proof?.subtype ?? state.result?.loai ?? state.target?.subtype;
  const recordId = state.proof?.recordId ?? state.result?.recordId ?? state.target?.recordId;
  const examId = state.proof?.examId ?? state.target?.examId;
  const canWrite = canWriteLabResults(state.role);
  const canOrder = canCreateLabRequests(state.role, state.source);
  const busy = Boolean(state.busyAction);
  useScreenPanel({ busy });
  const writeBlocked = !state.online || busy;

  const hisSpecs = labFields.filter(
    (spec) => (spec.hisReadOnly || spec.computedReadOnly) &&
      (spec.group === 'common' || (subtype && spec.group === subtype)),
  );
  const editableReadOnlySpecs = labFields.filter(
    (spec) => !spec.hisReadOnly && !spec.computedReadOnly &&
      (spec.group === 'common' || (subtype && spec.group === subtype)),
  );

  const submitOrder = async () => {
    if (!recordId) return;
    const ok = await feature.createOrder({
      medicalRecordId: recordId,
      note: orderNote,
      items: orderItems,
    });
    if (ok) {
      setOrderNote('');
      setOrderItems([{ testName: '', description: '' }]);
    }
  };

  return (
    <>
      <Text accessibilityRole="header" style={styles.title}>
        {state.source === 'mock' ? 'Cận lâm sàng · QA' : 'Cận lâm sàng'}
      </Text>

      <View style={styles.row}>
        {state.online && examId && (
          <Action label="Làm mới" secondary disabled={busy || state.loading}
            onPress={() => void feature.refresh(true)} />
        )}
      </View>

      {examId && (
        <View style={styles.card}>
          <Text style={styles.itemTitle}>
            {`Phiên #${examId}${recordId ? ` · Hồ sơ #${recordId}` : ''}${subtype ? ` · ${subtype}` : ''}`}
          </Text>
          {!state.online && (
            <Feedback>{state.result !== undefined ? 'Đang xem bản đã lưu.' : 'Bạn đang ngoại tuyến.'}</Feedback>
          )}
          {state.online && state.cached && state.result !== undefined && <Feedback>Đang xem bản đã lưu.</Feedback>}
          {state.fetchedAt && (
            <Feedback>{`Tải lúc ${new Date(state.fetchedAt).toLocaleString('vi-VN')}`}</Feedback>
          )}
          {state.loading && <ActivityIndicator accessibilityLabel="Đang tải kết quả cận lâm sàng" />}
          {state.issue && <Feedback error>{issueMessages[state.issue]}</Feedback>}
          {state.online && state.issue && state.issue !== 'forbidden' && state.issue !== 'missing' && (
            <Action label="Thử lại" secondary onPress={() => void feature.refresh(true)} />
          )}
          {!state.loading && !state.online && state.result === undefined && !state.issue && (
            <Feedback>Chưa có dữ liệu trên thiết bị.</Feedback>
          )}
        </View>
      )}

      {state.notice && <Feedback>{state.notice}</Feedback>}
      {state.writeIssue && <Feedback error>{issueMessages[state.writeIssue]}</Feedback>}

      {state.proof && (
        <>
          {/* Section 1: Multi-item lab order (QA mock only) */}
          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.subtitle}>Chỉ định xét nghiệm</Text>
            {state.source === 'remote' ? (
              <Feedback>Chỉ định nhiều hạng mục chỉ khả dụng ở chế độ QA mock (API POST /api/v1/lab-requests chưa có trên backend).</Feedback>
            ) : (
              <>
                {state.requests.length === 0 ? (
                  <Feedback>Chưa có chỉ định xét nghiệm nào cho hồ sơ này.</Feedback>
                ) : (
                  state.requests.map((order) => (
                    <View key={order.id} style={styles.item}>
                      <Text style={styles.itemTitle}>{`Chỉ định #${order.id} · ${order.status}`}</Text>
                      {order.note ? <Text style={styles.label}>{`Ghi chú: ${order.note}`}</Text> : null}
                      {order.items.map((item) => (
                        <Text key={item.id} style={styles.label}>
                          {`• ${item.testName}${item.description ? ` — ${item.description}` : ''}`}
                        </Text>
                      ))}
                    </View>
                  ))
                )}

                {canOrder && recordId && (
                  <View style={styles.item}>
                    <Text style={styles.itemTitle}>Tạo chỉ định nhiều hạng mục · QA</Text>
                    <Field label="Ghi chú chỉ định (tùy chọn)" value={orderNote} disabled={writeBlocked}
                      onChange={setOrderNote} />
                    {orderItems.map((item, idx) => (
                      <View key={idx} style={styles.subCard}>
                        <Field
                          label={`Tên xét nghiệm #${idx + 1} (bắt buộc)`}
                          value={item.testName}
                          disabled={writeBlocked}
                          onChange={(testName) => setOrderItems((prev) => prev.map((it, i) => i === idx ? { ...it, testName } : it))}
                        />
                        <Field
                          label={`Mô tả #${idx + 1} (tùy chọn)`}
                          value={item.description ?? ''}
                          disabled={writeBlocked}
                          onChange={(description) => setOrderItems((prev) => prev.map((it, i) => i === idx ? { ...it, description } : it))}
                        />
                        {orderItems.length > 1 && (
                          <Action label="Xóa hạng mục" secondary disabled={writeBlocked}
                            onPress={() => setOrderItems((prev) => prev.filter((_, i) => i !== idx))} />
                        )}
                      </View>
                    ))}
                    <View style={styles.row}>
                      <Action label="+ Thêm hạng mục" secondary disabled={writeBlocked}
                        onPress={() => setOrderItems((prev) => [...prev, { testName: '', description: '' }])} />
                      {state.pendingOrder ? (
                        <Action label="Đối soát chỉ định" pending={state.busyAction === 'order'} disabled={writeBlocked}
                          onPress={() => void feature.reconcileOrder()} />
                      ) : (
                        <Action label="Gửi chỉ định · QA" pending={state.busyAction === 'order'} disabled={writeBlocked}
                          onPress={() => void submitOrder()} />
                      )}
                    </View>
                  </View>
                )}
              </>
            )}
          </View>

          {/* Section 2: HIS & Computed Read-only results */}
          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.subtitle}>Kết quả HIS & giá trị tính sẵn (chỉ đọc)</Text>
            {state.result === null && <Feedback>Chưa có dữ liệu.</Feedback>}
            {state.result && state.result.thoiDiemThucHien && (
              <Text style={styles.label}>
                {`Thời điểm thực hiện: ${new Date(state.result.thoiDiemThucHien).toLocaleString('vi-VN')}`}
              </Text>
            )}
            {hisSpecs.map((spec) => (
              <View key={spec.key} style={styles.readonlyRow}>
                <Text style={styles.label}>
                  {`${spec.label}${spec.unit ? ` (${spec.unit})` : ''} · ${spec.computedReadOnly ? 'Tính sẵn' : 'HIS'}`}
                </Text>
                <Text style={styles.valueText}>{formatLabValue(spec, state.result)}</Text>
              </View>
            ))}
          </View>

          {/* Section 3: Doctor-editable (or Patient read-only) lab results */}
          <View style={styles.card}>
            <Text accessibilityRole="header" style={styles.subtitle}>
              {canWrite ? 'Nhập / cập nhật kết quả cận lâm sàng' : 'Kết quả bác sĩ xác nhận (chỉ đọc)'}
            </Text>

            {!canWrite ? (
              state.result === null ? (
                <Feedback>Chưa có dữ liệu.</Feedback>
              ) : (
                editableReadOnlySpecs.map((spec) => (
                  <View key={spec.key} style={styles.readonlyRow}>
                    <Text style={styles.label}>
                      {`${spec.label}${spec.unit ? ` (${spec.unit})` : ''}`}
                    </Text>
                    <Text style={styles.valueText}>{formatLabValue(spec, state.result)}</Text>
                  </View>
                ))
              )
            ) : !recordId || !subtype ? (
              <Feedback>Mở phiên khám từ Lịch sử phiên (F07) để xác định mã hồ sơ và loại CAP/MAN trước khi lưu kết quả.</Feedback>
            ) : (
              <>
                {subtype === 'MAN' && (
                  <>
                    <TriStatePicker
                      label="Test huyết thanh tự thân (ASST)"
                      value={state.draft.testHuyetThanhTuThan}
                      disabled={writeBlocked}
                      error={state.fieldErrors.testHuyetThanhTuThan}
                      onSelect={(testHuyetThanhTuThan) => feature.updateDraft({ testHuyetThanhTuThan })}
                      Action={Action}
                    />
                    {state.draft.testHuyetThanhTuThan === 'Duong tinh' && (
                      <Field
                        label="Đường kính sẩn phù ASST (mm)"
                        mode="numeric"
                        value={state.draft.asstDuongKinhMm}
                        disabled={writeBlocked}
                        error={state.fieldErrors.asstDuongKinhMm}
                        onChange={(asstDuongKinhMm) => feature.updateDraft({ asstDuongKinhMm })}
                      />
                    )}
                    <TriStatePicker
                      label="Basophil Activation Test (BAT)"
                      value={state.draft.batKetQua}
                      disabled={writeBlocked}
                      error={state.fieldErrors.batKetQua}
                      onSelect={(batKetQua) => feature.updateDraft({ batKetQua })}
                      Action={Action}
                    />
                    <TriStatePicker
                      label="IgE kháng TPO (định tính)"
                      value={state.draft.igeKhangTpoKetQua}
                      disabled={writeBlocked}
                      error={state.fieldErrors.igeKhangTpoKetQua}
                      onSelect={(igeKhangTpoKetQua) => feature.updateDraft({ igeKhangTpoKetQua })}
                      Action={Action}
                    />
                    <TriStatePicker
                      label="IgE kháng IL-24"
                      value={state.draft.igeKhangIl24KetQua}
                      disabled={writeBlocked}
                      error={state.fieldErrors.igeKhangIl24KetQua}
                      onSelect={(igeKhangIl24KetQua) => feature.updateDraft({ igeKhangIl24KetQua })}
                      Action={Action}
                    />
                  </>
                )}

                {subtype === 'CAP' && (
                  <>
                    <Field label="Lymphocytes — LYM (G/L)" mode="numeric" value={state.draft.lym}
                      disabled={writeBlocked} error={state.fieldErrors.lym}
                      onChange={(lym) => feature.updateDraft({ lym })} />
                    <Field label="Neutrophils — NEU (G/L)" mode="numeric" value={state.draft.neu}
                      disabled={writeBlocked} error={state.fieldErrors.neu}
                      onChange={(neu) => feature.updateDraft({ neu })} />
                    <Field label="Platelets — PLT (G/L)" mode="numeric" value={state.draft.plt}
                      disabled={writeBlocked} error={state.fieldErrors.plt}
                      onChange={(plt) => feature.updateDraft({ plt })} />
                    <Field label="Tryptase cấp (μg/L)" mode="numeric" value={state.draft.tryptaseCap}
                      disabled={writeBlocked} error={state.fieldErrors.tryptaseCap}
                      onChange={(tryptaseCap) => feature.updateDraft({ tryptaseCap })} />
                    <Field label="Tryptase nền (μg/L)" mode="numeric" value={state.draft.tryptaseNen}
                      disabled={writeBlocked} error={state.fieldErrors.tryptaseNen}
                      onChange={(tryptaseNen) => feature.updateDraft({ tryptaseNen })} />
                  </>
                )}

                <Field label="5.2. Cận lâm sàng khác (ghi chú tự do)" multiline
                  value={state.draft.canLamSangKhacGhiChu} disabled={writeBlocked}
                  onChange={(canLamSangKhacGhiChu) => feature.updateDraft({ canLamSangKhacGhiChu })} />
                <Field label="Xét nghiệm khác" value={state.draft.xetNghiemKhac} disabled={writeBlocked}
                  onChange={(xetNghiemKhac) => feature.updateDraft({ xetNghiemKhac })} />

                {state.pendingUpsert ? (
                  <Action label="Đối soát kết quả đã gửi" pending={state.busyAction === 'upsert'}
                    disabled={writeBlocked} onPress={() => void feature.reconcileUpsert()} />
                ) : (
                  <Action label="Lưu kết quả cận lâm sàng" pending={state.busyAction === 'upsert'}
                    disabled={writeBlocked} onPress={() => void feature.saveResult()} />
                )}
              </>
            )}
          </View>
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 25, fontWeight: '700', color: colors.ink },
  subtitle: { fontSize: 18, fontWeight: '700', color: colors.ink },
  card: { padding: 14, gap: 10, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.divider },
  item: { padding: 10, gap: 8, borderRadius: 10, backgroundColor: colors.item, borderWidth: 1, borderColor: colors.divider },
  subCard: { padding: 8, gap: 6, borderRadius: 8, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.divider },
  itemTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  readonlyRow: { paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: '#E8F0EC', gap: 2 },
  valueText: { fontSize: 15, fontWeight: '600', color: colors.ink },
  field: { gap: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  label: { color: colors.muted, fontSize: 14 },
  input: { borderColor: colors.border, borderWidth: 1, borderRadius: 8, padding: 9, minHeight: 48, color: colors.ink },
  multiline: { minHeight: 72, textAlignVertical: 'top' },
  invalid: { borderColor: colors.error },
  fieldError: { color: colors.error, fontSize: 13 },
});
