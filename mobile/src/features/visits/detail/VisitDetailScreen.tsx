import { useCallback, useEffect, useReducer, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { useOfflineGuard } from '@/core/network/offline';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import {
  type ActivityAssessmentData,
  decodeActivityAssessment,
  decodeProms,
  type PromsData,
} from '@/features/clinical/clinical';
import { ClinicalDataScreen } from '@/features/clinical/ClinicalDataScreen';
import { PrescriptionsScreen } from '@/features/prescriptions/list/PrescriptionsScreen';
import { decodePreVisitReport, type PreVisitReport } from '@/features/previsit/previsit';
import { PreVisitReportScreen } from '@/features/previsit/PreVisitReportScreen';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { SourceValue } from '@/shared/ui/SourceValue';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateTimeVn, formatDateVn, formatNumberVn } from '@/shared/utils/dates';
import { waitMinDelay } from '@/shared/utils/reloadDelay';

import {
  decodeExamDetail,
  decodeExamHistoryList,
  decodeExamLesionDetailsList,
  decodeStimulationSession,
  decodeVitalSignsList,
  type ExamDetail,
  type ExamLesionDetailItem,
  examSessionTypeLabel,
  examStatusLabel,
  formatClinicalFindingsRows,
  type StimulationSessionData,
  testResultLabel,
  testUnitLabel,
  type VitalSignItem,
} from '../visits';

type Props = {
  client: ReturnType<typeof createClient>;
  role: 'PATIENT';
  currentPersonId: number;
  recordId: number;
  examId: number;
  onBack: () => void;
};

type SubScreen = 'none' | 'preVisit' | 'clinicalData' | 'prescriptions';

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
}: Props) {
  const [detail, setDetail] = useState<ExamDetail | undefined>(undefined);
  const [detailError, setDetailError] = useState('');
  const [vitals, setVitals] = useState<VitalSignItem[]>([]);
  const [lesionDetails, setLesionDetails] = useState<ExamLesionDetailItem[]>([]);
  const [stimulation, setStimulation] = useState<StimulationSessionData | null>(null);
  const [activity, setActivity] = useState<ActivityAssessmentData | null>(null);
  const [proms, setProms] = useState<PromsData | null>(null);
  const [preVisit, setPreVisit] = useState<PreVisitReport | null>(null);
  const [hasNewerExam, setHasNewerExam] = useState(false);
  const [subScreen, setSubScreen] = useState<SubScreen>('none');
  const [preVisitDirty, setPreVisitDirty] = useState(false);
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
    const startedAt = Date.now();
    const qDet = client.get('A65', { path: { exam_id: String(examId) } }, decodeExamDetail(recordId));
    const qVitals = client.get('A68', { query: { exam_id: String(examId) } }, decodeVitalSignsList(examId));
    const qLesions = client.get('A67', { query: { exam_id: String(examId) } }, decodeExamLesionDetailsList(examId));
    const qHistory = client.get(
      'A70',
      { path: { patient_id: String(currentPersonId) } },
      decodeExamHistoryList(recordId),
    );
    let releaseStim: (() => void) | undefined;
    let releasePreVisit: (() => void) | undefined;
    let releaseAct: (() => void) | undefined;
    let releaseProms: (() => void) | undefined;

    async function load() {
      try {
        const data = await qDet.promise;
        if (!live) return;

        let stimPromise: Promise<StimulationSessionData | null> = Promise.resolve(null);
        let prePromise: Promise<PreVisitReport | null> = Promise.resolve(null);
        let actPromise: Promise<ActivityAssessmentData | null> = Promise.resolve(null);
        let promsPromise: Promise<PromsData | null> = Promise.resolve(null);

        if (data.recordType === 'MAN') {
          const qStim = client.get(
            'A124',
            { path: { record_id: String(recordId), exam_id: String(examId) } },
            decodeStimulationSession(examId),
          );
          releaseStim = qStim.release;
          stimPromise = qStim.promise.catch(() => null);

          const qPre = client.get('B01', { path: { exam_id: String(examId) } }, decodePreVisitReport(examId));
          releasePreVisit = qPre.release;
          prePromise = qPre.promise.catch(() => null);

          const qAct = client.get('CL01', { query: { exam_id: String(examId) } }, decodeActivityAssessment(examId));
          releaseAct = qAct.release;
          actPromise = qAct.promise.catch(() => null);

          const qProms = client.get('CL03', { query: { exam_id: String(examId) } }, decodeProms(examId));
          releaseProms = qProms.release;
          promsPromise = qProms.promise.catch(() => null);
        }

        const [vitalsList, lesionsList, historyList, stim, pre, act, promsData] = await Promise.all([
          qVitals.promise.catch(() => [] as VitalSignItem[]),
          qLesions.promise.catch(() => [] as ExamLesionDetailItem[]),
          qHistory.promise.catch(() => []),
          stimPromise,
          prePromise,
          actPromise,
          promsPromise,
        ]);

        if (!qDet.cached) {
          await waitMinDelay(startedAt);
        }
        if (!live) return;

        setDetail(data);
        setDetailError('');
        setVitals(vitalsList);
        setLesionDetails(lesionsList);
        setStimulation(stim);
        setPreVisit(pre);
        setActivity(act);
        setProms(promsData);
        setHasNewerExam(
          historyList.some(
            item =>
              item.examId !== data.examId &&
              (item.visitNumber > data.visitNumber || item.examDate > data.examDate),
          ),
        );
      } catch (err) {
        if (!qDet.cached) {
          await waitMinDelay(startedAt);
        }
        if (live) {
          setDetailError(readError(err, 'chi tiết lần khám'));
        }
      }
    }

    void load();

    return () => {
      live = false;
      qDet.release();
      qVitals.release();
      qLesions.release();
      qHistory.release();
      releaseStim?.();
      releasePreVisit?.();
      releaseAct?.();
      releaseProms?.();
    };
  }, [client, currentPersonId, examId, recordId, tick]);

  const { guardOffline } = useOfflineGuard();

  const refreshAll = useCallback(() => {
    if (guardOffline('Cần có kết nối mạng để tải lại chi tiết lần khám.')) return;
    client.invalidate('A65', { path: { exam_id: String(examId) } });
    client.invalidate('A67', { query: { exam_id: String(examId) } });
    client.invalidate('A68', { query: { exam_id: String(examId) } });
    client.invalidate('A124', { path: { record_id: String(recordId), exam_id: String(examId) } });
    client.invalidate('B01', { path: { exam_id: String(examId) } });
    client.invalidate('CL01', { query: { exam_id: String(examId) } });
    client.invalidate('CL03', { query: { exam_id: String(examId) } });
    setDetail(undefined);
    setDetailError('');
    reload();
  }, [client, examId, guardOffline, recordId]);

  if (subScreen === 'preVisit' && detail && detail.recordType === 'MAN') {
    return (
      <PreVisitReportScreen
        client={client}
        role={role}
        examId={detail.examId}
        followUpDate={detail.followUpDate}
        onSaved={() => setPreVisitDirty(true)}
        onBack={() => {
          setSubScreen('none');
          if (preVisitDirty) {
            setPreVisitDirty(false);
            client.invalidate('B01', { path: { exam_id: String(detail.examId) } });
            reload();
          }
        }}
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

  if (subScreen === 'prescriptions') {
    return (
      <PrescriptionsScreen
        client={client}
        role={role}
        recordId={recordId}
        onBack={() => setSubScreen('none')}
      />
    );
  }

  const findingRows = formatClinicalFindingsRows(detail?.clinicalFindings);
  const preVisitStatusLabel = preVisit
    ? (preVisit.locked ? 'Đã khóa (chỉ đọc)' : 'Đã gửi')
    : 'Chưa gửi';
  const showPreVisitEntry = Boolean(
    detail &&
    detail.recordType === 'MAN' &&
    detail.followUpDate &&
    detail.status?.toLowerCase() !== 'draft' &&
    (preVisit !== null || !hasNewerExam),
  );

  return (
    <View style={{ flex: 1 }}>
      <ScreenFrame
        title={`Lần khám #${examId}`}
        safeInsets={{ bottom: 0 }}
        onBack={onBack}
        onRefresh={refreshAll}
        refreshing={!detail && !detailError}
      >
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
                    text={`Lần khám #${detail.visitNumber} · ${detail.recordType === 'MAN' ? 'Mạn tính' : 'Cấp tính'}`}
                  />
                </View>
              </View>
              <View style={styles.grid}>
                <SourceValue compact icon="calendar" label="Ngày khám" value={formatDateVn(detail.examDate)} />
                <SourceValue compact icon="info" label="Trạng thái" value={examStatusLabel(detail.status)} />
                {!!detail.examSessionType && (
                  <SourceValue compact icon="clipboard" label="Loại phiên khám" value={examSessionTypeLabel(detail.examSessionType)} />
                )}
                <SourceValue
                  compact
                  icon="calendar"
                  label="Tái khám"
                  value={detail.followUpDate ? formatDateVn(detail.followUpDate) : undefined}
                />
                <SourceValue compact icon="person" label="Bác sĩ phụ trách" value={detail.doctor?.doctorName ?? undefined} />
                <SourceValue compact icon="building" label="Phòng khám" value={detail.clinic?.clinicName ?? undefined} />
                {detail.hasFever != null && (
                  <SourceValue
                    compact
                    icon="activity"
                    label="Sốt"
                    value={
                      detail.hasFever
                        ? (detail.feverTemperatureC != null ? `Có (${formatNumberVn(detail.feverTemperatureC)} °C)` : 'Có')
                        : 'Không'
                    }
                  />
                )}
                {detail.serumSampleCollected != null && (
                  <SourceValue compact icon="flask" label="Lấy mẫu huyết thanh" value={detail.serumSampleCollected} />
                )}
              </View>
              {detail.status?.toLowerCase() === 'draft' && (
                <StatusPanel
                  state="empty"
                  message="Phiên khám này đang ở trạng thái Đang khám. Kết luận, dặn dò và báo cáo trước tái khám sẽ đầy đủ sau khi bác sĩ hoàn tất phiên."
                />
              )}
              {!!detail.visitSummary && <SourceValue icon="clipboard" label="Tóm tắt lần khám" value={detail.visitSummary} />}
              {!!detail.nextVisitPlan && <SourceValue icon="calendar" label="Kế hoạch lần khám tới" value={detail.nextVisitPlan} />}
              <SourceValue icon="info" label="Lời dặn bệnh nhân" value={detail.instructions ?? undefined} />

              <View style={{ gap: space.gap }}>
                <ActionButton
                  variant="secondary"
                  icon="pill"
                  trailingIcon="chevron-right"
                  label="Xem đơn thuốc"
                  onPress={() => {
                    const rxCached = client.hasCached('A95', {
                      query: { record_id: recordId, page: 1, page_size: 20 },
                    });
                    if (!rxCached && guardOffline('Cần có kết nối mạng để xem đơn thuốc.')) return;
                    setSubScreen('prescriptions');
                  }}
                />
                <ActionButton
                  variant="secondary"
                  icon="flask"
                  trailingIcon="chevron-right"
                  label="Cận lâm sàng & Thang đo"
                  onPress={() => {
                    const clinCached =
                      client.hasCached('A92', { query: { exam_id: String(detail.examId) } }) ||
                      (detail.recordType === 'MAN' && (
                        client.hasCached('CL01', { query: { exam_id: String(detail.examId) } }) ||
                        client.hasCached('CL03', { query: { exam_id: String(detail.examId) } })
                      ));
                    if (!clinCached && guardOffline('Cần có kết nối mạng để xem cận lâm sàng và thang đo.')) return;
                    setSubScreen('clinicalData');
                  }}
                />
                {showPreVisitEntry && (
                  <View style={styles.preVisitBox}>
                    <SourceValue icon="clipboard" label="Báo cáo trước tái khám" value={preVisitStatusLabel} />
                    <ActionButton
                      variant="secondary"
                      icon="clipboard"
                      trailingIcon="chevron-right"
                      label={preVisit ? 'Xem / cập nhật tự đánh giá trước tái khám' : 'Tự đánh giá trước tái khám'}
                      onPress={() => {
                        const preCached = client.hasCached('B01', { path: { exam_id: String(detail.examId) } });
                        if (!preCached && guardOffline('Cần có kết nối mạng để mở báo cáo trước tái khám.')) return;
                        setPreVisitDirty(false);
                        setSubScreen('preVisit');
                      }}
                    />
                  </View>
                )}
              </View>
            </View>

            {detail.recordType === 'MAN' && (activity || proms) && (
              <View style={styles.section}>
                <View style={styles.sectionTitle}>
                  <Icon name="activity" color={colors.primary} size={20} />
                  <TextBlock role="header" variant="action" tone="primary" text="Điểm UAS7 & PROMs" />
                </View>
                <View style={styles.grid}>
                  {activity?.uas7WithoutMed != null && (
                    <SourceValue compact label="UAS7 (không thuốc)" value={activity.uas7WithoutMed} />
                  )}
                  {activity?.uas7RegularMed != null && (
                    <SourceValue compact label="UAS7 (dùng thuốc đều)" value={activity.uas7RegularMed} />
                  )}
                  {activity?.uas7IrregularMed != null && (
                    <SourceValue compact label="UAS7 (không đều)" value={activity.uas7IrregularMed} />
                  )}
                  {proms?.uctScore != null && <SourceValue compact label="UCT" value={proms.uctScore} />}
                  {proms?.aectScore != null && <SourceValue compact label="AECT" value={proms.aectScore} />}
                  {proms?.dlqiScore != null && <SourceValue compact label="DLQI" value={proms.dlqiScore} />}
                  {proms?.cuQ2olScore != null && <SourceValue compact label="CU-Q2oL" value={proms.cuQ2olScore} />}
                </View>
              </View>
            )}

            {findingRows.length > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionTitle}>
                  <Icon name="clipboard" color={colors.primary} size={20} />
                  <TextBlock role="header" variant="action" tone="primary" text="Khám lâm sàng" />
                </View>
                <View style={styles.grid}>
                  {findingRows.map(row => (
                    <SourceValue key={row.label} compact label={row.label} value={row.value} />
                  ))}
                </View>
              </View>
            )}

            {vitals.length > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionTitle}>
                  <Icon name="activity" color={colors.primary} size={20} />
                  <TextBlock role="header" variant="action" tone="primary" text="Dấu hiệu sinh tồn" />
                </View>
                {vitals.map(v => (
                  <View key={v.vitalSignId} style={styles.subCard}>
                    {!!v.measuredAt && (
                      <TextBlock variant="caption" tone="primary" text={`Đo lúc ${formatDateTimeVn(v.measuredAt)}`} />
                    )}
                    <View style={styles.grid}>
                      {!!v.consciousnessLevel && <SourceValue compact label="Tri giác" value={v.consciousnessLevel} />}
                      {v.temperature != null && <SourceValue compact label="Nhiệt độ" value={`${formatNumberVn(v.temperature)} °C`} />}
                      {v.heartRate != null && <SourceValue compact label="Mạch" value={`${v.heartRate} lần/phút`} />}
                      {(v.systolicBp != null || v.diastolicBp != null) && (
                        <SourceValue
                          compact
                          label="Huyết áp"
                          value={`${v.systolicBp ?? '—'}/${v.diastolicBp ?? '—'} mmHg`}
                        />
                      )}
                      {v.respiratoryRate != null && <SourceValue compact label="Nhịp thở" value={`${v.respiratoryRate} lần/phút`} />}
                      {v.oxygenSaturation != null && <SourceValue compact label="SpO2" value={`${formatNumberVn(v.oxygenSaturation)}%`} />}
                    </View>
                  </View>
                ))}
              </View>
            )}

            {lesionDetails.length > 0 && (
              <View style={styles.section}>
                <View style={styles.sectionTitle}>
                  <Icon name="map-pin" color={colors.primary} size={20} />
                  <TextBlock role="header" variant="action" tone="primary" text="Chi tiết tổn thương khi khám" />
                </View>
                {lesionDetails.map(item => (
                  <View key={item.lesionDetailId} style={styles.subCard}>
                    <TextBlock
                      variant="action"
                      text={item.whealCharacteristicName || item.location || `Tổn thương #${item.lesionDetailId}`}
                    />
                    <View style={styles.grid}>
                      {!!item.lesionType && <SourceValue compact label="Loại tổn thương" value={item.lesionType} />}
                      {!!item.otherLesionType && <SourceValue compact label="Loại khác" value={item.otherLesionType} />}
                      {item.maximumSizeMm != null && <SourceValue compact label="Kích thước tối đa" value={`${formatNumberVn(item.maximumSizeMm)} mm`} />}
                      {item.minimumSizeMm != null && <SourceValue compact label="Kích thước tối thiểu" value={`${formatNumberVn(item.minimumSizeMm)} mm`} />}
                      {item.uniformSizeMm != null && <SourceValue compact label="Kích thước đồng đều" value={`${formatNumberVn(item.uniformSizeMm)} mm`} />}
                      {item.size != null && <SourceValue compact label="Kích thước" value={`${formatNumberVn(item.size)} mm`} />}
                      {item.averageDuration != null && <SourceValue compact label="Thời gian tồn tại TB" value={`${formatNumberVn(item.averageDuration)} giờ`} />}
                      {item.duration != null && <SourceValue compact label="Thời gian tồn tại" value={`${formatNumberVn(item.duration)} giờ`} />}
                      {item.whealCount != null && <SourceValue compact label="Số lượng sẩn phù" value={item.whealCount} />}
                      {item.quantity != null && <SourceValue compact label="Số lượng" value={item.quantity} />}
                      {!!item.progression && <SourceValue compact label="Diễn biến" value={item.progression} />}
                      {item.associatedAngioedema != null && (
                        <SourceValue compact label="Kèm phù mạch" value={item.associatedAngioedema} />
                      )}
                      {!!item.medicationStatus && <SourceValue compact label="Tình trạng dùng thuốc" value={item.medicationStatus} />}
                      {!!item.specialLocationDetails && <SourceValue label="Chi tiết vị trí" value={item.specialLocationDetails} />}
                    </View>
                  </View>
                ))}
              </View>
            )}

            {detail.recordType === 'MAN' && stimulation && (
              <View style={styles.section}>
                <View style={styles.sectionTitle}>
                  <Icon name="flask" color={colors.primary} size={20} />
                  <TextBlock role="header" variant="action" tone="primary" text="Test kích thích" />
                </View>
                <View style={styles.grid}>
                  {stimulation.antihistamineDiscontinued != null && (
                    <SourceValue
                      compact
                      label="Ngừng kháng histamin"
                      value={
                        stimulation.antihistamineDiscontinued
                          ? (stimulation.antihistamineDiscontinuationDays != null
                            ? `Có (${formatNumberVn(stimulation.antihistamineDiscontinuationDays)} ngày)`
                            : 'Có')
                          : 'Không'
                      }
                    />
                  )}
                  {stimulation.corticosteroidDiscontinued != null && (
                    <SourceValue
                      compact
                      label="Ngừng corticoid"
                      value={
                        stimulation.corticosteroidDiscontinued
                          ? (stimulation.corticosteroidDiscontinuationDays != null
                            ? `Có (${formatNumberVn(stimulation.corticosteroidDiscontinuationDays)} ngày)`
                            : 'Có')
                          : 'Không'
                      }
                    />
                  )}
                </View>
                {stimulation.results.map(res => {
                  const unitText = testUnitLabel(res.unit);
                  const thresholdDisplay =
                    res.numericThreshold != null
                      ? formatNumberVn(res.numericThreshold)
                      : res.textThreshold;
                  return (
                    <View key={res.resultId} style={styles.subCard}>
                      <TextBlock
                        variant="action"
                        text={res.testTypeName || res.otherTriggerName || `Test #${res.resultId}`}
                      />
                      <View style={styles.grid}>
                        {!!res.result && <SourceValue compact label="Kết quả" value={testResultLabel(res.result)} />}
                        {!!thresholdDisplay && (
                          <SourceValue
                            compact
                            label="Ngưỡng"
                            value={`${thresholdDisplay}${unitText ? ` ${unitText}` : ''}`}
                          />
                        )}
                        {res.itchNrsScore != null && <SourceValue compact label="Ngứa (NRS)" value={res.itchNrsScore} />}
                        {res.painNrsScore != null && <SourceValue compact label="Đau (NRS)" value={res.painNrsScore} />}
                        {res.burningNrsScore != null && <SourceValue compact label="Bỏng rát (NRS)" value={res.burningNrsScore} />}
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        )}
      </ScreenFrame>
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
  subCard: {
    gap: space.gap,
    padding: space.padding,
    borderRadius: radius.control,
    backgroundColor: colors.selected,
  },
  preVisitBox: {
    gap: space.gap,
    padding: space.padding,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.selected,
  },
});
