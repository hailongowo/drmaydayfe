import { useNetworkState } from 'expo-network';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { Icon } from '@/design/icons/Icon';
import { colors, radius, space } from '@/design/tokens';
import { Aas7Section } from '@/features/aas7/Aas7Section';
import { CycleHistorySection } from '@/features/diary/history/CycleHistorySection';
import { RecordHeader } from '@/shared/clinical/RecordHeader';
import { SectionTabs, type SectionTabItem } from '@/shared/clinical/SectionTabs';
import { ChoiceGroup } from '@/shared/forms/ChoiceGroup';
import { Field } from '@/shared/forms/Field';
import { FormSheet } from '@/shared/forms/FormSheet';
import { ActionButton } from '@/shared/ui/ActionButton';
import { IconButton } from '@/shared/ui/IconButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateVn } from '@/shared/utils/dates';

import {
  decodeMedicalRecord,
  FAMILY_HISTORY_OPTIONS,
  type MedicalRecordItem,
  validateFamilyHistoryUpdate,
  validateReferralUpdate,
} from '../records';

type WorkspaceTab = 'A' | 'B' | 'D' | 'C';

type Props = {
  client: ReturnType<typeof createClient>;
  record: MedicalRecordItem;
  onUpdated: (next: MedicalRecordItem) => void;
  onBack: () => void;
  visitsSection?: ReactNode;
  onCreateVisit?: () => void;
  onOpenPrescriptions?: () => void;
  onOpenGallery?: () => void;
  onOpenContext?: () => void;
  onOpenRedAlertHistory?: () => void;
};

const missing = 'Chưa cập nhật';

function familyLabel(value: string | null): string {
  return FAMILY_HISTORY_OPTIONS.find(o => o.id === value)?.label ?? value ?? missing;
}

export function WorkspaceScreen({
  client,
  record,
  onUpdated,
  onBack,
  visitsSection,
  onCreateVisit,
  onOpenPrescriptions,
  onOpenGallery,
  onOpenContext,
  onOpenRedAlertHistory,
}: Props) {
  const isMan = record.recordType === 'MAN';
  const tabs: SectionTabItem<WorkspaceTab>[] = isMan
    ? [
      { id: 'A', label: 'Hành chính', icon: 'clipboard' },
      { id: 'B', label: 'Lâm sàng', icon: 'stethoscope' },
      { id: 'D', label: 'Ảnh MAN', icon: 'image' },
      { id: 'C', label: 'Lịch sử khám', icon: 'clock' },
    ]
    : [
      { id: 'A', label: 'Hành chính', icon: 'clipboard' },
      { id: 'B', label: 'Lâm sàng', icon: 'stethoscope' },
      { id: 'C', label: 'Lịch sử khám', icon: 'clock' },
    ];

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('A');
  const [sheetMode, setSheetMode] = useState<'none' | 'referral' | 'family'>('none');
  const [referralDraft, setReferralDraft] = useState('');
  const [initialClinicDraft, setInitialClinicDraft] = useState('');
  const [familyDraft, setFamilyDraft] = useState('');
  const [familyDetailsDraft, setFamilyDetailsDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [sheetError, setSheetError] = useState('');
  const [banner, setBanner] = useState('');

  const locked = useRef(false);
  const live = useRef(false);
  const network = useNetworkState();
  const offline = network.isConnected === false || network.isInternetReachable === false;

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (sheetMode !== 'none') return false;
      onBack();
      return true;
    });
    return () => listener.remove();
  }, [sheetMode, onBack]);

  function openReferralSheet() {
    setReferralDraft(record.referralDiagnosis ?? '');
    setInitialClinicDraft(record.initialClinicDiagnosis ?? '');
    setSheetError('');
    setSheetMode('referral');
  }

  function openFamilySheet() {
    setFamilyDraft(record.familyHistory ?? '');
    setFamilyDetailsDraft(record.familyHistoryDetails ?? '');
    setSheetError('');
    setSheetMode('family');
  }

  const refCheck = validateReferralUpdate(record, referralDraft, initialClinicDraft);
  const famCheck = validateFamilyHistoryUpdate(record, familyDraft, familyDetailsDraft);

  async function saveSheet() {
    if (locked.current || saving || offline) return;
    const body = sheetMode === 'referral' ? refCheck.body : famCheck.body;
    const valid = sheetMode === 'referral' ? refCheck.valid : famCheck.valid;
    if (!valid || !body) {
      setSheetError(
        sheetMode === 'referral'
          ? refCheck.clearingBlocked
            ? 'Không thể xóa trống chẩn đoán đã lưu.'
            : 'Nhập nội dung cần cập nhật.'
          : famCheck.error ?? 'Kiểm tra lại thông tin tiền sử gia đình.',
      );
      return;
    }

    locked.current = true;
    setSaving(true);
    setSheetError('');

    try {
      const updated = await client.write(
        'A75',
        { path: { id: String(record.recordId) }, body },
        decodeMedicalRecord,
      );
      if (!live.current) return;
      client.invalidate('A71');
      onUpdated(updated);
      setSheetMode('none');
      setBanner(sheetMode === 'referral' ? 'Đã cập nhật chẩn đoán chuyển tuyến.' : 'Đã cập nhật tiền sử gia đình.');
    } catch (err) {
      if (!live.current) return;
      if (err instanceof RequestError && err.status === 403) {
        setSheetError('Bạn không có quyền cập nhật hồ sơ này.');
      } else if (err instanceof RequestError && (err.kind === 'network' || err.kind === 'timeout')) {
        setSheetError('Lỗi kết nối. Chưa xác nhận lưu thay đổi.');
      } else {
        setSheetError('Không thể lưu cập nhật hồ sơ. Vui lòng thử lại.');
      }
    } finally {
      locked.current = false;
      if (live.current) setSaving(false);
    }
  }

  const content = (
    <ScreenFrame title={`Bệnh án #${record.recordId}`} safeInsets={{ top: 0, bottom: 0 }} onBack={onBack}>
      <RecordHeader
        recordId={record.recordId}
        fullName={record.fullName}
        recordType={record.recordType}
        status={record.status}
      />

      {!!banner && <StatusPanel state="success" message={banner} />}

      <SectionTabs tabs={tabs} active={activeTab} onChange={setActiveTab} />

      {activeTab === 'A' && (
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <View style={styles.cardTitle}>
              <Icon name="clipboard" color={colors.primary} size={20} />
              <TextBlock role="header" variant="action" tone="primary" text="Chuyển tuyến & ngoại trú" />
            </View>
            <IconButton icon="edit" label="Cập nhật chuyển tuyến" variant="tinted" onPress={openReferralSheet} />
          </View>
          <View style={styles.row}>
            <TextBlock variant="caption" tone="primary" text="Chẩn đoán tuyến trước" />
            <TextBlock text={record.referralDiagnosis || missing} />
          </View>
          <View style={styles.row}>
            <TextBlock variant="caption" tone="primary" text="Chẩn đoán ban đầu phòng khám" />
            <TextBlock text={record.initialClinicDiagnosis || missing} />
          </View>
          <View style={styles.dateGrid}>
            <View style={styles.dateTile}>
              <View style={styles.cardTitle}>
                <Icon name="calendar" color={colors.primary} size={15} />
                <TextBlock variant="caption" tone="primary" text="Bắt đầu ngoại trú" />
              </View>
              <TextBlock variant="action" text={formatDateVn(record.outpatientTreatmentStartDate)} />
            </View>
            <View style={styles.dateTile}>
              <View style={styles.cardTitle}>
                <Icon name="calendar" color={colors.primary} size={15} />
                <TextBlock variant="caption" tone="primary" text="Kết thúc ngoại trú" />
              </View>
              <TextBlock variant="action" text={formatDateVn(record.outpatientTreatmentEndDate)} />
            </View>
          </View>
        </View>
      )}

      {activeTab === 'B' && (
        <View style={styles.section}>
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={styles.cardTitle}>
                <Icon name="person" color={colors.primary} size={20} />
                <TextBlock role="header" variant="action" tone="primary" text="Tiền sử gia đình" />
              </View>
              <IconButton icon="edit" label="Cập nhật tiền sử gia đình" variant="tinted" onPress={openFamilySheet} />
            </View>
            <View style={styles.row}>
              <TextBlock variant="caption" tone="primary" text="Tình trạng" />
              <TextBlock text={familyLabel(record.familyHistory)} />
            </View>
            <View style={styles.rowLast}>
              <TextBlock variant="caption" tone="primary" text="Mô tả chi tiết" />
              <TextBlock text={record.familyHistoryDetails || missing} />
            </View>
          </View>

          <View style={styles.actions}>
            {onOpenContext && (
              <ActionButton
                variant="secondary"
                icon="clipboard"
                trailingIcon="chevron-right"
                label="Chi tiết, tự khai, bối cảnh & chẩn đoán"
                onPress={onOpenContext}
              />
            )}
            {onOpenRedAlertHistory && (
              <ActionButton
                variant="secondary"
                icon="alert-circle"
                trailingIcon="chevron-right"
                label="Lịch sử báo động đỏ của bệnh nhân"
                onPress={onOpenRedAlertHistory}
              />
            )}
            {onCreateVisit && <ActionButton icon="plus" label="Tạo lượt khám mới" onPress={onCreateVisit} />}
            {onOpenPrescriptions && (
              <ActionButton variant="secondary" icon="pill" trailingIcon="chevron-right" label="Xem đơn thuốc của hồ sơ" onPress={onOpenPrescriptions} />
            )}
          </View>

          {isMan && (
            <>
              <CycleHistorySection
                client={client}
                patientId={record.patientId}
                title="Lịch sử chu kỳ UAS7 (chỉ đọc)"
              />
              <Aas7Section
                client={client}
                patientId={record.patientId}
                readOnly
                title="Nhật ký phù mạch AAS7 (chỉ đọc)"
              />
            </>
          )}
        </View>
      )}

      {activeTab === 'D' && isMan && (
        <View style={styles.card}>
          <View style={styles.cardTitle}>
            <Icon name="image" color={colors.primary} size={20} />
            <TextBlock role="header" variant="action" tone="primary" text="Hình ảnh tổn thương (MAN)" />
          </View>
          <TextBlock
            variant="caption"
            text="Xem album ảnh theo đợt và vị trí tổn thương do bệnh nhân tải lên (chế độ chỉ xem cho bác sĩ)."
          />
          {onOpenGallery ? (
            <ActionButton icon="image" trailingIcon="chevron-right" label="Mở album ảnh tổn thương" onPress={onOpenGallery} />
          ) : (
            <StatusPanel state="empty" message="Chức năng album ảnh hiện chưa khả dụng." />
          )}
        </View>
      )}

      {activeTab === 'C' && (
        <View style={styles.section}>
          {onCreateVisit && <ActionButton icon="plus" label="Tạo lượt khám mới" onPress={onCreateVisit} />}
          {visitsSection ?? <StatusPanel state="empty" message="Chưa có lịch sử lượt khám." />}
        </View>
      )}
    </ScreenFrame>
  );

  const isReferral = sheetMode === 'referral';
  const dirty = isReferral ? refCheck.dirty : famCheck.dirty;
  const valid = isReferral ? refCheck.valid : famCheck.valid;
  const disabledReason = offline
    ? 'Kết nối mạng để lưu.'
    : isReferral && refCheck.clearingBlocked
      ? 'Không thể xóa trống giá trị đã lưu.'
      : !isReferral && famCheck.error
        ? famCheck.error
        : dirty && !valid
          ? 'Kiểm tra thông tin trước khi lưu.'
          : undefined;

  return (
    <FormSheet
      heading={isReferral ? 'Cập nhật chuyển tuyến' : 'Cập nhật tiền sử gia đình'}
      visible={sheetMode !== 'none'}
      dirty={dirty}
      submitting={saving}
      onCancel={() => setSheetMode('none')}
      onSave={() => { void saveSheet(); }}
      disabledReason={disabledReason}
      background={content}
    >
      {isReferral ? (
        <>
          <Field
            label="Chẩn đoán tuyến trước"
            value={referralDraft}
            disabled={saving}
            multiline
            onChange={setReferralDraft}
          />
          <Field
            label="Chẩn đoán ban đầu phòng khám"
            value={initialClinicDraft}
            disabled={saving}
            multiline
            onChange={setInitialClinicDraft}
          />
        </>
      ) : (
        <>
          <ChoiceGroup
            label="Tiền sử gia đình"
            required
            mode="single"
            items={[...FAMILY_HISTORY_OPTIONS]}
            value={familyDraft}
            disabled={saving}
            onChange={setFamilyDraft}
          />
          {familyDraft === 'Co' && (
            <Field
              label="Mô tả tiền sử gia đình"
              required
              value={familyDetailsDraft}
              disabled={saving}
              multiline
              onChange={setFamilyDetailsDraft}
            />
          )}
          {!!famCheck.error && <TextBlock role="alert" tone="danger" text={famCheck.error} />}
        </>
      )}
      {!!sheetError && <TextBlock role="alert" tone="danger" text={sheetError} />}
    </FormSheet>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: space.padding,
  },
  card: {
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    gap: space.padding,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.gap,
  },
  cardTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
    flexShrink: 1,
  },
  row: {
    gap: space.gap,
    paddingBottom: space.padding,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  rowLast: {
    gap: space.gap,
  },
  dateGrid: {
    flexDirection: 'row',
    gap: space.gap,
  },
  dateTile: {
    flex: 1,
    padding: space.padding,
    borderRadius: radius.control,
    backgroundColor: colors.selected,
    gap: space.gap,
  },
  actions: {
    gap: space.padding,
  },
});
