import { useCallback, useEffect, useReducer, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { ClinicalDataScreen } from '@/features/clinical/ClinicalDataScreen';
import { PreVisitReportScreen } from '@/features/previsit/PreVisitReportScreen';
import { ActionButton } from '@/shared/ui/ActionButton';
import { IconButton } from '@/shared/ui/IconButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { SourceValue } from '@/shared/ui/SourceValue';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateVn } from '@/shared/utils/dates';
import { withMinDelay } from '@/shared/utils/reloadDelay';

import { decodeExamDetail, type ExamDetail } from '../visits';

type Props = {
  client: ReturnType<typeof createClient>;
  role: 'PATIENT';
  currentPersonId: number;
  recordId: number;
  examId: number;
  onBack: () => void;
};

type SubScreen = 'none' | 'preVisit' | 'clinicalData';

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
  recordId,
  examId,
  onBack,
}: Props) {
  const [detail, setDetail] = useState<ExamDetail | undefined>(undefined);
  const [detailError, setDetailError] = useState('');
  const [subScreen, setSubScreen] = useState<SubScreen>('none');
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

  const refreshAll = useCallback(() => {
    client.invalidate('A65');
    setDetail(undefined);
    setDetailError('');
    reload();
  }, [client]);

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

  return (
    <View style={{ flex: 1 }}>
      <ScreenFrame
        title={`Lần khám #${examId}`}
        safeInsets={{ top: 0, bottom: 0 }}
        onBack={onBack}
        headerRight={<IconButton icon="refresh" label="Tải lại" variant="tinted" onPress={refreshAll} />}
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
                {detail.recordType === 'MAN' && !!detail.followUpDate && (
                  <ActionButton
                    variant="secondary"
                    icon="clipboard"
                    trailingIcon="chevron-right"
                    label="Tự đánh giá trước tái khám"
                    onPress={() => setSubScreen('preVisit')}
                  />
                )}
              </View>
            </View>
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
});
