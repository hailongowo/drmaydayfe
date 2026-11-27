import { colors } from '../ui/theme';
import { useScreenPanel } from '../ui/screenNavigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  allergyHistoryTypes, canEditClinicalHistory, canEditMockOnlyGroup, clinicalHistorySteps,
  episodeCourseTypes, episodeManifestationTypes, familyHistoryValues, medicationAdherenceValues,
  medicationResponseValues, triStateValues, validationMessage,
} from './contracts';
import type {
  AllergyContextInput, ClinicalHistoryIssue, ClinicalHistoryStep, FamilyHistoryInput,
  InfectionStatusInput, MedicationAdherence, MedicationResponse, PreviousEpisodesInput,
  PriorMedicationRow, SelfHistoryInput, TriState,
} from './contracts';
import type { ClinicalHistoryFeature } from './state';

type ActionProps = { label: string; onPress: () => void; disabled?: boolean; pending?: boolean; secondary?: boolean };

const stepLabels: Record<ClinicalHistoryStep, string> = {
  overview: '1. Tổng quan',
  subtype: '2. Đợt trước / Nhiễm trùng',
  'allergy-meds': '3. Dị ứng & Thuốc',
  'personal-family': '4. Tiền sử bản thân & GĐ',
  review: '5. Xem lại',
};

const triStateLabels: Record<TriState, string> = {
  CO: 'Có',
  KHONG: 'Không',
  KHONG_RO: 'Không rõ',
};

const familyLabels: Record<string, string> = {
  Co: 'Có',
  Khong: 'Không',
  'Khong ro': 'Không rõ',
};

const adherenceLabels: Record<MedicationAdherence, string> = {
  Deu: 'Đều',
  'Khong deu': 'Không đều',
  'Khong ro': 'Không rõ',
};

const responseLabels: Record<MedicationResponse, string> = {
  'Hoan toan': 'Hoàn toàn',
  'Mot phan': 'Một phần',
  'Khong dap ung': 'Không đáp ứng',
  'Khong ro': 'Không rõ',
};

const issueMessages: Record<ClinicalHistoryIssue, string> = {
  validation: validationMessage,
  data: 'Không đọc được dữ liệu bệnh sử từ dịch vụ.',
  offline: 'Cần kết nối mạng để thực hiện thao tác này.',
  unsent: 'Chưa gửi dữ liệu lên hệ thống. Bạn có thể thử lại.',
  'offline-after': 'Mất kết nối sau khi gửi. Hãy đối soát trước khi gửi lại.',
  expired: 'Phiên đăng nhập đã hết hạn.',
  forbidden: 'Bạn không có quyền thực hiện thao tác này.',
  missing: 'Không tìm thấy hồ sơ bệnh án.',
  'type-mismatch': 'Thao tác không phù hợp loại bệnh án CAP/MAN (4008).',
  server: 'Dịch vụ tạm thời gián đoạn.',
  uncertain: 'Chưa xác nhận kết quả. Hãy đối soát trước khi gửi lại.',
  unsupported: 'Nhóm dữ liệu này chưa có API backend (chỉ khả dụng ở chế độ QA mock).',
  storage: 'Không thể cập nhật bộ nhớ đệm trên thiết bị.',
  timeout: 'Yêu cầu quá thời gian chờ. Vui lòng thử lại.',
};

const emptyMedRow = (): PriorMedicationRow => ({
  tenThuoc: '',
  lieuDung: '',
  thoiGianDung: '',
  tuanThu: 'Khong ro',
  dapUng: 'Khong ro',
});

const defaultMedRows = (rows?: PriorMedicationRow[]): PriorMedicationRow[] => {
  const base = rows ? rows.map((r) => ({ ...r })) : [];
  while (base.length < 3) base.push(emptyMedRow());
  return base;
};

function Field({
  label, value, onChange, mode = 'text', disabled = false, multiline = false, placeholder,
}: {
  label: string; value: string; onChange: (value: string) => void;
  mode?: 'text' | 'numeric'; disabled?: boolean; multiline?: boolean; placeholder?: string;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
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

export function ClinicalHistoryScreen({
  feature, openRecords, Action, Feedback,
}: {
  feature: ClinicalHistoryFeature;
  openRecords?: () => void;
  Action: ComponentType<ActionProps>;
  Feedback: ComponentType<{ children: ReactNode; error?: boolean }>;
}) {
  const state = useSyncExternalStore(feature.subscribe, feature.getSnapshot);
  const canEdit = canEditClinicalHistory(state.role);
  const canEditMock = canEditMockOnlyGroup(state.role, state.source);
  const writeBlocked = !state.online || Boolean(state.busyGroup);
  useScreenPanel({ busy: Boolean(state.busyGroup) });
  const recordType = state.history?.loaiBenhAn;

  const [recordInput, setRecordInput] = useState(state.recordId);
  const [selfForm, setSelfForm] = useState<SelfHistoryInput>({});
  const [familyForm, setFamilyForm] = useState<FamilyHistoryInput>({
    tienSuGiaDinh: '', tienSuGiaDinhGhiRo: '', daDieuTriTruocKham: false,
  });
  const [allergyForm, setAllergyForm] = useState<AllergyContextInput>({});
  const [prevForm, setPrevForm] = useState<PreviousEpisodesInput>({ dieuTriTruocDo: defaultMedRows() });
  const [infectionForm, setInfectionForm] = useState<InfectionStatusInput>({});

  useEffect(() => {
    setRecordInput(state.recordId);
  }, [state.recordId]);

  useEffect(() => {
    const sh = state.history?.selfHistory?.data;
    setSelfForm(sh ? {
      tienSuCoDia: sh.tienSuCoDia,
      coDiaViemDaCoDia: sh.coDiaViemDaCoDia,
      coDiaHen: sh.coDiaHen,
      coDiaViemMuiDiUng: sh.coDiaViemMuiDiUng,
      coDiaKhac: sh.coDiaKhac,
      coDiaKhacGhiRo: sh.coDiaKhacGhiRo ?? '',
      tienSuTuyenGiap: sh.tienSuTuyenGiap,
      tienSuTuyenGiapGhiRo: sh.tienSuTuyenGiapGhiRo ?? '',
      tienSuTuMien: sh.tienSuTuMien,
      tienSuTuMienGhiRo: sh.tienSuTuMienGhiRo ?? '',
      tienSuDiUng: sh.tienSuDiUng,
      diUngThuoc: sh.diUngThuoc,
      diUngThuocGhiRo: sh.diUngThuocGhiRo ?? '',
      diUngThucAn: sh.diUngThucAn,
      diUngThucAnGhiRo: sh.diUngThucAnGhiRo ?? '',
      diUngDiNguyenKhac: sh.diUngDiNguyenKhac,
      diUngDiNguyenKhacGhiRo: sh.diUngDiNguyenKhacGhiRo ?? '',
      tienSuPhanVe: sh.tienSuPhanVe,
      tienSuPhanVeGhiRo: sh.tienSuPhanVeGhiRo ?? '',
      tienSuViemNhiemMan: sh.tienSuViemNhiemMan,
      tienSuViemNhiemManGhiRo: sh.tienSuViemNhiemManGhiRo ?? '',
      tienSuBenhKhac: sh.tienSuBenhKhac,
      tienSuBenhKhacGhiRo: sh.tienSuBenhKhacGhiRo ?? '',
    } : {});
  }, [state.history?.recordId, state.history?.selfHistory]);

  useEffect(() => {
    const fh = state.history?.familyHistory?.data;
    setFamilyForm({
      tienSuGiaDinh: fh?.tienSuGiaDinh ?? '',
      tienSuGiaDinhGhiRo: fh?.tienSuGiaDinhGhiRo ?? '',
      daDieuTriTruocKham: fh?.daDieuTriTruocKham ?? false,
    });
  }, [state.history?.recordId, state.history?.familyHistory]);

  useEffect(() => {
    const ac = state.history?.allergyContext?.data;
    setAllergyForm(ac ? {
      thucAnNghiNgo: ac.thucAnNghiNgo ?? '',
      thucAnThoiGian: ac.thucAnThoiGian !== undefined ? String(ac.thucAnThoiGian) : '',
      thucAnTungBi: ac.thucAnTungBi,
      thucAnLoaiTienSu: ac.thucAnLoaiTienSu ?? '',
      thucAnTienSuGhiRo: ac.thucAnTienSuGhiRo ?? '',
      thuocNghiNgo: ac.thuocNghiNgo ?? '',
      thuocThoiGian: ac.thuocThoiGian !== undefined ? String(ac.thuocThoiGian) : '',
      thuocTungBi: ac.thuocTungBi,
      thuocLoaiTienSu: ac.thuocLoaiTienSu ?? '',
      thuocTienSuGhiRo: ac.thuocTienSuGhiRo ?? '',
      conTrungNghiNgo: ac.conTrungNghiNgo ?? '',
      conTrungThoiGian: ac.conTrungThoiGian !== undefined ? String(ac.conTrungThoiGian) : '',
      conTrungTungBi: ac.conTrungTungBi,
      conTrungLoaiTienSu: ac.conTrungLoaiTienSu ?? '',
      conTrungTienSuGhiRo: ac.conTrungTienSuGhiRo ?? '',
      khacNghiNgo: ac.khacNghiNgo ?? '',
      khacThoiGian: ac.khacThoiGian !== undefined ? String(ac.khacThoiGian) : '',
      khacTungBi: ac.khacTungBi,
      khacLoaiTienSu: ac.khacLoaiTienSu ?? '',
      khacTienSuGhiRo: ac.khacTienSuGhiRo ?? '',
    } : {});
  }, [state.history?.recordId, state.history?.allergyContext]);

  useEffect(() => {
    const pe = state.history?.previousEpisodes?.data;
    setPrevForm(pe ? {
      tungCoDotTuongTu: pe.tungCoDotTuongTu,
      tuoiKhoiPhat: pe.tuoiKhoiPhat !== undefined ? String(pe.tuoiKhoiPhat) : '',
      soDotTruoc: pe.soDotTruoc !== undefined ? String(pe.soDotTruoc) : '',
      kieuDienBien: pe.kieuDienBien ?? '',
      bieuHienDotTruoc: pe.bieuHienDotTruoc ?? '',
      daTungNhapVien: pe.daTungNhapVien,
      soLanNhapVien: pe.soLanNhapVien !== undefined ? String(pe.soLanNhapVien) : '',
      thoiGianTuDotGanNhat: pe.thoiGianTuDotGanNhat !== undefined ? String(pe.thoiGianTuDotGanNhat) : '',
      dienBienCacDotTruoc: pe.dienBienCacDotTruoc ?? '',
      dieuTriTruocDo: defaultMedRows(pe.dieuTriTruocDo),
    } : { dieuTriTruocDo: defaultMedRows() });
  }, [state.history?.recordId, state.history?.previousEpisodes]);

  useEffect(() => {
    const inf = state.history?.infectionStatus?.data;
    setInfectionForm(inf ? {
      hoHapHo: inf.hoHapHo,
      hoHapDauHong: inf.hoHapDauHong,
      hoHapHatHoi: inf.hoHapHatHoi,
      hoHapSoMui: inf.hoHapSoMui,
      hoHapThoiGian: inf.hoHapThoiGian !== undefined ? String(inf.hoHapThoiGian) : '',
      hoHapKhoangCach: inf.hoHapKhoangCach !== undefined ? String(inf.hoHapKhoangCach) : '',
      tietNieuTieuRat: inf.tietNieuTieuRat,
      tietNieuTieuBuot: inf.tietNieuTieuBuot,
      tietNieuThoiGian: inf.tietNieuThoiGian !== undefined ? String(inf.tietNieuThoiGian) : '',
      tietNieuKhoangCach: inf.tietNieuKhoangCach !== undefined ? String(inf.tietNieuKhoangCach) : '',
      daMun: inf.daMun,
      daNhot: inf.daNhot,
      daThoiGian: inf.daThoiGian !== undefined ? String(inf.daThoiGian) : '',
      daKhoangCach: inf.daKhoangCach !== undefined ? String(inf.daKhoangCach) : '',
      hasKhac: Boolean(inf.khacGhiRo),
      khacGhiRo: inf.khacGhiRo ?? '',
      khacThoiGian: inf.khacThoiGian !== undefined ? String(inf.khacThoiGian) : '',
      khacKhoangCach: inf.khacKhoangCach !== undefined ? String(inf.khacKhoangCach) : '',
    } : {});
  }, [state.history?.recordId, state.history?.infectionStatus]);

  const updateMedRow = (index: number, patch: Partial<PriorMedicationRow>) => {
    setPrevForm((prev) => {
      const next = [...(prev.dieuTriTruocDo ?? defaultMedRows())];
      next[index] = { ...next[index], ...patch };
      return { ...prev, dieuTriTruocDo: next };
    });
  };

  const renderBooleanPair = (
    label: string,
    flag: boolean | undefined,
    detail: string | undefined,
    onToggle: (next: boolean) => void,
    onDetail: (text: string) => void,
  ) => (
    <View style={styles.subCard}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>
        <Action label="Có" secondary={flag !== true} disabled={!canEdit || writeBlocked} onPress={() => onToggle(true)} />
        <Action label="Không" secondary={flag !== false} disabled={!canEdit || writeBlocked} onPress={() => onToggle(false)} />
      </View>
      {flag === true && (
        <Field label={`Ghi rõ — ${label}`} value={detail ?? ''} disabled={!canEdit || writeBlocked} onChange={onDetail} />
      )}
    </View>
  );

  return (
    <>
      <Text accessibilityRole="header" style={styles.title}>
        {state.source === 'mock' ? 'Bệnh sử · QA' : 'Bệnh sử'}
      </Text>

      <View style={styles.row}>
        {openRecords && <Action label="Hồ sơ bệnh án" secondary onPress={openRecords} />}
      </View>

      <View style={styles.card}>
        {state.recordLabel && <Text style={styles.label}>{`Hồ sơ đang chọn: ${state.recordLabel}`}</Text>}
        <Field label="Mã hồ sơ bệnh án (record_id)" mode="numeric" value={recordInput} onChange={setRecordInput} />
        <View style={styles.row}>
          <Action label="Tải bệnh sử" onPress={() => void feature.openForRecord(recordInput)} />
          {state.online && (
            <Action label="Làm mới" secondary onPress={() => void feature.loadRecord(state.recordId, true)} />
          )}
        </View>
      </View>

      {!state.online && <Feedback>{state.history ? 'Đang xem bản đã lưu.' : 'Bạn đang ngoại tuyến.'}</Feedback>}
      {state.online && state.cached && state.history && <Feedback>Đang xem bản đã lưu.</Feedback>}
      {state.history && <Feedback>{`Tải lúc ${new Date(state.history.fetchedAt).toLocaleString('vi-VN')}`}</Feedback>}
      {state.reading && <ActivityIndicator accessibilityLabel="Đang tải bệnh sử" />}
      {state.readIssue && <Feedback error>{issueMessages[state.readIssue]}</Feedback>}
      {state.online && state.readIssue && (
        <Action label="Thử lại" secondary onPress={() => void feature.loadRecord(state.recordId, true)} />
      )}
      {!state.reading && !state.online && !state.history && !state.readIssue && (
        <Feedback>Chưa có dữ liệu trên thiết bị.</Feedback>
      )}

      {state.notice && <Feedback>{state.notice}</Feedback>}
      {state.writeIssue && <Feedback error>{issueMessages[state.writeIssue]}</Feedback>}
      {canEdit && state.unconfirmedGroup && (
        <Action label="Đối soát dữ liệu sau mất kết nối" pending={state.reading} disabled={!state.online}
          onPress={() => void feature.reconcile()} />
      )}

      {state.history && (
        <>
          <View style={styles.row}>
            {clinicalHistorySteps.map((step) => (
              <Action key={step} label={stepLabels[step]} secondary={state.step !== step}
                onPress={() => feature.setStep(step)} />
            ))}
          </View>

          {state.step === 'overview' && (
            <View style={styles.card}>
              <Text style={styles.subtitle}>
                {`Hồ sơ #${state.history.recordId} (${state.history.loaiBenhAn}) · ${state.history.hoTen ?? `Người bệnh #${state.history.patientId}`}`}
              </Text>
              {!canEdit && <Feedback>Chế độ chỉ đọc cho bệnh nhân (dữ liệu đã xác nhận theo hồ sơ).</Feedback>}
              <Text style={styles.label}>
                {`Tiền sử bản thân: ${state.history.selfHistory ? 'Đã có dữ liệu' : 'Chưa có dữ liệu'}`}
              </Text>
              <Text style={styles.label}>
                {`Tiền sử gia đình: ${state.history.familyHistory?.data.tienSuGiaDinh
                  ? familyLabels[state.history.familyHistory.data.tienSuGiaDinh]
                  : 'Chưa có dữ liệu'}`}
              </Text>
              <Text style={styles.label}>
                {`Hoàn cảnh dị ứng: ${state.history.allergyContext ? 'Đã có dữ liệu' : 'Chưa có dữ liệu'}`}
              </Text>
              {recordType === 'MAN' && (
                <Text style={styles.label}>
                  {`Đợt bệnh trước (MAN): ${state.history.previousEpisodes ? 'Đã có dữ liệu' : 'Chưa có dữ liệu'}`}
                </Text>
              )}
              {recordType === 'CAP' && (
                <Text style={styles.label}>
                  {`Tình trạng nhiễm trùng (CAP): ${state.history.infectionStatus ? 'Đã có dữ liệu' : 'Chưa có dữ liệu'}`}
                </Text>
              )}
              <Action label="Tiếp tục: Đợt trước / Nhiễm trùng" onPress={() => feature.setStep('subtype')} />
            </View>
          )}

          {state.step === 'subtype' && recordType === 'MAN' && (
            <View style={styles.card}>
              <Text style={styles.subtitle}>Đợt bệnh trước (Hồ sơ MAN)</Text>
              {!canEditMock && state.source === 'remote' && (
                <Feedback>API PUT /previous-episodes chưa có trên backend (chỉ lưu trong chế độ QA mock).</Feedback>
              )}
              <Text style={styles.label}>Trước đợt hiện tại đã từng có đợt tương tự?</Text>
              <View style={styles.row}>
                <Action label="Có" secondary={prevForm.tungCoDotTuongTu !== true} disabled={!canEditMock || writeBlocked}
                  onPress={() => setPrevForm((f) => ({ ...f, tungCoDotTuongTu: true }))} />
                <Action label="Không" secondary={prevForm.tungCoDotTuongTu !== false} disabled={!canEditMock || writeBlocked}
                  onPress={() => setPrevForm((f) => ({
                    ...f,
                    tungCoDotTuongTu: false,
                    tuoiKhoiPhat: '',
                    soDotTruoc: '',
                    kieuDienBien: '',
                    bieuHienDotTruoc: '',
                    thoiGianTuDotGanNhat: '',
                    dienBienCacDotTruoc: '',
                  }))} />
              </View>
              {prevForm.tungCoDotTuongTu !== false && (
                <>
                  <Field label="Tuổi khởi phát (≥ 0)" mode="numeric" value={prevForm.tuoiKhoiPhat ?? ''}
                    disabled={!canEditMock || writeBlocked}
                    onChange={(tuoiKhoiPhat) => setPrevForm((f) => ({ ...f, tuoiKhoiPhat }))} />
                  <Field label="Số đợt trước (≥ 0)" mode="numeric" value={prevForm.soDotTruoc ?? ''}
                    disabled={!canEditMock || writeBlocked}
                    onChange={(soDotTruoc) => setPrevForm((f) => ({ ...f, soDotTruoc }))} />
                  <Text style={styles.label}>Kiểu diễn biến</Text>
                  <View style={styles.row}>
                    {episodeCourseTypes.map((opt) => (
                      <Action key={opt} label={opt} secondary={prevForm.kieuDienBien !== opt}
                        disabled={!canEditMock || writeBlocked}
                        onPress={() => setPrevForm((f) => ({ ...f, kieuDienBien: opt }))} />
                    ))}
                  </View>
                  <Text style={styles.label}>Biểu hiện đợt trước</Text>
                  <View style={styles.row}>
                    {episodeManifestationTypes.map((opt) => (
                      <Action key={opt} label={opt} secondary={prevForm.bieuHienDotTruoc !== opt}
                        disabled={!canEditMock || writeBlocked}
                        onPress={() => setPrevForm((f) => ({ ...f, bieuHienDotTruoc: opt }))} />
                    ))}
                  </View>
                  <Field label="Thời gian từ đợt gần nhất (tháng, ≥ 0)" mode="numeric"
                    value={prevForm.thoiGianTuDotGanNhat ?? ''} disabled={!canEditMock || writeBlocked}
                    onChange={(thoiGianTuDotGanNhat) => setPrevForm((f) => ({ ...f, thoiGianTuDotGanNhat }))} />
                  <Field label="Diễn biến các đợt trước" multiline value={prevForm.dienBienCacDotTruoc ?? ''}
                    disabled={!canEditMock || writeBlocked}
                    onChange={(dienBienCacDotTruoc) => setPrevForm((f) => ({ ...f, dienBienCacDotTruoc }))} />
                </>
              )}
              <Text style={styles.label}>Đã từng khám cấp cứu hoặc nhập viện?</Text>
              <View style={styles.row}>
                <Action label="Có" secondary={prevForm.daTungNhapVien !== true} disabled={!canEditMock || writeBlocked}
                  onPress={() => setPrevForm((f) => ({ ...f, daTungNhapVien: true }))} />
                <Action label="Không" secondary={prevForm.daTungNhapVien !== false} disabled={!canEditMock || writeBlocked}
                  onPress={() => setPrevForm((f) => ({ ...f, daTungNhapVien: false, soLanNhapVien: '' }))} />
              </View>
              {prevForm.daTungNhapVien === true && (
                <Field label="Số lần nhập viện (≥ 0)" mode="numeric" value={prevForm.soLanNhapVien ?? ''}
                  disabled={!canEditMock || writeBlocked}
                  onChange={(soLanNhapVien) => setPrevForm((f) => ({ ...f, soLanNhapVien }))} />
              )}
              <View style={styles.row}>
                {canEdit && (
                  <Action label="Lưu đợt bệnh trước" pending={state.busyGroup === 'previousEpisodes'}
                    disabled={writeBlocked} onPress={() => void feature.savePreviousEpisodes(prevForm)} />
                )}
                <Action label="Tiếp tục: Dị ứng & Thuốc" secondary onPress={() => feature.setStep('allergy-meds')} />
              </View>
            </View>
          )}

          {state.step === 'subtype' && recordType === 'CAP' && (
            <View style={styles.card}>
              <Text style={styles.subtitle}>Tình trạng nhiễm trùng (Hồ sơ CAP)</Text>
              {!canEditMock && state.source === 'remote' && (
                <Feedback>API PUT /infection-status chưa có trên backend (chỉ lưu trong chế độ QA mock).</Feedback>
              )}
              <Text style={styles.itemTitle}>Hô hấp</Text>
              <View style={styles.row}>
                <Action label="Ho" secondary={!infectionForm.hoHapHo} disabled={!canEditMock || writeBlocked}
                  onPress={() => setInfectionForm((f) => ({ ...f, hoHapHo: !f.hoHapHo }))} />
                <Action label="Đau họng" secondary={!infectionForm.hoHapDauHong} disabled={!canEditMock || writeBlocked}
                  onPress={() => setInfectionForm((f) => ({ ...f, hoHapDauHong: !f.hoHapDauHong }))} />
                <Action label="Hắt hơi" secondary={!infectionForm.hoHapHatHoi} disabled={!canEditMock || writeBlocked}
                  onPress={() => setInfectionForm((f) => ({ ...f, hoHapHatHoi: !f.hoHapHatHoi }))} />
                <Action label="Sổ mũi" secondary={!infectionForm.hoHapSoMui} disabled={!canEditMock || writeBlocked}
                  onPress={() => setInfectionForm((f) => ({ ...f, hoHapSoMui: !f.hoHapSoMui }))} />
              </View>
              <Field label="Hô hấp — thời gian (ngày, ≥ 0)" mode="numeric" value={infectionForm.hoHapThoiGian ?? ''}
                disabled={!canEditMock || writeBlocked}
                onChange={(hoHapThoiGian) => setInfectionForm((f) => ({ ...f, hoHapThoiGian }))} />
              <Field label="Hô hấp — khoảng cách (ngày, ≥ 0)" mode="numeric" value={infectionForm.hoHapKhoangCach ?? ''}
                disabled={!canEditMock || writeBlocked}
                onChange={(hoHapKhoangCach) => setInfectionForm((f) => ({ ...f, hoHapKhoangCach }))} />

              <Text style={styles.itemTitle}>Tiết niệu & Da</Text>
              <View style={styles.row}>
                <Action label="Tiểu rắt" secondary={!infectionForm.tietNieuTieuRat} disabled={!canEditMock || writeBlocked}
                  onPress={() => setInfectionForm((f) => ({ ...f, tietNieuTieuRat: !f.tietNieuTieuRat }))} />
                <Action label="Tiểu buốt" secondary={!infectionForm.tietNieuTieuBuot} disabled={!canEditMock || writeBlocked}
                  onPress={() => setInfectionForm((f) => ({ ...f, tietNieuTieuBuot: !f.tietNieuTieuBuot }))} />
                <Action label="Mụn da" secondary={!infectionForm.daMun} disabled={!canEditMock || writeBlocked}
                  onPress={() => setInfectionForm((f) => ({ ...f, daMun: !f.daMun }))} />
                <Action label="Nhọt da" secondary={!infectionForm.daNhot} disabled={!canEditMock || writeBlocked}
                  onPress={() => setInfectionForm((f) => ({ ...f, daNhot: !f.daNhot }))} />
              </View>

              <Text style={styles.itemTitle}>Nhiễm trùng khác</Text>
              <View style={styles.row}>
                <Action label="Có" secondary={!infectionForm.hasKhac} disabled={!canEditMock || writeBlocked}
                  onPress={() => setInfectionForm((f) => ({ ...f, hasKhac: true }))} />
                <Action label="Không" secondary={Boolean(infectionForm.hasKhac)} disabled={!canEditMock || writeBlocked}
                  onPress={() => setInfectionForm((f) => ({
                    ...f, hasKhac: false, khacGhiRo: '', khacThoiGian: '', khacKhoangCach: '',
                  }))} />
              </View>
              {infectionForm.hasKhac && (
                <>
                  <Field label="Ghi rõ nhiễm trùng khác" value={infectionForm.khacGhiRo ?? ''}
                    disabled={!canEditMock || writeBlocked}
                    onChange={(khacGhiRo) => setInfectionForm((f) => ({ ...f, khacGhiRo }))} />
                  <Field label="Thời gian (ngày, ≥ 0)" mode="numeric" value={infectionForm.khacThoiGian ?? ''}
                    disabled={!canEditMock || writeBlocked}
                    onChange={(khacThoiGian) => setInfectionForm((f) => ({ ...f, khacThoiGian }))} />
                </>
              )}

              <View style={styles.row}>
                {canEdit && (
                  <Action label="Lưu tình trạng nhiễm trùng" pending={state.busyGroup === 'infectionStatus'}
                    disabled={writeBlocked} onPress={() => void feature.saveInfectionStatus(infectionForm)} />
                )}
                <Action label="Tiếp tục: Dị ứng & Thuốc" secondary onPress={() => feature.setStep('allergy-meds')} />
              </View>
            </View>
          )}

          {state.step === 'allergy-meds' && (
            <View style={styles.card}>
              <Text style={styles.subtitle}>Hoàn cảnh dị ứng & Thuốc đã dùng trước khám</Text>
              {!canEditMock && state.source === 'remote' && (
                <Feedback>API PUT /allergy-context chưa có trên backend (chỉ lưu trong chế độ QA mock).</Feedback>
              )}

              <View style={styles.item}>
                <Text style={styles.itemTitle}>Thức ăn nghi ngờ</Text>
                <Field label="Tên thức ăn nghi ngờ" value={allergyForm.thucAnNghiNgo ?? ''}
                  disabled={!canEditMock || writeBlocked}
                  onChange={(thucAnNghiNgo) => setAllergyForm((f) => ({ ...f, thucAnNghiNgo }))} />
                <Field label="Thời gian sau ăn (giờ, ≥ 0)" mode="numeric" value={allergyForm.thucAnThoiGian ?? ''}
                  disabled={!canEditMock || writeBlocked}
                  onChange={(thucAnThoiGian) => setAllergyForm((f) => ({ ...f, thucAnThoiGian }))} />
                <Text style={styles.label}>Từng bị dị ứng thức ăn này?</Text>
                <View style={styles.row}>
                  <Action label="Có" secondary={allergyForm.thucAnTungBi !== true} disabled={!canEditMock || writeBlocked}
                    onPress={() => setAllergyForm((f) => ({ ...f, thucAnTungBi: true }))} />
                  <Action label="Không" secondary={allergyForm.thucAnTungBi !== false} disabled={!canEditMock || writeBlocked}
                    onPress={() => setAllergyForm((f) => ({
                      ...f, thucAnTungBi: false, thucAnLoaiTienSu: '', thucAnTienSuGhiRo: '',
                    }))} />
                </View>
                {allergyForm.thucAnTungBi === true && (
                  <>
                    <View style={styles.row}>
                      {allergyHistoryTypes.map((opt) => (
                        <Action key={opt} label={opt} secondary={allergyForm.thucAnLoaiTienSu !== opt}
                          disabled={!canEditMock || writeBlocked}
                          onPress={() => setAllergyForm((f) => ({ ...f, thucAnLoaiTienSu: opt }))} />
                      ))}
                    </View>
                    <Field label="Ghi rõ tiền sử dị ứng thức ăn" value={allergyForm.thucAnTienSuGhiRo ?? ''}
                      disabled={!canEditMock || writeBlocked}
                      onChange={(thucAnTienSuGhiRo) => setAllergyForm((f) => ({ ...f, thucAnTienSuGhiRo }))} />
                  </>
                )}
              </View>

              <View style={styles.item}>
                <Text style={styles.itemTitle}>Thuốc nghi ngờ</Text>
                <Field label="Tên thuốc nghi ngờ" value={allergyForm.thuocNghiNgo ?? ''}
                  disabled={!canEditMock || writeBlocked}
                  onChange={(thuocNghiNgo) => setAllergyForm((f) => ({ ...f, thuocNghiNgo }))} />
                <Field label="Thời gian sau dùng thuốc (giờ, ≥ 0)" mode="numeric" value={allergyForm.thuocThoiGian ?? ''}
                  disabled={!canEditMock || writeBlocked}
                  onChange={(thuocThoiGian) => setAllergyForm((f) => ({ ...f, thuocThoiGian }))} />
                <View style={styles.row}>
                  <Action label="Từng bị: Có" secondary={allergyForm.thuocTungBi !== true} disabled={!canEditMock || writeBlocked}
                    onPress={() => setAllergyForm((f) => ({ ...f, thuocTungBi: true }))} />
                  <Action label="Từng bị: Không" secondary={allergyForm.thuocTungBi !== false} disabled={!canEditMock || writeBlocked}
                    onPress={() => setAllergyForm((f) => ({
                      ...f, thuocTungBi: false, thuocLoaiTienSu: '', thuocTienSuGhiRo: '',
                    }))} />
                </View>
                {allergyForm.thuocTungBi === true && (
                  <Field label="Ghi rõ tiền sử dị ứng thuốc" value={allergyForm.thuocTienSuGhiRo ?? ''}
                    disabled={!canEditMock || writeBlocked}
                    onChange={(thuocTienSuGhiRo) => setAllergyForm((f) => ({ ...f, thuocTienSuGhiRo }))} />
                )}
              </View>

              {canEdit && (
                <Action label="Lưu hoàn cảnh dị ứng" pending={state.busyGroup === 'allergyContext'}
                  disabled={writeBlocked} onPress={() => void feature.saveAllergyContext(allergyForm)} />
              )}

              {recordType === 'MAN' && (
                <View style={styles.item}>
                  <Text style={styles.badge}>Mở rộng mock QA (STT 113 — chờ BE bổ sung vào DTO previous-episodes)</Text>
                  <Text style={styles.itemTitle}>Bảng thuốc đã dùng trước khám</Text>
                  {(prevForm.dieuTriTruocDo ?? []).map((row, idx) => (
                    <View key={idx} style={styles.subCard}>
                      <Text style={styles.label}>{`Dòng thuốc #${idx + 1}`}</Text>
                      <Field label="Tên thuốc" value={row.tenThuoc} disabled={!canEditMock || writeBlocked}
                        onChange={(tenThuoc) => updateMedRow(idx, { tenThuoc })} />
                      <Field label="Liều dùng" value={row.lieuDung} disabled={!canEditMock || writeBlocked}
                        onChange={(lieuDung) => updateMedRow(idx, { lieuDung })} />
                      <Field label="Thời gian dùng" value={row.thoiGianDung} disabled={!canEditMock || writeBlocked}
                        onChange={(thoiGianDung) => updateMedRow(idx, { thoiGianDung })} />
                      <View style={styles.row}>
                        {medicationAdherenceValues.map((opt) => (
                          <Action key={opt} label={`Tuân thủ: ${adherenceLabels[opt]}`} secondary={row.tuanThu !== opt}
                            disabled={!canEditMock || writeBlocked}
                            onPress={() => updateMedRow(idx, { tuanThu: opt })} />
                        ))}
                      </View>
                      <View style={styles.row}>
                        {medicationResponseValues.map((opt) => (
                          <Action key={opt} label={`Đáp ứng: ${responseLabels[opt]}`} secondary={row.dapUng !== opt}
                            disabled={!canEditMock || writeBlocked}
                            onPress={() => updateMedRow(idx, { dapUng: opt })} />
                        ))}
                      </View>
                    </View>
                  ))}
                  {canEditMock && (
                    <View style={styles.row}>
                      <Action label="+ Thêm dòng" secondary disabled={writeBlocked}
                        onPress={() => setPrevForm((f) => ({
                          ...f, dieuTriTruocDo: [...(f.dieuTriTruocDo ?? []), emptyMedRow()],
                        }))} />
                      <Action label="Lưu bảng thuốc (MAN)" pending={state.busyGroup === 'previousEpisodes'}
                        disabled={writeBlocked} onPress={() => void feature.savePreviousEpisodes(prevForm)} />
                    </View>
                  )}
                </View>
              )}

              <Action label="Tiếp tục: Tiền sử bản thân & Gia đình" secondary
                onPress={() => feature.setStep('personal-family')} />
            </View>
          )}

          {state.step === 'personal-family' && (
            <View style={styles.card}>
              <Text style={styles.subtitle}>Tiền sử bản thân</Text>

              <View style={styles.subCard}>
                <Text style={styles.label}>Tiền sử bệnh lý cơ địa</Text>
                <View style={styles.row}>
                  {triStateValues.map((opt) => (
                    <Action key={opt} label={triStateLabels[opt]} secondary={selfForm.tienSuCoDia !== opt}
                      disabled={!canEdit || writeBlocked}
                      onPress={() => setSelfForm((f) => opt === 'CO'
                        ? { ...f, tienSuCoDia: opt }
                        : {
                            ...f,
                            tienSuCoDia: opt,
                            coDiaViemDaCoDia: false,
                            coDiaHen: false,
                            coDiaViemMuiDiUng: false,
                            coDiaKhac: false,
                            coDiaKhacGhiRo: '',
                          })} />
                  ))}
                </View>
                {selfForm.tienSuCoDia === 'CO' && (
                  <>
                    <View style={styles.row}>
                      <Action label="Viêm da cơ địa" secondary={!selfForm.coDiaViemDaCoDia}
                        disabled={!canEdit || writeBlocked}
                        onPress={() => setSelfForm((f) => ({ ...f, coDiaViemDaCoDia: !f.coDiaViemDaCoDia }))} />
                      <Action label="Hen" secondary={!selfForm.coDiaHen} disabled={!canEdit || writeBlocked}
                        onPress={() => setSelfForm((f) => ({ ...f, coDiaHen: !f.coDiaHen }))} />
                      <Action label="Viêm mũi dị ứng" secondary={!selfForm.coDiaViemMuiDiUng}
                        disabled={!canEdit || writeBlocked}
                        onPress={() => setSelfForm((f) => ({ ...f, coDiaViemMuiDiUng: !f.coDiaViemMuiDiUng }))} />
                      <Action label="Khác" secondary={!selfForm.coDiaKhac} disabled={!canEdit || writeBlocked}
                        onPress={() => setSelfForm((f) => ({
                          ...f,
                          coDiaKhac: !f.coDiaKhac,
                          coDiaKhacGhiRo: !f.coDiaKhac ? f.coDiaKhacGhiRo : '',
                        }))} />
                    </View>
                    {selfForm.coDiaKhac && (
                      <Field label="Ghi rõ cơ địa khác" value={selfForm.coDiaKhacGhiRo ?? ''}
                        disabled={!canEdit || writeBlocked}
                        onChange={(coDiaKhacGhiRo) => setSelfForm((f) => ({ ...f, coDiaKhacGhiRo }))} />
                    )}
                  </>
                )}
              </View>

              <View style={styles.subCard}>
                <Text style={styles.label}>Tiền sử dị ứng</Text>
                <View style={styles.row}>
                  {triStateValues.map((opt) => (
                    <Action key={opt} label={triStateLabels[opt]} secondary={selfForm.tienSuDiUng !== opt}
                      disabled={!canEdit || writeBlocked}
                      onPress={() => setSelfForm((f) => opt === 'CO'
                        ? { ...f, tienSuDiUng: opt }
                        : {
                            ...f,
                            tienSuDiUng: opt,
                            diUngThuoc: false,
                            diUngThuocGhiRo: '',
                            diUngThucAn: false,
                            diUngThucAnGhiRo: '',
                            diUngDiNguyenKhac: false,
                            diUngDiNguyenKhacGhiRo: '',
                          })} />
                  ))}
                </View>
                {selfForm.tienSuDiUng === 'CO' && (
                  <>
                    <View style={styles.row}>
                      <Action label="Thuốc" secondary={!selfForm.diUngThuoc} disabled={!canEdit || writeBlocked}
                        onPress={() => setSelfForm((f) => ({
                          ...f, diUngThuoc: !f.diUngThuoc, diUngThuocGhiRo: !f.diUngThuoc ? f.diUngThuocGhiRo : '',
                        }))} />
                      <Action label="Thức ăn" secondary={!selfForm.diUngThucAn} disabled={!canEdit || writeBlocked}
                        onPress={() => setSelfForm((f) => ({
                          ...f, diUngThucAn: !f.diUngThucAn, diUngThucAnGhiRo: !f.diUngThucAn ? f.diUngThucAnGhiRo : '',
                        }))} />
                      <Action label="Dị nguyên khác" secondary={!selfForm.diUngDiNguyenKhac}
                        disabled={!canEdit || writeBlocked}
                        onPress={() => setSelfForm((f) => ({
                          ...f,
                          diUngDiNguyenKhac: !f.diUngDiNguyenKhac,
                          diUngDiNguyenKhacGhiRo: !f.diUngDiNguyenKhac ? f.diUngDiNguyenKhacGhiRo : '',
                        }))} />
                    </View>
                    {selfForm.diUngThuoc && (
                      <Field label="Ghi rõ dị ứng thuốc" value={selfForm.diUngThuocGhiRo ?? ''}
                        disabled={!canEdit || writeBlocked}
                        onChange={(diUngThuocGhiRo) => setSelfForm((f) => ({ ...f, diUngThuocGhiRo }))} />
                    )}
                    {selfForm.diUngThucAn && (
                      <Field label="Ghi rõ dị ứng thức ăn" value={selfForm.diUngThucAnGhiRo ?? ''}
                        disabled={!canEdit || writeBlocked}
                        onChange={(diUngThucAnGhiRo) => setSelfForm((f) => ({ ...f, diUngThucAnGhiRo }))} />
                    )}
                    {selfForm.diUngDiNguyenKhac && (
                      <Field label="Ghi rõ dị nguyên khác" value={selfForm.diUngDiNguyenKhacGhiRo ?? ''}
                        disabled={!canEdit || writeBlocked}
                        onChange={(diUngDiNguyenKhacGhiRo) => setSelfForm((f) => ({ ...f, diUngDiNguyenKhacGhiRo }))} />
                    )}
                  </>
                )}
              </View>

              {renderBooleanPair(
                'Tiền sử bệnh lý tuyến giáp',
                selfForm.tienSuTuyenGiap,
                selfForm.tienSuTuyenGiapGhiRo,
                (next) => setSelfForm((f) => ({ ...f, tienSuTuyenGiap: next, tienSuTuyenGiapGhiRo: next ? f.tienSuTuyenGiapGhiRo : '' })),
                (tienSuTuyenGiapGhiRo) => setSelfForm((f) => ({ ...f, tienSuTuyenGiapGhiRo })),
              )}
              {renderBooleanPair(
                'Tiền sử bệnh tự miễn',
                selfForm.tienSuTuMien,
                selfForm.tienSuTuMienGhiRo,
                (next) => setSelfForm((f) => ({ ...f, tienSuTuMien: next, tienSuTuMienGhiRo: next ? f.tienSuTuMienGhiRo : '' })),
                (tienSuTuMienGhiRo) => setSelfForm((f) => ({ ...f, tienSuTuMienGhiRo })),
              )}
              {renderBooleanPair(
                'Tiền sử phản vệ',
                selfForm.tienSuPhanVe,
                selfForm.tienSuPhanVeGhiRo,
                (next) => setSelfForm((f) => ({ ...f, tienSuPhanVe: next, tienSuPhanVeGhiRo: next ? f.tienSuPhanVeGhiRo : '' })),
                (tienSuPhanVeGhiRo) => setSelfForm((f) => ({ ...f, tienSuPhanVeGhiRo })),
              )}
              {renderBooleanPair(
                'Tiền sử viêm nhiễm mạn tính',
                selfForm.tienSuViemNhiemMan,
                selfForm.tienSuViemNhiemManGhiRo,
                (next) => setSelfForm((f) => ({ ...f, tienSuViemNhiemMan: next, tienSuViemNhiemManGhiRo: next ? f.tienSuViemNhiemManGhiRo : '' })),
                (tienSuViemNhiemManGhiRo) => setSelfForm((f) => ({ ...f, tienSuViemNhiemManGhiRo })),
              )}
              {renderBooleanPair(
                'Tiền sử bệnh lý khác',
                selfForm.tienSuBenhKhac,
                selfForm.tienSuBenhKhacGhiRo,
                (next) => setSelfForm((f) => ({ ...f, tienSuBenhKhac: next, tienSuBenhKhacGhiRo: next ? f.tienSuBenhKhacGhiRo : '' })),
                (tienSuBenhKhacGhiRo) => setSelfForm((f) => ({ ...f, tienSuBenhKhacGhiRo })),
              )}

              {canEdit && (
                <Action label="Lưu tiền sử bản thân" pending={state.busyGroup === 'selfHistory'}
                  disabled={writeBlocked} onPress={() => void feature.saveSelfHistory(selfForm)} />
              )}

              <Text style={styles.subtitle}>Tiền sử gia đình & Điều trị trước khám</Text>
              <View style={styles.row}>
                {familyHistoryValues.map((opt) => (
                  <Action key={opt} label={familyLabels[opt]} secondary={familyForm.tienSuGiaDinh !== opt}
                    disabled={!canEdit || writeBlocked}
                    onPress={() => setFamilyForm((f) => ({
                      ...f,
                      tienSuGiaDinh: opt,
                      tienSuGiaDinhGhiRo: opt === 'Co' ? f.tienSuGiaDinhGhiRo : '',
                    }))} />
                ))}
              </View>
              {familyForm.tienSuGiaDinh === 'Co' && (
                <Field label="Ghi rõ (thành viên – bệnh lý – diễn biến)" multiline
                  value={familyForm.tienSuGiaDinhGhiRo ?? ''} disabled={!canEdit || writeBlocked}
                  onChange={(tienSuGiaDinhGhiRo) => setFamilyForm((f) => ({ ...f, tienSuGiaDinhGhiRo }))} />
              )}
              <Action label={familyForm.daDieuTriTruocKham ? 'Đã điều trị trước khám: Có' : 'Đã điều trị trước khám: Không'}
                secondary={!familyForm.daDieuTriTruocKham} disabled={!canEdit || writeBlocked}
                onPress={() => setFamilyForm((f) => ({ ...f, daDieuTriTruocKham: !f.daDieuTriTruocKham }))} />

              <View style={styles.row}>
                {canEdit && (
                  <Action label="Lưu tiền sử gia đình" pending={state.busyGroup === 'familyHistory'}
                    disabled={writeBlocked} onPress={() => void feature.saveFamilyHistory(familyForm)} />
                )}
                <Action label="Xem lại tổng hợp" secondary onPress={() => feature.setStep('review')} />
              </View>
            </View>
          )}

          {state.step === 'review' && (
            <View style={styles.card}>
              <Text style={styles.subtitle}>Xem lại bệnh sử đã xác nhận</Text>
              <Text style={styles.label}>
                {`Hồ sơ #${state.history.recordId} (${state.history.loaiBenhAn})`}
              </Text>
              <View style={styles.item}>
                <Text style={styles.itemTitle}>Tiền sử bản thân</Text>
                {state.history.selfHistory ? (
                  <>
                    <Text style={styles.label}>
                      {`Cơ địa: ${state.history.selfHistory.data.tienSuCoDia ? triStateLabels[state.history.selfHistory.data.tienSuCoDia] : 'Chưa ghi nhận'}`}
                    </Text>
                    {state.history.selfHistory.data.coDiaKhacGhiRo && (
                      <Text style={styles.label}>{`Cơ địa khác: ${state.history.selfHistory.data.coDiaKhacGhiRo}`}</Text>
                    )}
                    <Text style={styles.label}>
                      {`Dị ứng: ${state.history.selfHistory.data.tienSuDiUng ? triStateLabels[state.history.selfHistory.data.tienSuDiUng] : 'Chưa ghi nhận'}`}
                    </Text>
                    <Text style={styles.label}>
                      {`Cập nhật lúc ${new Date(state.history.selfHistory.fetchedAt).toLocaleTimeString('vi-VN')}`}
                    </Text>
                  </>
                ) : <Text style={styles.label}>Chưa có dữ liệu.</Text>}
              </View>

              <View style={styles.item}>
                <Text style={styles.itemTitle}>Tiền sử gia đình</Text>
                {state.history.familyHistory?.data.tienSuGiaDinh ? (
                  <>
                    <Text style={styles.label}>
                      {`Gia đình: ${familyLabels[state.history.familyHistory.data.tienSuGiaDinh]}`}
                    </Text>
                    {state.history.familyHistory.data.tienSuGiaDinhGhiRo && (
                      <Text style={styles.label}>{`Ghi rõ: ${state.history.familyHistory.data.tienSuGiaDinhGhiRo}`}</Text>
                    )}
                  </>
                ) : <Text style={styles.label}>Chưa có dữ liệu.</Text>}
              </View>

              <View style={styles.item}>
                <Text style={styles.itemTitle}>Hoàn cảnh dị ứng</Text>
                {state.history.allergyContext ? (
                  <Text style={styles.label}>
                    {`Thức ăn: ${state.history.allergyContext.data.thucAnNghiNgo ?? '—'} · Thuốc: ${state.history.allergyContext.data.thuocNghiNgo ?? '—'}`}
                  </Text>
                ) : <Text style={styles.label}>Chưa có dữ liệu.</Text>}
              </View>

              {recordType === 'MAN' && (
                <View style={styles.item}>
                  <Text style={styles.itemTitle}>Đợt bệnh trước & Thuốc đã dùng (MAN)</Text>
                  {state.history.previousEpisodes ? (
                    <>
                      <Text style={styles.label}>
                        {`Số đợt trước: ${state.history.previousEpisodes.data.soDotTruoc ?? '—'} · Tuổi khởi phát: ${state.history.previousEpisodes.data.tuoiKhoiPhat ?? '—'}`}
                      </Text>
                      <Text style={styles.label}>
                        {`Thuốc trước khám: ${state.history.previousEpisodes.data.dieuTriTruocDo?.length ?? 0} dòng`}
                      </Text>
                    </>
                  ) : <Text style={styles.label}>Chưa có dữ liệu.</Text>}
                </View>
              )}

              {recordType === 'CAP' && (
                <View style={styles.item}>
                  <Text style={styles.itemTitle}>Tình trạng nhiễm trùng (CAP)</Text>
                  {state.history.infectionStatus ? (
                    <Text style={styles.label}>
                      {`Hô hấp: ${state.history.infectionStatus.data.hoHapThoiGian !== undefined ? `${state.history.infectionStatus.data.hoHapThoiGian} ngày` : '—'} · Khác: ${state.history.infectionStatus.data.khacGhiRo ?? '—'}`}
                    </Text>
                  ) : <Text style={styles.label}>Chưa có dữ liệu.</Text>}
                </View>
              )}
            </View>
          )}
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
  badge: { fontSize: 12, fontWeight: '700', color: '#7A4F01', backgroundColor: '#FFF3CD', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, alignSelf: 'flex-start' },
  field: { gap: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  label: { color: colors.muted, fontSize: 14 },
  input: { borderColor: colors.border, borderWidth: 1, borderRadius: 8, padding: 9, minHeight: 48, color: colors.ink },
  multiline: { minHeight: 72, textAlignVertical: 'top' },
});
