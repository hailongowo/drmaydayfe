import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Keyboard, StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { useOfflineGuard } from '@/core/network/offline';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { ChoiceGroup } from '@/shared/forms/ChoiceGroup';
import { Field } from '@/shared/forms/Field';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { SourceValue } from '@/shared/ui/SourceValue';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateTimeVn, formatDateVn } from '@/shared/utils/dates';
import { withMinDelay } from '@/shared/utils/reloadDelay';

import {
  ADHERENCE_OPTIONS,
  adherenceLabel,
  decodePreVisitReport,
  EMPTY_PRE_VISIT_DRAFT,
  needsNonAdherenceReasons,
  NON_ADHERENCE_REASONS,
  type PreVisitDraft,
  type PreVisitReport,
  reasonLabel,
  responseLabel,
  TREATMENT_RESPONSE_OPTIONS,
  validatePreVisitDraft,
} from './previsit';

type Props = {
  client: ReturnType<typeof createClient>;
  role?: 'PATIENT';
  examId: number;
  followUpDate?: string | null;
  onBack: () => void;
  onSaved?: () => void;
};

export function PreVisitReportScreen({ client, examId, followUpDate, onBack, onSaved }: Props) {
  const [report, setReport] = useState<PreVisitReport | null>(null);
  const [loading, setLoading] = useState(
    () => !client.hasCached('B01', { path: { exam_id: String(examId) } }),
  );
  const [loadError, setLoadError] = useState('');
  const [draft, setDraft] = useState<PreVisitDraft>(EMPTY_PRE_VISIT_DRAFT);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [banner, setBanner] = useState('');
  const [tick, setTick] = useState(0);

  const live = useRef(true);
  const lockedRef = useRef(false);
  const { guardOffline } = useOfflineGuard();

  const reload = useCallback(() => {
    if (guardOffline('Cần có kết nối mạng để tải lại báo cáo trước tái khám.')) return;
    client.invalidate('B01', { path: { exam_id: String(examId) } });
    setLoading(true);
    setLoadError('');
    setTick(n => n + 1);
  }, [client, examId, guardOffline]);

  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!saving) onBack();
      return true;
    });
    return () => sub.remove();
  }, [saving, onBack]);

  useEffect(() => {
    let active = true;
    const q = client.get('B01', { path: { exam_id: String(examId) } }, decodePreVisitReport(examId));
    const task = q.cached ? q.promise : withMinDelay(q.promise);
    void task
      .then(data => {
        if (!active) return;
        setReport(data);
        setDraft({
          medicationAdherence: data.medicationAdherence,
          nonAdherenceReasons: data.nonAdherenceReasons,
          nonAdherenceOtherReason: data.nonAdherenceOtherReason ?? '',
          hasSideEffects: data.hasSideEffects ? 'true' : 'false',
          sideEffectsDescription: data.sideEffectsDescription ?? '',
          treatmentResponse: data.treatmentResponse,
          questionForDoctor: data.questionForDoctor ?? '',
        });
        setLoadError('');
        setLoading(false);
      })
      .catch(err => {
        if (!active) return;
        if (err instanceof RequestError && (err.status === 404 || err.code === '1004')) {
          setReport(null);
          setLoadError('');
        } else {
          setLoadError('Không tải được báo cáo trước tái khám.');
        }
        setLoading(false);
      });
    return () => {
      active = false;
      q.release();
    };
  }, [client, examId, tick]);

  const readOnly = Boolean(report?.locked);

  async function save() {
    if (readOnly || lockedRef.current || saving) return;
    if (guardOffline('Cần có kết nối mạng để gửi báo cáo trước tái khám.')) return;
    const check = validatePreVisitDraft(draft);
    if (!check.valid || !check.body) {
      setSaveError(check.errors.join(' '));
      return;
    }
    lockedRef.current = true;
    Keyboard.dismiss();
    setSaving(true);
    setSaveError('');
    setBanner('');
    try {
      const saved = await client.write(
        'B02',
        { path: { exam_id: String(examId) }, body: check.body },
        decodePreVisitReport(examId),
      );
      if (!live.current) return;
      client.invalidate('B01', { path: { exam_id: String(examId) } });
      setReport(saved);
      setBanner('Đã lưu báo cáo tự đánh giá trước tái khám.');
      onSaved?.();
    } catch (err) {
      if (!live.current) return;
      if (err instanceof RequestError && (err.status === 409 || err.code === '1005')) {
        // Re-fetch B01 so if the report was just locked by a new exam we immediately show read-only locked state.
        client.invalidate('B01');
        const refetch = client.get('B01', { path: { exam_id: String(examId) } }, decodePreVisitReport(examId));
        try {
          const fresh = await refetch.promise;
          if (!live.current) return;
          setReport(fresh);
          setDraft({
            medicationAdherence: fresh.medicationAdherence,
            nonAdherenceReasons: fresh.nonAdherenceReasons,
            nonAdherenceOtherReason: fresh.nonAdherenceOtherReason ?? '',
            hasSideEffects: fresh.hasSideEffects ? 'true' : 'false',
            sideEffectsDescription: fresh.sideEffectsDescription ?? '',
            treatmentResponse: fresh.treatmentResponse,
            questionForDoctor: fresh.questionForDoctor ?? '',
          });
          if (fresh.locked) {
            setSaveError('');
          } else {
            setSaveError('Báo cáo đã khóa hoặc phiên khám chưa đủ điều kiện hẹn tái khám.');
          }
        } catch {
          if (live.current) {
            setSaveError('Báo cáo đã khóa hoặc phiên khám chưa đủ điều kiện hẹn tái khám.');
          }
        } finally {
          refetch.release();
        }
      } else if (err instanceof RequestError && (err.kind === 'network' || err.kind === 'timeout')) {
        setSaveError('Lỗi kết nối. Chưa xác nhận lưu báo cáo.');
      } else {
        setSaveError('Không thể lưu báo cáo trước tái khám. Vui lòng kiểm tra lại.');
      }
    } finally {
      lockedRef.current = false;
      if (live.current) setSaving(false);
    }
  }

  return (
    <ScreenFrame
      title="Tự đánh giá trước tái khám"
      hideTabBar
      onBack={saving ? undefined : onBack}
      onRefresh={saving ? undefined : reload}
      refreshing={loading}
      headerRight={
        !readOnly && !loading && !loadError ? (
          <ActionButton
            size="compact"
            icon="save"
            label={report ? 'Lưu' : 'Gửi'}
            accessibilityLabel={report ? 'Cập nhật báo cáo' : 'Gửi báo cáo'}
            busyLabel="Đang lưu…"
            busy={saving}
            onPress={() => { void save(); }}
          />
        ) : undefined
      }
    >
      <View style={styles.infoBanner}>
        <Icon name="calendar" color={colors.primary} size={18} />
        <TextBlock
          variant="caption"
          tone="primary"
          text={`Phiên khám #${examId}${followUpDate ? ` · Hẹn tái khám ${formatDateVn(followUpDate)}` : ''}`}
        />
      </View>

      {!!banner && <StatusPanel state="success" message={banner} />}
      {report?.locked && (
        <StatusPanel
          state="saved"
          updatedAt={report.updatedAt ? formatDateTimeVn(report.updatedAt) : ''}
          message="Báo cáo đã khóa vì bác sĩ đã mở phiên tái khám tiếp theo (chỉ đọc)."
        />
      )}

      {loading ? (
        <StatusPanel state="loading" skeleton="detail" message="Đang tải báo cáo trước tái khám…" />
      ) : loadError ? (
        <StatusPanel state="error" message={loadError} retry={reload} />
      ) : readOnly ? (
        report ? (
          <View style={styles.card}>
            <SourceValue label="Tuân thủ dùng thuốc" value={adherenceLabel(report.medicationAdherence)} />
            {report.nonAdherenceReasons.length > 0 && (
              <SourceValue
                label="Lý do không dùng đều"
                value={report.nonAdherenceReasons.map(reasonLabel).join(', ')}
              />
            )}
            {!!report.nonAdherenceOtherReason && (
              <SourceValue label="Lý do khác" value={report.nonAdherenceOtherReason} />
            )}
            <SourceValue label="Tác dụng phụ" value={report.hasSideEffects} />
            {!!report.sideEffectsDescription && (
              <SourceValue label="Chi tiết tác dụng phụ" value={report.sideEffectsDescription} />
            )}
            <SourceValue label="Đáp ứng điều trị" value={responseLabel(report.treatmentResponse)} />
            <SourceValue label="Câu hỏi cho bác sĩ" value={report.questionForDoctor ?? undefined} />
          </View>
        ) : (
          <StatusPanel state="empty" message="Bệnh nhân chưa gửi báo cáo tự đánh giá trước tái khám cho phiên này." />
        )
      ) : (
        <View style={styles.form}>
          <ChoiceGroup
            label="Từ lần khám trước đến nay, bạn có dùng thuốc theo đúng đơn của bác sĩ không?"
            required
            mode="single"
            items={[...ADHERENCE_OPTIONS]}
            value={draft.medicationAdherence}
            disabled={saving}
            onChange={v => {
              setDraft(cur => ({
                ...cur,
                medicationAdherence: v,
                nonAdherenceReasons: needsNonAdherenceReasons(v) ? cur.nonAdherenceReasons : [],
                nonAdherenceOtherReason: needsNonAdherenceReasons(v) ? cur.nonAdherenceOtherReason : '',
              }));
              setSaveError('');
            }}
          />

          {needsNonAdherenceReasons(draft.medicationAdherence) && (
            <>
              <ChoiceGroup
                label="Lý do dùng không đều đặn hoặc tự dừng thuốc"
                required
                mode="multiple"
                items={[...NON_ADHERENCE_REASONS]}
                value={draft.nonAdherenceReasons}
                disabled={saving}
                onChange={vals => {
                  setDraft(cur => ({ ...cur, nonAdherenceReasons: vals }));
                  setSaveError('');
                }}
              />
              {draft.nonAdherenceReasons.includes('khac') && (
                <Field
                  label="Ghi rõ lý do khác"
                  required
                  value={draft.nonAdherenceOtherReason}
                  disabled={saving}
                  onChange={v => { setDraft(cur => ({ ...cur, nonAdherenceOtherReason: v })); setSaveError(''); }}
                />
              )}
            </>
          )}

          <ChoiceGroup
            label="Từ lần khám trước đến nay, bạn có gặp tác dụng phụ nào khi dùng thuốc không?"
            required
            mode="single"
            layout="row"
            items={[
              { id: 'false', label: 'Không' },
              { id: 'true', label: 'Có' },
            ]}
            value={draft.hasSideEffects}
            disabled={saving}
            onChange={v => {
              setDraft(cur => ({
                ...cur,
                hasSideEffects: v as 'true' | 'false',
                sideEffectsDescription: v === 'true' ? cur.sideEffectsDescription : '',
              }));
              setSaveError('');
            }}
          />

          {draft.hasSideEffects === 'true' && (
            <Field
              label="Ghi rõ tác dụng phụ (ví dụ: buồn ngủ, khô miệng, đau đầu…)"
              required
              multiline
              value={draft.sideEffectsDescription}
              disabled={saving}
              onChange={v => { setDraft(cur => ({ ...cur, sideEffectsDescription: v })); setSaveError(''); }}
            />
          )}

          <ChoiceGroup
            label="Bạn tự đánh giá mức độ đáp ứng với phác đồ hiện tại như thế nào?"
            required
            mode="single"
            items={[...TREATMENT_RESPONSE_OPTIONS]}
            value={draft.treatmentResponse}
            disabled={saving}
            onChange={v => { setDraft(cur => ({ ...cur, treatmentResponse: v })); setSaveError(''); }}
          />

          <Field
            label="Câu hỏi hoặc điều muốn trao đổi thêm với bác sĩ"
            multiline
            value={draft.questionForDoctor}
            disabled={saving}
            onChange={v => { setDraft(cur => ({ ...cur, questionForDoctor: v })); setSaveError(''); }}
          />

          {!!saveError && <TextBlock role="alert" tone="danger" text={saveError} />}
        </View>
      )}
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
    padding: space.padding,
    borderRadius: radius.control,
    backgroundColor: colors.selected,
  },
  card: {
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: space.padding,
  },
  form: {
    gap: space.padding,
  },
});
