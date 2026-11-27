import { useSyncExternalStore } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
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
  feature, home, openHistory, openAttachments, Action, Feedback,
}: {
  feature: PatientIntakeFeature;
  home: () => void;
  openHistory?: () => void;
  openAttachments?: (recordId: string, answerId: string, optionValue: string) => void;
  Action: Action;
  Feedback: Feedback;
}) {
  const state = useSyncExternalStore(feature.subscribe, feature.getSnapshot);
  const editable = state.recordStatus !== 'completed' && state.recordStatus !== 'cancelled';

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
        <View key={question.questionId} style={styles.questionBox}>
          {badge && <Text style={styles.badge}>{badge}</Text>}
          <Text style={styles.questionLabel}>{question.questionText}</Text>
          <Text style={styles.muted}>Kho ảnh thật thuộc F19 · Hiện dùng gắn/gỡ mã ảnh mô phỏng QA.</Text>
          {ids.length > 0 && <Text style={styles.body}>{`Đã đính kèm: ${ids.join(', ')}`}</Text>}
          <View style={styles.row}>
            {openAttachments && (
              <Action
                label="Mở kho ảnh F19 · QA"
                disabled={disabled}
                onPress={() => openAttachments(state.recordId ?? '63', question.questionId, 'co')}
              />
            )}
            <Action
              label={ids.includes(simId) ? 'Gỡ ảnh mô phỏng' : 'Đính kèm ảnh mô phỏng'}
              secondary
              disabled={disabled}
              onPress={() => feature.toggleSimulatedPhoto(question.questionId, simId)}
            />
            {step3Id && (
              <Action
                label={ids.includes(step3Id) ? 'Bỏ ảnh bước 3' : 'Dùng lại ảnh bước 3'}
                secondary
                disabled={disabled}
                onPress={() => feature.toggleSimulatedPhoto(question.questionId, step3Id)}
              />
            )}
          </View>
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
        <View key={question.questionId} style={styles.questionBox}>
          {badge && <Text style={styles.badge}>{badge}</Text>}
          <Text style={styles.questionLabel}>{question.questionText}</Text>
          {rows.map((row, rowIndex) => (
            <View key={`${question.questionId}-row-${rowIndex}`} style={styles.matrixRow}>
              <Text style={styles.matrixTitle}>{`Dòng ${rowIndex + 1}`}</Text>
              {columns.map((col) => (
                <View key={col} style={styles.field}>
                  <Text style={styles.muted}>{col}</Text>
                  <TextInput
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
          <TextInput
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
        <Text accessibilityRole="header" style={styles.title}>Khai hồ sơ bệnh nhân · QA</Text>
        {!state.online && (
          <Feedback>
            {state.recordsFetchedAt ? 'Đang xem bản đã lưu khi ngoại tuyến.' : 'Bạn đang ngoại tuyến.'}
          </Feedback>
        )}
        {state.recordsFetchedAt && (
          <Feedback>{`Cập nhật lúc ${new Date(state.recordsFetchedAt).toLocaleString('vi-VN')}`}</Feedback>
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

        {openHistory && <Action label="Mở lịch sử hồ sơ (F07)" secondary onPress={openHistory} />}
        <Action label="Về trang chủ" secondary onPress={home} />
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
          <Feedback>{`Xác nhận lúc ${new Date(state.confirmedAnswers.fetchedAt).toLocaleString('vi-VN')}`}</Feedback>
        )}
        {openHistory && <Action label="Xem lịch sử hồ sơ (F07)" onPress={openHistory} />}
        <Action label="Chọn hồ sơ khác" secondary onPress={() => feature.backToSelect()} />
        <Action label="Về trang chủ" secondary onPress={home} />
      </View>
    );
  }

  const visibleIds = feature.getVisibleQuestionIds();
  return (
    <View style={styles.card}>
      <Text accessibilityRole="header" style={styles.title}>{state.template.name}</Text>
      <Text style={styles.muted}>
        {state.recordId
          ? `Hồ sơ #${state.recordId} · ${statusLabels[state.recordStatus ?? 'draft'] ?? state.recordStatus}`
          : 'Hồ sơ mới · Nháp trên máy'}
      </Text>
      {state.prefilledFromTriage && (
        <Text style={styles.badge}>Đã điền trước từ F04 Bước 2–3 · Vui lòng kiểm tra lại</Text>
      )}
      {!state.online && (
        <Feedback>
          {state.confirmedAnswers ? 'Đang xem bản đã lưu khi ngoại tuyến.' : 'Đang ngoại tuyến · Nháp tự lưu mã hóa trên máy.'}
        </Feedback>
      )}
      {state.confirmedAnswers && (
        <Feedback>{`Tải lúc ${new Date(state.confirmedAnswers.fetchedAt).toLocaleString('vi-VN')}`}</Feedback>
      )}
      {state.draft && (
        <Feedback>{`Nháp trên máy · lưu lúc ${new Date(state.draft.savedAt).toLocaleString('vi-VN')}`}</Feedback>
      )}
      {state.answersReading && <ActivityIndicator accessibilityLabel="Đang tải câu trả lời" color="#075A47" />}
      {state.answersIssue && <Feedback error>{intakeIssueMessage(state.answersIssue)}</Feedback>}
      {state.answersIssue && state.online && state.recordId && (
        <Action label="Thử tải lại" secondary onPress={() => void feature.loadRecordAnswers(state.recordId!, true)} />
      )}
      {state.notice && <Feedback>{state.notice}</Feedback>}
      {!editable && <Feedback>Hồ sơ đã đóng, chỉ có thể xem lại.</Feedback>}

      {state.template.sections.map((section) => {
        const visibleQuestions = section.questions.filter((q) => visibleIds.has(q.questionId));
        if (visibleQuestions.length === 0) return null;
        const sectionEditable = canEditSection(state.role, section.filledBy, state.recordStatus);
        return (
          <View key={section.sectionId} style={styles.sectionBox}>
            <Text style={styles.heading}>{section.title}</Text>
            {visibleQuestions.map((q) => renderQuestion(q, sectionEditable))}
          </View>
        );
      })}

      {state.errorMessage && <Feedback error>{state.errorMessage}</Feedback>}
      {state.unconfirmedSave ? (
        <Action label="Đối soát trạng thái" pending={state.busy} onPress={() => void feature.reconcileUnconfirmed()} />
      ) : editable ? (
        <Action label="Xem lại trước khi gửi" disabled={Boolean(state.busy)} onPress={() => feature.goToReview()} />
      ) : null}
      <Action label="Chọn hồ sơ khác" secondary disabled={Boolean(state.busy)} onPress={() => feature.backToSelect()} />
      <Action label="Về trang chủ" secondary disabled={Boolean(state.busy)} onPress={home} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 20, gap: 14, borderWidth: 1, borderColor: '#D5E5DD' },
  title: { color: '#102A25', fontSize: 26, fontWeight: '800' },
  heading: { color: '#075A47', fontSize: 18, fontWeight: '700' },
  body: { color: '#102A25', fontSize: 15 },
  muted: { color: '#405D56', fontSize: 14 },
  badge: {
    color: '#7A4600', backgroundColor: '#FFF3D6', borderColor: '#E5B95C', borderWidth: 1,
    paddingVertical: 4, paddingHorizontal: 8, borderRadius: 6, fontSize: 13, fontWeight: '600',
  },
  sectionBox: { gap: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#D5E5DD' },
  questionBox: { gap: 6, padding: 10, borderRadius: 10, backgroundColor: '#F7FBF9', borderWidth: 1, borderColor: '#DCEAE3' },
  invalidBox: { borderColor: '#A12430', backgroundColor: '#FDF4F5' },
  questionLabel: { color: '#102A25', fontSize: 15, fontWeight: '600' },
  systemCard: { gap: 6, padding: 12, borderRadius: 10, backgroundColor: '#EEF6F2', borderWidth: 1, borderColor: '#9BC4B4' },
  systemTitle: { color: '#075A47', fontSize: 15, fontWeight: '700' },
  choice: { backgroundColor: '#FFFFFF', borderColor: '#B6CCC3', borderWidth: 1, borderRadius: 8, padding: 10, minHeight: 44, justifyContent: 'center' },
  checked: { backgroundColor: '#D7EDE3', borderColor: '#075A47' },
  choiceText: { color: '#102A25', fontSize: 15 },
  dim: { opacity: 0.6 },
  input: { backgroundColor: '#FFFFFF', color: '#102A25', borderColor: '#B6CCC3', borderWidth: 1, borderRadius: 8, minHeight: 46, paddingHorizontal: 10, fontSize: 15 },
  textarea: { minHeight: 84, textAlignVertical: 'top', paddingVertical: 8 },
  invalid: { borderColor: '#A12430' },
  matrixRow: { gap: 6, padding: 8, borderRadius: 8, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#D5E5DD' },
  matrixTitle: { color: '#075A47', fontSize: 14, fontWeight: '700' },
  field: { gap: 4 },
  row: { gap: 8 },
  recordItem: { gap: 8, padding: 12, borderRadius: 10, backgroundColor: '#F7FBF9', borderWidth: 1, borderColor: '#DCEAE3' },
  reviewRow: { gap: 4, padding: 10, borderRadius: 8, backgroundColor: '#F7FBF9', borderWidth: 1, borderColor: '#DCEAE3' },
});
