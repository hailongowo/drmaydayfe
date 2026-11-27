import { colors } from '../ui/theme';
import { useScreenPanel } from '../ui/screenNavigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  acuteRecordToInput, canManageExamFindings, chronicRecordToInput, emptyAcuteInput,
  emptyChronicInput, sanitizeAcuteInput, sanitizeChronicInput, validationMessage,
} from './contracts';
import type {
  AcuteExamFindingsInput, ChronicExamFindingsInput, ExamFindingsIssue, ExamSubtype,
} from './contracts';
import type { ExamFindingsFeature } from './state';

type ActionProps = { label: string; onPress: () => void; disabled?: boolean; pending?: boolean; secondary?: boolean };

const issueMessages: Record<ExamFindingsIssue, string> = {
  validation: validationMessage,
  data: 'Không đọc được dữ liệu khám thực thể từ dịch vụ.',
  offline: 'Cần kết nối mạng để lưu khám thực thể.',
  unsent: 'Chưa gửi được dữ liệu lên hệ thống. Bạn có thể thử lại.',
  'offline-after': 'Mất kết nối sau khi gửi. Hãy đối soát trước khi gửi lại.',
  expired: 'Phiên đăng nhập đã hết hạn.',
  forbidden: 'Bạn không có quyền thực hiện thao tác này.',
  missing: 'Không tìm thấy phiên khám.',
  'type-mismatch': 'Loại phiên khám không khớp với biểu mẫu đang gửi (4008).',
  server: 'Dịch vụ tạm thời gián đoạn.',
  uncertain: 'Chưa xác nhận kết quả lưu. Hãy kiểm tra lại trước khi gửi lại.',
  storage: 'Không thể cập nhật bộ nhớ đệm trên thiết bị.',
  timeout: 'Yêu cầu quá thời gian chờ. Hãy kiểm tra trạng thái trước khi gửi lại.',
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
      <TextInput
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

function Toggle({
  label, value, onToggle, disabled, Action,
}: {
  label: string;
  value: boolean;
  onToggle: () => void;
  disabled?: boolean;
  Action: ComponentType<ActionProps>;
}) {
  return (
    <Action
      label={`${label}: ${value ? 'Có' : 'Không'}`}
      secondary={!value}
      disabled={disabled}
      onPress={onToggle}
    />
  );
}

export function ExamFindingsScreen({
  feature, openEncounters, openLesionDetails, openAttachments, Action, Feedback,
}: {
  feature: ExamFindingsFeature;
  openEncounters?: () => void;
  openLesionDetails?: (examId: string, subtype: ExamSubtype, label?: string) => void;
  openAttachments?: (purposeHint: 'Anh san phu' | 'Anh phu mach', label?: string) => void;
  Action: ComponentType<ActionProps>;
  Feedback: ComponentType<{ children: ReactNode; error?: boolean }>;
}) {
  const state = useSyncExternalStore(feature.subscribe, feature.getSnapshot);
  useScreenPanel({ busy: Boolean(state.submitting) });
  const canEdit = canManageExamFindings(state.role);
  const writeBlocked = !state.online || state.submitting || Boolean(state.unconfirmedWrite);

  const [examInput, setExamInput] = useState(state.examId);
  const [acuteForm, setAcuteForm] = useState<AcuteExamFindingsInput>(() => emptyAcuteInput(state.examId));
  const [chronicForm, setChronicForm] = useState<ChronicExamFindingsInput>(() => emptyChronicInput(state.examId));

  useEffect(() => {
    setExamInput(state.examId);
  }, [state.examId]);

  useEffect(() => {
    if (state.subtype === 'CAP') {
      if (state.draft?.subtype === 'CAP' && state.draft.examId === state.examId) {
        setAcuteForm(state.draft.input);
      } else if (state.confirmed?.subtype === 'CAP' && state.confirmed.data.loaiBenhAn === 'CAP') {
        setAcuteForm(acuteRecordToInput(state.confirmed.data));
      } else {
        setAcuteForm(emptyAcuteInput(state.examId));
      }
    } else if (state.subtype === 'MAN') {
      if (state.draft?.subtype === 'MAN' && state.draft.examId === state.examId) {
        setChronicForm(state.draft.input);
      } else if (state.confirmed?.subtype === 'MAN' && state.confirmed.data.loaiBenhAn === 'MAN') {
        setChronicForm(chronicRecordToInput(state.confirmed.data));
      } else {
        setChronicForm(emptyChronicInput(state.examId));
      }
    }
  }, [state.examId, state.subtype, state.confirmed, state.draft]);

  const updateAcute = (updater: (prev: AcuteExamFindingsInput) => AcuteExamFindingsInput) => {
    setAcuteForm((prev) => sanitizeAcuteInput(updater(prev)));
  };

  const updateChronic = (updater: (prev: ChronicExamFindingsInput) => ChronicExamFindingsInput) => {
    setChronicForm((prev) => sanitizeChronicInput(updater(prev)));
  };

  return (
    <>
      <Text accessibilityRole="header" style={styles.title}>
        {state.source === 'mock' ? 'Khám thực thể · QA' : 'Khám thực thể'}
      </Text>

      <View style={styles.row}>
        {openEncounters && <Action label="Phiên khám (F08)" secondary onPress={openEncounters} />}
        {openLesionDetails && state.subtype && (
          <Action
            label="Mở bảng tổn thương (F13)"
            secondary
            onPress={() => openLesionDetails(state.examId, state.subtype!, state.examLabel)}
          />
        )}
      </View>

      {!canEdit && <Feedback error>{issueMessages.forbidden}</Feedback>}

      {canEdit && (
        <>
          <View style={styles.card}>
            <Text style={styles.subtitle}>
              {state.examLabel ?? `Phiên khám #${state.examId}`}
              {state.subtype ? ` · ${state.subtype}` : ''}
            </Text>
            <Field
              label="Mã phiên khám (exam_id)"
              mode="numeric"
              value={examInput}
              onChange={setExamInput}
              error={state.fieldErrors?.examId}
              disabled={state.submitting}
            />
            <View style={styles.row}>
              <Action label="Mở phiên khám" onPress={() => void feature.openForExam(examInput)} disabled={state.submitting} />
              {state.source === 'mock' && (
                <>
                  <Action label="Phiên #83 (CAP)" secondary={state.examId !== '83'}
                    onPress={() => void feature.openForExam('83')} disabled={state.submitting} />
                  <Action label="Phiên #82 (MAN)" secondary={state.examId !== '82'}
                    onPress={() => void feature.openForExam('82')} disabled={state.submitting} />
                </>
              )}
              {state.source === 'remote' && (
                (['CAP', 'MAN'] as ExamSubtype[]).map((type) => (
                  <Action key={type} label={`Loại ${type}`} secondary={state.subtype !== type}
                    onPress={() => void feature.setSubtype(type)} disabled={state.submitting} />
                ))
              )}
            </View>

            {!state.online && (
              <Feedback>{state.confirmed ? 'Đang xem bản đã lưu.' : 'Bạn đang ngoại tuyến.'}</Feedback>
            )}
            {state.confirmed && (
              <Feedback>{`Xác nhận lúc ${new Date(state.confirmed.fetchedAt).toLocaleString('vi-VN')}`}</Feedback>
            )}
            {state.draft && (
              <Feedback>{`Nháp trên máy lưu lúc ${new Date(state.draft.savedAt).toLocaleTimeString('vi-VN')}`}</Feedback>
            )}
            {state.reading && <ActivityIndicator accessibilityLabel="Đang tải thông tin phiên khám" />}
            {state.readIssue && <Feedback error>{issueMessages[state.readIssue]}</Feedback>}
            {state.readIssue && state.online && (
              <Action label="Thử lại tải phiên" secondary onPress={() => void feature.loadExam(state.examId, true, state.subtype)} />
            )}
            {!state.reading && !state.confirmed && !state.readIssue && state.emptyConfirmed && (
              <Feedback>Chưa có dữ liệu</Feedback>
            )}
            {!state.reading && !state.online && !state.confirmed && !state.draft && !state.readIssue && (
              <Feedback>Chưa có dữ liệu trên thiết bị.</Feedback>
            )}
          </View>

          {state.notice && <Feedback>{state.notice}</Feedback>}
          {state.writeIssue && <Feedback error>{issueMessages[state.writeIssue]}</Feedback>}
          {state.unconfirmedWrite && (
            <View style={styles.card}>
              <Feedback error>
                {`Chưa xác nhận kết quả lưu cho phiên #${state.unconfirmedWrite.examId} (${state.unconfirmedWrite.subtype}).`}
              </Feedback>
              <Action
                label={state.source === 'mock' ? 'Đối soát trạng thái phiên' : 'Đã kiểm tra — mở khóa gửi lại'}
                secondary
                onPress={() => void feature.reconcile()}
              />
            </View>
          )}

          {!state.reading && state.subtype === 'CAP' && (
            <View style={styles.card}>
              <Text accessibilityRole="header" style={styles.subtitle}>Biểu hiện khám cấp tính (CAP)</Text>
              <Toggle label="Có sẩn phù" value={acuteForm.coSanPhu} disabled={state.submitting} Action={Action}
                onToggle={() => updateAcute((f) => ({ ...f, coSanPhu: !f.coSanPhu }))} />
              {acuteForm.coSanPhu && (
                <>
                  <Toggle label="Có ảnh sẩn phù (liên kết F19)" value={acuteForm.coAnhSanPhu} disabled={state.submitting}
                    Action={Action} onToggle={() => updateAcute((f) => ({ ...f, coAnhSanPhu: !f.coAnhSanPhu }))} />
                  {openAttachments && (
                    <Action label="Mở kho ảnh sẩn phù (F19)" secondary disabled={state.submitting}
                      onPress={() => openAttachments('Anh san phu', `Khám CAP · Phiên #${state.examId}`)} />
                  )}
                </>
              )}

              <Toggle label="Triệu chứng da niêm mạc" value={acuteForm.trieuChungDaNiemMac} disabled={state.submitting}
                Action={Action} onToggle={() => updateAcute((f) => ({ ...f, trieuChungDaNiemMac: !f.trieuChungDaNiemMac }))} />
              {acuteForm.trieuChungDaNiemMac && (
                <Field label="Ghi rõ triệu chứng da niêm mạc" value={acuteForm.trieuChungDaGhiRo}
                  disabled={state.submitting} onChange={(v) => updateAcute((f) => ({ ...f, trieuChungDaGhiRo: v }))} />
              )}

              <Toggle label="Triệu chứng hô hấp" value={acuteForm.trieuChungHoHap} disabled={state.submitting}
                Action={Action} onToggle={() => updateAcute((f) => ({ ...f, trieuChungHoHap: !f.trieuChungHoHap }))} />
              {acuteForm.trieuChungHoHap && (
                <Field label="Ghi rõ triệu chứng hô hấp" value={acuteForm.trieuChungHoHapGhiRo}
                  disabled={state.submitting} onChange={(v) => updateAcute((f) => ({ ...f, trieuChungHoHapGhiRo: v }))} />
              )}

              <Toggle label="Triệu chứng tuần hoàn" value={acuteForm.trieuChungTuanHoan} disabled={state.submitting}
                Action={Action} onToggle={() => updateAcute((f) => ({ ...f, trieuChungTuanHoan: !f.trieuChungTuanHoan }))} />
              {acuteForm.trieuChungTuanHoan && (
                <Field label="Ghi rõ triệu chứng tuần hoàn" value={acuteForm.trieuChungTuanHoanGhiRo}
                  disabled={state.submitting} onChange={(v) => updateAcute((f) => ({ ...f, trieuChungTuanHoanGhiRo: v }))} />
              )}

              <Toggle label="Triệu chứng tiêu hóa" value={acuteForm.trieuChungTieuHoa} disabled={state.submitting}
                Action={Action} onToggle={() => updateAcute((f) => ({ ...f, trieuChungTieuHoa: !f.trieuChungTieuHoa }))} />
              {acuteForm.trieuChungTieuHoa && (
                <>
                  <Field label="Ghi rõ triệu chứng tiêu hóa" value={acuteForm.trieuChungTieuHoaGhiRo}
                    disabled={state.submitting} onChange={(v) => updateAcute((f) => ({ ...f, trieuChungTieuHoaGhiRo: v }))} />
                  <Field label="Số lần nôn (≥ 0)" mode="numeric" value={acuteForm.soLanNon}
                    disabled={state.submitting} error={state.fieldErrors?.soLanNon}
                    onChange={(v) => updateAcute((f) => ({ ...f, soLanNon: v }))} />
                </>
              )}

              <Field label="Triệu chứng khác" multiline value={acuteForm.trieuChungKhac}
                disabled={state.submitting} onChange={(v) => updateAcute((f) => ({ ...f, trieuChungKhac: v }))} />

              <View style={styles.row}>
                <Action label="Lưu nháp" secondary disabled={state.submitting}
                  onPress={() => void feature.saveDraft('CAP', acuteForm)} />
                <Action label="Lưu khám thực thể" pending={state.submitting} disabled={writeBlocked}
                  onPress={() => void feature.saveAcute(acuteForm)} />
              </View>
            </View>
          )}

          {!state.reading && state.subtype === 'MAN' && (
            <View style={styles.card}>
              <Text accessibilityRole="header" style={styles.subtitle}>Biểu hiện khám mạn tính (MAN)</Text>

              <Toggle label="Hiện tại có sẩn phù" value={chronicForm.hienTaiCoSanPhu} disabled={state.submitting}
                Action={Action} onToggle={() => updateChronic((f) => ({ ...f, hienTaiCoSanPhu: !f.hienTaiCoSanPhu }))} />
              {chronicForm.hienTaiCoSanPhu && (
                <>
                  <Toggle label="Có ảnh sẩn phù (liên kết F19)" value={chronicForm.coAnhSanPhu} disabled={state.submitting}
                    Action={Action} onToggle={() => updateChronic((f) => ({ ...f, coAnhSanPhu: !f.coAnhSanPhu }))} />
                  {openAttachments && (
                    <Action label="Mở kho ảnh sẩn phù (F19)" secondary disabled={state.submitting}
                      onPress={() => openAttachments('Anh san phu', `Khám MAN · Phiên #${state.examId}`)} />
                  )}
                </>
              )}
              <Toggle label="Ưu thế ngẫu nhiên" value={chronicForm.uuTheNgauNhien} disabled={state.submitting}
                Action={Action} onToggle={() => updateChronic((f) => ({ ...f, uuTheNgauNhien: !f.uuTheNgauNhien }))} />
              <Field label="Thời gian tồn tại sẩn phù" value={chronicForm.thoiGianTonTaiSanPhu}
                disabled={state.submitting} onChange={(v) => updateChronic((f) => ({ ...f, thoiGianTonTaiSanPhu: v }))} />

              <Toggle label="Trong đợt có phù mạch" value={chronicForm.trongDotCoPhuMach} disabled={state.submitting}
                Action={Action} onToggle={() => updateChronic((f) => ({ ...f, trongDotCoPhuMach: !f.trongDotCoPhuMach }))} />

              {chronicForm.trongDotCoPhuMach && (
                <>
                  <Toggle label="Hiện tại có phù mạch" value={chronicForm.hienTaiCoPhuMach} disabled={state.submitting}
                    Action={Action} onToggle={() => updateChronic((f) => ({ ...f, hienTaiCoPhuMach: !f.hienTaiCoPhuMach }))} />
                  <Toggle label="Có ảnh phù mạch (liên kết F19)" value={chronicForm.coAnhPhuMach} disabled={state.submitting}
                    Action={Action} onToggle={() => updateChronic((f) => ({ ...f, coAnhPhuMach: !f.coAnhPhuMach }))} />
                  {openAttachments && (
                    <Action label="Mở kho ảnh phù mạch (F19)" secondary disabled={state.submitting}
                      onPress={() => openAttachments('Anh phu mach', `Khám MAN · Phiên #${state.examId}`)} />
                  )}
                  <Text style={styles.label}>Vị trí phù mạch</Text>
                  <View style={styles.row}>
                    <Toggle label="Mi mắt" value={chronicForm.phuViTriMat} disabled={state.submitting} Action={Action}
                      onToggle={() => updateChronic((f) => ({ ...f, phuViTriMat: !f.phuViTriMat }))} />
                    <Toggle label="Môi" value={chronicForm.phuViTriMoi} disabled={state.submitting} Action={Action}
                      onToggle={() => updateChronic((f) => ({ ...f, phuViTriMoi: !f.phuViTriMoi }))} />
                    <Toggle label="Lưỡi" value={chronicForm.phuViTriLuoi} disabled={state.submitting} Action={Action}
                      onToggle={() => updateChronic((f) => ({ ...f, phuViTriLuoi: !f.phuViTriLuoi }))} />
                    <Toggle label="Thanh quản" value={chronicForm.phuViTriThanhQuan} disabled={state.submitting} Action={Action}
                      onToggle={() => updateChronic((f) => ({ ...f, phuViTriThanhQuan: !f.phuViTriThanhQuan }))} />
                    <Toggle label="Bàn tay/chân" value={chronicForm.phuViTriBanTayChan} disabled={state.submitting} Action={Action}
                      onToggle={() => updateChronic((f) => ({ ...f, phuViTriBanTayChan: !f.phuViTriBanTayChan }))} />
                    <Toggle label="Sinh dục" value={chronicForm.phuViTriBoPhanSinhDuc} disabled={state.submitting} Action={Action}
                      onToggle={() => updateChronic((f) => ({ ...f, phuViTriBoPhanSinhDuc: !f.phuViTriBoPhanSinhDuc }))} />
                    <Toggle label="Vị trí khác" value={chronicForm.phuViTriKhac} disabled={state.submitting} Action={Action}
                      onToggle={() => updateChronic((f) => ({ ...f, phuViTriKhac: !f.phuViTriKhac }))} />
                  </View>
                  {chronicForm.phuViTriKhac && (
                    <Field
                      label="Ghi rõ vị trí phù khác (bắt buộc)"
                      value={chronicForm.phuViTriKhacGhiRo}
                      disabled={state.submitting}
                      error={state.fieldErrors?.phuViTriKhacGhiRo}
                      onChange={(v) => updateChronic((f) => ({ ...f, phuViTriKhacGhiRo: v }))}
                    />
                  )}
                  <Field label="Thời gian tồn tại phù mạch" value={chronicForm.thoiGianTonTaiPhuMach}
                    disabled={state.submitting} onChange={(v) => updateChronic((f) => ({ ...f, thoiGianTonTaiPhuMach: v }))} />
                </>
              )}

              <Field
                label="Điểm AAS7 (0–105, để trống nếu chưa đánh giá)"
                mode="numeric"
                value={chronicForm.diemAas7}
                disabled={state.submitting}
                error={state.fieldErrors?.diemAas7}
                onChange={(v) => updateChronic((f) => ({ ...f, diemAas7: v }))}
              />
              <Field
                label="Chẩn đoán tái khám"
                multiline
                value={chronicForm.chanDoanTaiKham}
                disabled={state.submitting}
                onChange={(v) => updateChronic((f) => ({ ...f, chanDoanTaiKham: v }))}
              />

              <View style={styles.row}>
                <Action label="Lưu nháp" secondary disabled={state.submitting}
                  onPress={() => void feature.saveDraft('MAN', chronicForm)} />
                <Action label="Lưu khám thực thể" pending={state.submitting} disabled={writeBlocked}
                  onPress={() => void feature.saveChronic(chronicForm)} />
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
  subtitle: { color: colors.ink, fontSize: 19, fontWeight: '700' },
  card: { backgroundColor: colors.surface, borderRadius: 20, padding: 18, gap: 12, borderWidth: 1, borderColor: colors.divider },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  field: { gap: 4 },
  label: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  input: {
    color: colors.ink, borderColor: colors.border, borderWidth: 1, borderRadius: 10,
    minHeight: 48, paddingHorizontal: 12, fontSize: 16,
  },
  multiline: { minHeight: 80, textAlignVertical: 'top', paddingVertical: 10 },
  invalid: { borderColor: colors.error },
  error: { color: colors.error, fontSize: 14 },
});
