import { useCallback, useEffect, useReducer, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { ClinicalDataScreen } from '@/features/clinical/ClinicalDataScreen';
import { LesionDetailsScreen } from '@/features/lesions/LesionDetailsScreen';
import { PreVisitReportScreen } from '@/features/previsit/PreVisitReportScreen';
import {
  decodeStimulationSession,
  type StimulationSession,
} from '@/features/stimulation/stimulation';
import { TestSessionScreen } from '@/features/stimulation/TestSessionScreen';
import { decodeVitalSignsList, type VitalSignItem } from '@/features/vitals/vitals';
import { VitalsFormScreen } from '@/features/vitals/VitalsFormScreen';
import { ActionButton } from '@/shared/ui/ActionButton';
import { IconButton } from '@/shared/ui/IconButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { SourceValue } from '@/shared/ui/SourceValue';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateTimeVn, formatDateVn } from '@/shared/utils/dates';
import { withMinDelay } from '@/shared/utils/reloadDelay';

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

type SubScreen = 'none' | 'editVisit' | 'addVitals' | 'editTestSession' | 'preVisit' | 'clinicalData' | 'lesionDetails';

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
    void (tick > 0 ? withMinDelay(q.promise) : q.promise)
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
    void (tick > 0 ? withMinDelay(q.promise) : q.promise)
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
    void (tick > 0 ? withMinDelay(q.promise) : q.promise)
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

  if (subScreen === 'preVisit' && detail && detail.recordType === 'MAN') {
    return (
      <PreVisitReportScreen
        client={client}
        role={role}
        examId={detail.examId}
        followUpDate={detail.followUpDate}
        onBack={() => setSubScreen('none')}
      />
    );
  }

  if (subScreen === 'clinicalData' && detail) {
    return (
      <ClinicalDataScreen
        client={client}
        role={role}
        recordId={recordId}
        recordType={detail.recordType === 'MAN' ? 'MAN' : 'CAP'}
        examId={detail.examId}
        onBack={() => setSubScreen('none')}
      />
    );
  }

  if (subScreen === 'lesionDetails' && isDoctor && detail) {
    return (
      <LesionDetailsScreen
        client={client}
        examId={detail.examId}
        recordType={detail.recordType === 'MAN' ? 'MAN' : 'CAP'}
        onBack={() => setSubScreen('none')}
      />
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <ScreenFrame
        title={`Lần khám #${examId}`}
        safeInsets={{ top: 0, bottom: 0 }}
        onBack={onBack}
        headerRight={<IconButton icon="refresh" label="Tải lại" variant="tinted" onPress={refreshAll} />}
      >
        {!!banner && <StatusPanel state="success" message={banner} />}

        {detailError ? (
          <StatusPanel state="error" message={detailError} retry={refreshAll} />
        ) : !detail ? (
          <StatusPanel state="loading" skeleton="detail" message="Đang tải chi tiết lần khám…" />
        ) : (
          <View style={styles.container}>
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionTitle}>
                  <Icon name="stethoscope" color={colors.primary} size={20} />
                  <TextBlock
                    role="header"
                    variant="action"
                    tone="primary"
                    text={`Lần khám #${detail.visitNumber} · ${isDoctor ? detail.recordType : detail.recordType === 'MAN' ? 'Mạn tính' : 'Cấp tính'}`}
                  />
                </View>
              </View>
              <View style={styles.grid}>
                <SourceValue compact icon="calendar" label="Ngày khám" value={formatDateVn(detail.examDate)} />
                <SourceValue
                  compact
                  icon="calendar"
                  label="Tái khám"
                  value={detail.followUpDate ? formatDateVn(detail.followUpDate) : undefined}
                />
                <SourceValue compact icon="person" label="Bác sĩ phụ trách" value={detail.doctor?.doctorName ?? undefined} />
                <SourceValue compact icon="building" label="Phòng khám" value={detail.clinic?.clinicName ?? undefined} />
              </View>
              <SourceValue icon="info" label="Lời dặn bệnh nhân" value={detail.instructions ?? undefined} />
              <View style={{ gap: space.gap }}>
                <ActionButton
                  variant="secondary"
                  icon="flask"
                  trailingIcon="chevron-right"
                  label="Cận lâm sàng & Thang đo"
                  onPress={() => setSubScreen('clinicalData')}
                />
                {isDoctor && (
                  <ActionButton
                    variant="secondary"
                    icon="clipboard"
                    trailingIcon="chevron-right"
                    label="Bảng tổn thương chi tiết"
                    onPress={() => setSubScreen('lesionDetails')}
                  />
                )}
                {detail.recordType === 'MAN' && (isDoctor || !!detail.followUpDate) && (
                  <ActionButton
                    variant="secondary"
                    icon="clipboard"
                    trailingIcon="chevron-right"
                    label={isDoctor ? 'Xem tự đánh giá trước tái khám' : 'Tự đánh giá trước tái khám'}
                    onPress={() => setSubScreen('preVisit')}
                  />
                )}
              </View>
            </View>

            {isDoctor && (
              <>
                <View style={styles.section}>
                  <View style={styles.sectionHeader}>
                    <View style={styles.sectionTitle}>
                      <Icon name="clipboard" color={colors.primary} size={20} />
                      <TextBlock role="header" variant="action" tone="primary" text="Ghi nhận lâm sàng" />
                    </View>
                    <IconButton
                      icon="edit"
                      label="Sửa lượt khám và ngày hẹn"
                      variant="tinted"
                      onPress={() => setSubScreen('editVisit')}
                    />
                  </View>
                  <View style={styles.grid}>
                    <SourceValue compact icon="flask" label="Mẫu huyết thanh" value={detail.serumSampleCollected} />
                    <SourceValue compact icon="thermometer" label="Có sốt" value={detail.hasFever} />
                    {detail.feverTemperatureC !== null && (
                      <SourceValue compact icon="thermometer" label="Nhiệt độ sốt" value={detail.feverTemperatureC} unit="°C" />
                    )}
                  </View>
                  <SourceValue label="Tóm tắt lần khám" value={detail.visitSummary ?? undefined} />
                  <SourceValue label="Kế hoạch lần khám tới" value={detail.nextVisitPlan ?? undefined} />
                </View>

                <View style={styles.section}>
                  <View style={styles.sectionHeader}>
                    <View style={styles.sectionTitle}>
                      <Icon name="heart-pulse" color={colors.primary} size={20} />
                      <TextBlock role="header" variant="action" tone="primary" text="Sinh hiệu" />
                    </View>
                    <IconButton
                      icon="plus"
                      label="Thêm lần đo sinh hiệu"
                      variant="tinted"
                      onPress={() => setSubScreen('addVitals')}
                    />
                  </View>
                  {vitalsError ? (
                    <StatusPanel state="error" message={vitalsError} retry={refreshAll} />
                  ) : vitals === undefined ? (
                    <StatusPanel state="loading" skeleton="inline" message="Đang tải lịch sử đo sinh hiệu…" />
                  ) : vitals.length === 0 ? (
                    <StatusPanel state="empty" message="Chưa có lần đo sinh hiệu nào." />
                  ) : (
                    <View style={styles.list}>
                      {vitals.map(v => (
                        <View key={v.vitalSignId} style={styles.card}>
                          <View style={styles.sectionTitle}>
                            <Icon name="clock" color={colors.primary} size={16} />
                            <TextBlock variant="caption" tone="primary" text={`Đo lúc: ${formatDateTimeVn(v.measuredAt)}`} />
                          </View>
                          <View style={styles.grid}>
                            <SourceValue compact icon="heart-pulse" label="Mạch" value={v.heartRate} unit="l/p" />
                            <SourceValue
                              compact
                              icon="activity"
                              label="Huyết áp"
                              value={
                                v.systolicBp !== null && v.diastolicBp !== null
                                  ? `${v.systolicBp}/${v.diastolicBp}`
                                  : undefined
                              }
                              unit="mmHg"
                            />
                            <SourceValue compact icon="activity" label="Nhịp thở" value={v.respiratoryRate} unit="l/p" />
                            <SourceValue compact icon="activity" label="SpO₂" value={v.oxygenSaturation} unit="%" />
                            <SourceValue compact icon="thermometer" label="Nhiệt độ" value={v.temperature} unit="°C" />
                            <SourceValue compact icon="info" label="Ý thức" value={v.consciousnessLevel ?? undefined} />
                          </View>
                        </View>
                      ))}
                    </View>
                  )}
                </View>

                {detail.recordType === 'MAN' && (
                  <View style={styles.section}>
                    <View style={styles.sectionHeader}>
                      <View style={styles.sectionTitle}>
                        <Icon name="flask" color={colors.primary} size={20} />
                        <TextBlock role="header" variant="action" tone="primary" text="Nghiệm pháp kích thích (MAN)" />
                      </View>
                      {isResponsibleDoctor && !stimError && (
                        <IconButton
                          icon="edit"
                          label="Cập nhật thông tin phiên test"
                          variant="tinted"
                          onPress={() => setSubScreen('editTestSession')}
                        />
                      )}
                    </View>
                    {stimError ? (
                      <StatusPanel state="error" message={stimError} retry={refreshAll} />
                    ) : stimMissing ? (
                      <StatusPanel
                        state="empty"
                        message="Chưa có phiên nghiệm pháp cho lượt khám này (chưa thực hiện, không suy ra âm tính)."
                      />
                    ) : !stim ? (
                      <StatusPanel state="loading" skeleton="inline" message="Đang tải phiên nghiệm pháp…" />
                    ) : (
                      <View style={styles.list}>
                        <View style={styles.grid}>
                          <SourceValue compact label="Ngừng kháng histamin" value={stim.antihistamineDiscontinued} />
                          <SourceValue
                            compact
                            label="Số ngày ngừng AH"
                            value={stim.antihistamineDiscontinuationDays}
                            unit="ngày"
                          />
                          <SourceValue compact label="Ngừng corticoid" value={stim.corticosteroidDiscontinued} />
                          <SourceValue
                            compact
                            label="Số ngày ngừng CS"
                            value={stim.corticosteroidDiscontinuationDays}
                            unit="ngày"
                          />
                        </View>
                        {stim.results.length === 0 ? (
                          <StatusPanel state="empty" message="Chưa có kết quả nghiệm pháp." />
                        ) : (
                          stim.results.map(r => (
                            <View key={r.resultId} style={styles.card}>
                              <TextBlock variant="action" text={r.testTypeName} />
                              <View style={styles.grid}>
                                <SourceValue compact label="Kết quả" value={r.result ?? undefined} />
                                <SourceValue
                                  compact
                                  label="Ngưỡng"
                                  value={
                                    r.numericThreshold !== null
                                      ? r.numericThreshold
                                      : r.textThreshold ?? undefined
                                  }
                                  unit={r.unit ?? undefined}
                                />
                              </View>
                              <View style={styles.nrsRow}>
                                <View style={styles.nrsChip}>
                                  <TextBlock variant="caption" tone="primary" text="Ngứa" />
                                  <TextBlock variant="action" text={r.itchNrsScore != null ? String(r.itchNrsScore) : '—'} />
                                </View>
                                <View style={styles.nrsChip}>
                                  <TextBlock variant="caption" tone="primary" text="Đau" />
                                  <TextBlock variant="action" text={r.painNrsScore != null ? String(r.painNrsScore) : '—'} />
                                </View>
                                <View style={styles.nrsChip}>
                                  <TextBlock variant="caption" tone="primary" text="Bỏng rát" />
                                  <TextBlock variant="action" text={r.burningNrsScore != null ? String(r.burningNrsScore) : '—'} />
                                </View>
                              </View>
                            </View>
                          ))
                        )}
                      </View>
                    )}
                  </View>
                )}
              </>
            )}
          </View>
        )}
      </ScreenFrame>
      {subScreen === 'editVisit' && isDoctor && detail && (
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
      )}
      {subScreen === 'addVitals' && isDoctor && detail && (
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
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.padding },
  section: {
    gap: space.padding,
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.gap,
  },
  sectionTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
    flex: 1,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.gap,
  },
  list: { gap: space.padding },
  card: {
    padding: space.padding,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.selected,
    gap: space.gap,
  },
  nrsRow: {
    flexDirection: 'row',
    gap: space.gap,
  },
  nrsChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: space.gap,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.divider,
    gap: space.gap,
  },
});
