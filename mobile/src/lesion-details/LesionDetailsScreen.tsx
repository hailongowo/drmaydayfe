import { FocusedInput } from '../ui/FocusedInput';
import { formatVietnameseDateTime } from '../ui/vietnameseDate';
import { colors } from '../ui/theme';
import { useScreenPanel } from '../ui/screenNavigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import {
  canEditLesionDetails, canManageWhealCatalog, canViewLesionDetails, emptyRowInput,
  entryToRowInput, validationMessage,
} from './contracts';
import type {
  LesionDetailEntry, LesionDetailRowInput, LesionDetailsIssue, LesionRowFieldErrors,
  LesionSubtype, WhealCharacteristic,
} from './contracts';
import type { LesionDetailsFeature } from './state';

type ActionProps = { label: string; onPress: () => void; disabled?: boolean; pending?: boolean; secondary?: boolean };

const issueMessages: Record<LesionDetailsIssue, string> = {
  validation: validationMessage,
  data: 'Không đọc được dữ liệu chi tiết tổn thương từ dịch vụ.',
  offline: 'Cần kết nối mạng để thực hiện thao tác này.',
  unsent: 'Chưa gửi được dữ liệu lên hệ thống. Bạn có thể thử lại.',
  'offline-after': 'Mất kết nối sau khi gửi. Hãy tải lại danh sách để đối soát trước khi gửi tiếp.',
  expired: 'Phiên đăng nhập đã hết hạn.',
  forbidden: 'Bạn không có quyền thực hiện thao tác này.',
  missing: 'Không tìm thấy phiên khám hoặc chi tiết tổn thương.',
  conflict: 'Dữ liệu xung đột hoặc đang được tham chiếu, không thể thực hiện.',
  server: 'Dịch vụ tạm thời gián đoạn.',
  uncertain: 'Chưa xác nhận kết quả ghi trước đó. Hãy đối soát danh sách trước khi gửi tiếp.',
  storage: 'Không thể cập nhật bộ nhớ đệm trên thiết bị.',
  timeout: 'Yêu cầu quá thời gian chờ. Hãy đối soát trước khi gửi tiếp.',
  unsupported: 'API danh mục đặc điểm sẩn phù chưa có trên backend. Có thể nhập tay mã đặc điểm.',
};

function Field({
  label, value, onChange, mode = 'text', disabled = false, multiline = false, error, placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  mode?: 'text' | 'numeric';
  disabled?: boolean;
  multiline?: boolean;
  error?: string;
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
      {error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

function RowEditor({
  subtype,
  row,
  onChange,
  catalog,
  catalogUnsupported,
  errors,
  disabled,
  Action,
}: {
  subtype: LesionSubtype;
  row: LesionDetailRowInput;
  onChange: (next: LesionDetailRowInput) => void;
  catalog: WhealCharacteristic[];
  catalogUnsupported: boolean;
  errors?: LesionRowFieldErrors;
  disabled: boolean;
  Action: ComponentType<ActionProps>;
}) {
  if (subtype === 'CAP') {
    return (
      <>
        <Field
          label="Vị trí tổn thương (bắt buộc)"
          value={row.viTriTonThuong ?? ''}
          disabled={disabled}
          error={errors?.viTriTonThuong}
          placeholder="VD: Chi trên, thân mình..."
          onChange={(viTriTonThuong) => onChange({ ...row, viTriTonThuong })}
        />
        <Field
          label="Loại tổn thương"
          value={row.loaiTonThuong ?? ''}
          disabled={disabled}
          placeholder="VD: Sẩn phù, phù mạch..."
          onChange={(loaiTonThuong) => onChange({ ...row, loaiTonThuong })}
        />
        <Field
          label="Kích thước (mm, > 0)"
          mode="numeric"
          value={row.kichThuocMm ?? ''}
          disabled={disabled}
          error={errors?.kichThuocMm}
          onChange={(kichThuocMm) => onChange({ ...row, kichThuocMm })}
        />
        <Field
          label="Màu sắc"
          value={row.mauSac ?? ''}
          disabled={disabled}
          onChange={(mauSac) => onChange({ ...row, mauSac })}
        />
        <Field
          label="Thời gian tồn tại (giờ, ≥ 0)"
          mode="numeric"
          value={row.thoiGianTonTaiGio ?? ''}
          disabled={disabled}
          error={errors?.thoiGianTonTaiGio}
          onChange={(thoiGianTonTaiGio) => onChange({ ...row, thoiGianTonTaiGio })}
        />
        <Field
          label="Mô tả chi tiết"
          multiline
          value={row.moTaChiTiet ?? ''}
          disabled={disabled}
          onChange={(moTaChiTiet) => onChange({ ...row, moTaChiTiet })}
        />
      </>
    );
  }

  return (
    <>
      {catalog.length > 0 && (
        <View style={styles.field}>
          <Text style={styles.label}>Chọn đặc điểm sẩn phù (danh mục)</Text>
          <View style={styles.row}>
            {catalog.map((item) => (
              <Action
                key={item.maDacDiemSanPhu}
                label={`#${item.maDacDiemSanPhu} ${item.tenDacDiem}`}
                secondary={row.maDacDiemSanPhu !== item.maDacDiemSanPhu}
                disabled={disabled}
                onPress={() => onChange({ ...row, maDacDiemSanPhu: item.maDacDiemSanPhu })}
              />
            ))}
          </View>
        </View>
      )}
      <Field
        label={catalogUnsupported
          ? 'Mã đặc điểm sẩn phù (nhập tay số nguyên dương)'
          : 'Mã đặc điểm sẩn phù (bắt buộc)'}
        mode="numeric"
        value={row.maDacDiemSanPhu ?? ''}
        disabled={disabled}
        error={errors?.maDacDiemSanPhu}
        onChange={(maDacDiemSanPhu) => onChange({ ...row, maDacDiemSanPhu })}
      />
      <Field
        label="Giá trị ghi nhận (bắt buộc — nhóm dùng thuốc / kích thước / thời gian)"
        value={row.giaTriGhiNhan ?? ''}
        disabled={disabled}
        error={errors?.giaTriGhiNhan}
        placeholder="VD: Không dùng thuốc · >5mm · 1–6h · Tối"
        onChange={(giaTriGhiNhan) => onChange({ ...row, giaTriGhiNhan })}
      />
      <Field
        label="Vị trí ghi nhận (STT 36)"
        value={row.viTriGhiNhan ?? ''}
        disabled={disabled}
        placeholder="VD: Khắp cơ thể / Vị trí đặc biệt..."
        onChange={(viTriGhiNhan) => onChange({ ...row, viTriGhiNhan })}
      />
      <Field
        label="Ghi chú"
        multiline
        value={row.ghiChu ?? ''}
        disabled={disabled}
        onChange={(ghiChu) => onChange({ ...row, ghiChu })}
      />
    </>
  );
}

export function LesionDetailsScreen({
  feature, openEncounters, openExamFindings, Action, Feedback,
}: {
  feature: LesionDetailsFeature;
  openEncounters?: () => void;
  openExamFindings?: (examId: string, subtype: LesionSubtype, label?: string) => void;
  Action: ComponentType<ActionProps>;
  Feedback: ComponentType<{ children: ReactNode; error?: boolean }>;
}) {
  const state = useSyncExternalStore(feature.subscribe, feature.getSnapshot);
  useScreenPanel({ busy: Boolean(state.submitting) });
  const canView = canViewLesionDetails(state.role);
  const canEdit = canEditLesionDetails(state.role);
  const canAdminCatalog = canManageWhealCatalog(state.role);
  const writeBlocked = !state.online || state.submitting || Boolean(state.unconfirmedWrite);
  const catalogItems = state.catalog?.items ?? [];

  const [examInput, setExamInput] = useState(state.examId);
  const [bulkRows, setBulkRows] = useState<LesionDetailRowInput[]>(() => [emptyRowInput(state.subtype)]);
  const [editingEntry, setEditingEntry] = useState<LesionDetailEntry | undefined>();
  const editingIndex = editingEntry
    ? (state.list?.items.findIndex((entry) => entry.lesionDetailId === editingEntry.lesionDetailId &&
      entry.loaiBenhAn === editingEntry.loaiBenhAn) ?? -1)
    : -1;
  const [editRow, setEditRow] = useState<LesionDetailRowInput>(() => emptyRowInput(state.subtype));

  // Admin wheal catalog QA state
  const [editingWhealId, setEditingWhealId] = useState<string | undefined>();
  const [whealName, setWhealName] = useState('');
  const [whealDesc, setWhealDesc] = useState('');

  useEffect(() => {
    setExamInput(state.examId);
  }, [state.examId]);

  useEffect(() => {
    if (state.draft && state.draft.examId === state.examId && state.draft.subtype === state.subtype) {
      setBulkRows(state.draft.rows.length > 0 ? state.draft.rows : [emptyRowInput(state.subtype)]);
    } else {
      setBulkRows([emptyRowInput(state.subtype)]);
    }
    setEditingEntry(undefined);
  }, [state.examId, state.subtype, state.draft]);

  const updateBulkRow = (index: number, next: LesionDetailRowInput) => {
    setBulkRows((prev) => prev.map((row, idx) => (idx === index ? next : row)));
  };

  const addBlankRow = () => {
    setBulkRows((prev) => [...prev, emptyRowInput(state.subtype)]);
  };

  const removeBulkRow = (index: number) => {
    setBulkRows((prev) => (prev.length <= 1 ? prev : prev.filter((_, idx) => idx !== index)));
  };

  const startEdit = (entry: LesionDetailEntry) => {
    feature.clearFormFeedback();
    setEditingEntry(entry);
    setEditRow(entryToRowInput(entry));
  };

  const submitBulk = async () => {
    const added = await feature.addBulk(state.examId, state.subtype, bulkRows);
    if (added) setBulkRows([emptyRowInput(state.subtype)]);
  };

  const submitEdit = async () => {
    if (!editingEntry) return;
    const saved = await feature.updateDetail(editingEntry.lesionDetailId, editingEntry.loaiBenhAn, editRow);
    if (saved) setEditingEntry(undefined);
  };

  const submitWheal = async () => {
    const res = editingWhealId
      ? await feature.updateWheal(editingWhealId, { tenDacDiem: whealName, moTa: whealDesc })
      : await feature.createWheal({ tenDacDiem: whealName, moTa: whealDesc });
    if (res) {
      setEditingWhealId(undefined);
      setWhealName('');
      setWhealDesc('');
    }
  };

  return (
    <>
      <Text accessibilityRole="header" style={styles.title}>
        Chi tiết tổn thương
      </Text>

      <View style={styles.row}>
        {openEncounters && <Action label="Phiên khám" secondary onPress={openEncounters} />}
        {openExamFindings && canEdit && (
          <Action
            label="Khám thực thể"
            secondary
            onPress={() => openExamFindings(state.examId, state.subtype, state.examLabel)}
          />
        )}
      </View>

      {!canView && <Feedback error>{issueMessages.forbidden}</Feedback>}

      {canView && (
        <>
          <View style={styles.card}>
            <Text style={styles.subtitle}>
              {state.examLabel ?? `Phiên khám #${state.examId}`} · {state.subtype}
            </Text>
            <Field
              label="Mã phiên khám"
              mode="numeric"
              value={examInput}
              onChange={setExamInput}
              error={state.fieldErrors?.examId}
              disabled={state.submitting}
            />
            <View style={styles.row}>
              <Action label="Tải bảng tổn thương" onPress={() => void feature.loadExam(examInput, true, state.subtype)}
                disabled={state.submitting} />
              {state.source === 'mock' && (
                <>
                  <Action label="Phiên #83 (CAP)" secondary={state.examId !== '83'}
                    onPress={() => void feature.openForExam('83', 'CAP')} disabled={state.submitting} />
                  <Action label="Phiên #82 (MAN)" secondary={state.examId !== '82'}
                    onPress={() => void feature.openForExam('82', 'MAN')} disabled={state.submitting} />
                  <Action label="Phiên #81 (MAN rỗng)" secondary={state.examId !== '81'}
                    onPress={() => void feature.openForExam('81', 'MAN')} disabled={state.submitting} />
                </>
              )}
              {state.source === 'remote' && (
                (['CAP', 'MAN'] as LesionSubtype[]).map((type) => (
                  <Action key={type} label={`Loại ${type}`} secondary={state.subtype !== type}
                    onPress={() => void feature.setSubtype(type)} disabled={state.submitting} />
                ))
              )}
            </View>

            {!state.online && (
              <Feedback>{state.list ? 'Đang xem bản đã lưu.' : 'Bạn đang ngoại tuyến.'}</Feedback>
            )}
            {state.online && state.cached && state.list && <Feedback>Đang xem bản đã lưu.</Feedback>}
            {state.list && (
              <Feedback>{`Tải lúc ${formatVietnameseDateTime(state.list.fetchedAt)}`}</Feedback>
            )}
            {state.catalog && (
              <Feedback>{`Danh mục sẩn phù tải lúc ${formatVietnameseDateTime(state.catalog.fetchedAt)}`}</Feedback>
            )}
            {state.catalogUnsupported && (
              <Feedback>{issueMessages.unsupported}</Feedback>
            )}
            {state.reading && <ActivityIndicator accessibilityLabel="Đang tải bảng tổn thương" />}
            {state.readIssue && <Feedback error>{issueMessages[state.readIssue]}</Feedback>}
            {state.readIssue && state.online && (
              <Action label="Thử lại" secondary onPress={() => void feature.loadExam(state.examId, true, state.subtype)} />
            )}
            {!state.reading && !state.online && !state.list && !state.readIssue && (
              <Feedback>Chưa có dữ liệu trên thiết bị.</Feedback>
            )}
          </View>

          {state.notice && <Feedback>{state.notice}</Feedback>}
          {state.writeIssue && <Feedback error>{issueMessages[state.writeIssue]}</Feedback>}

          {state.unconfirmedWrite && (
            <View style={styles.card}>
              <Feedback error>
                {`Chưa xác nhận thao tác ghi cho phiên #${state.unconfirmedWrite.examId} (${state.unconfirmedWrite.subtype}).`}
              </Feedback>
              <Action
                label="Tải lại để đối soát"
                secondary
                pending={state.submitting}
                disabled={!state.online || state.submitting}
                onPress={() => void feature.reconcile()}
              />
            </View>
          )}

          {state.list && (
            <View style={styles.card}>
              <Text accessibilityRole="header" style={styles.subtitle}>
                {`Bảng chi tiết tổn thương (${state.list.items.length} dòng)`}
              </Text>
              {state.list.items.length === 0 && <Feedback>Chưa có dữ liệu</Feedback>}
              {state.list.items.map((entry, index) => (
                <View key={`${entry.loaiBenhAn}:${entry.lesionDetailId}`} style={styles.item}>
                  <Text style={styles.itemTitle}>
                    {`#${index + 1} · ${entry.loaiBenhAn}`}
                  </Text>
                  {entry.loaiBenhAn === 'CAP' ? (
                    <>
                      <Text style={styles.body}>{`Vị trí: ${entry.viTriTonThuong ?? '—'}`}</Text>
                      {entry.loaiTonThuong && <Text style={styles.body}>{`Loại: ${entry.loaiTonThuong}`}</Text>}
                      {entry.kichThuocMm !== undefined && <Text style={styles.body}>{`Kích thước: ${entry.kichThuocMm} mm`}</Text>}
                      {entry.mauSac && <Text style={styles.body}>{`Màu sắc: ${entry.mauSac}`}</Text>}
                      {entry.thoiGianTonTaiGio !== undefined && (
                        <Text style={styles.body}>{`Thời gian tồn tại: ${entry.thoiGianTonTaiGio} giờ`}</Text>
                      )}
                      {entry.moTaChiTiet && <Text style={styles.body}>{`Mô tả: ${entry.moTaChiTiet}`}</Text>}
                    </>
                  ) : (
                    <>
                      <Text style={styles.body}>
                        {`Đặc điểm: #${entry.maDacDiemSanPhu ?? '—'} ${entry.tenDacDiem ?? ''}`.trim()}
                      </Text>
                      <Text style={styles.body}>{`Giá trị ghi nhận: ${entry.giaTriGhiNhan ?? '—'}`}</Text>
                      {entry.viTriGhiNhan && <Text style={styles.body}>{`Vị trí: ${entry.viTriGhiNhan}`}</Text>}
                      {entry.ghiChu && <Text style={styles.body}>{`Ghi chú: ${entry.ghiChu}`}</Text>}
                    </>
                  )}
                  {canEdit && (
                    <View style={styles.row}>
                      <Action label="Sửa" secondary disabled={writeBlocked} onPress={() => startEdit(entry)} />
                      <Action
                        label="Xóa"
                        secondary
                        disabled={writeBlocked}
                        onPress={() => void feature.deleteDetail(entry.lesionDetailId, entry.loaiBenhAn)}
                      />
                    </View>
                  )}
                </View>
              ))}
            </View>
          )}

          {canEdit && editingEntry && (
            <View style={styles.card}>
              <Text accessibilityRole="header" style={styles.subtitle}>
                {`Sửa dòng${editingIndex >= 0 ? ` #${editingIndex + 1}` : ''} (${editingEntry.loaiBenhAn})`}
              </Text>
              <RowEditor
                subtype={editingEntry.loaiBenhAn}
                row={editRow}
                onChange={setEditRow}
                catalog={catalogItems}
                catalogUnsupported={state.catalogUnsupported}
                errors={state.fieldErrors?.rows?.[0]}
                disabled={state.submitting}
                Action={Action}
              />
              <View style={styles.row}>
                <Action label="Lưu chỉnh sửa" pending={state.submitting} disabled={writeBlocked}
                  onPress={() => void submitEdit()} />
                <Action label="Hủy" secondary disabled={state.submitting}
                  onPress={() => setEditingEntry(undefined)} />
              </View>
            </View>
          )}

          {canEdit && (
            <View style={styles.card}>
              <Text accessibilityRole="header" style={styles.subtitle}>
                {`Thêm nhiều dòng (${state.subtype})`}
              </Text>
              {state.draft && (
                <Feedback>{`Nháp trên máy lưu lúc ${formatVietnameseDateTime(state.draft.savedAt)}`}</Feedback>
              )}
              {state.fieldErrors?.items && <Text style={styles.error}>{state.fieldErrors.items}</Text>}
              {bulkRows.map((row, index) => (
                <View key={index} style={styles.item}>
                  <Text style={styles.itemTitle}>{`Dòng #${index + 1}`}</Text>
                  <RowEditor
                    subtype={state.subtype}
                    row={row}
                    onChange={(next) => updateBulkRow(index, next)}
                    catalog={catalogItems}
                    catalogUnsupported={state.catalogUnsupported}
                    errors={state.fieldErrors?.rows?.[index]}
                    disabled={state.submitting}
                    Action={Action}
                  />
                  {bulkRows.length > 1 && (
                    <Action label="Gỡ dòng này" secondary disabled={state.submitting}
                      onPress={() => removeBulkRow(index)} />
                  )}
                </View>
              ))}
              <View style={styles.row}>
                <Action label="+ Thêm dòng" secondary disabled={state.submitting} onPress={addBlankRow} />
                <Action label="Lưu nháp" secondary disabled={state.submitting}
                  onPress={() => void feature.saveDraft(state.examId, state.subtype, bulkRows)} />
                <Action label="Gửi danh sách" pending={state.submitting} disabled={writeBlocked}
                  onPress={() => void submitBulk()} />
              </View>
            </View>
          )}

          {canAdminCatalog && (
            <View style={styles.card}>
              <Text accessibilityRole="header" style={styles.subtitle}>
                Danh mục đặc điểm sẩn phù
              </Text>
              {catalogItems.length === 0 && <Feedback>Chưa có đặc điểm nào trong danh mục.</Feedback>}
              {catalogItems.map((item) => (
                <View key={item.maDacDiemSanPhu} style={styles.item}>
                  <Text style={styles.itemTitle}>{`#${item.maDacDiemSanPhu} · ${item.tenDacDiem}`}</Text>
                  {item.moTa && <Text style={styles.body}>{item.moTa}</Text>}
                  <View style={styles.row}>
                    <Action label="Sửa" secondary disabled={writeBlocked} onPress={() => {
                      setEditingWhealId(item.maDacDiemSanPhu);
                      setWhealName(item.tenDacDiem);
                      setWhealDesc(item.moTa ?? '');
                    }} />
                    <Action label="Xóa" secondary disabled={writeBlocked}
                      onPress={() => void feature.deleteWheal(item.maDacDiemSanPhu)} />
                  </View>
                </View>
              ))}
              <Field
                label={editingWhealId ? `Tên đặc điểm #${editingWhealId} (≤ 150 ký tự)` : 'Tên đặc điểm mới (≤ 150 ký tự)'}
                value={whealName}
                disabled={state.submitting}
                error={state.fieldErrors?.tenDacDiem}
                onChange={setWhealName}
              />
              <Field
                label="Mô tả (tùy chọn)"
                value={whealDesc}
                disabled={state.submitting}
                onChange={setWhealDesc}
              />
              <View style={styles.row}>
                <Action
                  label={editingWhealId ? 'Cập nhật đặc điểm' : 'Thêm đặc điểm'}
                  pending={state.submitting}
                  disabled={writeBlocked}
                  onPress={() => void submitWheal()}
                />
                {editingWhealId && (
                  <Action label="Hủy sửa" secondary disabled={state.submitting} onPress={() => {
                    setEditingWhealId(undefined);
                    setWhealName('');
                    setWhealDesc('');
                  }} />
                )}
              </View>
            </View>
          )}
        </>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.ink, fontSize: 30, fontWeight: '800' },
  subtitle: { color: colors.ink, fontSize: 18, fontWeight: '700' },
  card: { backgroundColor: colors.surface, borderRadius: 20, padding: 18, gap: 12, borderWidth: 1, borderColor: colors.divider },
  item: { backgroundColor: colors.item, borderRadius: 12, padding: 12, gap: 8, borderWidth: 1, borderColor: colors.divider },
  itemTitle: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  field: { gap: 4 },
  label: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  body: { color: colors.muted, fontSize: 14 },
  input: {
    color: colors.ink, borderColor: colors.border, borderWidth: 1, borderRadius: 10,
    minHeight: 48, paddingHorizontal: 12, fontSize: 15,
  },
  multiline: { minHeight: 72, textAlignVertical: 'top', paddingVertical: 8 },
  invalid: { borderColor: colors.error },
  error: { color: colors.error, fontSize: 14 },
});
