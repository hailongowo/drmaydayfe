import { SectionTabs } from '../ui/Overlay';
import { FocusedInput } from '../ui/FocusedInput';
import { formatVietnameseDateTime } from '../ui/vietnameseDate';
import { colors } from '../ui/theme';
import { confirmDiscard, useRememberedState, useScreenPanel } from '../ui/screenNavigation';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import {
  adherenceOptions, canManageEncounters, canSubmitPatientFollowUp, doctorTabs,
  examTypeLabels, examTypes, isExamType, nonAdherenceReasons, responseOptions, todayIsoDate,
} from './contracts';
import type {
  AdherenceOption, CreateExamInput, DoctorTab, EncounterIssue, ExamType,
  PatientFollowUpInput, ResponseOption, UpdateExamInput,
} from './contracts';
import { createDraftKey, editDraftKey } from './state';
import type { EncountersFeature } from './state';
import { EncounterDateField } from './EncounterDateField';

type ActionProps = { label: string; onPress: () => void; disabled?: boolean; pending?: boolean; secondary?: boolean };

const tabLabels: Record<DoctorTab, string> = {
  A: 'A. Hành chính',
  B: 'B. Chuyên môn',
  D: 'D. Ảnh',
  C: 'C. Tái khám',
};

const nonAdherenceReasonLabels: Record<typeof nonAdherenceReasons[number], string> = {
  'Quen uong': 'Quên uống',
  'Thay do nen tu dung': 'Thấy đỡ nên tự dừng',
  'Tac dung phu': 'Tác dụng phụ',
  'Khong do': 'Không đỡ',
  'Khong mua duoc thuoc': 'Không mua được thuốc',
  'Ly do khac': 'Lý do khác',
};

const clinicalDetailLabels = new Map([
  ['co_san_phu', 'Có sẩn phù'],
  ['hien_tai_co_san_phu', 'Hiện tại có sẩn phù'],
  ['trong_dot_co_phu_mach', 'Trong đợt có phù mạch'],
  ['trieu_chung_da', 'Triệu chứng da'],
  ['San phu lan rong', 'Sẩn phù lan rộng'],
]);

function formatClinicalDetail(value: unknown): string {
  if (typeof value === 'boolean') return value ? 'Có' : 'Không';
  if (value == null || value === '') return 'Chưa có dữ liệu';
  if (Array.isArray(value)) return value.map(formatClinicalDetail).join(', ') || 'Chưa có dữ liệu';
  if (typeof value === 'object') {
    return Object.entries(value).map(([key, item]) =>
      `${clinicalDetailLabels.get(key) ?? key.replaceAll('_', ' ')}: ${formatClinicalDetail(item)}`
    ).join('\n') || 'Chưa có dữ liệu';
  }
  return typeof value === 'string' ? clinicalDetailLabels.get(value) ?? value : String(value);
}

const adherenceLabels: Record<AdherenceOption, string> = {
  'Dung deu': 'Có, dùng đều đặn đúng như đơn',
  'Khong deu': 'Có dùng nhưng không đều đặn',
  'Tu dung thuoc': 'Đã tự dừng thuốc giữa chừng',
  'Khong duoc ke don': 'Không được kê đơn ở lần trước',
};

const responseLabels: Record<ResponseOption, string> = {
  'Het han trieu chung': 'Hết hẳn triệu chứng',
  'Do nhieu': 'Đỡ nhiều',
  'Do mot phan': 'Đỡ một phần',
  'Khong do': 'Không đỡ',
  'Nang hon truoc': 'Nặng hơn trước',
};

const issueMessages: Record<EncounterIssue, string> = {
  validation: 'Kiểm tra ngày khám, ngày hẹn tái khám, lần khám và nhiệt độ đã nhập.',
  data: 'Không đọc được dữ liệu phiên khám từ dịch vụ.',
  offline: 'Cần kết nối mạng để thực hiện thao tác này.',
  unsent: 'Chưa gửi dữ liệu lên hệ thống. Bạn có thể thử lại.',
  'offline-after': 'Mất kết nối sau khi gửi. Hãy đối soát trước khi gửi lại.',
  expired: 'Phiên đăng nhập đã hết hạn.',
  forbidden: 'Bạn không có quyền thực hiện thao tác này.',
  missing: 'Không tìm thấy hồ sơ hoặc phiên khám.',
  server: 'Dịch vụ tạm thời gián đoạn.',
  'duplicate-sequence': 'Trùng số thứ tự lần khám trong cùng hồ sơ (4009).',
  uncertain: 'Chưa xác nhận kết quả. Hãy tải lại danh sách trước khi gửi lại.',
  storage: 'Không thể cập nhật bộ nhớ đệm trên thiết bị.',
  timeout: 'Yêu cầu quá thời gian chờ. Vui lòng thử lại.',
};

function examIssueMessage(issue: EncounterIssue, form: UpdateExamInput, fallbackDate: string) {
  if (issue !== 'validation') return issueMessages[issue];
  const examDate = form.ngayKham?.trim() || fallbackDate;
  const followUpDate = form.ngayHenTaiKham?.trim();
  if (followUpDate && followUpDate < examDate) return 'Ngày hẹn tái khám phải từ ngày khám trở đi.';
  const temperature = Number(form.sotNhietDoC);
  if (form.sot && (!Number.isFinite(temperature) || temperature <= 0)) return 'Nhập nhiệt độ lớn hơn 0 °C.';
  return issueMessages.validation;
}

function Field({
  label, value, onChange, mode = 'text', disabled = false, multiline = false, placeholder,
}: {
  label: string; value: string; onChange: (value: string) => void;
  mode?: 'text' | 'numeric'; disabled?: boolean; multiline?: boolean; placeholder?: string;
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
        placeholder={placeholder}
        autoCorrect={false}
        autoComplete="off"
      />
    </View>
  );
}

const emptyExamForm = (recordId: string): CreateExamInput => ({
  recordId,
  maPhongKham: '1',
  ngayKham: todayIsoDate(),
  lanKhamThu: '',
  loaiPhienKham: 'Tai kham',
  luuHuyetThanh: false,
  sot: false,
  sotNhietDoC: '',
  ngayHenTaiKham: '',
  tomTatBuoiKham: '',
  huongXuTriLanSau: '',
  danDo: '',
});

const emptyFollowUpForm = (): PatientFollowUpInput => ({
  tuanThu: 'Dung deu',
  lyDo: [],
  hasTacDungPhu: false,
  tacDungPhu: '',
  dapUng: 'Do mot phan',
  cauHoi: '',
  attachmentIds: [],
});

function useExamForm<T>(initial: () => T) {
  const [baseline, setBaseline] = useState(initial);
  const [value, setValue] = useState(baseline);
  const load = useCallback((next: T) => {
    setBaseline(next);
    setValue(next);
  }, []);
  return [value, setValue, load, JSON.stringify(value) !== JSON.stringify(baseline)] as const;
}

export function EncountersScreen({
  feature, openRecords, openClinicalHistory, openVitalSigns, openExamFindings, openDiagnoses, openLesionDetails,
  provocationEmployeeId, openProvocationTests, openActivityProms, openLabs, openPrescriptions, openAttachments, openLesionTracking, Action, Feedback,
}: {
  feature: EncountersFeature;
  openRecords?: () => void;
  openClinicalHistory?: (recordId: string, label?: string) => void;
  openVitalSigns?: (examId: string, label?: string, fever?: { sot: boolean; sotNhietDoC?: number }) => void;
  openExamFindings?: (examId: string, subtype: 'CAP' | 'MAN', label?: string) => void;
  openDiagnoses?: (recordId: string, loaiBenhAn: 'CAP' | 'MAN', label?: string, examId?: string) => void;
  openLesionDetails?: (examId: string, subtype: 'CAP' | 'MAN', label?: string) => void;
  provocationEmployeeId?: string;
  openActivityProms?: (target: { examId: string; recordId: string }) => void;
  openProvocationTests?: (target: { examId: string; recordId: string }) => void;
  openLabs?: (target: { examId: string; recordId: string; subtype: 'CAP' | 'MAN'; origin: 'encounters' }) => void;
  openPrescriptions?: (target: { examId: string; recordId: string; origin: 'encounters' }) => void;
  openAttachments?: (target: {
    recordId: string;
    examId?: string;
    purposeHint?: 'Anh ton thuong' | 'Anh tai kham';
    label?: string;
    origin: 'encounters';
  }) => void;
  openLesionTracking?: (target: {
    hoSoManId?: string;
    examId?: string;
    label?: string;
    origin: 'encounters';
  }) => void;
  Action: ComponentType<ActionProps>;
  Feedback: ComponentType<{ children: ReactNode; error?: boolean }>;
}) {
  const state = useSyncExternalStore(feature.subscribe, feature.getSnapshot);
  const isDoctor = canManageEncounters(state.role);
  const isPatient = state.source === 'mock' && canSubmitPatientFollowUp(state.role);
  const writeBlocked = !state.online || Boolean(state.busy);

  const [recordInput, setRecordInput] = useState(state.recordId);
  const [creating, setCreating] = useState(false);
  const [createForm, setCreateForm, loadCreateForm, createDirty] = useExamForm<CreateExamInput>(() => emptyExamForm(state.recordId));
  const [editForm, setEditForm, loadEditForm, editDirty] = useExamForm<CreateExamInput>(() => emptyExamForm(state.recordId));
  const [followUpForm, setFollowUpForm, loadFollowUpForm, followUpDirty] = useExamForm<PatientFollowUpInput>(() => emptyFollowUpForm());
  const [enteredDetail] = useRememberedState('entered-detail', state.view === 'detail');
  const dirty = creating ? createDirty : state.view === 'detail' && (editDirty || followUpDirty);
  const leaveForm = (close: () => void) => {
    if (state.busy) return;
    if (dirty) confirmDiscard(close);
    else close();
  };
  useScreenPanel({ id: `${state.view}/${state.examId ?? ''}/${state.activeTab}${creating ? '/new' : ''}`,
    busy: state.busy, detail: state.view === 'detail' || creating,
    dirty,
    back: creating ? () => setCreating(false) : state.view === 'detail' && !enteredDetail ? () => feature.backToList() : undefined,
  });

  useEffect(() => {
    setRecordInput(state.recordId);
  }, [state.recordId]);

  useEffect(() => {
    if (state.view === 'list' && state.examDraft && !state.examDraft.examId) {
      loadCreateForm({
        recordId: state.examDraft.recordId,
        maPhongKham: state.examDraft.maPhongKham,
        ngayKham: state.examDraft.ngayKham,
        lanKhamThu: state.examDraft.lanKhamThu,
        loaiPhienKham: state.examDraft.loaiPhienKham,
        luuHuyetThanh: state.examDraft.luuHuyetThanh,
        sot: state.examDraft.sot,
        sotNhietDoC: state.examDraft.sotNhietDoC,
        ngayHenTaiKham: state.examDraft.ngayHenTaiKham,
        tomTatBuoiKham: state.examDraft.tomTatBuoiKham,
        huongXuTriLanSau: state.examDraft.huongXuTriLanSau,
        danDo: state.examDraft.danDo,
      });
    }
  }, [state.view, state.examDraft, loadCreateForm]);

  useEffect(() => {
    if (state.view !== 'detail') return;
    if (state.examDraft && state.examDraft.examId === state.examId) {
      loadEditForm({
        recordId: state.examDraft.recordId,
        maPhongKham: state.examDraft.maPhongKham,
        ngayKham: state.examDraft.ngayKham,
        lanKhamThu: state.examDraft.lanKhamThu,
        loaiPhienKham: state.examDraft.loaiPhienKham,
        luuHuyetThanh: state.examDraft.luuHuyetThanh,
        sot: state.examDraft.sot,
        sotNhietDoC: state.examDraft.sotNhietDoC,
        ngayHenTaiKham: state.examDraft.ngayHenTaiKham,
        tomTatBuoiKham: state.examDraft.tomTatBuoiKham,
        huongXuTriLanSau: state.examDraft.huongXuTriLanSau,
        danDo: state.examDraft.danDo,
      });
    } else if (state.detail) {
      loadEditForm({
        recordId: state.detail.recordId,
        maPhongKham: state.detail.phongKham?.maPhongKham,
        ngayKham: state.detail.ngayKham,
        lanKhamThu: String(state.detail.lanKhamThu),
        loaiPhienKham: state.detail.loaiPhienKham,
        luuHuyetThanh: state.detail.luuHuyetThanh,
        sot: state.detail.sot,
        sotNhietDoC: state.detail.sotNhietDoC !== undefined ? String(state.detail.sotNhietDoC) : '',
        ngayHenTaiKham: state.detail.ngayHenTaiKham ?? '',
        tomTatBuoiKham: state.detail.tomTatBuoiKham ?? '',
        huongXuTriLanSau: state.detail.huongXuTriLanSau ?? '',
        danDo: state.detail.danDo ?? '',
      });
    }
  }, [state.view, state.examId, state.detail, state.examDraft, loadEditForm]);

  useEffect(() => {
    if (state.view !== 'detail') return;
    if (state.followUpDraft && state.followUpDraft.examId === state.examId) {
      loadFollowUpForm({
        tuanThu: state.followUpDraft.tuanThu,
        lyDo: state.followUpDraft.lyDo,
        hasTacDungPhu: state.followUpDraft.hasTacDungPhu,
        tacDungPhu: state.followUpDraft.tacDungPhu,
        dapUng: state.followUpDraft.dapUng,
        cauHoi: state.followUpDraft.cauHoi,
        attachmentIds: state.followUpDraft.attachmentIds,
      });
    } else if (state.followUp) {
      loadFollowUpForm({
        tuanThu: state.followUp.tuanThu,
        lyDo: state.followUp.lyDo,
        hasTacDungPhu: Boolean(state.followUp.tacDungPhu),
        tacDungPhu: state.followUp.tacDungPhu ?? '',
        dapUng: state.followUp.dapUng,
        cauHoi: state.followUp.cauHoi,
        attachmentIds: state.followUp.attachmentIds,
      });
    } else {
      loadFollowUpForm(emptyFollowUpForm());
    }
  }, [state.view, state.examId, state.followUp, state.followUpDraft, loadFollowUpForm]);

  const toggleReason = (reason: string) => {
    setFollowUpForm((prev) => ({
      ...prev,
      lyDo: prev.lyDo.includes(reason)
        ? prev.lyDo.filter((item) => item !== reason)
        : [...prev.lyDo, reason],
    }));
  };

  const addSimulatedPhoto = () => {
    setFollowUpForm((prev) => {
      const nextId = String(91 + prev.attachmentIds.length + 1);
      return { ...prev, attachmentIds: [...prev.attachmentIds, nextId] };
    });
  };

  return (
    <>
      <Text accessibilityRole="header" style={styles.title}>
        {isDoctor ? 'Phiên khám & Tái khám' : 'Dặn dò & Tái khám'}
      </Text>

      <View style={styles.row}>
        {openRecords && <Action label="Hồ sơ bệnh án" secondary onPress={openRecords} />}
        {state.view === 'detail' && (
          <Action label="Danh sách phiên" secondary onPress={() => leaveForm(() => feature.backToList())} />
        )}
      </View>

      {state.notice && <Feedback>{state.notice}</Feedback>}

      {state.view === 'list' && (
        <>
          <View style={styles.card}>
            {state.recordLabel && <Text style={styles.label}>{`Hồ sơ đang chọn: ${state.recordLabel}`}</Text>}
            <Field label="Mã hồ sơ bệnh án" mode="numeric" value={recordInput} onChange={setRecordInput} />
            {!recordInput.trim() && <Feedback>Chọn hồ sơ bệnh án hoặc nhập mã để xem các phiên khám.</Feedback>}
            {state.listIssue && <Feedback error>{issueMessages[state.listIssue]}</Feedback>}
            <Action
              label={state.online && state.listIssue && recordInput.trim() === state.recordId ? 'Thử lại' : 'Tải phiên khám'}
              disabled={!recordInput.trim() || state.listReading}
              onPress={() => {
                if (recordInput.trim() === state.recordId) void feature.loadList(state.recordId, true);
                else feature.openForRecord(recordInput);
              }}
            />
          </View>

          {!state.online && <Feedback>{state.list ? 'Đang xem bản đã lưu.' : 'Bạn đang ngoại tuyến.'}</Feedback>}
          {state.online && state.listCached && state.list && <Feedback>Đang xem bản đã lưu.</Feedback>}
          {state.list && <Feedback>{`Tải lúc ${formatVietnameseDateTime(state.list.fetchedAt)}`}</Feedback>}
          {state.listReading && <ActivityIndicator accessibilityLabel="Đang tải danh sách phiên khám" />}
          {!state.listReading && !state.online && !state.list && !state.listIssue && (
            <Feedback>Chưa có dữ liệu trên thiết bị.</Feedback>
          )}
          {state.list && state.list.items.length === 0 && <Feedback>Hồ sơ này chưa có phiên khám.</Feedback>}

          {state.list && state.list.items.length > 0 && (
            <View style={styles.card}>
              {state.list.items.map((item) => (
                <View key={item.examId} style={styles.item}>
                  <Text style={styles.itemTitle}>
                    {`Phiên #${item.examId} · Lần ${item.lanKhamThu} (${item.loaiPhienKham ? examTypeLabels.get(item.loaiPhienKham) : 'Chưa có loại phiên'})`}
                  </Text>
                  <Text style={styles.label}>
                    {`Ngày khám: ${formatVietnameseDateTime(item.ngayKham)} · BS: ${item.bacSi.hoTen} · ${item.phongKham?.tenPhongKham ?? 'Chưa phân phòng'}`}
                  </Text>
                  {item.ngayHenTaiKham && (
                    <Text style={styles.label}>{`Hẹn tái khám: ${formatVietnameseDateTime(item.ngayHenTaiKham)}`}</Text>
                  )}
                  {isDoctor && item.tomTatBuoiKham && (
                    <Text style={styles.label}>{`Tóm tắt nội bộ: ${item.tomTatBuoiKham}`}</Text>
                  )}
                  <Action label={isDoctor ? 'Xem chi tiết phiên khám' : 'Xem dặn dò & tái khám'} secondary
                    onPress={() => void feature.openExam(item.examId, item.recordId)} />
                </View>
              ))}
            </View>
          )}

          {isDoctor && state.unconfirmedCreate && (
            <Action label="Đối soát kết quả tạo phiên" pending={state.busy} disabled={writeBlocked}
              onPress={() => void feature.reconcileCreate().then((ok) => { if (ok) setCreating(false); })} />
          )}

          {isDoctor && !creating && !state.unconfirmedCreate && (
            <Action label="Khởi tạo phiên khám" disabled={writeBlocked} onPress={() => {
              loadCreateForm(emptyExamForm(state.recordId));
              setCreating(true);
            }} />
          )}

          {isDoctor && creating && (
            <View style={styles.card}>
              <Text accessibilityRole="header" style={styles.subtitle}>Khởi tạo phiên khám mới</Text>
              {state.examDraft && !state.examDraft.examId && (
                <Feedback>{`Nháp trên máy lưu lúc ${formatVietnameseDateTime(state.examDraft.savedAt)}`}</Feedback>
              )}
              <Text style={styles.label}>Loại phiên khám</Text>
              <View style={styles.row}>
                {examTypes.map((type) => (
                  <Action key={type} label={examTypeLabels.get(type) ?? type} secondary={createForm.loaiPhienKham !== type}
                    disabled={writeBlocked} onPress={() => setCreateForm((f) => ({ ...f, loaiPhienKham: type }))} />
                ))}
              </View>
              <EncounterDateField label="Ngày khám" value={createForm.ngayKham ?? ''} disabled={writeBlocked}
                onChange={(ngayKham) => setCreateForm((f) => ({ ...f, ngayKham }))} />
              <Field label="Lần khám thứ (bỏ trống để tự tăng)" mode="numeric" value={createForm.lanKhamThu ?? ''}
                disabled={writeBlocked} onChange={(lanKhamThu) => setCreateForm((f) => ({ ...f, lanKhamThu }))} />
              <Field label="Mã phòng khám" mode="numeric" value={createForm.maPhongKham ?? ''} disabled={writeBlocked}
                onChange={(maPhongKham) => setCreateForm((f) => ({ ...f, maPhongKham }))} />
              <View style={styles.row}>
                <Action label={createForm.luuHuyetThanh ? 'Lưu huyết thanh: Có' : 'Lưu huyết thanh: Không'}
                  secondary={!createForm.luuHuyetThanh} disabled={writeBlocked}
                  onPress={() => setCreateForm((f) => ({ ...f, luuHuyetThanh: !f.luuHuyetThanh }))} />
                <Action label={createForm.sot ? 'Sốt: Có' : 'Sốt: Không'}
                  secondary={!createForm.sot} disabled={writeBlocked}
                  onPress={() => setCreateForm((f) => ({
                    ...f,
                    sot: !f.sot,
                    sotNhietDoC: !f.sot ? f.sotNhietDoC : '',
                  }))} />
              </View>
              {createForm.sot && (
                <Field label="Nhiệt độ (°C, bắt buộc > 0)" mode="numeric" value={createForm.sotNhietDoC ?? ''}
                  disabled={writeBlocked} onChange={(sotNhietDoC) => setCreateForm((f) => ({ ...f, sotNhietDoC }))} />
              )}
              <EncounterDateField label="Ngày hẹn tái khám (từ ngày khám trở đi)" value={createForm.ngayHenTaiKham ?? ''} clearable
                disabled={writeBlocked} onChange={(ngayHenTaiKham) => setCreateForm((f) => ({ ...f, ngayHenTaiKham }))} />
              <Field label="Tóm tắt buổi khám (nội bộ)" multiline value={createForm.tomTatBuoiKham ?? ''}
                disabled={writeBlocked} onChange={(tomTatBuoiKham) => setCreateForm((f) => ({ ...f, tomTatBuoiKham }))} />
              <Field label="Hướng xử trí lần sau (nội bộ)" multiline value={createForm.huongXuTriLanSau ?? ''}
                disabled={writeBlocked} onChange={(huongXuTriLanSau) => setCreateForm((f) => ({ ...f, huongXuTriLanSau }))} />
              <Field label="Dặn dò bệnh nhân" multiline value={createForm.danDo ?? ''} disabled={writeBlocked}
                onChange={(danDo) => setCreateForm((f) => ({ ...f, danDo }))} />
              {state.writeIssue && <Feedback error>{examIssueMessage(state.writeIssue, createForm, todayIsoDate())}</Feedback>}
              <View style={styles.row}>
                <Action label="Lưu nháp trên máy" secondary disabled={Boolean(state.busy)}
                  onPress={() => void feature.saveExamDraft(createDraftKey(state.recordId), {
                    recordId: state.recordId,
                    maPhongKham: createForm.maPhongKham ?? '1',
                    ngayKham: createForm.ngayKham ?? '',
                    lanKhamThu: createForm.lanKhamThu ?? '',
                    loaiPhienKham: (createForm.loaiPhienKham as ExamType) ?? 'Tai kham',
                    luuHuyetThanh: Boolean(createForm.luuHuyetThanh),
                    sot: Boolean(createForm.sot),
                    sotNhietDoC: createForm.sot ? (createForm.sotNhietDoC ?? '') : '',
                    ngayHenTaiKham: createForm.ngayHenTaiKham ?? '',
                    tomTatBuoiKham: createForm.tomTatBuoiKham ?? '',
                    huongXuTriLanSau: createForm.huongXuTriLanSau ?? '',
                    danDo: createForm.danDo ?? '',
                  })} />
                <Action label="Tạo phiên khám" pending={state.busy}
                  disabled={writeBlocked || Boolean(state.unconfirmedCreate)}
                  onPress={() => void feature.createExam({ ...createForm, recordId: state.recordId }).then((res) => {
                    if (res) setCreating(false);
                  })} />
                <Action label="Hủy" secondary disabled={Boolean(state.busy)} onPress={() => leaveForm(() => setCreating(false))} />
              </View>
            </View>
          )}
        </>
      )}

      {state.view === 'detail' && (
        <View style={styles.card}>
          <View style={styles.examContext}>
            <Text accessibilityRole="header" style={styles.subtitle}>{`Phiên khám #${state.examId ?? ''}`}</Text>
            {state.detail && <Text style={styles.label}>
              {`Bệnh án #${state.detail.recordId} · Lần khám ${state.detail.lanKhamThu}`}
            </Text>}
          </View>
          {!state.online && <Feedback>{state.detail ? 'Đang xem bản đã lưu.' : 'Bạn đang ngoại tuyến.'}</Feedback>}
          {state.detail && <Feedback>{`Tải lúc ${formatVietnameseDateTime(state.detail.fetchedAt)}`}</Feedback>}
          {state.detailReading && <ActivityIndicator accessibilityLabel="Đang tải chi tiết phiên khám" />}
          {state.detailIssue && <Feedback error>{issueMessages[state.detailIssue]}</Feedback>}
          {state.online && state.detailIssue && state.examId && (
            <Action label="Thử lại" secondary onPress={() => void feature.openExam(state.examId!, state.recordId, true)} />
          )}
          {!state.detailReading && !state.online && !state.detail && !state.detailIssue && (
            <Feedback>Chưa có dữ liệu trên thiết bị.</Feedback>
          )}

          {state.detail && isDoctor && (
            <>
              <SectionTabs items={doctorTabs.map((id) => ({ id, label: tabLabels[id] }))}
                selected={state.activeTab} select={(tab) => feature.setTab(tab)} />

              {state.examDraft && state.examDraft.examId === state.detail.examId && (
                <Feedback>{`Nháp 4 tab trên máy lưu lúc ${formatVietnameseDateTime(state.examDraft.savedAt)}`}</Feedback>
              )}

              {state.activeTab === 'A' && (
                <View style={styles.item}>
                  <Text style={styles.itemTitle}>A. Hành chính phiên khám</Text>
                  <Text style={styles.label}>
                    {`Hồ sơ #${state.detail.recordId} (${state.detail.loaiBenhAn}) · Lần ${state.detail.lanKhamThu}`}
                  </Text>
                  <Text style={styles.label}>{`Bác sĩ khám: ${state.detail.bacSi.hoTen} (#${state.detail.bacSi.maBacSi})`}</Text>
                  <View style={styles.row}>
                    {examTypes.map((type) => (
                      <Action key={type} label={examTypeLabels.get(type) ?? type} secondary={editForm.loaiPhienKham !== type}
                        disabled={writeBlocked} onPress={() => setEditForm((f) => ({ ...f, loaiPhienKham: type }))} />
                    ))}
                  </View>
                  <EncounterDateField label="Ngày khám" value={editForm.ngayKham ?? ''} disabled={writeBlocked}
                    onChange={(ngayKham) => setEditForm((f) => ({ ...f, ngayKham }))} />
                  <Field label="Mã phòng khám" mode="numeric" value={editForm.maPhongKham ?? ''} disabled={writeBlocked}
                    onChange={(maPhongKham) => setEditForm((f) => ({ ...f, maPhongKham }))} />
                  <Action label={editForm.luuHuyetThanh ? 'Lưu huyết thanh: Có' : 'Lưu huyết thanh: Không'}
                    secondary={!editForm.luuHuyetThanh} disabled={writeBlocked}
                    onPress={() => setEditForm((f) => ({ ...f, luuHuyetThanh: !f.luuHuyetThanh }))} />
                </View>
              )}

              {state.activeTab === 'B' && (
                <View style={styles.item}>
                  <Text style={styles.itemTitle}>B. Chuyên môn (nhiệt độ & khung §2–§7)</Text>
                  <Action label={editForm.sot ? 'Sốt: Có' : 'Sốt: Không'} secondary={!editForm.sot}
                    disabled={writeBlocked}
                    onPress={() => setEditForm((f) => ({
                      ...f,
                      sot: !f.sot,
                      sotNhietDoC: !f.sot ? f.sotNhietDoC : '',
                    }))} />
                  {editForm.sot && (
                    <Field label="Nhiệt độ (°C, bắt buộc > 0)" mode="numeric" value={editForm.sotNhietDoC ?? ''}
                      disabled={writeBlocked} onChange={(sotNhietDoC) => setEditForm((f) => ({ ...f, sotNhietDoC }))} />
                  )}
                  <Text style={styles.label}>
                    {`Chi tiết lâm sàng (${state.detail.loaiBenhAn}): ${
                      formatClinicalDetail(state.detail.chiTietLamSang)
                    }`}
                  </Text>
                  {openClinicalHistory && (
                    <Action label="Mở bệnh sử" secondary
                      onPress={() => openClinicalHistory(
                        state.detail!.recordId,
                        `Hồ sơ #${state.detail!.recordId} (${state.detail!.loaiBenhAn})`,
                      )} />
                  )}
                  {openVitalSigns && (
                    <Action label="Mở sinh hiệu" secondary
                      onPress={() => openVitalSigns(
                        state.detail!.examId,
                        `Phiên #${state.detail!.examId} · Lần ${state.detail!.lanKhamThu} (${formatVietnameseDateTime(state.detail!.ngayKham)})`,
                        { sot: state.detail!.sot, sotNhietDoC: state.detail!.sotNhietDoC },
                      )} />
                  )}
                  {openExamFindings && (
                    <Action label="Mở khám thực thể" secondary
                      onPress={() => openExamFindings(
                        state.detail!.examId,
                        state.detail!.loaiBenhAn,
                        `Phiên #${state.detail!.examId} · Lần ${state.detail!.lanKhamThu} (${formatVietnameseDateTime(state.detail!.ngayKham)})`,
                      )} />
                  )}
                  {openDiagnoses && (
                    <Action label="Mở chẩn đoán" secondary
                      onPress={() => openDiagnoses(
                        state.detail!.recordId,
                        state.detail!.loaiBenhAn,
                        `Hồ sơ #${state.detail!.recordId} · Phiên #${state.detail!.examId}`,
                        state.detail!.examId,
                      )} />
                  )}
                  {openLesionDetails && (
                    <Action label="Mở bảng tổn thương" secondary
                      onPress={() => openLesionDetails(
                        state.detail!.examId,
                        state.detail!.loaiBenhAn,
                        `Phiên #${state.detail!.examId} · Lần ${state.detail!.lanKhamThu} (${formatVietnameseDateTime(state.detail!.ngayKham)})`,
                      )} />
                  )}
                  {openProvocationTests && state.detail.loaiBenhAn === 'MAN' &&
                    (state.source === 'remote' || state.detail.bacSi.maBacSi === provocationEmployeeId) && (
                    <Action label="Nghiệm pháp kích thích" secondary
                      onPress={() => openProvocationTests({ examId: state.detail!.examId, recordId: state.detail!.recordId })} />
                  )}
                  {openActivityProms && state.detail.loaiBenhAn === 'MAN' && (
                    <Action label="Hoạt động bệnh và PROMs" secondary
                      onPress={() => openActivityProms({ examId: state.detail!.examId, recordId: state.detail!.recordId })} />
                  )}
                  {openLabs && (
                    <Action label="Mở xét nghiệm" secondary
                      onPress={() => openLabs({
                        examId: state.detail!.examId,
                        recordId: state.detail!.recordId,
                        subtype: state.detail!.loaiBenhAn,
                        origin: 'encounters',
                      })} />
                  )}
                  {openPrescriptions && (
                    <Action label="Mở đơn thuốc" secondary
                      onPress={() => openPrescriptions({
                        examId: state.detail!.examId,
                        recordId: state.detail!.recordId,
                        origin: 'encounters',
                      })} />
                  )}
                </View>
              )}

              {state.activeTab === 'D' && (
                <View style={styles.item}>
                  <Text style={styles.itemTitle}>D. Ảnh theo dõi</Text>
                  <Feedback>
                    Kho ảnh lưu tệp theo hồ sơ. Nhật ký tổn thương theo dõi ảnh theo thời điểm.
                  </Feedback>
                  {openAttachments && (
                    <Action label="Mở kho ảnh hồ sơ"
                      onPress={() => openAttachments({
                        recordId: state.detail!.recordId,
                        examId: state.detail!.examId,
                        purposeHint: 'Anh ton thuong',
                        label: `Tab D · Phiên #${state.detail!.examId} · Hồ sơ #${state.detail!.recordId}`,
                        origin: 'encounters',
                      })} />
                  )}
                  {openLesionTracking && (
                    <Action label="Nhật ký tổn thương" secondary
                      onPress={() => openLesionTracking({
                        hoSoManId: state.detail!.recordId,
                        examId: state.detail!.examId,
                        label: `Tab D · Phiên #${state.detail!.examId} · Hồ sơ #${state.detail!.recordId}`,
                        origin: 'encounters',
                      })} />
                  )}
                  {state.followUp && state.followUp.attachmentIds.length > 0 && (
                    <Text style={styles.label}>
                      {`Ảnh bệnh nhân đính kèm: ${state.followUp.attachmentIds.join(', ')}`}
                    </Text>
                  )}
                </View>
              )}

              {state.activeTab === 'C' && (
                <View style={styles.item}>
                  <Text style={styles.itemTitle}>C. Tái khám, ghi chú nội bộ & dặn dò</Text>
                  <EncounterDateField label="Ngày hẹn tái khám (từ ngày khám trở đi)" value={editForm.ngayHenTaiKham ?? ''}
                    clearable={!state.detail.ngayHenTaiKham}
                    disabled={writeBlocked} onChange={(ngayHenTaiKham) => setEditForm((f) => ({ ...f, ngayHenTaiKham }))} />
                  <Field label="Tóm tắt buổi khám (nội bộ bác sĩ)" multiline value={editForm.tomTatBuoiKham ?? ''}
                    disabled={writeBlocked} onChange={(tomTatBuoiKham) => setEditForm((f) => ({ ...f, tomTatBuoiKham }))} />
                  <Field label="Hướng xử trí lần sau (nội bộ bác sĩ)" multiline value={editForm.huongXuTriLanSau ?? ''}
                    disabled={writeBlocked} onChange={(huongXuTriLanSau) => setEditForm((f) => ({ ...f, huongXuTriLanSau }))} />
                  <Field label="Dặn dò hiển thị cho bệnh nhân" multiline value={editForm.danDo ?? ''}
                    disabled={writeBlocked} onChange={(danDo) => setEditForm((f) => ({ ...f, danDo }))} />
                  {state.followUp && (
                    <View style={styles.subCard}>
                      <Text style={styles.itemTitle}>Tự khai B.9 của bệnh nhân (chỉ đọc)</Text>
                      <Text style={styles.label}>{`Tuân thủ: ${adherenceLabels[state.followUp.tuanThu]}`}</Text>
                      <Text style={styles.label}>{`Đáp ứng: ${responseLabels[state.followUp.dapUng]}`}</Text>
                      {state.followUp.tacDungPhu && (
                        <Text style={styles.label}>{`Tác dụng phụ: ${state.followUp.tacDungPhu}`}</Text>
                      )}
                      {state.followUp.cauHoi ? (
                        <Text style={styles.label}>{`Câu hỏi: ${state.followUp.cauHoi}`}</Text>
                      ) : null}
                    </View>
                  )}
                </View>
              )}

              {state.writeIssue && <Feedback error>{examIssueMessage(state.writeIssue, editForm, state.detail.ngayKham)}</Feedback>}
              <View style={styles.row}>
                <Action label="Lưu nháp 4 tab" secondary disabled={Boolean(state.busy)}
                  onPress={() => void feature.saveExamDraft(editDraftKey(state.detail!.examId), {
                    recordId: state.detail!.recordId,
                    examId: state.detail!.examId,
                    maPhongKham: editForm.maPhongKham ?? state.detail!.phongKham?.maPhongKham ?? '',
                    ngayKham: editForm.ngayKham ?? state.detail!.ngayKham,
                    lanKhamThu: String(state.detail!.lanKhamThu),
                    loaiPhienKham: isExamType(editForm.loaiPhienKham) ? editForm.loaiPhienKham : state.detail!.loaiPhienKham,
                    luuHuyetThanh: Boolean(editForm.luuHuyetThanh),
                    sot: Boolean(editForm.sot),
                    sotNhietDoC: editForm.sot ? (editForm.sotNhietDoC ?? '') : '',
                    ngayHenTaiKham: editForm.ngayHenTaiKham ?? '',
                    tomTatBuoiKham: editForm.tomTatBuoiKham ?? '',
                    huongXuTriLanSau: editForm.huongXuTriLanSau ?? '',
                    danDo: editForm.danDo ?? '',
                  })} />
                {state.unconfirmedUpdate ? (
                  <Action label="Đối soát cập nhật" pending={state.busy} disabled={writeBlocked}
                    onPress={() => void feature.reconcileUpdate()} />
                ) : (
                  <Action label="Lưu cập nhật phiên khám" pending={state.busy} disabled={writeBlocked}
                    onPress={() => void feature.updateExam(state.detail!.examId, editForm)} />
                )}
              </View>
            </>
          )}

          {state.detail && isPatient && (
            <>
              <View style={styles.item}>
                <Text style={styles.itemTitle}>
                  {`Lần ${state.detail.lanKhamThu} · ${state.detail.loaiPhienKham ? examTypeLabels.get(state.detail.loaiPhienKham) : 'Chưa có loại phiên'}`}
                </Text>
                <Text style={styles.label}>{`Ngày khám: ${formatVietnameseDateTime(state.detail.ngayKham)}`}</Text>
                <Text style={styles.label}>{`Bác sĩ: ${state.detail.bacSi.hoTen} · ${state.detail.phongKham?.tenPhongKham ?? 'Chưa phân phòng'}`}</Text>
                <Text style={styles.label}>
                  {`Ngày hẹn tái khám: ${formatVietnameseDateTime(state.detail.ngayHenTaiKham) || 'Chưa có lịch hẹn'}`}
                </Text>
                <Text style={styles.itemTitle}>Dặn dò của bác sĩ</Text>
                <Text style={styles.label}>{state.detail.danDo ?? 'Chưa có dặn dò.'}</Text>
                {openActivityProms && state.detail.loaiBenhAn === 'MAN' && (
                  <Action label="Xem hoạt động bệnh và PROMs" secondary
                    onPress={() => openActivityProms({ examId: state.detail!.examId, recordId: state.detail!.recordId })} />
                )}
                {openVitalSigns && (
                  <Action label="Xem dấu hiệu sinh tồn" secondary
                    onPress={() => openVitalSigns(
                      state.detail!.examId,
                      `Phiên #${state.detail!.examId} · Lần ${state.detail!.lanKhamThu} (${formatVietnameseDateTime(state.detail!.ngayKham)})`,
                      { sot: state.detail!.sot, sotNhietDoC: state.detail!.sotNhietDoC },
                    )} />
                )}
                {openLesionDetails && (
                  <Action label="Xem chi tiết tổn thương" secondary
                    onPress={() => openLesionDetails(
                      state.detail!.examId,
                      state.detail!.loaiBenhAn,
                      `Phiên #${state.detail!.examId} · Lần ${state.detail!.lanKhamThu} (${formatVietnameseDateTime(state.detail!.ngayKham)})`,
                    )} />
                )}
                {openLabs && (
                  <Action label="Xem kết quả xét nghiệm" secondary
                    onPress={() => openLabs({
                      examId: state.detail!.examId,
                      recordId: state.detail!.recordId,
                      subtype: state.detail!.loaiBenhAn,
                      origin: 'encounters',
                    })} />
                )}
                {openPrescriptions && (
                  <Action label="Xem đơn thuốc" secondary
                    onPress={() => openPrescriptions({
                      examId: state.detail!.examId,
                      recordId: state.detail!.recordId,
                      origin: 'encounters',
                    })} />
                )}
              </View>

              <View style={styles.item}>
                <Text style={styles.badge}>Nội dung đề xuất MOI — chờ duyệt chuyên môn</Text>
                <Text style={styles.itemTitle}>B.9 Tuân thủ điều trị trước tái khám</Text>
                {state.followUpDraft && (
                  <Feedback>{`Nháp trên máy lưu lúc ${formatVietnameseDateTime(state.followUpDraft.savedAt)}`}</Feedback>
                )}
                {state.followUp && !state.followUpDraft && (
                  <Feedback>{`Đã gửi · cập nhật lúc ${formatVietnameseDateTime(state.followUp.fetchedAt)}`}</Feedback>
                )}
                <Text style={styles.label}>Mức độ dùng thuốc theo đơn</Text>
                <View style={styles.row}>
                  {adherenceOptions.map((opt) => (
                    <Action key={opt} label={adherenceLabels[opt]} secondary={followUpForm.tuanThu !== opt}
                      disabled={writeBlocked}
                      onPress={() => setFollowUpForm((f) => ({
                        ...f,
                        tuanThu: opt,
                        lyDo: opt === 'Khong deu' || opt === 'Tu dung thuoc' ? f.lyDo : [],
                      }))} />
                  ))}
                </View>

                {(followUpForm.tuanThu === 'Khong deu' || followUpForm.tuanThu === 'Tu dung thuoc') && (
                  <>
                    <Text style={styles.label}>Lý do dùng không đều / tự dừng (chọn ít nhất 1)</Text>
                    <View style={styles.row}>
                      {nonAdherenceReasons.map((reason) => (
                        <Action key={reason} label={nonAdherenceReasonLabels[reason]} secondary={!followUpForm.lyDo.includes(reason)}
                          disabled={writeBlocked} onPress={() => toggleReason(reason)} />
                      ))}
                    </View>
                  </>
                )}

                <Text style={styles.label}>Tác dụng phụ khi dùng thuốc</Text>
                <View style={styles.row}>
                  <Action label="Không" secondary={followUpForm.hasTacDungPhu} disabled={writeBlocked}
                    onPress={() => setFollowUpForm((f) => ({ ...f, hasTacDungPhu: false, tacDungPhu: '' }))} />
                  <Action label="Có (ghi rõ)" secondary={!followUpForm.hasTacDungPhu} disabled={writeBlocked}
                    onPress={() => setFollowUpForm((f) => ({ ...f, hasTacDungPhu: true }))} />
                </View>
                {followUpForm.hasTacDungPhu && (
                  <Field label="Ghi rõ tác dụng phụ" value={followUpForm.tacDungPhu} disabled={writeBlocked}
                    onChange={(tacDungPhu) => setFollowUpForm((f) => ({ ...f, tacDungPhu }))} />
                )}

                <Text style={styles.label}>Tự đánh giá mức độ đáp ứng</Text>
                <View style={styles.row}>
                  {responseOptions.map((opt) => (
                    <Action key={opt} label={responseLabels[opt]} secondary={followUpForm.dapUng !== opt}
                      disabled={writeBlocked} onPress={() => setFollowUpForm((f) => ({ ...f, dapUng: opt }))} />
                  ))}
                </View>

                <Field label="Câu hỏi muốn trao đổi với bác sĩ (không bắt buộc)" multiline
                  value={followUpForm.cauHoi} disabled={writeBlocked}
                  onChange={(cauHoi) => setFollowUpForm((f) => ({ ...f, cauHoi }))} />

                <Text style={styles.itemTitle}>B.10 Ảnh theo dõi tái khám</Text>
                <Text style={styles.label}>
                  {followUpForm.attachmentIds.length > 0
                    ? `Đã gắn mã ảnh: ${followUpForm.attachmentIds.join(', ')}`
                    : 'Chưa có ảnh nào.'}
                </Text>
                <View style={styles.row}>
                  {openAttachments && (
                    <Action label="Kho ảnh" disabled={writeBlocked}
                      onPress={() => openAttachments({
                        recordId: state.detail!.recordId,
                        examId: state.detail!.examId,
                        purposeHint: 'Anh tai kham',
                        label: `B.10 Ảnh tái khám · Phiên #${state.detail!.examId}`,
                        origin: 'encounters',
                      })} />
                  )}
                  {state.source === 'mock' && (
                    <Action label="+ Thêm ảnh mô phỏng" secondary disabled={writeBlocked} onPress={addSimulatedPhoto} />
                  )}
                  {followUpForm.attachmentIds.length > 0 && (
                    <Action label="Gỡ ảnh cuối" secondary disabled={writeBlocked}
                      onPress={() => setFollowUpForm((f) => ({ ...f, attachmentIds: f.attachmentIds.slice(0, -1) }))} />
                  )}
                </View>

                {state.writeIssue && (
                  <Feedback error>{state.writeIssue === 'validation'
                    ? 'Kiểm tra thông tin tự khai tái khám.'
                    : issueMessages[state.writeIssue]}</Feedback>
                )}
                <View style={styles.row}>
                  <Action label="Lưu nháp trên máy" secondary disabled={Boolean(state.busy)}
                    onPress={() => void feature.saveFollowUpDraft(state.detail!.examId, followUpForm)} />
                  {state.unconfirmedFollowUp ? (
                    <Action label="Đối soát tự khai" pending={state.busy} disabled={writeBlocked}
                      onPress={() => void feature.reconcileFollowUp()} />
                  ) : (
                    <Action label="Gửi tự khai tái khám" pending={state.busy} disabled={writeBlocked}
                      onPress={() => void feature.savePatientFollowUp(state.detail!.examId, followUpForm)} />
                  )}
                </View>
              </View>
            </>
          )}
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  examContext: { backgroundColor: colors.accentTint, borderRadius: 8, padding: 12, gap: 4 },
  title: { fontSize: 25, fontWeight: '700', color: colors.ink },
  subtitle: { fontSize: 18, fontWeight: '700', color: colors.ink },
  card: { padding: 14, gap: 10, borderRadius: 14, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.divider },
  item: { padding: 10, gap: 8, borderRadius: 10, backgroundColor: colors.item, borderWidth: 1, borderColor: colors.divider },
  subCard: { padding: 8, gap: 4, borderRadius: 8, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.divider },
  itemTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  badge: { fontSize: 12, fontWeight: '700', color: '#7A4F01', backgroundColor: '#FFF3CD', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, alignSelf: 'flex-start' },
  field: { gap: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  label: { color: colors.muted, fontSize: 14 },
  input: { borderColor: colors.border, borderWidth: 1, borderRadius: 8, padding: 9, minHeight: 48, color: colors.ink },
  multiline: { minHeight: 72, textAlignVertical: 'top' },
});
