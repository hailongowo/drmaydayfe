import { Overlay } from '../ui/Overlay';
import { FocusedInput } from '../ui/FocusedInput';
import { formatVietnameseDateTime } from '../ui/vietnameseDate';
import { colors } from '../ui/theme';
import { useRememberedState, useScreenPanel } from '../ui/screenNavigation';
import { useState, useSyncExternalStore } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import {
  canAcceptRecord, canClassifyRecord, canCompleteRecord, canCreateOrEditRecord, canDeleteRecord,
  canListRecords, familyHistoryLabels, familyHistoryValues, recordStatuses, recordTypes, treatmentOutcomes,
} from './contracts';
import type {
  CreateRecordInput, MedicalRecord, MedicalRecordIssue, RecordStatus, RecordType, TreatmentOutcome, UpdateRecordInput,
} from './contracts';
import type { MedicalRecordsFeature } from './state';
import { formatDiagnosisSummary } from '../diagnoses/contracts';
import { examTypeLabels } from '../encounters/contracts';
import type { IntakeRecordSummary } from '../patient-intake/contracts';

type ActionProps = { label: string; onPress: () => void; disabled?: boolean; pending?: boolean; secondary?: boolean };

const typeLabels: Record<RecordType, string> = { CAP: 'Cấp tính (CAP)', MAN: 'Mạn tính (MAN)' };
const statusLabels: Record<RecordStatus, string> = {
  draft: 'Nháp', pending: 'Chờ xử lý', in_progress: 'Đang khám', completed: 'Hoàn tất', cancelled: 'Đã hủy',
};
const initialRecordStatuses = ['draft', 'pending'] as const;
const treatmentOutcomeLabels: Record<TreatmentOutcome, string> = {
  'Khoi benh': 'Khỏi bệnh', Do: 'Đỡ', 'Khong do': 'Không đỡ',
  'Nang hon': 'Nặng hơn', Chet: 'Chết', 'Bien chung': 'Biến chứng',
};
const issueMessages: Record<MedicalRecordIssue, string> = {
  validation: 'Chọn bệnh nhân và loại bệnh án hợp lệ.',
  data: 'Không đọc được dữ liệu hồ sơ từ dịch vụ.',
  offline: 'Cần kết nối mạng để thực hiện thao tác này.',
  unsent: 'Chưa ghi hồ sơ lên hệ thống. Bạn có thể gửi lại.',
  'offline-after': 'Mất kết nối sau khi gửi dữ liệu.',
  expired: 'Phiên đăng nhập đã hết hạn.',
  forbidden: 'Bạn không có quyền thực hiện thao tác này.',
  missing: 'Không tìm thấy hồ sơ hoặc người bệnh.',
  server: 'Dịch vụ tạm thời gián đoạn.',
  'active-conflict': 'Bệnh nhân đã có hồ sơ bệnh án đang hoạt động (4006).',
  'child-conflict': 'Không thể xóa vì hồ sơ vẫn còn dữ liệu con (4007).',
  'accept-conflict': 'Hồ sơ đã có bác sĩ khác tiếp nhận hoặc không thể nhận ca.',
  'already-completed': 'Hồ sơ đã hoàn tất, không thể chốt lại (4003).',
  uncertain: 'Chưa xác nhận kết quả tạo hồ sơ. Hãy tra cứu lại trước khi gửi lại.',
  unsupported: 'Thao tác này hiện chưa khả dụng.',
  storage: 'Không thể cập nhật bộ nhớ đệm trên thiết bị.',
  timeout: 'Yêu cầu quá thời gian chờ. Vui lòng thử lại.',
};

const emptyCreateForm = (patientId = ''): CreateRecordInput => ({
  patientId,
  loaiBenhAn: 'MAN',
  trangThai: 'draft',
  chanDoanTuyenTruoc: '',
  chanDoanBanDauPhongKham: '',
  thoiGianKhoiPhatTuan: '',
  ngayBatDauDieuTriNgoaiTru: '',
  ngayKetThucDieuTriNgoaiTru: '',
  ketQuaDieuTriBaoHiem: '',
  tienSuGiaDinh: '',
  tienSuGiaDinhGhiRo: '',
});

function Field({
  label, value, onChange, mode = 'text', disabled = false, multiline = false,
}: {
  label: string; value: string; onChange: (value: string) => void;
  mode?: 'text' | 'numeric'; disabled?: boolean; multiline?: boolean;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <FocusedInput
        accessibilityLabel={label}
        style={[styles.input, multiline && styles.multiline]}
        value={value}
        onChangeText={onChange}
        inputMode={mode}
        editable={!disabled}
        multiline={multiline}
        autoCorrect={false}
        autoComplete="off"
      />
    </View>
  );
}

export function MedicalRecordsScreen({
  feature, openEncounters, openExam, openDynamicForms, openClinicalHistory, openDiagnoses, openDailyScores,
  openLabs, openPrescriptions, openAttachments, openLesionTracking, intakeRecords, openIntakeRecord, Action, Feedback,
}: {
  feature: MedicalRecordsFeature;
  intakeRecords?: readonly IntakeRecordSummary[];
  openIntakeRecord?: (record: IntakeRecordSummary) => void;
  openEncounters?: (recordId: string, label?: string) => void;
  openExam?: (examId: string, recordId?: string) => void;
  openDynamicForms?: (recordId: string, templateId?: string, label?: string, recordStatus?: string) => void;
  openClinicalHistory?: (recordId: string, label?: string) => void;
  openDailyScores?: (recordId: string) => void;
  openDiagnoses?: (recordId: string, loaiBenhAn: RecordType, label?: string) => void;
  openAttachments?: (recordId: string, label?: string) => void;
  openLesionTracking?: (recordId: string, label?: string) => void;
  openLabs?: (target: {
    examId: string;
    recordId: string;
    subtype: RecordType;
    patientId?: string;
    assignedDoctorId?: string;
    origin: 'medical-records';
  }) => void;
  openPrescriptions?: (target: {
    examId: string;
    recordId: string;
    patientId?: string;
    assignedDoctorId?: string;
    origin: 'records';
  }) => void;
  Action: ComponentType<ActionProps>;
  Feedback: ComponentType<{ children: ReactNode; error?: boolean }>;
}) {
  const state = useSyncExternalStore(feature.subscribe, feature.getSnapshot);
  const [filters, setFilters] = useState<typeof state.query>();
  const [creating, setCreating] = useState(false);
  const [createForm, setCreateForm] = useState<CreateRecordInput>(() => emptyCreateForm(state.query.patientId ?? ''));
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState<UpdateRecordInput>({});
  const [instructions, setInstructions] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [classifyAnswers, setClassifyAnswers] = useState<Record<string, string>>({});

  const isStaff = canListRecords(state.role);
  const [historyFrom, setHistoryFrom] = useRememberedState<string | undefined>('history-from', undefined);
  const [detailFrom, setDetailFrom] = useRememberedState<string | undefined>('detail-from', undefined);
  const closePanel = () => {
    if (confirmDelete) setConfirmDelete(false);
    else if (editing) setEditing(false);
    else if (creating) setCreating(false);
    else if (state.view === 'classify') { feature.closeClassify(); setClassifyAnswers({}); }
    else if (state.view === 'detail' && detailFrom) { void feature.loadHistory(detailFrom); setDetailFrom(undefined); }
    else if (state.view === 'history' && historyFrom) { void feature.openDetail(historyFrom); setHistoryFrom(undefined); }
    else if (state.view === 'history' && state.selectedExam) feature.clearSelectedExam();
    else if (state.view === 'detail') feature.closeDetail();
    else if (isStaff) feature.openList();
  };
  const hasPanel = Boolean(creating || editing || confirmDelete || (state.view === 'history' && state.selectedExam) ||
    (state.view !== 'list' && (isStaff || state.view !== 'history')));
  useScreenPanel({ id: `${state.view}/${state.detailRecordId ?? ''}${creating ? '/new' : ''}`,
    busy: state.busy, detail: hasPanel, back: hasPanel ? closePanel : undefined,
    dirty: Boolean(!confirmDelete && (creating || editing || (state.view === 'classify' && Object.keys(classifyAnswers).length))),
  });
  const canWrite = canCreateOrEditRecord(state.role);
  const canDelete = canDeleteRecord(state.role);
  const canAccept = state.source === 'mock' && canAcceptRecord(state.role);
  const canComplete = state.source === 'mock' && canCompleteRecord(state.role);
  const canClassify = state.source === 'mock' && canClassifyRecord(state.role);
  const writeBlocked = !state.online || Boolean(state.busy);

  const applyFilter = (change: Partial<typeof state.query>) => {
    void feature.search({ ...state.query, page: 1, ...change });
  };

  const openEdit = (record: MedicalRecord) => {
    setEditForm({
      trangThai: record.trangThai,
      chanDoanTuyenTruoc: record.chanDoanTuyenTruoc ?? '',
      chanDoanBanDauPhongKham: record.chanDoanBanDauPhongKham ?? '',
      thoiGianKhoiPhatTuan: record.thoiGianKhoiPhatTuan !== undefined ? String(record.thoiGianKhoiPhatTuan) : '',
      ngayBatDauDieuTriNgoaiTru: record.ngayBatDauDieuTriNgoaiTru ?? '',
      ngayKetThucDieuTriNgoaiTru: record.ngayKetThucDieuTriNgoaiTru ?? '',
      ketQuaDieuTriBaoHiem: record.ketQuaDieuTriBaoHiem ?? '',
      tienSuGiaDinh: record.tienSuGiaDinh ?? '',
      tienSuGiaDinhGhiRo: record.tienSuGiaDinhGhiRo ?? '',
    });
    setEditing(true);
    setConfirmDelete(false);
  };

  return (
    <>
      <Text accessibilityRole="header" style={styles.title}>
        {isStaff ? 'Hồ sơ bệnh án' : 'Lịch sử hồ sơ'}
      </Text>
      <View style={styles.row}>
        {isStaff && state.view !== 'list' && (
          <Action label="Danh sách hồ sơ" secondary onPress={() => { setEditing(false); setConfirmDelete(false); feature.openList(); }} />
        )}
        {canClassify && state.view !== 'classify' && (
          <Action label={`Phân loại mẫu`} secondary disabled={!state.online}
            onPress={() => { setClassifyAnswers({}); void feature.loadClassifyQuestions(); }} />
        )}
      </View>

      {state.notice && <Feedback>{state.notice}</Feedback>}
      {state.writeIssue && <Feedback error>{issueMessages[state.writeIssue]}</Feedback>}

      {state.view === 'list' && isStaff && (
        <>
          {state.handoffPatientName && (
            <View style={styles.card}>
              <Text style={styles.label}>
                {`Đang lọc từ Tìm bệnh nhân: ${state.handoffPatientName} (Mã người #${state.query.patientId ?? ''})`}
              </Text>
              <View style={styles.row}>
                {state.query.patientId && (
                  <Action label="Xem lịch sử phiên khám" secondary
                    onPress={() => void feature.loadHistory(state.query.patientId!)} />
                )}
              </View>
            </View>
          )}

          <View style={styles.row}>
            <Action label="Bộ lọc" secondary onPress={() => setFilters(state.query)} />
            <Action label="Xóa bộ lọc" secondary onPress={() => {
              feature.clearPatientHandoff();
              applyFilter({ patientId: undefined, loaiBenhAn: undefined, trangThai: undefined });
            }} />
          </View>
          {filters && <Overlay title="Bộ lọc bệnh án" close={() => setFilters(undefined)}>
            <Field label="Mã bệnh nhân" mode="numeric" value={filters.patientId ?? ''}
              onChange={(patientId) => setFilters({ ...filters, patientId: patientId.trim() || undefined })} />
            <Text style={styles.label}>Loại bệnh án</Text>
            <View style={styles.row}>
              <Action label="Tất cả" secondary={filters.loaiBenhAn !== undefined}
                onPress={() => setFilters({ ...filters, loaiBenhAn: undefined })} />
              {recordTypes.map((type) => (
                <Action key={type} label={type} secondary={filters.loaiBenhAn !== type}
                  onPress={() => setFilters({ ...filters, loaiBenhAn: type })} />
              ))}
            </View>
            <Text style={styles.label}>Trạng thái</Text>
            <View style={styles.row}>
              <Action label="Tất cả" secondary={filters.trangThai !== undefined}
                onPress={() => setFilters({ ...filters, trangThai: undefined })} />
              {recordStatuses.map((status) => (
                <Action key={status} label={statusLabels[status]} secondary={filters.trangThai !== status}
                  onPress={() => setFilters({ ...filters, trangThai: status })} />
              ))}
            </View>
            <Action label="Áp dụng" onPress={() => {
              if (filters.patientId !== state.query.patientId) feature.clearPatientHandoff();
              applyFilter({ ...filters, page: 1 });
              setFilters(undefined);
            }} />
          </Overlay>}

          {!state.online && <Feedback>{state.page ? 'Đang xem bản đã lưu.' : 'Bạn đang ngoại tuyến.'}</Feedback>}
          {state.online && state.cached && state.page && <Feedback>Đang xem bản đã lưu.</Feedback>}
          {state.page && <Feedback>{`Tải lúc ${formatVietnameseDateTime(state.page.fetchedAt)}`}</Feedback>}
          {state.reading && <ActivityIndicator accessibilityLabel="Đang tải danh sách hồ sơ" />}
          {state.issue && <Feedback error>{issueMessages[state.issue]}</Feedback>}
          {state.online && state.issue && state.issue !== 'validation' && (
            <Action label="Thử lại" secondary onPress={() => void feature.refreshList(true)} />
          )}
          {!state.reading && !state.online && !state.page && !state.issue && (
            <Feedback>Chưa có dữ liệu trên thiết bị.</Feedback>
          )}
          {state.page && state.page.totalElements === 0 && <Feedback>Chưa có dữ liệu.</Feedback>}

          {state.page && state.page.totalElements > 0 && (
            <View style={styles.card}>
              {state.page.rows.map((record) => (
                <View key={record.recordId} style={styles.item}>
                  <Text style={styles.itemTitle}>
                    {`Hồ sơ #${record.recordId} · ${typeLabels[record.loaiBenhAn]}`}
                  </Text>
                  <Text style={styles.label}>
                    {`${record.hoTen ?? `Người bệnh #${record.patientId}`} · ${statusLabels[record.trangThai]}`}
                  </Text>
                  <View style={styles.row}>
                    <Action label="Chi tiết" secondary onPress={() => { setDetailFrom(undefined); void feature.openDetail(record.recordId); }} />
                    <Action label="Lịch sử phiên" secondary onPress={() => void feature.loadHistory(record.patientId)} />
                  </View>
                </View>
              ))}
              <Text style={styles.label}>
                {`Trang ${state.query.page}/${Math.max(1, state.page.totalPages)} · ${state.page.totalElements} hồ sơ`}
              </Text>
              <View style={styles.row}>
                <Action label="Trang trước" secondary disabled={state.query.page <= 1}
                  onPress={() => void feature.search({ ...state.query, page: state.query.page - 1 })} />
                <Action label="Trang sau" secondary disabled={state.query.page >= Math.max(1, state.page.totalPages)}
                  onPress={() => void feature.search({ ...state.query, page: state.query.page + 1 })} />
              </View>
            </View>
          )}

          {state.unconfirmedCreate && canWrite && (
            <Action label="Tra cứu kết quả tạo hồ sơ" pending={state.busy} disabled={writeBlocked}
              onPress={() => void feature.reconcileCreate().then((found) => {
                if (found) { setCreating(false); setCreateForm(emptyCreateForm(state.query.patientId ?? '')); }
              })} />
          )}

          {canWrite && !creating && !state.unconfirmedCreate && (
            <Action label="Tạo hồ sơ bệnh án" disabled={writeBlocked} onPress={() => {
              setCreateForm(emptyCreateForm(state.query.patientId ?? ''));
              setCreating(true);
            }} />
          )}

          {canWrite && creating && (
            <View style={styles.card}>
              <Text accessibilityRole="header" style={styles.subtitle}>Tạo hồ sơ bệnh án</Text>
              <Field label="Mã bệnh nhân (bắt buộc)" mode="numeric" value={createForm.patientId} disabled={writeBlocked}
                onChange={(patientId) => setCreateForm((f) => ({ ...f, patientId }))} />
              <Text style={styles.label}>Loại bệnh án (bắt buộc)</Text>
              <View style={styles.row}>
                {recordTypes.map((type) => (
                  <Action key={type} label={typeLabels[type]} secondary={createForm.loaiBenhAn !== type}
                    disabled={writeBlocked} onPress={() => setCreateForm((f) => ({ ...f, loaiBenhAn: type }))} />
                ))}
              </View>
              <Text style={styles.label}>Trạng thái hồ sơ</Text>
              <View style={styles.row}>
                {initialRecordStatuses.map((status) => (
                  <Action key={status} label={statusLabels[status]} secondary={createForm.trangThai !== status}
                    disabled={writeBlocked} onPress={() => setCreateForm((f) => ({ ...f, trangThai: status }))} />
                ))}
              </View>
              <Field label="Chẩn đoán tuyến trước" value={createForm.chanDoanTuyenTruoc ?? ''} disabled={writeBlocked}
                onChange={(chanDoanTuyenTruoc) => setCreateForm((f) => ({ ...f, chanDoanTuyenTruoc }))} />
              <Field label="Chẩn đoán ban đầu phòng khám" value={createForm.chanDoanBanDauPhongKham ?? ''} disabled={writeBlocked}
                onChange={(chanDoanBanDauPhongKham) => setCreateForm((f) => ({ ...f, chanDoanBanDauPhongKham }))} />
              <Field label="Thời gian khởi phát (tuần)" mode="numeric" value={createForm.thoiGianKhoiPhatTuan ?? ''}
                disabled={writeBlocked} onChange={(thoiGianKhoiPhatTuan) => setCreateForm((f) => ({ ...f, thoiGianKhoiPhatTuan }))} />
              <Text style={styles.label}>Tiền sử gia đình</Text>
              <View style={styles.row}>
                {familyHistoryValues.map((value) => (
                  <Action key={value} label={familyHistoryLabels[value]} secondary={createForm.tienSuGiaDinh !== value} disabled={writeBlocked}
                    onPress={() => setCreateForm((f) => ({
                      ...f,
                      tienSuGiaDinh: f.tienSuGiaDinh === value ? '' : value,
                      tienSuGiaDinhGhiRo: value === 'Co' ? f.tienSuGiaDinhGhiRo : '',
                    }))} />
                ))}
              </View>
              {createForm.tienSuGiaDinh === 'Co' && (
                <Field label="Ghi rõ tiền sử gia đình (bắt buộc)" value={createForm.tienSuGiaDinhGhiRo ?? ''}
                  disabled={writeBlocked} onChange={(tienSuGiaDinhGhiRo) => setCreateForm((f) => ({ ...f, tienSuGiaDinhGhiRo }))} />
              )}
              <View style={styles.row}>
                <Action label="Lưu hồ sơ" pending={state.busy} disabled={writeBlocked || Boolean(state.unconfirmedCreate)}
                  onPress={() => void feature.create(createForm).then((created) => {
                    if (created) { setCreating(false); setCreateForm(emptyCreateForm(state.query.patientId ?? '')); }
                  })} />
                <Action label="Đóng" secondary disabled={state.busy} onPress={() => setCreating(false)} />
              </View>
            </View>
          )}
        </>
      )}

      {state.view === 'detail' && (
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.subtitle}>
            {`Chi tiết hồ sơ #${state.detailRecordId ?? ''}`}
          </Text>
          {!state.online && <Feedback>{state.detail ? 'Đang xem bản đã lưu.' : 'Bạn đang ngoại tuyến.'}</Feedback>}
          {state.detail && <Feedback>{`Tải lúc ${formatVietnameseDateTime(state.detail.fetchedAt)}`}</Feedback>}
          {state.detailReading && <ActivityIndicator accessibilityLabel="Đang tải chi tiết hồ sơ" />}
          {state.detailIssue && <Feedback error>{issueMessages[state.detailIssue]}</Feedback>}
          {state.online && state.detailIssue && state.detailRecordId && (
            <Action label="Thử lại" secondary onPress={() => void feature.openDetail(state.detailRecordId!, true)} />
          )}
          {!state.detailReading && !state.online && !state.detail && !state.detailIssue && (
            <Feedback>Chưa có dữ liệu trên thiết bị.</Feedback>
          )}

          {state.detail && (
            <>
              <Text style={styles.itemTitle}>
                {`${state.detail.record.hoTen ?? `Người bệnh #${state.detail.record.patientId}`} · ${typeLabels[state.detail.record.loaiBenhAn]}`}
              </Text>
              <Text style={styles.label}>{`Trạng thái: ${statusLabels[state.detail.record.trangThai]}`}</Text>
              {state.detail.record.chanDoanTuyenTruoc && (
                <Text style={styles.label}>{`Chẩn đoán tuyến trước: ${state.detail.record.chanDoanTuyenTruoc}`}</Text>
              )}
              {state.detail.record.chanDoanBanDauPhongKham && (
                <Text style={styles.label}>{`Chẩn đoán phòng khám: ${state.detail.record.chanDoanBanDauPhongKham}`}</Text>
              )}
              {state.detail.record.ketQuaDieuTriBaoHiem && (
                <Text style={styles.label}>{`Kết quả BHYT: ${treatmentOutcomeLabels[state.detail.record.ketQuaDieuTriBaoHiem]}`}</Text>
              )}
              {state.detail.record.assignedDoctorId && (
                <Text style={styles.label}>{`Bác sĩ tiếp nhận: #${state.detail.record.assignedDoctorId}`}</Text>
              )}
              {state.detail.record.instructions && (
                <Text style={styles.label}>{`Dặn dò chốt hồ sơ: ${state.detail.record.instructions}`}</Text>
              )}
              {state.summary && (
                <Text style={styles.label}>{`${state.summary.patientName} · ${statusLabels[state.summary.status as keyof typeof statusLabels] ?? state.summary.status}`}</Text>
              )}
              <View style={styles.item}>
                <Text style={styles.label}>A0 · Chẩn đoán chuyên môn (chỉ đọc từ §6)</Text>
                {(() => {
                  const lines = formatDiagnosisSummary(state.detail!.diagnosis, state.detail!.record.loaiBenhAn);
                  if (lines.length === 0) {
                    return <Text style={styles.label}>Chưa có dữ liệu chẩn đoán.</Text>;
                  }
                  return lines.map((line) => <Text key={line} style={styles.label}>{`• ${line}`}</Text>);
                })()}
              </View>
              <Text style={styles.label}>
                {`Tiền sử bản thân: ${state.detail.selfHistory ? 'Đã ghi nhận' : 'Chưa có dữ liệu'}`}
              </Text>
              <Text style={styles.label}>
                {`Dị ứng / Đợt trước / Nhiễm trùng: ${
                  state.detail.allergyContext || state.detail.previousEpisodes || state.detail.infectionStatus
                    ? 'Đã ghi nhận'
                    : 'Chưa có dữ liệu'
                }`}
              </Text>

              <View style={styles.row}>
                <Action label="Lịch sử phiên khám" secondary
                  onPress={() => { setHistoryFrom(state.detail!.record.recordId); void feature.loadHistory(state.detail!.record.patientId); }} />
                {openEncounters && (
                  <Action label="Phiên khám"
                    onPress={() => openEncounters(
                      state.detail!.record.recordId,
                      `Hồ sơ #${state.detail!.record.recordId} (${typeLabels[state.detail!.record.loaiBenhAn]})`,
                    )} />
                )}
                {openDynamicForms && (
                  <Action label={`Biểu mẫu hồ sơ`} secondary
                    onPress={() => openDynamicForms(
                      state.detail!.record.recordId,
                      state.source === 'mock'
                        ? (state.detail!.record.loaiBenhAn === 'CAP' ? '2' : '1')
                        : (state.detail!.record.loaiBenhAn === 'CAP' ? 'TMPL_URT_ACUTE' : 'TMPL_URT_CHRONIC'),
                      `Hồ sơ #${state.detail!.record.recordId} (${typeLabels[state.detail!.record.loaiBenhAn]})`,
                      state.detail!.record.trangThai,
                    )} />
                )}
                {openClinicalHistory && (
                  <Action label="Bệnh sử" secondary
                    onPress={() => openClinicalHistory(
                      state.detail!.record.recordId,
                      `Hồ sơ #${state.detail!.record.recordId} (${typeLabels[state.detail!.record.loaiBenhAn]})`,
                    )} />
                )}
                {openDailyScores && state.detail.record.loaiBenhAn === 'MAN' && (
                  <Action label="Nhật ký điểm" secondary onPress={() => openDailyScores(state.detail!.record.recordId)} />
                )}
                {openDiagnoses && (
                  <Action label="Chẩn đoán" secondary
                    onPress={() => openDiagnoses(
                      state.detail!.record.recordId,
                      state.detail!.record.loaiBenhAn,
                      `Hồ sơ #${state.detail!.record.recordId} (${typeLabels[state.detail!.record.loaiBenhAn]})`,
                    )} />
                )}
                {openAttachments && (
                  <Action label="Kho ảnh hồ sơ" secondary
                    onPress={() => openAttachments(
                      state.detail!.record.recordId,
                      `Hồ sơ #${state.detail!.record.recordId} (${typeLabels[state.detail!.record.loaiBenhAn]})`,
                    )} />
                )}
                {openLesionTracking && state.detail.record.loaiBenhAn === 'MAN' && (
                  <Action label="Nhật ký đợt tổn thương" secondary
                    onPress={() => openLesionTracking(
                      state.detail!.record.recordId,
                      `Hồ sơ #${state.detail!.record.recordId} (${typeLabels[state.detail!.record.loaiBenhAn]})`,
                    )} />
                )}
                {canWrite && !editing && !state.detail.record.completedAt && (
                  <Action label="Cập nhật" secondary disabled={writeBlocked}
                    onPress={() => openEdit(state.detail!.record)} />
                )}
                {canAccept && state.detail.record.trangThai === 'pending' && (
                  <Action label={`Nhận ca`} pending={state.busy} disabled={writeBlocked}
                    onPress={() => void feature.accept(state.detail!.record.recordId)} />
                )}
                {canDelete && !confirmDelete && (
                  <Action label="Xóa hồ sơ" secondary disabled={writeBlocked} onPress={() => setConfirmDelete(true)} />
                )}
              </View>

              {canDelete && confirmDelete && (
                <View style={styles.item}>
                  <Feedback error>Xác nhận xóa hồ sơ này? Hồ sơ còn dữ liệu con sẽ bị từ chối (4007).</Feedback>
                  <View style={styles.row}>
                    <Action label="Xác nhận xóa" pending={state.busy} disabled={writeBlocked}
                      onPress={() => void feature.remove(state.detail!.record.recordId).then((ok) => {
                        if (ok) setConfirmDelete(false);
                      })} />
                    <Action label="Hủy" secondary disabled={state.busy} onPress={() => setConfirmDelete(false)} />
                  </View>
                </View>
              )}

              {canComplete && state.detail.record.trangThai === 'in_progress' &&
                (state.detail.record.assignedDoctorId || state.role === 'admin') && (
                <View style={styles.item}>
                  <Field label={`Dặn dò khi chốt hồ sơ`} multiline value={instructions} disabled={writeBlocked}
                    onChange={setInstructions} />
                  <Action label={`Chốt hồ sơ`} pending={state.busy} disabled={writeBlocked}
                    onPress={() => void feature.complete(state.detail!.record.recordId, instructions).then((ok) => {
                      if (ok) setInstructions('');
                    })} />
                </View>
              )}

              {canWrite && editing && (
                <View style={styles.item}>
                  <Text style={styles.subtitle}>Cập nhật hồ sơ</Text>
                  <Text style={styles.label}>Trạng thái</Text>
                  <View style={styles.row}>
                    {recordStatuses.map((status) => (
                      <Action key={status} label={statusLabels[status]} secondary={editForm.trangThai !== status}
                        disabled={writeBlocked} onPress={() => setEditForm((f) => ({ ...f, trangThai: status }))} />
                    ))}
                  </View>
                  <Field label="Chẩn đoán tuyến trước" value={editForm.chanDoanTuyenTruoc ?? ''} disabled={writeBlocked}
                    onChange={(chanDoanTuyenTruoc) => setEditForm((f) => ({ ...f, chanDoanTuyenTruoc }))} />
                  <Field label="Chẩn đoán ban đầu phòng khám" value={editForm.chanDoanBanDauPhongKham ?? ''} disabled={writeBlocked}
                    onChange={(chanDoanBanDauPhongKham) => setEditForm((f) => ({ ...f, chanDoanBanDauPhongKham }))} />
                  <Text style={styles.label}>Kết quả điều trị BHYT</Text>
                  <View style={styles.row}>
                    {treatmentOutcomes.map((outcome) => (
                      <Action key={outcome} label={treatmentOutcomeLabels[outcome]} secondary={editForm.ketQuaDieuTriBaoHiem !== outcome}
                        disabled={writeBlocked}
                        onPress={() => setEditForm((f) => ({ ...f, ketQuaDieuTriBaoHiem: f.ketQuaDieuTriBaoHiem === outcome ? '' : outcome }))} />
                    ))}
                  </View>
                  <View style={styles.row}>
                    <Action label="Lưu cập nhật" pending={state.busy} disabled={writeBlocked}
                      onPress={() => void feature.updateRecord(state.detail!.record.recordId, editForm).then((saved) => {
                        if (saved) setEditing(false);
                      })} />
                    <Action label="Hủy" secondary disabled={state.busy} onPress={() => setEditing(false)} />
                  </View>
                </View>
              )}
            </>
          )}
        </View>
      )}

      {state.view === 'history' && intakeRecords?.some((record) => record.status !== 'draft') && (
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.subtitle}>Hồ sơ đã khai</Text>
          {intakeRecords.filter((record) => record.status !== 'draft').map((record) => (
            <View key={record.recordId} style={styles.item}>
              <Text style={styles.itemTitle}>{`Hồ sơ #${record.recordId} · ${typeLabels[record.branch === 'A' ? 'CAP' : 'MAN']}`}</Text>
              <Text style={styles.label}>{statusLabels[record.status]}</Text>
              {openIntakeRecord && <Action label="Mở hồ sơ đã khai" secondary onPress={() => openIntakeRecord(record)} />}
            </View>
          ))}
        </View>
      )}

      {state.view === 'history' && (
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.subtitle}>
            {`Lịch sử phiên khám${state.historyPatientId ? ` · Người bệnh #${state.historyPatientId}` : ''}`}
          </Text>
          {!state.online && <Feedback>{state.history ? 'Đang xem bản đã lưu.' : 'Bạn đang ngoại tuyến.'}</Feedback>}
          {state.history && <Feedback>{`Tải lúc ${formatVietnameseDateTime(state.history.fetchedAt)}`}</Feedback>}
          {state.historyReading && <ActivityIndicator accessibilityLabel="Đang tải lịch sử phiên khám" />}
          {state.historyIssue && <Feedback error>{issueMessages[state.historyIssue]}</Feedback>}
          {state.online && state.historyIssue && state.historyPatientId && (
            <Action label="Thử lại" secondary onPress={() => void feature.loadHistory(state.historyPatientId!, true)} />
          )}
          {!state.historyReading && !state.historyPatientId && (
            <Feedback>Đang chờ thông tin mã người bệnh từ hồ sơ cá nhân.</Feedback>
          )}
          {!state.historyReading && !state.online && !state.history && !state.historyIssue && state.historyPatientId && (
            <Feedback>Chưa có dữ liệu trên thiết bị.</Feedback>
          )}
          {state.history && state.history.items.length === 0 && <Feedback>Chưa có phiên khám nào.</Feedback>}
          {state.history && state.history.items.map((item) => (
            <View key={item.examId} style={styles.item}>
              <Text style={styles.itemTitle}>
                {`Phiên #${item.examId} · Lần ${item.lanKhamThu} (${item.loaiPhienKham ? (examTypeLabels.get(item.loaiPhienKham) ?? item.loaiPhienKham) : item.loaiBenhAn})`}
              </Text>
              <Text style={styles.label}>
                {`Hồ sơ #${item.recordId} · Ngày khám: ${formatVietnameseDateTime(item.ngayKham) || '—'}${item.ngayHenTaiKham ? ` · Hẹn: ${formatVietnameseDateTime(item.ngayHenTaiKham)}` : ''}`}
              </Text>
              <View style={styles.row}>
                <Action label="Chọn phiên" secondary={state.selectedExam?.examId !== item.examId}
                  onPress={() => feature.selectExam(item.examId)} />
                {openExam && (
                  <Action label="Mở phiên" onPress={() => openExam(item.examId, item.recordId)} />
                )}
                {openLabs && (
                  <Action label="Cận lâm sàng" secondary onPress={() => openLabs({
                    examId: item.examId,
                    recordId: item.recordId,
                    subtype: item.loaiBenhAn,
                    patientId: state.historyPatientId,
                    assignedDoctorId: item.maBacSi,
                    origin: 'medical-records',
                  })} />
                )}
                {openPrescriptions && (
                  <Action label="Đơn thuốc" secondary onPress={() => openPrescriptions({
                    examId: item.examId,
                    recordId: item.recordId,
                    patientId: state.historyPatientId,
                    assignedDoctorId: item.maBacSi,
                    origin: 'records',
                  })} />
                )}
                <Action label="Mở hồ sơ" secondary onPress={() => {
                  setDetailFrom(state.historyPatientId);
                  void feature.openDetail(item.recordId);
                }} />
              </View>
            </View>
          ))}
          {state.selectedExam && (
            <View style={styles.item}>
              <Text style={styles.itemTitle}>{`Đang xem phiên #${state.selectedExam.examId}`}</Text>
              <Text style={styles.label}>
                {`Hồ sơ #${state.selectedExam.recordId} · ${typeLabels[state.selectedExam.loaiBenhAn]} · Lần ${state.selectedExam.lanKhamThu}`}
              </Text>
              <Text style={styles.label}>
                {`Ngày khám: ${formatVietnameseDateTime(state.selectedExam.ngayKham) || '—'} · Bác sĩ: ${state.selectedExam.maBacSi ?? '—'}`}
              </Text>
            </View>
          )}
        </View>
      )}

      {state.view === 'classify' && (
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.subtitle}>{`Phân loại mẫu hồ sơ`}</Text>
          {state.classifyReading && <ActivityIndicator accessibilityLabel="Đang tải câu hỏi phân loại" />}
          {state.classifyIssue && <Feedback error>{issueMessages[state.classifyIssue]}</Feedback>}
          {state.classifyQuestions && state.classifyQuestions.length === 0 && <Feedback>Chưa có câu hỏi phân loại.</Feedback>}
          {state.classifyQuestions?.map((question) => (
            <View key={question.questionId} style={styles.item}>
              <Text style={styles.label}>{question.questionText}</Text>
              <View style={styles.row}>
                {question.options.map((opt) => (
                  <Action key={opt.id} label={opt.optionText}
                    secondary={classifyAnswers[question.questionId] !== opt.optionValue}
                    onPress={() => setClassifyAnswers((prev) => ({ ...prev, [question.questionId]: opt.optionValue }))} />
                ))}
              </View>
            </View>
          ))}
          {state.classifyQuestions && state.classifyQuestions.length > 0 && (
            <Action label="Xác định mẫu hồ sơ" pending={state.busy} disabled={writeBlocked} onPress={() => {
              const answers = Object.entries(classifyAnswers).map(([question_id, option_value]) => ({ question_id, option_value }));
              void feature.classify(answers);
            }} />
          )}
          {state.classifyResult && (
            <>
              <Feedback>{`Mẫu phù hợp: ${state.classifyResult.templateName} (${state.classifyResult.templateId})`}</Feedback>
              {openDynamicForms && (
                <Action label={`Mở biểu mẫu đã phân loại`}
                  onPress={() => openDynamicForms(
                    state.detailRecordId ?? '61',
                    state.classifyResult!.templateId,
                    state.classifyResult!.templateName,
                  )} />
              )}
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
  item: { padding: 10, gap: 6, borderRadius: 10, backgroundColor: colors.item, borderWidth: 1, borderColor: colors.divider },
  itemTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  field: { gap: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  label: { color: colors.muted, fontSize: 14 },
  input: { borderColor: colors.border, borderWidth: 1, borderRadius: 8, padding: 9, minHeight: 48, color: colors.ink },
  multiline: { minHeight: 76, textAlignVertical: 'top' },
});
