import { useCallback, useEffect, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { useOfflineGuard } from '@/core/network/offline';
import { colors, radius, space } from '@/design/tokens';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { SourceValue } from '@/shared/ui/SourceValue';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateTimeVn } from '@/shared/utils/dates';
import { withMinDelay } from '@/shared/utils/reloadDelay';

import {
  type ActivityAssessmentData,
  decodeActivityAssessment,
  decodeLabResult,
  decodeProms,
  type LabResultData,
  type PromsData,
} from './clinical';

type Props = {
  client: ReturnType<typeof createClient>;
  role?: 'PATIENT';
  recordId: number;
  recordType: 'CAP' | 'MAN';
  examId: number;
  onBack: () => void;
};

function isMissingError(err: unknown): boolean {
  return err instanceof RequestError && (err.status === 404 || err.code === '1004');
}

function asstResultLabel(value: string): string {
  switch (value.trim().toLowerCase()) {
    case 'duong tinh':
    case 'duong_tinh':
    case 'positive':
      return 'Dương tính';
    case 'am tinh':
    case 'am_tinh':
    case 'negative':
      return 'Âm tính';
    case 'chua lam':
    case 'chua_lam':
    case 'not_done':
      return 'Chưa làm';
    default:
      return value.trim();
  }
}

export function ClinicalDataScreen({ client, recordType, examId, onBack }: Props) {
  const isMan = recordType === 'MAN';
  const [lab, setLab] = useState<LabResultData | null>(null);
  const [proms, setProms] = useState<PromsData | null>(null);
  const [activity, setActivity] = useState<ActivityAssessmentData | null>(null);
  const [loading, setLoading] = useState(
    () =>
      !(
        client.hasCached('A92', { query: { exam_id: String(examId) } }) ||
        (isMan && (
          client.hasCached('CL03', { query: { exam_id: String(examId) } }) ||
          client.hasCached('CL01', { query: { exam_id: String(examId) } })
        ))
      ),
  );
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);
  const { guardOffline } = useOfflineGuard();

  const reload = useCallback(() => {
    if (guardOffline('Cần có kết nối mạng để tải lại dữ liệu cận lâm sàng.')) return;
    client.invalidate('A92', { query: { exam_id: String(examId) } });
    client.invalidate('CL03', { query: { exam_id: String(examId) } });
    client.invalidate('CL01', { query: { exam_id: String(examId) } });
    setLoading(true);
    setError('');
    setTick(n => n + 1);
  }, [client, examId, guardOffline]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);

  useEffect(() => {
    let live = true;
    const labQ = client.get('A92', { query: { exam_id: String(examId) } }, decodeLabResult(examId));
    const promsQ = isMan ? client.get('CL03', { query: { exam_id: String(examId) } }, decodeProms(examId)) : null;
    const actQ = isMan
      ? client.get('CL01', { query: { exam_id: String(examId) } }, decodeActivityAssessment(examId))
      : null;

    const anyCached = Boolean(labQ.cached || promsQ?.cached || actQ?.cached);
    const batch = Promise.allSettled([
      labQ.promise,
      promsQ ? promsQ.promise : Promise.resolve(null),
      actQ ? actQ.promise : Promise.resolve(null),
    ]);

    void (anyCached ? batch : withMinDelay(batch)).then(([labRes, promsRes, actRes]) => {
      if (!live) return;
      let anyRealError = false;
      let anySuccess = false;
      if (labRes.status === 'fulfilled') {
        setLab(labRes.value);
        anySuccess = true;
      } else if (isMissingError(labRes.reason)) {
        setLab(null);
      } else {
        anyRealError = true;
      }
      if (promsQ) {
        if (promsRes.status === 'fulfilled') {
          setProms(promsRes.value);
          anySuccess = true;
        } else if (isMissingError(promsRes.reason)) {
          setProms(null);
        } else {
          anyRealError = true;
        }
      }
      if (actQ) {
        if (actRes.status === 'fulfilled') {
          setActivity(actRes.value);
          anySuccess = true;
        } else if (isMissingError(actRes.reason)) {
          setActivity(null);
        } else {
          anyRealError = true;
        }
      }
      setError(anyRealError && !anySuccess ? 'Không tải được dữ liệu cận lâm sàng & thang đo. Vui lòng thử lại.' : '');
      setLoading(false);
    });

    return () => {
      live = false;
      labQ.release();
      promsQ?.release();
      actQ?.release();
    };
  }, [client, examId, isMan, tick]);

  return (
    <ScreenFrame
      title={`Cận lâm sàng & Thang đo · #${examId}`}
      safeInsets={{ bottom: 0 }}
      onBack={onBack}
      onRefresh={reload}
      refreshing={loading}
    >
      {loading ? (
        <StatusPanel state="loading" skeleton="detail" message="Đang tải dữ liệu cận lâm sàng & thang đo…" />
      ) : error ? (
        <StatusPanel state="error" message={error} retry={reload} />
      ) : (
        <View style={styles.container}>
          <View style={styles.card}>
            <TextBlock role="header" variant="action" tone="primary" text="Kết quả cận lâm sàng" />
            {lab ? (
              <View style={styles.grid}>
                <SourceValue compact label="WBC" value={lab.wbc} />
                <SourceValue compact label="CRP" value={lab.crp} />
                <SourceValue compact label="Total IgE" value={lab.totalIge} />
                <SourceValue compact label="NLR" value={lab.nlr} />
                <SourceValue compact label="PLR" value={lab.plr} />
                {lab.lymphocytes != null && <SourceValue compact label="Lymphocytes" value={lab.lymphocytes} />}
                {lab.neutrophils != null && <SourceValue compact label="Neutrophils" value={lab.neutrophils} />}
                {lab.platelets != null && <SourceValue compact label="Platelets" value={lab.platelets} />}
                {lab.acuteTryptase != null && <SourceValue compact label="Tryptase cấp" value={lab.acuteTryptase} />}
                {lab.baselineTryptase != null && <SourceValue compact label="Tryptase nền" value={lab.baselineTryptase} />}
                {!!lab.autologousSerumSkinTestResult && (
                  <SourceValue compact label="ASST" value={asstResultLabel(lab.autologousSerumSkinTestResult)} />
                )}
                {lab.antiTpo != null && <SourceValue compact label="Anti-TPO" value={lab.antiTpo} />}
                {lab.tsh != null && <SourceValue compact label="TSH" value={lab.tsh} />}
                {lab.ft3 != null && <SourceValue compact label="FT3" value={lab.ft3} />}
                {lab.ft4 != null && <SourceValue compact label="FT4" value={lab.ft4} />}
                {lab.esr1h != null && <SourceValue compact label="ESR 1h" value={lab.esr1h} />}
                {lab.esr2h != null && <SourceValue compact label="ESR 2h" value={lab.esr2h} />}
                {lab.eosinophils != null && <SourceValue compact label="Eosinophils" value={lab.eosinophils} />}
                {lab.basophils != null && <SourceValue compact label="Basophils" value={lab.basophils} />}
                {!!lab.thyroidUltrasound && <SourceValue label="Siêu âm tuyến giáp" value={lab.thyroidUltrasound} />}
                {!!lab.otherTests && <SourceValue label="Xét nghiệm khác" value={lab.otherTests} />}
                {!!lab.otherLabNotes && <SourceValue label="Ghi chú CLS" value={lab.otherLabNotes} />}
              </View>
            ) : (
              <StatusPanel state="empty" message="Chưa có kết quả cận lâm sàng cho phiên khám này." />
            )}
          </View>

          {isMan && (
            <>
              <View style={styles.card}>
                <TextBlock
                  role="header"
                  variant="action"
                  tone="primary"
                  text="Mức độ hoạt động bệnh trong tuần"
                />
                {activity ? (
                  <View style={styles.grid}>
                    <SourceValue compact label="Đủ 7 ngày" value={activity.hasSevenDaysData ?? undefined} />
                    {!!activity.assessorName && <SourceValue compact label="Người đánh giá" value={activity.assessorName} />}
                    {!!activity.assessedAt && (
                      <SourceValue compact label="Thời điểm đánh giá" value={formatDateTimeVn(activity.assessedAt)} />
                    )}
                    <SourceValue compact label="UAS7 (không thuốc)" value={activity.uas7WithoutMed} />
                    {activity.hss7WithoutMed != null && (
                      <SourceValue compact label="HSS7 (không thuốc)" value={activity.hss7WithoutMed} />
                    )}
                    {activity.iss7WithoutMed != null && (
                      <SourceValue compact label="ISS7 (không thuốc)" value={activity.iss7WithoutMed} />
                    )}
                    <SourceValue compact label="UAS7 (dùng thuốc đều)" value={activity.uas7RegularMed} />
                    {activity.hss7RegularMed != null && (
                      <SourceValue compact label="HSS7 (dùng thuốc đều)" value={activity.hss7RegularMed} />
                    )}
                    {activity.iss7RegularMed != null && (
                      <SourceValue compact label="ISS7 (dùng thuốc đều)" value={activity.iss7RegularMed} />
                    )}
                    <SourceValue compact label="UAS7 (dùng không đều)" value={activity.uas7IrregularMed} />
                    {activity.hss7IrregularMed != null && (
                      <SourceValue compact label="HSS7 (dùng không đều)" value={activity.hss7IrregularMed} />
                    )}
                    {activity.iss7IrregularMed != null && (
                      <SourceValue compact label="ISS7 (dùng không đều)" value={activity.iss7IrregularMed} />
                    )}
                    {!!activity.notes && <SourceValue label="Ghi chú" value={activity.notes} />}
                  </View>
                ) : (
                  <StatusPanel state="empty" message="Chưa có bản tổng hợp mức độ hoạt động bệnh." />
                )}
              </View>

              <View style={styles.card}>
                <TextBlock
                  role="header"
                  variant="action"
                  tone="primary"
                  text="Đánh giá mức độ kiểm soát & chất lượng sống"
                />
                {proms ? (
                  <View style={styles.grid}>
                    <SourceValue compact label="Kiểm soát mày đay (UCT)" value={proms.uctScore} />
                    <SourceValue compact label="Kiểm soát sưng phù (AECT)" value={proms.aectScore} />
                    <SourceValue compact label="Ảnh hưởng cuộc sống (DLQI)" value={proms.dlqiScore} />
                    <SourceValue compact label="Chất lượng cuộc sống (CU-Q2oL)" value={proms.cuQ2olScore} />
                    {!!proms.updatedAt && (
                      <SourceValue compact label="Cập nhật lúc" value={formatDateTimeVn(proms.updatedAt)} />
                    )}
                  </View>
                ) : (
                  <StatusPanel state="empty" message="Chưa có đánh giá chất lượng sống cho lần khám này." />
                )}
              </View>
            </>
          )}
        </View>
      )}
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.padding },
  card: {
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: space.padding,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.gap,
  },
});
