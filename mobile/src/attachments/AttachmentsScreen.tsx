import { FocusedInput } from '../ui/FocusedInput';
import { formatVietnameseDateTime } from '../ui/vietnameseDate';
import { colors } from '../ui/theme';
import { useScreenPanel } from '../ui/screenNavigation';
import { useState, useSyncExternalStore } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import {
  attachmentIssueMessages,
  attachmentPurposeLabels,
  attachmentPurposes,
  MAX_BATCH_FILES,
  researchAngleLabels,
  researchAngles,
  validPositiveId,
} from './contracts';
import type { AttachmentPurpose } from './contracts';
import type { AttachmentsFeature } from './state';

type ActionProps = {
  label: string;
  onPress: () => void;
  pending?: boolean;
  disabled?: boolean;
  secondary?: boolean;
};

type FeedbackProps = { children: ReactNode; error?: boolean };

const batchStatusLabels = {
  queued: 'Chờ tải lên',
  uploading: 'Đang tải lên…',
  uploaded: 'Đã tải lên',
  failed: 'Lỗi tải tệp',
  uncertain: 'Chưa xác nhận',
} as const;

function attachmentDescription(description?: string) {
  return description
    ?.replace(/^(\[Góc chụp: [^(]+) \((?:toan_canh|trung_canh|can_canh)\)\]/u, '$1]')
    .replace(/^(\[Góc chụp: [^\]]+\]) Ảnh (?:QA #\d+|minh họa QA)$/u, '$1');
}

export function AttachmentsScreen({
  feature,
  openLesionTracking,
  Action,
  Feedback,
}: {
  feature: AttachmentsFeature;
  openLesionTracking?: (recordId: string, attachmentId: string) => void;
  Action: ComponentType<ActionProps>;
  Feedback: ComponentType<FeedbackProps>;
}) {
  const state = useSyncExternalStore(feature.subscribe, feature.getSnapshot);
  const [recordInput, setRecordInput] = useState(state.recordId);
  const [answerInput, setAnswerInput] = useState(state.answerId ?? '');
  const [optionInput, setOptionInput] = useState(state.optionValue);

  const busy = Boolean(state.busy);
  const hasRecord = validPositiveId(state.recordId);
  useScreenPanel({ busy, dirty: state.batch.length > 0 && state.batch.some((item) => !item.attachmentId) });
  const writeBlocked = busy || !state.online;
  const hasQueued = state.batch.some((item) => item.status === 'queued');
  const hasFailed = state.batch.some((item) => item.status === 'failed');
  const batchIssue = state.issue === 'validation' || state.issue === 'storage' ? state.issue : undefined;
  const linkedAttachmentIds = new Set(state.answerLinks.map((link) => link.attachmentId));

  return (
    <>
      <Text accessibilityRole="header" style={styles.title}>Kho ảnh</Text>

      <View style={styles.row}>
        <Action label="Tải lại" secondary disabled={busy || !state.online || !hasRecord}
          onPress={() => void feature.refresh(true)} />
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Ngữ cảnh hồ sơ & câu trả lời</Text>
        {state.target?.label && <Text style={styles.meta}>{state.target.label}</Text>}
        <View style={styles.field}>
          <Text style={styles.label}>Mã hồ sơ bệnh án</Text>
          <FocusedInput
            accessibilityLabel="Mã hồ sơ bệnh án"
            keyboardType="number-pad"
            editable={!busy}
            value={recordInput}
            onChangeText={setRecordInput}
            style={styles.input}
          />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Mã câu trả lời (tùy chọn)</Text>
          <FocusedInput
            accessibilityLabel="Mã câu trả lời"
            editable={!busy}
            placeholder="Ví dụ: ans-1"
            value={answerInput}
            onChangeText={setAnswerInput}
            style={styles.input}
          />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Giá trị lựa chọn</Text>
          <FocusedInput
            accessibilityLabel="Giá trị lựa chọn"
            editable={!busy}
            placeholder="co"
            value={optionInput}
            onChangeText={setOptionInput}
            style={styles.input}
          />
        </View>
        <Action
          label="Mở kho ảnh của hồ sơ"
          secondary
          disabled={busy}
          onPress={() => void feature.selectRecord(recordInput.trim(), answerInput.trim(), optionInput.trim() || 'co')}
        />
      </View>

      {!state.online && (
        <Feedback>
          {state.fetchedAt ? 'Đang xem bản đã lưu khi ngoại tuyến.' : 'Bạn đang ngoại tuyến.'}
        </Feedback>
      )}
      {state.online && state.cached && state.fetchedAt && <Feedback>Đang xem bản đã lưu.</Feedback>}
      {state.fetchedAt && (
        <Feedback>{`Tải lúc ${formatVietnameseDateTime(state.fetchedAt)}`}</Feedback>
      )}
      {state.loading && <ActivityIndicator accessibilityLabel="Đang tải kho ảnh" color={colors.accent} />}
      {state.issue && !batchIssue && <Feedback error>{attachmentIssueMessages[state.issue]}</Feedback>}
      {state.notice && <Feedback>{state.notice}</Feedback>}

      {state.unconfirmed && (
        <View style={styles.card}>
          <Feedback error>Thao tác ghi chưa được xác nhận do mất phản hồi.</Feedback>
          <Action
            label="Đối soát với máy chủ"
            pending={state.busy === 'reconcile'}
            disabled={writeBlocked}
            onPress={() => void feature.reconcile()}
          />
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          {`Chọn & tải ảnh theo lô (tối đa ${MAX_BATCH_FILES} ảnh/lô)`}
        </Text>
        <Text style={styles.meta}>
          Chọn góc chụp cho từng ảnh trước khi tải lên.
        </Text>
        {!hasRecord && <Feedback>Nhập mã hồ sơ bệnh án để chọn và tải ảnh.</Feedback>}
        <View style={styles.row}>
          <Action label="Chụp ảnh" secondary disabled={busy || !hasRecord}
            onPress={() => void feature.pickFiles('camera', 1)} />
          <Action label={feature.mode === 'mock' ? 'Chọn 3 ảnh' : 'Chọn ảnh từ thư viện'} secondary disabled={busy || !hasRecord}
            onPress={() => void feature.pickFiles('library', 3)} />
          {feature.mode === 'mock' && <Action label="Thử 11 ảnh (chặn)" secondary disabled={busy || !hasRecord}
            onPress={() => void feature.pickFiles('library', 11)} />}
        </View>
        {batchIssue && <Feedback error>{attachmentIssueMessages[batchIssue]}</Feedback>}

        <View style={styles.row}>
          {hasQueued && (
            <Action
              label="Tải lô lên kho ảnh"
              pending={state.busy === 'upload'}
              disabled={writeBlocked}
              onPress={() => void feature.uploadBatch(false)}
            />
          )}
          {hasFailed && (
            <Action
              label="Tải lại tệp lỗi"
              pending={state.busy === 'upload'}
              disabled={writeBlocked}
              onPress={() => void feature.uploadBatch(true)}
            />
          )}
        </View>
        {state.batch.length > 0 && (
          <View style={styles.list}>
            {state.batch.map((item) => (
              <View key={item.localId} style={styles.item}>
                {item.file.uri && item.tempUri && <Image source={{ uri: item.file.uri }}
                  accessibilityLabel={item.file.fileName} style={{ width: 100, height: 100 }} />}
                <Text style={styles.itemTitle}>{item.file.fileName}</Text>
                <Text style={styles.meta}>
                  {`${item.file.sizeBytes} bytes · ${batchStatusLabels[item.status]}${item.attachmentId ? ` (#${item.attachmentId})` : ''}`}
                </Text>
                {item.issue && (
                  <Feedback error>{attachmentIssueMessages[item.issue]}</Feedback>
                )}
                {item.status !== 'uploaded' && (
                  <>
                    <Text style={styles.meta}>Góc chụp nghiên cứu:</Text>
                    <View style={styles.row}>
                      {researchAngles.map((angle) => (
                        <Action
                          key={angle}
                          label={researchAngleLabels[angle]}
                          secondary={item.file.angle !== angle}
                          disabled={busy}
                          onPress={() => feature.updateStagedMetadata(item.localId, { angle })}
                        />
                      ))}
                    </View>
                    <Text style={styles.meta}>Mục đích tệp:</Text>
                    <View style={styles.row}>
                      {attachmentPurposes.map((purpose) => (
                        <Action
                          key={purpose}
                          label={attachmentPurposeLabels[purpose]}
                          secondary={item.file.purpose !== purpose}
                          disabled={busy}
                          onPress={() => feature.updateStagedMetadata(item.localId, { purpose })}
                        />
                      ))}
                    </View>
                    <Action
                      label="Bỏ khỏi lô"
                      secondary
                      disabled={busy}
                      onPress={() => void feature.removeStagedFile(item.localId)}
                    />
                  </>
                )}
              </View>
            ))}
          </View>
        )}

      </View>

      {state.answerId && (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>{`Ảnh đang gắn với câu trả lời ${state.answerId}`}</Text>
          {state.answerLinks.length === 0 ? (
            <Feedback>Chưa có dữ liệu</Feedback>
          ) : (
            state.answerLinks.map((link) => {
              const file = state.attachments.find((a) => a.attachmentId === link.attachmentId);
              return (
                <View key={link.id} style={styles.item}>
                  <Text style={styles.itemTitle}>
                    {`Liên kết #${link.id} · Ảnh #${link.attachmentId}${file ? ` (${file.tenTepGoc})` : ''}`}
                  </Text>
                  <Text style={styles.meta}>{`option_value: ${link.optionValue}`}</Text>
                  <Action
                    label="Gỡ khỏi câu trả lời (giữ tệp gốc)"
                    secondary
                    pending={state.busy === 'unlink'}
                    disabled={writeBlocked}
                    onPress={() => void feature.unlinkAnswerImage(link.id)}
                  />
                </View>
              );
            })
          )}
        </View>
      )}

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{hasRecord ? `Kho ảnh hồ sơ #${state.recordId}` : 'Kho ảnh hồ sơ'}</Text>
        {!state.loading && !state.online && !state.fetchedAt && !state.issue && (
          <Feedback>Chưa có dữ liệu trên thiết bị.</Feedback>
        )}
        {hasRecord && !state.loading && state.attachments.length === 0 && (state.fetchedAt || state.online) && (
          <Feedback>Chưa có dữ liệu</Feedback>
        )}
        {state.attachments.map((item) => (
          <View key={item.attachmentId} style={styles.item}>
            <Text style={styles.itemTitle}>{`#${item.attachmentId} · ${item.tenTepGoc}`}</Text>
            <Text style={styles.meta}>
              {`${item.dinhDangTep} · ${item.dungLuongByte} byte · ${attachmentPurposeLabels[item.phanLoaiMucDich as AttachmentPurpose] ?? item.phanLoaiMucDich ?? 'Chưa phân loại'}`}
            </Text>
            {item.moTaTep && <Text style={styles.meta}>{attachmentDescription(item.moTaTep)}</Text>}
            <Text style={styles.meta}>{`Tạo lúc: ${formatVietnameseDateTime(item.thoiDiemTao)}`}</Text>
            <View style={styles.row}>
              {state.answerId && !linkedAttachmentIds.has(item.attachmentId) && (
                <Action
                  label={`Gắn vào ${state.answerId}`}
                  secondary
                  pending={state.busy === 'link'}
                  disabled={writeBlocked}
                  onPress={() => void feature.linkAttachment(item.attachmentId)}
                />
              )}
              {state.target?.origin && state.target.origin !== 'home' && state.target.origin !== 'link' && (
                <Action
                  label="Dùng ảnh này"
                  secondary
                  disabled={busy}
                  onPress={() => feature.selectForCaller(item.attachmentId)}
                />
              )}
              {openLesionTracking && (
                <Action
                  label="Dùng cho nhật ký tổn thương"
                  secondary
                  disabled={busy}
                  onPress={() => openLesionTracking(item.recordId, item.attachmentId)}
                />
              )}
              <Action
                label="Xóa tệp gốc"
                secondary
                pending={state.busy === 'delete'}
                disabled={writeBlocked}
                onPress={() => void feature.deleteAttachment(item.attachmentId)}
              />
            </View>
          </View>
        ))}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  title: { color: colors.ink, fontSize: 30, fontWeight: '800' },
  sectionTitle: { color: colors.ink, fontSize: 18, fontWeight: '700' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  list: { gap: 10 },
  item: {
    backgroundColor: '#F6FAF8',
    borderRadius: 12,
    padding: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  itemTitle: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  label: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  meta: { color: colors.muted, fontSize: 14 },
  field: { gap: 6 },
  input: {
    color: colors.ink,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 10,
    minHeight: 48,
    paddingHorizontal: 12,
    fontSize: 16,
    backgroundColor: colors.surface,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
