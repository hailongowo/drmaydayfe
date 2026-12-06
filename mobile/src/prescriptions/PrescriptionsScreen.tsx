import { FocusedInput } from '../ui/FocusedInput';
import { formatVietnameseDateTime } from '../ui/vietnameseDate';
import { useScreenPanel } from '../ui/screenNavigation';
import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Overlay } from '../ui/Overlay';
import type { ComponentRef, ComponentType, ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import {
  biologicPresetOptions, canManageMedicines, canWritePrescriptions,
  immunosuppressantPresetOptions, medicineGroupLabels, medicineGroups,
  prescriptionStatuses, prescriptionStatusLabels, stopPurposeLabels, stopPurposes,
  validateMedicineDraft, validatePrescriptionDraft, validateStopDraft, validationErrorMessage,
} from './contracts';
import type { MedicineGroup, PrescriptionIssue } from './contracts';
import type { PrescriptionsFeature } from './state';

type ActionProps = { label: string; onPress: () => void; disabled?: boolean; pending?: boolean; secondary?: boolean };

const issueMessages: Record<PrescriptionIssue, string> = {
  validation: validationErrorMessage,
  'items-empty': 'Đơn thuốc phải có ít nhất một thuốc (8001).',
  'item-conflict': 'Mỗi dòng thuốc chỉ được nhập đúng một trong mã thuốc hoặc tên thuốc bổ sung (8004).',
  'med-not-found': 'Mã thuốc không tồn tại trong danh mục thuốc (8005).',
  'stop-other-required': 'Mục đích ngừng thuốc là Khác thì bắt buộc ghi rõ (8201).',
  'stop-purpose-invalid': 'Mục đích ngừng thuốc không hợp lệ (8202).',
  conflict: 'Mã thuốc đã tồn tại hoặc đang được tham chiếu trong đơn thuốc (409).',
  missing: 'Không tìm thấy đơn thuốc, phiên khám hoặc hồ sơ.',
  forbidden: 'Bạn không có quyền thực hiện thao tác này.',
  expired: 'Phiên đăng nhập đã hết hạn.',
  offline: 'Cần kết nối mạng để thực hiện thao tác này.',
  unsent: 'Chưa gửi dữ liệu lên hệ thống. Đã lưu nháp cục bộ, không tự gửi đơn thuốc.',
  'offline-after': 'Mất kết nối sau khi gửi. Hãy kiểm tra trạng thái trước khi gửi lại.',
  uncertain: 'Chưa xác nhận kết quả trên máy chủ.',
  timeout: 'Yêu cầu quá thời gian chờ. Hãy kiểm tra trạng thái trước khi gửi lại.',
  server: 'Dịch vụ tạm thời gián đoạn.',
  data: 'Không đọc được dữ liệu đơn thuốc từ dịch vụ.',
  unsupported: 'Danh mục thuốc chưa khả dụng trên máy chủ.',
  storage: 'Không thể cập nhật bộ nhớ đệm trên thiết bị.',
  scope: 'Phiên làm việc đã thay đổi.',
};

function Field({
  label, value, onChange, error, mode = 'text', disabled = false, multiline = false, placeholder, calendarDate,
}: {
  label: string; value: string; onChange: (value: string) => void; error?: string;
  mode?: 'text' | 'numeric'; disabled?: boolean; multiline?: boolean; placeholder?: string; calendarDate?: boolean;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <FocusedInput
        accessibilityLabel={label}
        calendarDate={calendarDate}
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

export function PrescriptionsScreen({
  feature, scrollToField, Action, Feedback,
}: {
  feature: PrescriptionsFeature;
  scrollToField: (field: ComponentRef<typeof View>) => void;
  Action: ComponentType<ActionProps>;
  Feedback: ComponentType<{ children: ReactNode; error?: boolean }>;
}) {
  const state = useSyncExternalStore(feature.subscribe, feature.getSnapshot, feature.getSnapshot);
  const [medicineFilters, setMedicineFilters] = useState<{ group?: MedicineGroup }>();
  const { creatingNew } = state;
  const itemViews = useRef(new Map<number, ComponentRef<typeof View>>());
  const quickDrugIndex = useRef<number | undefined>(undefined);
  useLayoutEffect(() => {
    const index = quickDrugIndex.current;
    if (index === undefined) return;
    quickDrugIndex.current = undefined;
    const field = itemViews.current.get(index);
    if (field) scrollToField(field);
  }, [state.draft.items, scrollToField]);

  const canWrite = canWritePrescriptions(state.role);
  const canManageCatalog = canManageMedicines(state.role, state.source);
  const busy = Boolean(state.busyAction);
  const uncertain = Boolean(state.pendingCreate || state.pendingUpdate || state.pendingStop);
  const list = state.prescriptions;
  const selected = list?.find((item) => item.prescriptionId === state.selectedId);
  const canReturnToSelected = Boolean(creatingNew && selected && !uncertain);
  useScreenPanel({ busy, detail: canReturnToSelected,
    back: canReturnToSelected && selected ? () => void feature.selectPrescription(selected.prescriptionId) : undefined });
  const activeStop = selected ? state.stops[selected.prescriptionId] : undefined;
  const isCreateMode = creatingNew || !selected;
  const addQuickDrug = (group: MedicineGroup, option: string) => {
    quickDrugIndex.current = feature.addQuickDrug(group, option === 'Khác (ghi rõ)' ? '' : option);
  };

  const medicineNameByCode = new Map(state.medicines.map((m) => [m.maThuoc, m.tenThuoc]));
  const contextText = [
    state.proof?.examId || state.target?.examId ? `Phiên #${state.proof?.examId ?? state.target?.examId}` : undefined,
    state.proof?.recordId || state.target?.recordId ? `Hồ sơ #${state.proof?.recordId ?? state.target?.recordId}` : undefined,
  ].filter(Boolean).join(' · ');

  return (
    <>
      <Text accessibilityRole="header" style={styles.heading}>Đơn thuốc và ngừng thuốc</Text>
      {contextText !== '' && <Feedback>{contextText}</Feedback>}

      {state.loading && (
        <View style={styles.loadingRow}>
          <ActivityIndicator />
          <Text style={styles.meta}>Đang tải dữ liệu đơn thuốc...</Text>
        </View>
      )}

      {!state.online && (
        <Feedback>Đang ngoại tuyến. Lưu nháp cục bộ, không tự gửi đơn thuốc.</Feedback>
      )}

      {state.cached && state.fetchedAt && (
        <Feedback>{`Đang xem bản đã lưu · Tải lúc ${formatVietnameseDateTime(state.fetchedAt)}`}</Feedback>
      )}

      {!state.cached && state.fetchedAt && (
        <Feedback>{`Tải lúc ${formatVietnameseDateTime(state.fetchedAt)}`}</Feedback>
      )}

      {state.issue && <Feedback error>{issueMessages[state.issue]}</Feedback>}
      {state.writeIssue && <Feedback error>{issueMessages[state.writeIssue]}</Feedback>}
      {state.notice && <Feedback>{state.notice}</Feedback>}

      {uncertain && (
        <View style={styles.card}>
          <Text style={styles.title}>Chưa xác nhận thay đổi trên máy chủ</Text>
          <Feedback>Không tự gửi lại đơn thuốc. Kiểm tra trạng thái máy chủ trước khi thao tác tiếp.</Feedback>
          <Action
            label="Kiểm tra trạng thái"
            disabled={!state.online || busy}
            pending={state.busyAction === 'reconcile'}
            onPress={() => void feature.reconcilePending()}
          />
        </View>
      )}

      {!state.online && list === undefined && !state.loading && (
        <View style={styles.card}>
          <Text style={styles.title}>Chưa có dữ liệu trên thiết bị</Text>
          <Action label="Thử lại" secondary disabled={!state.online || busy} onPress={() => void feature.refresh(true)} />
        </View>
      )}

      {list !== undefined && list.length === 0 && !state.loading && (
        <View style={styles.card}>
          <Text style={styles.title}>Chưa có dữ liệu</Text>
          <Feedback>
            {canWrite
              ? 'Phiên khám chưa có đơn thuốc. Bạn có thể kê đơn mới bên dưới.'
              : 'Chưa có đơn thuốc nào được xác nhận cho phiên khám này.'}
          </Feedback>
        </View>
      )}

      {list && list.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.title}>Đơn thuốc đã xác nhận ({list.length})</Text>
          <View style={styles.row}>
            {list.map((rx) => (
              <Action
                key={rx.prescriptionId}
                label={`Đơn #${rx.prescriptionId} (${formatVietnameseDateTime(rx.ngayKeDon)})`}
                secondary={state.selectedId !== rx.prescriptionId || creatingNew}
                disabled={busy || uncertain}
                onPress={() => void feature.selectPrescription(rx.prescriptionId)}
              />
            ))}
            {canWrite && (
              <Action
                label="+ Kê đơn mới"
                secondary={!creatingNew}
                disabled={busy || state.loading || uncertain || !state.proof}
                onPress={() => feature.beginNewPrescription()}
              />
            )}
          </View>

          {selected && !creatingNew && (
            <View style={styles.summary}>
              <Text style={styles.meta}>
                {`Ngày kê: ${formatVietnameseDateTime(selected.ngayKeDon)} · Trạng thái: ${prescriptionStatusLabels[selected.trangThaiDon]}`}
              </Text>
              {selected.ghiChuDieuTri && <Text style={styles.meta}>{`Ghi chú: ${selected.ghiChuDieuTri}`}</Text>}
              <Text style={styles.subTitle}>Danh sách thuốc ({selected.items.length})</Text>
              {selected.items.map((item, idx) => {
                const label = item.maThuoc
                  ? `[${item.maThuoc}] ${medicineNameByCode.get(item.maThuoc) ?? 'Mã thuốc danh mục'}`
                  : item.tenThuocBoSung ?? 'Thuốc bổ sung';
                return (
                  <Text key={item.chiTietId} style={styles.meta}>
                    {`${idx + 1}. ${label} — Liều: ${item.lieuDung} · Thời gian: ${item.thoiGianDung}${item.maKeHoachDieuTri ? ` (${item.maKeHoachDieuTri})` : ''}`}
                  </Text>
                );
              })}

              <Text style={styles.subTitle}>
                {`Ngừng thuốc trước lần khám tiếp theo: ${selected.ngungThuocLanSau ? 'Có' : 'Không'}`}
              </Text>
              {activeStop && activeStop.instructions.length > 0 ? (
                activeStop.instructions.map((row, idx) => (
                  <Text key={row.chiDanId} style={styles.meta}>
                    {`${idx + 1}. ${row.thuocCanNgung}${row.ngungTuNgay ? ` · Từ ${formatVietnameseDateTime(row.ngungTuNgay)}` : ''}${row.thoiGianNgungNgay !== null ? ` · ${row.thoiGianNgungNgay} ngày` : ''}${row.mucDich ? ` · ${stopPurposeLabels[row.mucDich]}${row.mucDichKhacGhiRo ? `: ${row.mucDichKhacGhiRo}` : ''}` : ''}`}
                  </Text>
                ))
              ) : (
                <Text style={styles.meta}>Không có chỉ dẫn ngừng thuốc.</Text>
              )}
            </View>
          )}
        </View>
      )}

      {canWrite && state.proof && (
        <View style={styles.card}>
          <Text style={styles.title}>
            {isCreateMode ? 'Kê đơn thuốc mới (STT 161–177)' : `Cập nhật đơn #${selected!.prescriptionId}`}
          </Text>

          {state.medicinesUnsupported && (
            <Feedback>Danh mục thuốc chưa sẵn sàng trên máy chủ; nhập trực tiếp mã thuốc hoặc tên thuốc bổ sung.</Feedback>
          )}

          <Text style={styles.subTitle}>Nhóm điều trị đã chọn (STT 161)</Text>
          <View style={styles.row}>
            {medicineGroups.map((group) => {
              const active = state.draft.selectedGroups.includes(group);
              return (
                <Action
                  key={group}
                  label={medicineGroupLabels[group]}
                  secondary={!active}
                  disabled={busy}
                  onPress={() => feature.toggleGroup(group)}
                />
              );
            })}
          </View>

          {state.draft.selectedGroups.includes('Sinh hoc/dich') && (
            <View style={styles.quickBox}>
              <Text style={styles.label}>Chọn nhanh Sinh học/đích (STT 165)</Text>
              <View style={styles.row}>
                {biologicPresetOptions.map((opt) => (
                  <Action
                    key={opt}
                    label={opt}
                    secondary
                    disabled={busy}
                    onPress={() => addQuickDrug('Sinh hoc/dich', opt)}
                  />
                ))}
              </View>
            </View>
          )}

          {state.draft.selectedGroups.includes('Uc che mien dich') && (
            <View style={styles.quickBox}>
              <Text style={styles.label}>Chọn nhanh Ức chế miễn dịch (STT 168)</Text>
              <View style={styles.row}>
                {immunosuppressantPresetOptions.map((opt) => (
                  <Action
                    key={opt}
                    label={opt}
                    secondary
                    disabled={busy}
                    onPress={() => addQuickDrug('Uc che mien dich', opt)}
                  />
                ))}
              </View>
            </View>
          )}

          {isCreateMode && (
            <Field
              label="Ngày kê đơn (DD/MM/YYYY, bỏ trống = hôm nay)"
              calendarDate
              value={state.draft.ngayKeDon}
              onChange={(ngayKeDon) => feature.updateDraft({ ngayKeDon })}
              error={state.fieldErrors.ngayKeDon}
              disabled={busy}
              placeholder="27/11/2026"
            />
          )}

          <Text style={styles.label}>Trạng thái đơn</Text>
          <View style={styles.row}>
            {prescriptionStatuses.map((status) => (
              <Action
                key={status}
                label={prescriptionStatusLabels[status]}
                secondary={state.draft.trangThaiDon !== status}
                disabled={busy}
                onPress={() => feature.updateDraft({ trangThaiDon: status })}
              />
            ))}
          </View>

          <Field
            label="Ghi chú điều trị (STT 177)"
            value={state.draft.ghiChuDieuTri}
            onChange={(ghiChuDieuTri) => feature.updateDraft({ ghiChuDieuTri })}
            disabled={busy}
            multiline
          />

          <Text style={styles.subTitle}>Các dòng thuốc (ma_thuoc XOR ten_thuoc_bo_sung)</Text>
          {state.fieldErrors.items && <Text style={styles.fieldError}>{state.fieldErrors.items}</Text>}

          {state.draft.items.map((item, idx) => (
            <View key={`item-${idx}`} collapsable={false} ref={(view) => {
              if (view) itemViews.current.set(idx, view);
              else itemViews.current.delete(idx);
            }} style={styles.itemBox}>
              <Text style={styles.subTitle}>{`Thuốc #${idx + 1}`}</Text>
              <View style={styles.row}>
                <Action
                  label="Dùng mã thuốc"
                  secondary={item.mode !== 'catalog'}
                  disabled={busy}
                  onPress={() => feature.updateItem(idx, { mode: 'catalog' })}
                />
                <Action
                  label="Nhập tên bổ sung"
                  secondary={item.mode !== 'custom'}
                  disabled={busy}
                  onPress={() => feature.updateItem(idx, { mode: 'custom' })}
                />
                <Action
                  label="Xoá dòng"
                  secondary
                  disabled={busy}
                  onPress={() => feature.removeItem(idx)}
                />
              </View>

              {item.mode === 'catalog' && !state.medicinesUnsupported && state.medicines.length > 0 && (
                <View style={styles.row}>
                  {state.medicines.map((med) => (
                    <Action
                      key={med.maThuoc}
                      label={`${med.maThuoc} · ${med.tenThuoc}`}
                      secondary={item.maThuoc !== med.maThuoc}
                      disabled={busy}
                      onPress={() => feature.updateItem(idx, { maThuoc: med.maThuoc, tenThuocBoSung: '' })}
                    />
                  ))}
                </View>
              )}

              {item.mode === 'catalog' ? (
                <Field
                  label="Mã thuốc (giữ số 0 đầu, VD: 001)"
                  value={item.maThuoc}
                  onChange={(maThuoc) => feature.updateItem(idx, { maThuoc })}
                  error={state.fieldErrors[`item.${idx}.medication`] ?? state.fieldErrors[`item.${idx}.maThuoc`]}
                  disabled={busy}
                />
              ) : (
                <Field
                  label="Tên thuốc bổ sung"
                  value={item.tenThuocBoSung}
                  onChange={(tenThuocBoSung) => feature.updateItem(idx, { tenThuocBoSung })}
                  error={state.fieldErrors[`item.${idx}.medication`] ?? state.fieldErrors[`item.${idx}.tenThuocBoSung`]}
                  disabled={busy}
                />
              )}

              <Field
                label="Liều dùng *"
                value={item.lieuDung}
                onChange={(lieuDung) => feature.updateItem(idx, { lieuDung })}
                error={state.fieldErrors[`item.${idx}.lieuDung`]}
                disabled={busy}
              />
              <Field
                label="Thời gian dùng *"
                value={item.thoiGianDung}
                onChange={(thoiGianDung) => feature.updateItem(idx, { thoiGianDung })}
                error={state.fieldErrors[`item.${idx}.thoiGianDung`]}
                disabled={busy}
              />
              <Field
                label="Mã kế hoạch / nhóm điều trị (tùy chọn)"
                value={item.maKeHoachDieuTri}
                onChange={(maKeHoachDieuTri) => feature.updateItem(idx, { maKeHoachDieuTri })}
                error={state.fieldErrors[`item.${idx}.maKeHoachDieuTri`]}
                disabled={busy}
              />
            </View>
          ))}

          <View style={styles.row}>
            <Action label="+ Thêm dòng thuốc" secondary disabled={busy} onPress={() => feature.addItem()} />
          </View>

          {isCreateMode ? (
            <Action
              label="Kê đơn thuốc"
              secondary={!validatePrescriptionDraft(state.draft, { requireItems: true }).ok}
              disabled={busy || uncertain}
              pending={state.busyAction === 'create'}
              onPress={() => void feature.createPrescription()}
            />
          ) : (
            <View style={styles.row}>
              <Action
                label="Lưu trạng thái/ghi chú (giữ thuốc)"
                secondary
                disabled={busy || uncertain}
                pending={state.busyAction === 'update'}
                onPress={() => void feature.updatePrescription(false)}
              />
              <Action
                label="Lưu toàn bộ đơn thuốc"
                secondary={!validatePrescriptionDraft(state.draft, { requireItems: true }).ok}
                disabled={busy || uncertain}
                pending={state.busyAction === 'update'}
                onPress={() => void feature.updatePrescription(true)}
              />
            </View>
          )}
        </View>
      )}

      {canWrite && selected && !creatingNew && (
        <View style={styles.card}>
          <Text style={styles.title}>Hướng dẫn ngừng thuốc trước lần khám tiếp theo (STT 178–179)</Text>
          <View style={styles.row}>
            <Action
              label="Không"
              secondary={state.stopDraft.ngungThuocLanSau}
              disabled={busy}
              onPress={() => feature.setStopEnabled(false)}
            />
            <Action
              label="Có"
              secondary={!state.stopDraft.ngungThuocLanSau}
              disabled={busy}
              onPress={() => feature.setStopEnabled(true)}
            />
          </View>
          {state.stopFieldErrors.instructions && (
            <Text style={styles.fieldError}>{state.stopFieldErrors.instructions}</Text>
          )}

          {state.stopDraft.ngungThuocLanSau && state.stopDraft.instructions.map((row, idx) => (
            <View key={`stop-${idx}`} style={styles.itemBox}>
              <Text style={styles.subTitle}>{`Dòng ngừng thuốc #${idx + 1}`}</Text>
              <Field
                label="Thuốc cần ngừng *"
                value={row.thuocCanNgung}
                onChange={(thuocCanNgung) => feature.updateStopRow(idx, { thuocCanNgung })}
                error={state.stopFieldErrors[`stop.${idx}.thuocCanNgung`]}
                disabled={busy}
              />
              <Field
                label="Ngừng từ ngày (DD/MM/YYYY)"
                calendarDate
                value={row.ngungTuNgay}
                onChange={(ngungTuNgay) => feature.updateStopRow(idx, { ngungTuNgay })}
                error={state.stopFieldErrors[`stop.${idx}.ngungTuNgay`]}
                disabled={busy}
                placeholder="01/12/2026"
              />
              <Field
                label="Thời gian ngừng (ngày)"
                value={row.thoiGianNgungNgay}
                onChange={(thoiGianNgungNgay) => feature.updateStopRow(idx, { thoiGianNgungNgay })}
                error={state.stopFieldErrors[`stop.${idx}.thoiGianNgungNgay`]}
                mode="numeric"
                disabled={busy}
              />
              <Text style={styles.label}>Mục đích</Text>
              <View style={styles.row}>
                {stopPurposes.map((purpose) => (
                  <Action
                    key={purpose}
                    label={stopPurposeLabels[purpose]}
                    secondary={row.mucDich !== purpose}
                    disabled={busy}
                    onPress={() => feature.updateStopRow(idx, { mucDich: row.mucDich === purpose ? '' : purpose })}
                  />
                ))}
              </View>
              {row.mucDich === 'Khac' && (
                <Field
                  label="Ghi rõ mục đích khác *"
                  value={row.mucDichKhacGhiRo}
                  onChange={(mucDichKhacGhiRo) => feature.updateStopRow(idx, { mucDichKhacGhiRo })}
                  error={state.stopFieldErrors[`stop.${idx}.mucDichKhacGhiRo`]}
                  disabled={busy}
                />
              )}
              <Action label="Xoá dòng" secondary disabled={busy} onPress={() => feature.removeStopRow(idx)} />
            </View>
          ))}

          {state.stopDraft.ngungThuocLanSau && (
            <Action label="+ Thêm dòng" secondary disabled={busy} onPress={() => feature.addStopRow()} />
          )}
          <Action
            label={state.stopDraft.ngungThuocLanSau ? 'Lưu chỉ dẫn ngừng thuốc' : 'Xóa hết chỉ dẫn ngừng (instructions=[])'}
            secondary={!validateStopDraft(state.stopDraft).ok}
            disabled={busy || uncertain}
            pending={state.busyAction === 'stop'}
            onPress={() => void feature.saveStopInstructions()}
          />
        </View>
      )}

      {canManageCatalog && (
        <View style={styles.card}>
          <Text style={styles.title}>Quản lý danh mục thuốc</Text>
          <View style={styles.row}>
            <Action label="Bộ lọc" secondary disabled={busy}
              onPress={() => setMedicineFilters({ group: state.medicineFilter })} />
            <Action label="Xóa bộ lọc" secondary disabled={busy}
              onPress={() => void feature.filterMedicines(undefined)} />
          </View>
          {medicineFilters && <Overlay title="Bộ lọc danh mục thuốc" close={() => setMedicineFilters(undefined)}>
            <Action label="Tất cả nhóm" secondary={medicineFilters.group !== undefined}
              onPress={() => setMedicineFilters({})} />
            {medicineGroups.map((group: MedicineGroup) => (
              <Action
                key={group}
                label={medicineGroupLabels[group]}
                secondary={medicineFilters.group !== group}
                onPress={() => setMedicineFilters({ group })}
              />
            ))}
            <Action label="Áp dụng" onPress={() => {
              void feature.filterMedicines(medicineFilters.group);
              setMedicineFilters(undefined);
            }} />
          </Overlay>}

          {state.medicines.map((med) => (
            <View key={med.maThuoc} style={styles.itemBox}>
              <Text style={styles.meta}>{`[${med.maThuoc}] ${med.tenThuoc}${med.hoatChat ? ` (${med.hoatChat})` : ''}${med.nhomDieuTri ? ` · ${medicineGroupLabels[med.nhomDieuTri]}` : ''}`}</Text>
              <View style={styles.row}>
                <Action label="Sửa" secondary disabled={busy} onPress={() => feature.startEditMedicine(med)} />
                <Action
                  label="Xóa"
                  secondary
                  disabled={busy || !state.online}
                  pending={state.busyAction === 'med-delete'}
                  onPress={() => void feature.deleteMedicine(med.maThuoc)}
                />
              </View>
            </View>
          ))}

          <Field
            label="Mã thuốc (giữ số 0 đầu)"
            value={state.medicineDraft.maThuoc}
            onChange={(maThuoc) => feature.updateMedicineDraft({ maThuoc })}
            error={state.medicineFieldErrors.maThuoc}
            disabled={busy || Boolean(state.editingMedicineCode)}
          />
          <Field
            label="Tên thuốc *"
            value={state.medicineDraft.tenThuoc}
            onChange={(tenThuoc) => feature.updateMedicineDraft({ tenThuoc })}
            error={state.medicineFieldErrors.tenThuoc}
            disabled={busy}
          />
          <Field
            label="Hoạt chất"
            value={state.medicineDraft.hoatChat}
            onChange={(hoatChat) => feature.updateMedicineDraft({ hoatChat })}
            error={state.medicineFieldErrors.hoatChat}
            disabled={busy}
          />
          <View style={styles.row}>
            {medicineGroups.map((group) => (
              <Action
                key={group}
                label={medicineGroupLabels[group]}
                secondary={state.medicineDraft.nhomDieuTri !== group}
                disabled={busy}
                onPress={() => feature.updateMedicineDraft({
                  nhomDieuTri: state.medicineDraft.nhomDieuTri === group ? '' : group,
                })}
              />
            ))}
          </View>
          <View style={styles.row}>
            <Action
              label={state.editingMedicineCode ? 'Cập nhật thuốc' : 'Thêm thuốc mới'}
              secondary={!validateMedicineDraft(state.medicineDraft, !state.editingMedicineCode).ok}
              disabled={busy || !state.online}
              pending={state.busyAction === 'med-save'}
              onPress={() => void feature.saveMedicine()}
            />
            {state.editingMedicineCode && (
              <Action label="Hủy sửa" secondary disabled={busy} onPress={() => feature.resetMedicineDraft()} />
            )}
          </View>
        </View>
      )}

      <View style={styles.row}>
        {state.online && (
          <Action label="Làm mới" secondary disabled={busy || state.loading} onPress={() => void feature.refresh(true)} />
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 22, fontWeight: '700', color: '#102a43' },
  title: { fontSize: 16, fontWeight: '700', color: '#102a43' },
  subTitle: { fontSize: 14, fontWeight: '600', color: '#243b53', marginTop: 6 },
  meta: { fontSize: 13, color: '#334e68', lineHeight: 19 },
  card: { backgroundColor: '#fff', borderRadius: 10, padding: 12, gap: 8, borderWidth: 1, borderColor: '#d9e2ec' },
  summary: { gap: 4, paddingTop: 6, borderTopWidth: 1, borderTopColor: '#e4e7eb' },
  itemBox: { backgroundColor: '#f7fafc', borderRadius: 8, padding: 10, gap: 6, borderWidth: 1, borderColor: '#d9e2ec' },
  quickBox: { backgroundColor: '#f0f4f8', borderRadius: 8, padding: 8, gap: 6 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  field: { gap: 4 },
  label: { fontSize: 13, fontWeight: '600', color: '#334e68' },
  input: {
    borderWidth: 1, borderColor: '#bcccdc', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8,
    backgroundColor: '#fff', color: '#102a43',
  },
  multiline: { minHeight: 72, textAlignVertical: 'top' },
  invalid: { borderColor: '#b42318' },
  fieldError: { fontSize: 12, color: '#b42318' },
});
