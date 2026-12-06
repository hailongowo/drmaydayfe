import { FocusedInput } from '../ui/FocusedInput';
import { formatVietnameseDateTime } from '../ui/vietnameseDate';
import { colors } from '../ui/theme';
import { useRememberedState, useScreenPanel } from '../ui/screenNavigation';
import { useRef, useSyncExternalStore } from 'react';
import type { ComponentRef, ComponentType, ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { canEditSection } from '../dynamic-forms/contracts';
import type { IntakeProvenance, IntakeQuestion } from './contracts';
import { intakeIssueMessage } from './state';
import type { PatientIntakeFeature } from './state';

type Action = ComponentType<{
  label: string; onPress: () => void; pending?: boolean; disabled?: boolean; secondary?: boolean;
}>;
type Feedback = ComponentType<{ children: ReactNode; error?: boolean }>;

const statusLabels: Record<string, string> = {
  draft: 'Nháp',
  pending: 'Chờ duyệt',
  in_progress: 'Đang khám',
  completed: 'Đã hoàn tất',
  cancelled: 'Đã hủy',
};

function provenanceBadge(provenance: IntakeProvenance): string | undefined {
  if (provenance === 'MOI') return 'MOI · Đề xuất mới (chờ duyệt chuyên môn)';
  if (provenance === 'BAMAN_SL') return 'BAMAN_SL · Suy luận (chờ duyệt chuyên môn)';
  return undefined;
}

function Choice({
  label, checked, onPress, multi = false, disabled = false,
}: {
  label: string; checked: boolean; onPress: () => void; multi?: boolean; disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole={multi ? 'checkbox' : 'radio'}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.choice, checked && styles.checked, disabled && styles.dim]}
    >
      <Text style={styles.choiceText}>{label}</Text>
    </Pressable>
  );
}

export function PatientIntakeScreen({
  feature, openHistory, openAttachments, scrollToField, Action, Feedback,
}: {
  feature: PatientIntakeFeature;
  openHistory?: () => void;
  openAttachments?: (recordId: string, answerId: string, optionValue: string) => void;
  scrollToField: (field: ComponentRef<typeof View>) => void;
  Action: Action;
  Feedback: Feedback;
}) {
  const state = useSyncExternalStore(feature.subscribe, feature.getSnapshot);
  const editable = state.recordStatus !== 'completed' && state.recordStatus !== 'cancelled';

  const sections = state.template.sections;
  const visibleIds = feature.getVisibleQuestionIds();
  const visibleSections = sections.filter((section) => section.questions.some((q) => visibleIds.has(q.questionId)));
  const [enteredFromTriage] = useRememberedState('intake-handoff', state.view === 'fill' && state.prefilledFromTriage);
  const [sectionId, setSectionId] = useRememberedState<string | undefined>('intake-section', undefined);
  const index = Math.max(0, visibleSections.findIndex((section) => section.sectionId === sectionId));
  const section = visibleSections[index];
  const moveTo = (next: number) => setSectionId(visibleSections[next]?.sectionId);
  useScreenPanel({
    id: state.view === 'fill' ? `fill/${section?.sectionId}` : state.view,
    busy: state.busy,
    detail: state.view !== 'select',
    back: state.view === 'select' || (enteredFromTriage && state.view === 'fill' && index === 0) ? undefined : () => {
      if (state.view === 'review') feature.backToFill();
      else if (state.view === 'fill' && index > 0) moveTo(index - 1);
      else { setSectionId(undefined); feature.backToSelect(); }
    },
  });

  const missingField = useRef<ComponentRef<typeof View>>(null);
  const requestedField = useRef<string | undefined>(undefined);
  const scrollToMissing = () => {
    const field = missingField.current;
    if (!field) return;
    requestAnimationFrame(() => {
      if (field === missingField.current) {
        scrollToField(field);
        requestedField.current = undefined;
      }
    });
  };

  function review() {
    if (feature.goToReview()) return;
    const missing = feature.getSnapshot().missingRequiredIds[0];
    const first = visibleSections.find((item) => item.questions.some((q) => q.questionId === missing));
    if (first && missing) {
      requestedField.current = missing;
      setSectionId(first.sectionId);
      if (first.sectionId === section?.sectionId) scrollToMissing();
    }
  }

  function next() {
    if (!section || !editable || feature.validateSection(section.sectionId)) {
      moveTo(index + 1);
      return;
    }
    requestedField.current = feature.getSnapshot().missingRequiredIds[0];
    scrollToMissing();
  }

  const renderQuestion = (question: IntakeQuestion, sectionEditable: boolean) => {
    const entry = state.formAnswers[question.questionId];
    const missing = state.missingRequiredIds.includes(question.questionId);
    const badge = provenanceBadge(question.provenance);
    const disabled = !sectionEditable || Boolean(state.busy);

    if (question.intakeControl === 'system_output') {
      return (
        <View key={question.questionId} style={styles.systemCard}>
          {badge && <Text style={styles.badge}>{badge}</Text>}
          <Text style={styles.systemTitle}>{question.questionText}</Text>
          <Text style={styles.body}>{question.systemText}</Text>
        </View>
      );
    }

    if (question.intakeControl === 'photo_upload') {
      const ids = entry?.attachmentIds ?? [];
      const simId = `qa-img-${question.questionId.toLowerCase()}`;
      const step3Id = state.step3AttachmentIds[0];
      return (
        <View key={question.questionId} style={[styles.questionBox, missing && styles.invalidBox]}>
          {badge && <Text style={styles.badge}>{badge}</Text>}
          <Text style={styles.questionLabel}>{question.questionText}{question.isRequired ? ' *' : ''}</Text>
          {state.source === 'mock' && <Text style={styles.muted}>Ảnh minh họa.</Text>}
          {ids.length > 0 && <Text style={styles.body}>{`Đã đính kèm: ${ids.join(', ')}`}</Text>}
          <View style={styles.row}>
            {openAttachments && (
              <Action
                label={state.source === 'mock' ? 'Mở kho ảnh' : 'Chụp hoặc chọn ảnh'}
                disabled={disabled}
                onPress={() => {
                  if (state.source === 'mock') {
                    openAttachments(state.recordId ?? '63', question.questionId, 'co');
                  } else {
                    void feature.ensureDraftForPhoto().then(recordId => {
                      if (recordId) openAttachments(recordId, question.questionId, 'co');
                    });
                  }
                }}
              />
            )}
            {state.source === 'mock' && <Action
              label={ids.includes(simId) ? 'Gỡ ảnh mô phỏng' : 'Đính kèm ảnh mô phỏng'}
              secondary
              disabled={disabled}
              onPress={() => feature.toggleSimulatedPhoto(question.questionId, simId)}
            />}
            {state.source === 'mock' && step3Id && (
              <Action
                label={ids.includes(step3Id) ? 'Bỏ ảnh bước 3' : 'Dùng lại ảnh bước 3'}
                secondary
                disabled={disabled}
                onPress={() => feature.toggleSimulatedPhoto(question.questionId, step3Id)}
              />
            )}
          </View>
          {missing && <Feedback error>Bắt buộc hoàn tất câu hỏi này.</Feedback>}
        </View>
      );
    }

    if (question.intakeControl === 'matrix_table' && question.matrixColumns) {
      const columns = question.matrixColumns;
      const defaultRows = question.matrixDefaultRows ?? 1;
      const rows = entry?.matrixRows && entry.matrixRows.length > 0
        ? entry.matrixRows
        : Array.from({ length: defaultRows }, (_, idx) =>
            Object.fromEntries(columns.map((col, colIdx) => [
              col,
              colIdx === 0 && question.matrixRowLabels?.[idx] ? question.matrixRowLabels[idx] : '',
            ])),
          );

      return (
        <View key={question.questionId} style={[styles.questionBox, missing && styles.invalidBox]}>
          {badge && <Text style={styles.badge}>{badge}</Text>}
          <Text style={styles.questionLabel}>{question.questionText}{question.isRequired ? ' *' : ''}</Text>
          {rows.map((row, rowIndex) => (
            <View key={`${question.questionId}-row-${rowIndex}`} style={styles.matrixRow}>
              <Text style={styles.matrixTitle}>{`Dòng ${rowIndex + 1}`}</Text>
              {columns.map((col) => (
                <View key={col} style={styles.field}>
                  <Text style={styles.muted}>{col}</Text>
                  <FocusedInput
                    accessibilityLabel={`${question.questionText} - ${col} - dòng ${rowIndex + 1}`}
                    editable={!disabled}
                    value={row[col] ?? ''}
                    onChangeText={(val) => feature.setMatrixCell(question.questionId, rowIndex, col, val, columns)}
                    style={styles.input}
                  />
                </View>
              ))}
              {!disabled && rows.length > 1 && !question.matrixRowLabels && (
                <Action label="Xóa dòng" secondary onPress={() => feature.removeMatrixRow(question.questionId, rowIndex)} />
              )}
            </View>
          ))}
          {!disabled && !question.matrixRowLabels && (
            <Action label="+ Thêm dòng" secondary onPress={() => feature.addMatrixRow(question.questionId, columns)} />
          )}
          {missing && <Feedback error>Bắt buộc hoàn tất câu hỏi này.</Feedback>}
        </View>
      );
    }

    return (
      <View key={question.questionId} style={[styles.questionBox, missing && styles.invalidBox]}>
        {badge && <Text style={styles.badge}>{badge}</Text>}
        <Text style={styles.questionLabel}>
          {question.questionText}{question.isRequired ? ' *' : ''}
        </Text>
        {question.typeQuestion === 'radio' && question.options.map((opt) => (
          <Choice
            key={opt.optionValue}
            label={opt.optionText}
            checked={entry?.optionValue === opt.optionValue}
            disabled={disabled}
            onPress={() => feature.setRadio(
              question.questionId,
              opt.optionValue,
              opt.id && /^\d+$/.test(opt.id) ? Number(opt.id) : undefined,
            )}
          />
        ))}
        {question.typeQuestion === 'checkbox' && question.options.map((opt) => (
          <Choice
            key={opt.optionValue}
            label={opt.optionText}
            checked={entry?.selectedValues?.includes(opt.optionValue) ?? false}
            multi
            disabled={disabled}
            onPress={() => feature.toggleCheckbox(question.questionId, opt.optionValue)}
          />
        ))}
        {(question.typeQuestion === 'text' || question.typeQuestion === 'textarea' || question.typeQuestion === 'number') && (
          <FocusedInput
            accessibilityLabel={question.questionText}
            editable={!disabled}
            multiline={question.typeQuestion === 'textarea'}
            keyboardType={question.typeQuestion === 'number' ? 'decimal-pad' : 'default'}
            placeholder={question.placeholder}
            value={entry?.answerText ?? ''}
            onChangeText={(value) => feature.setText(question.questionId, value)}
            style={[styles.input, question.typeQuestion === 'textarea' && styles.textarea, missing && styles.invalid]}
          />
        )}
        {missing && <Feedback error>Bắt buộc hoàn tất câu hỏi này.</Feedback>}
      </View>
    );
  };

  if (state.view === 'select') {
    return (
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>Khai hồ sơ bệnh nhân</Text>
        {!state.online && (
          <Feedback>
            {state.recordsFetchedAt ? 'Đang xem bản đã lưu khi ngoại tuyến.' : 'Bạn đang ngoại tuyến.'}
          </Feedback>
        )}
        {state.recordsFetchedAt && (
          <Feedback>{`Cập nhật lúc ${formatVietnameseDateTime(state.recordsFetchedAt)}`}</Feedback>
        )}
        <Text style={styles.heading}>Mở hồ sơ mới theo nhánh</Text>
        <Action label="Nhánh A · Mày đay cấp (A.1–A.9 · <6 tuần)" onPress={() => void feature.startNew('A')} />
        <Action label="Nhánh B · Mày đay mạn (B.1–B.8 · ≥6 tuần)" onPress={() => void feature.startNew('B')} />

        <Text style={styles.heading}>Hồ sơ hiện có của bạn</Text>
        {state.records.length === 0 ? (
          <Feedback>Chưa có dữ liệu hồ sơ trên thiết bị.</Feedback>
        ) : state.records.map((rec) => (
          <View key={rec.recordId} style={styles.recordItem}>
            <Text style={styles.questionLabel}>
              {`Hồ sơ #${rec.recordId} · Nhánh ${rec.branch} (${statusLabels[rec.status] ?? rec.status})`}
            </Text>
            <Action
              label={rec.status === 'completed' || rec.status === 'cancelled' ? 'Xem hồ sơ đã đóng' : 'Tiếp tục điền'}
              secondary
              onPress={() => void feature.openExistingRecord(rec.recordId, rec.branch, rec.status)}
            />
          </View>
        ))}

        {openHistory && <Action label="Mở lịch sử hồ sơ" secondary onPress={openHistory} />}
      </View>
    );
  }

  if (state.view === 'review') {
    const items = feature.getReviewItems();
    return (
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>Xem lại trước khi gửi</Text>
        <Text style={styles.muted}>
          {`${state.template.name}${state.recordId ? ` · Hồ sơ #${state.recordId}` : ' · Hồ sơ mới'}`}
        </Text>
        <Text style={styles.muted}>Các câu thuộc nhánh đã ẩn đã được loại khỏi bản gửi này.</Text>
        {!state.online && <Feedback>Đang ngoại tuyến. Nháp vẫn được giữ mã hóa trên máy.</Feedback>}
        {items.length === 0 ? (
          <Feedback>Chưa có câu trả lời nào được nhập.</Feedback>
        ) : items.map((item) => (
          <View key={item.questionId} style={styles.reviewRow}>
            <Text style={styles.muted}>{`${item.sectionCode} · ${item.questionText}`}</Text>
            <Text style={styles.body}>{item.summary}</Text>
          </View>
        ))}
        {state.errorMessage && <Feedback error>{state.errorMessage}</Feedback>}
        {state.notice && <Feedback>{state.notice}</Feedback>}
        {state.unconfirmedSave ? (
          <Action label="Đối soát trạng thái" pending={state.busy} onPress={() => void feature.reconcileUnconfirmed()} />
        ) : (
          <Action label="Xác nhận gửi hồ sơ" pending={state.busy} disabled={Boolean(state.busy)}
            onPress={() => void feature.submit()} />
        )}
        <Action label="Quay lại chỉnh sửa" secondary disabled={Boolean(state.busy)} onPress={() => feature.backToFill()} />
      </View>
    );
  }

  if (state.view === 'submitted') {
    return (
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.title}>Đã gửi hồ sơ</Text>
        {state.notice && <Feedback>{state.notice}</Feedback>}
        {state.confirmedAnswers && (
          <Feedback>{`Xác nhận lúc ${formatVietnameseDateTime(state.confirmedAnswers.fetchedAt)}`}</Feedback>
        )}
        {openHistory && <Action label="Xem lịch sử hồ sơ" onPress={openHistory} />}
        <Action label="Chọn hồ sơ khác" secondary onPress={() => { setSectionId(undefined); feature.backToSelect(); }} />
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>{state.template.name}</Text>
      <Text style={styles.muted}>
        {state.recordId
          ? `Hồ sơ #${state.recordId} · ${statusLabels[state.recordStatus ?? 'draft'] ?? state.recordStatus}`
          : 'Hồ sơ mới · Nháp trên máy'}
      </Text>
      {state.prefilledFromTriage && (
        <Text style={styles.badge}>Đã điền từ phần sàng lọc. Vui lòng kiểm tra lại.</Text>
      )}
      {!state.online && (
        <Feedback>
          {state.confirmedAnswers ? 'Đang xem bản đã lưu khi ngoại tuyến.' : 'Đang ngoại tuyến · Nháp tự lưu mã hóa trên máy.'}
        </Feedback>
      )}
      {state.confirmedAnswers && (
        <Feedback>{`Tải lúc ${formatVietnameseDateTime(state.confirmedAnswers.fetchedAt)}`}</Feedback>
      )}
      {state.draft && (
        <Feedback>{`Nháp trên máy · lưu lúc ${formatVietnameseDateTime(state.draft.savedAt)}`}</Feedback>
      )}
      {state.answersReading && <ActivityIndicator accessibilityLabel="Đang tải câu trả lời" color={colors.accent} />}
      {state.answersIssue && <Feedback error>{intakeIssueMessage(state.answersIssue)}</Feedback>}
      {state.answersIssue && state.online && state.recordId && (
        <Action label="Thử tải lại" secondary onPress={() => void feature.loadRecordAnswers(state.recordId!, true)} />
      )}
      {state.notice && <Feedback>{state.notice}</Feedback>}
      {!editable && <Feedback>Hồ sơ đã đóng, chỉ có thể xem lại.</Feedback>}

      {section && <View style={styles.sectionBox}>
        <Text style={styles.progress} accessibilityLiveRegion="polite">{`Phần ${index + 1} / ${visibleSections.length}`}</Text>
        <View style={styles.progressTrack} aria-hidden>
          <View style={[styles.progressFill, { width: `${((index + 1) / visibleSections.length) * 100}%` }]} />
        </View>
        <Text accessibilityRole="header" style={styles.heading}>{section.title}</Text>
        {section.questions.filter((q) => visibleIds.has(q.questionId)).map((q) => {
          const control = renderQuestion(q, canEditSection(state.role, section.filledBy, state.recordStatus));
          if (q.questionId !== state.missingRequiredIds[0]) return control;
          return <View key={q.questionId} ref={missingField} collapsable={false}
            onLayout={() => { if (requestedField.current === q.questionId) scrollToMissing(); }}>
            {control}
          </View>;
        })}
      </View>}

      {state.errorMessage && <Feedback error>{state.errorMessage}</Feedback>}
      {state.unconfirmedSave ? (
        <Action label="Đối soát trạng thái" pending={state.busy} onPress={() => void feature.reconcileUnconfirmed()} />
      ) : index + 1 < visibleSections.length ? (
        <Action label="Phần tiếp theo" secondary={Boolean(section && feature.getMissingRequiredIds(section.sectionId).length)}
          disabled={state.busy} onPress={next} />
      ) : editable ? (
        <Action label="Xem lại trước khi gửi" secondary={feature.getMissingRequiredIds().length > 0} disabled={state.busy} onPress={review} />
      ) : null}
      <Action label="Chọn hồ sơ khác" secondary disabled={Boolean(state.busy)} onPress={() => { setSectionId(undefined); feature.backToSelect(); }} />
    </View>
  );
}

const styles = StyleSheet.create({
  progress: { color: '#20558A', fontSize: 14, fontWeight: '700' },
  progressTrack: { backgroundColor: '#DCEAFF', borderRadius: 3, height: 5 },
  progressFill: { backgroundColor: '#20558A', borderRadius: 3, height: 5 },
  card: { backgroundColor: colors.surface, borderRadius: 20, padding: 20, gap: 14, borderWidth: 1, borderColor: colors.divider },
  title: { color: colors.ink, fontSize: 26, fontWeight: '800' },
  heading: { color: colors.accent, fontSize: 18, fontWeight: '700' },
  body: { color: colors.ink, fontSize: 15 },
  muted: { color: colors.muted, fontSize: 14 },
  badge: {
    color: '#7A4600', backgroundColor: '#FFF3D6', borderColor: '#E5B95C', borderWidth: 1,
    paddingVertical: 4, paddingHorizontal: 8, borderRadius: 6, fontSize: 13, fontWeight: '600',
  },
  sectionBox: { gap: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.divider },
  questionBox: { gap: 6, padding: 10, borderRadius: 10, backgroundColor: '#F7FBF9', borderWidth: 1, borderColor: '#DCEAE3' },
  invalidBox: { borderColor: colors.error, backgroundColor: '#FDF4F5' },
  questionLabel: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  systemCard: { gap: 6, padding: 12, borderRadius: 10, backgroundColor: '#EEF6F2', borderWidth: 1, borderColor: '#9BC4B4' },
  systemTitle: { color: colors.accent, fontSize: 15, fontWeight: '700' },
  choice: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 8, padding: 10, minHeight: 48, justifyContent: 'center' },
  checked: { backgroundColor: '#D7EDE3', borderColor: colors.accent },
  choiceText: { color: colors.ink, fontSize: 15 },
  dim: { opacity: 0.6 },
  input: { backgroundColor: colors.surface, color: colors.ink, borderColor: colors.border, borderWidth: 1, borderRadius: 8, minHeight: 48, paddingHorizontal: 10, fontSize: 15 },
  textarea: { minHeight: 84, textAlignVertical: 'top', paddingVertical: 8 },
  invalid: { borderColor: colors.error },
  matrixRow: { gap: 6, padding: 8, borderRadius: 8, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.divider },
  matrixTitle: { color: colors.accent, fontSize: 14, fontWeight: '700' },
  field: { gap: 4 },
  row: { gap: 8 },
  recordItem: { gap: 8, padding: 12, borderRadius: 10, backgroundColor: '#F7FBF9', borderWidth: 1, borderColor: '#DCEAE3' },
  reviewRow: { gap: 4, padding: 10, borderRadius: 8, backgroundColor: '#F7FBF9', borderWidth: 1, borderColor: '#DCEAE3' },
});
