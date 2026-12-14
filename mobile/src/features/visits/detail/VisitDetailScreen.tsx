import { useCallback, useEffect, useReducer, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { colors, radius, space } from '@/design/tokens';
import {
  decodeStimulationSession,
  type StimulationSession,
} from '@/features/stimulation/stimulation';
import { TestSessionScreen } from '@/features/stimulation/TestSessionScreen';
import { decodeVitalSignsList, type VitalSignItem } from '@/features/vitals/vitals';
import { VitalsFormScreen } from '@/features/vitals/VitalsFormScreen';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { SourceValue } from '@/shared/ui/SourceValue';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateTimeVn, formatDateVn } from '@/shared/utils/dates';

import { VisitFormScreen } from '../form/VisitFormScreen';
import { decodeExamDetail, type ExamDetail } from '../visits';

type Props = {
  client: ReturnType<typeof createClient>;
  role: 'PATIENT' | 'DOCTOR';
  currentPersonId: number;
  recordId: number;
  examId: number;
  onBack: () => void;
  onChanged?: () => void;
};

type SubScreen = 'none' | 'editVisit' | 'addVitals' | 'editTestSession';

function readError(error: unknown, label: string) {
  if (error instanceof RequestError) {
    if (error.status === 403) return `Bạn không có quyền xem ${label}.`;
    if (error.status === 404 || error.code === '1004') return `Không tìm thấy ${label}.`;
    if (error.kind === 'network' || error.kind === 'timeout') return 'Không thể kết nối. Hãy kiểm tra mạng.';
    if (error.kind === 'malformed') return `Dữ liệu ${label} không khớp hồ sơ.`;
  }
  return `Không tải được ${label}.`;
}

export function VisitDetailScreen({
  client,
  role,
  currentPersonId,
  recordId,
  examId,
  onBack,
  onChanged,
}: Props) {
  const isDoctor = role === 'DOCTOR';
  const [detail, setDetail] = useState<ExamDetail | undefined>(undefined);
  const [detailError, setDetailError] = useState('');
  const [vitals, setVitals] = useState<VitalSignItem[] | undefined>(undefined);
  const [vitalsError, setVitalsError] = useState('');
  const [stim, setStim] = useState<StimulationSession | undefined>(undefined);
  const [stimMissing, setStimMissing] = useState(false);
  const [stimError, setStimError] = useState('');
  const [subScreen, setSubScreen] = useState<SubScreen>('none');
  const [banner, setBanner] = useState('');
  const [tick, reload] = useReducer((n: number) => n + 1, 0);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (subScreen !== 'none') return false;
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [subScreen, onBack]);

  useEffect(() => {
    let live = true;
    const q = client.get('A65', { path: { exam_id: String(examId) } }, decodeExamDetail(recordId));
    void q.promise
      .then(data => {
        if (live) {
          setDetail(data);
          setDetailError('');
        }
      })
      .catch(err => {
        if (live) {
          client.invalidate('A65');
          setDetailError(readError(err, 'chi tiết lần khám'));
        }
      });
    return () => {
      live = false;
      q.release();
    };
  }, [client, examId, recordId, tick]);

  useEffect(() => {
    if (!isDoctor || !detail) return;
    let live = true;
    const q = client.get('A68', { query: { exam_id: String(examId) } }, decodeVitalSignsList(examId));
    void q.promise
      .then(list => {
        if (live) {
          setVitals(list);
          setVitalsError('');
        }
      })
      .catch(err => {
        if (live) {
          client.invalidate('A68');
          setVitalsError(readError(err, 'sinh hiệu'));
        }
      });
    return () => {
      live = false;
      q.release();
    };
  }, [client, isDoctor, detail, examId, tick]);

  useEffect(() => {
    if (!isDoctor || !detail || detail.recordType !== 'MAN') return;
    let live = true;
    const q = client.get(
      'A124',
      { path: { record_id: String(recordId), exam_id: String(examId) } },
      decodeStimulationSession(examId),
    );
    void q.promise
      .then(session => {
        if (live) {
          setStim(session);
          setStimMissing(false);
          setStimError('');
        }
      })
      .catch(err => {
        if (!live) return;
        client.invalidate('A124');
        if (err instanceof RequestError && (err.status === 404 || err.code === '1004')) {
          setStim(undefined);
          setStimMissing(true);
          setStimError('');
        } else {
          setStimError(readError(err, 'phiên nghiệm pháp'));
        }
      });
    return () => {
      live = false;
      q.release();
    };
  }, [client, isDoctor, detail, recordId, examId, tick]);

  const refreshAll = useCallback(() => {
    client.invalidate('A65');
    client.invalidate('A68');
    client.invalidate('A124');
    setDetail(undefined);
    setDetailError('');
    setVitals(undefined);
    setVitalsError('');
    setStim(undefined);
    setStimMissing(false);
    setStimError('');
    reload();
  }, [client]);

  const responsibleDoctorId = detail?.doctor?.doctorId ?? detail?.doctorId ?? null;
  const isResponsibleDoctor = isDoctor && responsibleDoctorId !== null && responsibleDoctorId === currentPersonId;

  if (subScreen === 'editVisit' && isDoctor && detail) {
    return (
      <VisitFormScreen
        client={client}
        recordId={recordId}
        existing={detail}
        onBack={() => setSubScreen('none')}
        onSaved={updated => {
          setDetail(updated);
          setSubScreen('none');
          setBanner('Đã cập nhật thông tin lần khám.');
          onChanged?.();
          reload();
        }}
      />
    );
  }

  if (subScreen === 'addVitals' && isDoctor && detail) {
    return (
      <VitalsFormScreen
        client={client}
        examId={detail.examId}
        onBack={() => setSubScreen('none')}
        onSaved={() => {
          setSubScreen('none');
          setBanner('Đã thêm lần đo sinh hiệu mới.');
          reload();
        }}
      />
    );
  }

  if (subScreen === 'editTestSession' && isDoctor && detail && detail.recordType === 'MAN') {
    return (
      <TestSessionScreen
        client={client}
        recordId={recordId}
        examId={detail.examId}
        isResponsibleDoctor={isResponsibleDoctor}
        existing={stim}
        onBack={() => setSubScreen('none')}
        onSaved={() => {
          setSubScreen('none');
          setBanner('Đã lưu thông tin phiên nghiệm pháp.');
          reload();
        }}
      />
    );
  }

  return (
    <ScreenFrame title={`Chi tiết lần khám #${examId}`} onBack={onBack}>
      {!!banner && <StatusPanel state="success" message={banner} />}

      {detailError ? (
        <StatusPanel state="error" message={detailError} retry={refreshAll} />
      ) : !detail ? (
        <StatusPanel state="loading" message="Đang tải chi tiết lần khám…" />
      ) : (
        <View style={styles.container}>
          <View style={styles.section}>
            <TextBlock
              role="header"
              variant="action"
              tone="primary"
              text={`Lần khám #${detail.visitNumber} · ${detail.recordType}`}
            />
            <SourceValue label="Ngày khám" value={formatDateVn(detail.examDate)} />
            <SourceValue
              label="Ngày hẹn tái khám"
              value={detail.followUpDate ? formatDateVn(detail.followUpDate) : undefined}
            />
            <SourceValue label="Bác sĩ phụ trách" value={detail.doctor?.doctorName ?? undefined} />
            <SourceValue label="Phòng khám" value={detail.clinic?.clinicName ?? undefined} />
            <SourceValue label="Lời dặn bệnh nhân" value={detail.instructions ?? undefined} />
          </View>

          {isDoctor && (
            <>
              <View style={styles.section}>
                <TextBlock role="header" variant="action" tone="primary" text="Ghi nhận lâm sàng (Bác sĩ)" />
                <SourceValue label="Tóm tắt lần khám" value={detail.visitSummary ?? undefined} />
                <SourceValue label="Kế hoạch lần khám tới" value={detail.nextVisitPlan ?? undefined} />
                <SourceValue label="Lấy mẫu huyết thanh" value={detail.serumSampleCollected} />
                <SourceValue label="Có sốt" value={detail.hasFever} />
                <SourceValue label="Nhiệt độ sốt" value={detail.feverTemperatureC} unit="°C" />
                <ActionButton
                  variant="secondary"
                  label="Sửa lượt khám và ngày hẹn"
                  onPress={() => setSubScreen('editVisit')}
                />
              </View>

              <View style={styles.section}>
                <TextBlock role="header" variant="action" tone="primary" text="Sinh hiệu (Lần đo)" />
                {vitalsError ? (
                  <StatusPanel state="error" message={vitalsError} retry={refreshAll} />
                ) : vitals === undefined ? (
                  <StatusPanel state="loading" message="Đang tải lịch sử đo sinh hiệu…" />
                ) : vitals.length === 0 ? (
                  <StatusPanel state="empty" message="Chưa có lần đo sinh hiệu nào." />
                ) : (
                  <View style={styles.list}>
                    {vitals.map(v => (
                      <View key={v.vitalSignId} style={styles.card}>
                        <TextBlock variant="caption" tone="primary" text={`Đo lúc: ${formatDateTimeVn(v.measuredAt)}`} />
                        <SourceValue label="Mạch" value={v.heartRate} unit="lần/phút" />
                        <SourceValue
                          label="Huyết áp"
                          value={
                            v.systolicBp !== null && v.diastolicBp !== null
                              ? `${v.systolicBp}/${v.diastolicBp}`
                              : undefined
                          }
                          unit="mmHg"
                        />
                        <SourceValue label="Nhịp thở" value={v.respiratoryRate} unit="lần/phút" />
                        <SourceValue label="SpO₂" value={v.oxygenSaturation} unit="%" />
                        <SourceValue label="Nhiệt độ" value={v.temperature} unit="°C" />
                        <SourceValue label="Ý thức" value={v.consciousnessLevel ?? undefined} />
                      </View>
                    ))}
                  </View>
                )}
                <ActionButton
                  variant="secondary"
                  label="Thêm lần đo sinh hiệu"
                  onPress={() => setSubScreen('addVitals')}
                />
              </View>

              {detail.recordType === 'MAN' && (
                <View style={styles.section}>
                  <TextBlock role="header" variant="action" tone="primary" text="Nghiệm pháp kích thích (MAN)" />
                  {stimError ? (
                    <StatusPanel state="error" message={stimError} retry={refreshAll} />
                  ) : stimMissing ? (
                    <StatusPanel
                      state="empty"
                      message="Chưa có phiên nghiệm pháp cho lượt khám này (chưa thực hiện, không suy ra âm tính)."
                    />
                  ) : !stim ? (
                    <StatusPanel state="loading" message="Đang tải phiên nghiệm pháp…" />
                  ) : (
                    <View style={styles.list}>
                      <SourceValue label="Ngừng kháng histamine" value={stim.antihistamineDiscontinued} />
                      <SourceValue
                        label="Số ngày ngừng kháng histamine"
                        value={stim.antihistamineDiscontinuationDays}
                        unit="ngày"
                      />
                      <SourceValue label="Ngừng corticosteroid" value={stim.corticosteroidDiscontinued} />
                      <SourceValue
                        label="Số ngày ngừng corticosteroid"
                        value={stim.corticosteroidDiscontinuationDays}
                        unit="ngày"
                      />
                      {stim.results.length === 0 ? (
                        <StatusPanel state="empty" message="Chưa có kết quả nghiệm pháp." />
                      ) : (
                        stim.results.map(r => (
                          <View key={r.resultId} style={styles.card}>
                            <TextBlock variant="action" text={r.testTypeName} />
                            <SourceValue label="Kết quả" value={r.result ?? undefined} />
                            <SourceValue
                              label="Ngưỡng"
                              value={
                                r.numericThreshold !== null
                                  ? r.numericThreshold
                                  : r.textThreshold ?? undefined
                              }
                              unit={r.unit ?? undefined}
                            />
                            <SourceValue label="Ngứa (NRS)" value={r.itchNrsScore} />
                            <SourceValue label="Đau (NRS)" value={r.painNrsScore} />
                            <SourceValue label="Bỏng rát (NRS)" value={r.burningNrsScore} />
                          </View>
                        ))
                      )}
                    </View>
                  )}
                  {isResponsibleDoctor && !stimError && (
                    <ActionButton
                      variant="secondary"
                      label="Cập nhật thông tin phiên test"
                      onPress={() => setSubScreen('editTestSession')}
                    />
                  )}
                </View>
              )}
            </>
          )}
        </View>
      )}
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.group },
  section: {
    gap: space.gap,
    paddingTop: space.padding,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  list: { gap: space.gap },
  card: {
    padding: space.padding,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: 4,
  },
});
