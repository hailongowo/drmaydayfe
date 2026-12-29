import * as ImagePicker from 'expo-image-picker';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { BackHandler, type HostInstance, Image, Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import type { createClient } from '@/core/http/client';
import { RequestError } from '@/core/http/contracts/decode';
import { useOfflineGuard } from '@/core/network/offline';
import { Icon, type IconName } from '@/design/icons/Icon';
import { colors, radius, shadows, space } from '@/design/tokens';
import {
  type AttachmentItem,
  decodeAttachment,
  decodeAttachmentList,
  validateImageAsset,
} from '@/features/gallery/gallery';
import { createMultipartFile } from '@/platform/media/multipart';
import { Field } from '@/shared/forms/Field';
import { ExpandableCard } from '@/shared/motion/ExpandableCard';
import { haptics } from '@/shared/motion/haptics';
import { SwipeDownDismiss } from '@/shared/motion/SwipeDownDismiss';
import { ActionButton } from '@/shared/ui/ActionButton';
import { ConfirmDialog } from '@/shared/ui/ConfirmDialog';
import { IconButton } from '@/shared/ui/IconButton';
import { ScreenFrame } from '@/shared/ui/ScreenFrame';
import { SourceValue } from '@/shared/ui/SourceValue';
import { StatusPanel } from '@/shared/ui/StatusPanel';
import { TextBlock } from '@/shared/ui/TextBlock';
import { formatDateTimeVn, formatDateVn, formatNumberVn } from '@/shared/utils/dates';
import { withMinDelay } from '@/shared/utils/reloadDelay';

import {
  decodePatientRecordDetail,
  formatRecordSectionRows,
  isRecordClosed,
  normalizeClinicalValueVn,
  type PatientMedicalRecordDetail,
  recordStatusLabel,
} from '../records';

type Props = {
  client: ReturnType<typeof createClient>;
  recordId: number;
  onBack: () => void;
  onOpenPrescriptions: (recordId: number) => void;
  onOpenGallery: (recordId: number) => void;
  onOpenDeclaration: (recordId: number, templateId: string, readOnly: boolean) => void;
};

function canPatientDeleteAttachment(att: AttachmentItem): boolean {
  const cat = (att.purposeCategory ?? '').trim().toLowerCase();
  return (
    cat === 'patient_upload' ||
    cat === 'ảnh bệnh nhân gửi' ||
    cat === 'anh_benh_nhan' ||
    cat === 'patient'
  );
}

function readError(error: unknown, label: string) {
  if (error instanceof RequestError) {
    if (error.status === 403) return `Bạn không có quyền xem ${label}.`;
    if (error.status === 404 || error.code === '1004') return `Không tìm thấy ${label}.`;
    if (error.kind === 'network' || error.kind === 'timeout') return 'Không thể kết nối. Hãy kiểm tra mạng.';
  }
  return `Không tải được ${label}.`;
}

export function MedicalRecordDetailScreen({
  client,
  recordId,
  onBack,
  onOpenPrescriptions,
  onOpenGallery,
  onOpenDeclaration,
}: Props) {
  const [detail, setDetail] = useState<PatientMedicalRecordDetail | undefined>(undefined);
  const [detailError, setDetailError] = useState('');
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [attLoading, setAttLoading] = useState(
    () => !client.hasCached('A101', { query: { record_id: String(recordId) } }),
  );
  const [uploadNote, setUploadNote] = useState('');
  const [uploading, setUploading] = useState(false);
  const [attNotice, setAttNotice] = useState('');
  const [attError, setAttError] = useState('');
  const [viewerAtt, setViewerAtt] = useState<AttachmentItem | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<AttachmentItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});
  const deleteTriggerRef = useRef<HostInstance>(null);
  const [tick, reload] = useReducer((n: number) => n + 1, 0);

  const toggleSection = useCallback((sectionKey: string) => {
    haptics.selection();
    setExpandedSections(cur => ({ ...cur, [sectionKey]: !cur[sectionKey] }));
  }, []);

  const { guardOffline } = useOfflineGuard();

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (viewerAtt) {
        setViewerAtt(null);
        return true;
      }
      if (confirmDelete) return false;
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [viewerAtt, confirmDelete, onBack]);

  useEffect(() => {
    let live = true;
    const qDet = client.get('A69', { path: { id: String(recordId) } }, decodePatientRecordDetail);
    const qAtt = client.get('A101', { query: { record_id: String(recordId) } }, decodeAttachmentList(recordId));
    const batch = Promise.allSettled([qDet.promise, qAtt.promise]);

    void (qDet.cached && qAtt.cached ? batch : withMinDelay(batch)).then(([detRes, attRes]) => {
      if (!live) return;
      if (detRes.status === 'fulfilled') {
        setDetail(detRes.value);
        setDetailError('');
      } else {
        setDetailError(readError(detRes.reason, 'chi tiết hồ sơ bệnh án'));
      }
      if (attRes.status === 'fulfilled') {
        setAttachments(attRes.value);
      }
      setAttLoading(false);
    });

    return () => {
      live = false;
      qDet.release();
      qAtt.release();
    };
  }, [client, recordId, tick]);

  const refreshAll = useCallback(() => {
    if (guardOffline('Cần có kết nối mạng để tải lại chi tiết hồ sơ.')) return;
    client.invalidate('A69', { path: { id: String(recordId) } });
    client.invalidate('A101', { query: { record_id: String(recordId) } });
    setDetail(undefined);
    setDetailError('');
    setAttLoading(true);
    setAttNotice('');
    setAttError('');
    reload();
  }, [client, guardOffline, recordId]);

  async function uploadRecordAttachment(source: 'camera' | 'library') {
    if (uploading) return;
    if (guardOffline('Cần có kết nối mạng để tải ảnh đính kèm lên hồ sơ.')) return;
    setAttError('');
    setAttNotice('');
    try {
      const perm =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setAttError(source === 'camera' ? 'Chưa được cấp quyền máy ảnh.' : 'Chưa được cấp quyền thư viện ảnh.');
        return;
      }
      const res =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85 })
          : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
      if (res.canceled || !res.assets?.[0]) return;

      const asset = res.assets[0];
      const check = validateImageAsset({
        mimeType: asset.mimeType ?? 'image/jpeg',
        fileSize: asset.fileSize ?? null,
      });
      if (!check.valid) {
        setAttError(check.error);
        return;
      }

      setUploading(true);
      const form = new FormData();
      form.append(
        'file',
        createMultipartFile({
          uri: asset.uri,
          name: asset.fileName ?? `record_${recordId}_${Date.now()}.jpg`,
          type: asset.mimeType ?? 'image/jpeg',
        }) as unknown as Blob,
      );
      form.append('record_id', String(recordId));
      form.append('purpose_category', 'patient_upload');
      form.append('file_description', uploadNote.trim() || 'Ảnh bệnh nhân gửi kèm hồ sơ');

      const created = await client.write('A99', { body: form }, decodeAttachment(recordId));
      setAttachments(cur => [created, ...cur]);
      setUploadNote('');
      client.invalidate('A101');
      setAttNotice('Đã tải ảnh đính kèm lên hồ sơ.');
    } catch (err) {
      setAttError(readError(err, 'tải ảnh đính kèm'));
    } finally {
      setUploading(false);
    }
  }

  async function deleteAttachmentConfirmed() {
    if (!confirmDelete || deleting) return;
    if (guardOffline('Cần có kết nối mạng để xóa ảnh đính kèm.', { afterModalClose: true })) {
      setConfirmDelete(null);
      return;
    }
    setDeleting(true);
    setAttError('');
    try {
      await client.write('A100', { path: { attachment_id: String(confirmDelete.attachmentId) } }, () => undefined);
      setAttachments(cur => cur.filter(a => a.attachmentId !== confirmDelete.attachmentId));
      client.invalidate('A101');
      setConfirmDelete(null);
      setAttNotice('Đã xóa ảnh khỏi hồ sơ.');
    } catch (err) {
      setAttError(readError(err, 'xóa ảnh đính kèm'));
      setConfirmDelete(null);
    } finally {
      setDeleting(false);
    }
  }

  const closed = isRecordClosed(detail?.status);

  return (
    <View style={{ flex: 1 }}>
      <ScreenFrame
        title={`Hồ sơ #${recordId}`}
        safeInsets={{ bottom: 0 }}
        onBack={onBack}
        onRefresh={refreshAll}
        refreshing={!detail && !detailError}
      >
        {detailError ? (
          <StatusPanel state="error" message={detailError} retry={refreshAll} />
        ) : !detail ? (
          <StatusPanel state="loading" skeleton="detail" message="Đang tải chi tiết hồ sơ bệnh án…" />
        ) : (
          <View style={styles.container}>
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Icon name="clipboard" color={colors.primary} size={20} />
                <TextBlock
                  role="header"
                  variant="action"
                  tone="primary"
                  text={detail.recordType === 'MAN' ? 'Mày đay mạn tính' : 'Mày đay cấp tính'}
                />
              </View>
              <View style={styles.grid}>
                <SourceValue compact icon="info" label="Trạng thái" value={recordStatusLabel(detail.status)} />
                {!!detail.createdAt && (
                  <SourceValue
                    compact
                    icon="calendar"
                    label="Ngày tạo"
                    value={formatDateVn(detail.createdAt)}
                  />
                )}
                {detail.onsetWeeks != null && (
                  <SourceValue
                    compact
                    icon="clock"
                    label="Thời gian khởi phát"
                    value={`${formatNumberVn(detail.onsetWeeks)} tuần`}
                  />
                )}
                {!!detail.firstExaminationAt && (
                  <SourceValue
                    compact
                    icon="calendar"
                    label="Khám lần đầu"
                    value={formatDateVn(detail.firstExaminationAt)}
                  />
                )}
                {!!detail.outpatientStart && (
                  <SourceValue
                    compact
                    icon="calendar"
                    label="Điều trị ngoại trú từ"
                    value={formatDateVn(detail.outpatientStart)}
                  />
                )}
                {!!detail.outpatientEnd && (
                  <SourceValue
                    compact
                    icon="calendar"
                    label="Điều trị ngoại trú đến"
                    value={formatDateVn(detail.outpatientEnd)}
                  />
                )}
                {detail.treatedBeforeFirstVisit != null && (
                  <SourceValue
                    compact
                    icon="pill"
                    label="Đã điều trị trước khám"
                    value={detail.treatedBeforeFirstVisit}
                  />
                )}
                {!!detail.insuranceOutcome && (
                  <SourceValue
                    compact
                    icon="info"
                    label="Kết quả điều trị BHYT"
                    value={normalizeClinicalValueVn(detail.insuranceOutcome)}
                  />
                )}
              </View>
              {!!detail.primaryDiagnosis && (
                <SourceValue
                  icon="stethoscope"
                  label="Chẩn đoán xác định"
                  value={normalizeClinicalValueVn(detail.primaryDiagnosis)}
                />
              )}
              {!!detail.initialClinicDiagnosis && (
                <SourceValue icon="stethoscope" label="Chẩn đoán ban đầu tại phòng khám" value={detail.initialClinicDiagnosis} />
              )}
              {!!detail.referralDiagnosis && (
                <SourceValue icon="info" label="Chẩn đoán tuyến trước" value={detail.referralDiagnosis} />
              )}
              {(!!detail.familyHistory || !!detail.familyHistoryDetails) && (
                <SourceValue
                  icon="person"
                  label="Tiền sử gia đình"
                  value={[
                    normalizeClinicalValueVn(detail.familyHistory),
                    detail.familyHistoryDetails?.trim(),
                  ].filter(Boolean).join(' — ')}
                />
              )}

              <View style={styles.actions}>
                {!!detail.templateId && (
                  <ActionButton
                    variant="primary"
                    icon="clipboard"
                    trailingIcon="chevron-right"
                    label={closed ? 'Xem lại khai báo của bạn' : 'Khai báo của bạn'}
                    onPress={() => {
                      const declCached =
                        closed &&
                        client.hasCached('FB01', { path: { template_id: detail.templateId! } }) &&
                        client.hasCached('FB03', { path: { id: String(detail.recordId) } });
                      if (!declCached && guardOffline('Cần có kết nối mạng để mở phiếu khai báo.')) return;
                      onOpenDeclaration(detail.recordId, detail.templateId!, closed);
                    }}
                  />
                )}
                <ActionButton
                  variant="secondary"
                  icon="pill"
                  trailingIcon="chevron-right"
                  label="Đơn thuốc & chỉ dẫn"
                  onPress={() => {
                    const rxCached = client.hasCached('A95', {
                      query: { record_id: detail.recordId, page: 1, page_size: 20 },
                    });
                    if (!rxCached && guardOffline('Cần có kết nối mạng để xem đơn thuốc.')) return;
                    onOpenPrescriptions(detail.recordId);
                  }}
                />
                {detail.recordType === 'MAN' && (
                  <ActionButton
                    variant="secondary"
                    icon="image"
                    trailingIcon="chevron-right"
                    label="Thư viện tổn thương da"
                    onPress={() => {
                      const galCached = client.hasCached('A115', {
                        query: { chronic_record_id: String(detail.recordId) },
                      });
                      if (!galCached && guardOffline('Cần có kết nối mạng để mở thư viện tổn thương da.')) return;
                      onOpenGallery(detail.recordId);
                    }}
                  />
                )}
              </View>
            </View>

            {(
              [
                {
                  key: 'diagnosis',
                  icon: 'stethoscope' as IconName,
                  title: 'Chẩn đoán chi tiết',
                  rows: formatRecordSectionRows(detail.diagnosis),
                },
                {
                  key: 'selfHistory',
                  icon: 'person' as IconName,
                  title: 'Tiền sử bản thân',
                  rows: formatRecordSectionRows(detail.selfHistory),
                },
                {
                  key: 'previousEpisodes',
                  icon: 'clock' as IconName,
                  title: 'Các đợt bệnh trước đây',
                  rows: formatRecordSectionRows(detail.previousEpisodes),
                },
                {
                  key: 'allergyContext',
                  icon: 'alert-circle' as IconName,
                  title: 'Bối cảnh dị ứng / yếu tố khởi phát',
                  rows: formatRecordSectionRows(detail.allergyContext),
                },
                {
                  key: 'infectionStatus',
                  icon: 'activity' as IconName,
                  title: 'Tình trạng nhiễm trùng',
                  rows: formatRecordSectionRows(detail.infectionStatus),
                },
              ]
            )
              .filter(sec => sec.rows.length > 0)
              .map(sec => {
                const expanded = Boolean(expandedSections[sec.key]);
                return (
                  <ExpandableCard
                    key={sec.key}
                    expanded={expanded}
                    onToggle={() => toggleSection(sec.key)}
                    accessibilityLabel={`${sec.title}, ${sec.rows.length} mục`}
                    header={
                      <>
                        <View style={styles.sectionBadge}>
                          <Icon name={sec.icon} color={colors.primary} size={18} />
                        </View>
                        <View style={styles.sectionHeaderText}>
                          <TextBlock role="header" variant="action" tone="primary" text={sec.title} />
                          <TextBlock variant="caption" tone="inkMuted" text={`${sec.rows.length} mục`} />
                        </View>
                      </>
                    }
                  >
                    <View style={styles.expandedContent}>
                      <View style={styles.grid}>
                        {sec.rows.map(row => (
                          <SourceValue key={row.label} compact label={row.label} value={row.value} />
                        ))}
                      </View>
                    </View>
                  </ExpandableCard>
                );
              })}

            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Icon name="image" color={colors.primary} size={20} />
                <TextBlock role="header" variant="action" tone="primary" text={`Tệp đính kèm (${attachments.length})`} />
              </View>

              {!closed && (
                <View style={{ gap: space.gap }}>
                  <Field
                    label="Ghi chú / mô tả ảnh đính kèm"
                    value={uploadNote}
                    disabled={uploading}
                    onChange={setUploadNote}
                  />
                  <View style={styles.uploadRow}>
                    <View style={{ flex: 1 }}>
                      <ActionButton
                        variant="secondary"
                        icon="camera"
                        label="Chụp ảnh"
                        busy={uploading}
                        onPress={() => { void uploadRecordAttachment('camera'); }}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <ActionButton
                        variant="secondary"
                        icon="image"
                        label="Thư viện"
                        busy={uploading}
                        onPress={() => { void uploadRecordAttachment('library'); }}
                      />
                    </View>
                  </View>
                </View>
              )}

              {!!attNotice && <StatusPanel state="success" message={attNotice} />}
              {!!attError && <TextBlock role="alert" tone="danger" text={attError} />}

              {attLoading ? (
                <StatusPanel state="loading" skeleton="list" message="Đang tải tệp đính kèm…" />
              ) : attachments.length === 0 ? (
                <TextBlock variant="caption" text="Chưa có tệp đính kèm nào trong hồ sơ này." />
              ) : (
                <View style={styles.attList}>
                  {attachments.map(att => {
                    const deletable = !closed && canPatientDeleteAttachment(att);
                    return (
                      <View key={att.attachmentId} style={styles.attRow}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Xem ảnh ${att.originalFileName ?? att.attachmentId}`}
                          onPress={() => setViewerAtt(att)}
                          style={styles.attMain}
                        >
                          <Image source={{ uri: att.fileUrl }} style={styles.attThumb} resizeMode="cover" />
                          <View style={{ flex: 1, gap: 2 }}>
                            <TextBlock variant="action" text={att.description?.trim() || att.originalFileName || `Ảnh #${att.attachmentId}`} />
                            {!!att.uploadedAt && <TextBlock variant="caption" text={formatDateTimeVn(att.uploadedAt)} />}
                          </View>
                        </Pressable>
                        {deletable && (
                          <View ref={deleteTriggerRef}>
                            <IconButton
                              icon="trash"
                              variant="danger"
                              label="Xóa ảnh đính kèm"
                              size={18}
                              onPress={() => {
                                if (guardOffline('Cần có kết nối mạng để xóa ảnh đính kèm.')) return;
                                setConfirmDelete(att);
                              }}
                            />
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          </View>
        )}
      </ScreenFrame>

      <Modal visible={Boolean(viewerAtt)} transparent animationType="fade" onRequestClose={() => setViewerAtt(null)}>
        <SafeAreaProvider>
          <SwipeDownDismiss onDismiss={() => setViewerAtt(null)}>
            <SafeAreaView style={styles.modalOverlay}>
              <View style={styles.modalHeader}>
                <TextBlock variant="action" tone="onStrong" text={viewerAtt?.originalFileName ?? 'Xem ảnh đính kèm'} />
                <IconButton icon="close" label="Đóng ảnh" variant="dark" onPress={() => setViewerAtt(null)} />
              </View>
              {viewerAtt && (
                <Image source={{ uri: viewerAtt.fileUrl }} style={styles.modalImg} resizeMode="contain" />
              )}
            </SafeAreaView>
          </SwipeDownDismiss>
        </SafeAreaProvider>
      </Modal>

      <ConfirmDialog
        visible={Boolean(confirmDelete)}
        summary="Xóa ảnh đính kèm"
        detail="Bạn có chắc chắn muốn xóa ảnh này khỏi hồ sơ không?"
        confirmLabel="Xóa ảnh"
        danger
        busy={deleting}
        trigger={deleteTriggerRef}
        cancel={() => setConfirmDelete(null)}
        confirm={() => { void deleteAttachmentConfirmed(); }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.padding },
  section: {
    gap: space.padding,
    padding: space.padding,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.divider,
    backgroundColor: colors.surface,
    ...shadows.card,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
  },
  sectionBadge: {
    width: 38,
    height: 38,
    borderRadius: radius.control,
    backgroundColor: colors.selected,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHeaderText: {
    flex: 1,
    gap: 2,
  },
  expandedContent: {
    paddingTop: space.gap,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.gap,
  },
  actions: { gap: space.gap },
  uploadRow: { flexDirection: 'row', gap: space.gap },
  attList: { gap: space.gap },
  attRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
    padding: space.gap,
    borderRadius: radius.control,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  attMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.gap,
  },
  attThumb: {
    width: 56,
    height: 56,
    borderRadius: radius.control,
    backgroundColor: colors.selected,
  },
  modalOverlay: {
    flex: 1,
    padding: space.padding,
    justifyContent: 'space-between',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalImg: {
    flex: 1,
    width: '100%',
  },
});
